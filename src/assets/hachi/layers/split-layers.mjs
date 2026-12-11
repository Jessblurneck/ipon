// Splits each Hachi pose sprite (src/assets/hachi/<mood>.webp) into animation layers: body,
// wings (with a hidden underlay that tucks under the body), open eyes plus a closed-eye lash line
// (for blinking) and loose effects (sparkles, tears, zZz). Writes the webp layers and index.ts
// next to this file. Stacked at rest the layers rebuild the original sprite.
//
// Only needed when a sprite changes. sharp is not a project dependency, so run it with:
//   npm i --no-save sharp && node src/assets/hachi/layers/split-layers.mjs
// Set HACHI_DEBUG=<folder> to also write a mask overview (masks.png) and manifest.json there.
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = dirname(fileURLToPath(import.meta.url)) + '/';
const ROOT = join(OUT, '..') + '/';
const DEBUG = process.env.HACHI_DEBUG ? join(process.env.HACHI_DEBUG, '/') : null;
if (DEBUG) mkdirSync(DEBUG, { recursive: true });

const MOODS = ['wave', 'cheer', 'proud', 'think', 'surprised', 'sad', 'cry', 'determined', 'sleepy'];
const BLINK = new Set(['wave', 'proud', 'think', 'surprised', 'sad', 'determined']);
const W = 301, H = 360, N = W * H;
const QUALITY = Number(process.env.Q || 94);

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const N8 = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return { mx, s: mx ? (mx - mn) / mx : 0 };
}

function components(mask, nb = N8) {
  const lab = new Int32Array(N).fill(-1);
  const comps = [];
  for (let i = 0; i < N; i++) {
    if (!mask[i] || lab[i] >= 0) continue;
    const id = comps.length, px = [];
    const st = [i]; lab[i] = id;
    while (st.length) {
      const p = st.pop(); px.push(p);
      const x = p % W, y = (p / W) | 0;
      for (const [dx, dy] of nb) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const q = ny * W + nx;
        if (mask[q] && lab[q] < 0) { lab[q] = id; st.push(q); }
      }
    }
    comps.push(px);
  }
  return { lab, comps };
}

function bbox(px) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (const p of px) { const x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1 };
}

async function writeLayer(name, rgba, box, lossless = false) {
  const { x0, y0, x1, y1 } = box;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const buf = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) rgba.copy(buf, y * w * 4, ((y + y0) * W + x0) * 4, ((y + y0) * W + x1 + 1) * 4);
  const img = sharp(buf, { raw: { width: w, height: h, channels: 4 } });
  await (lossless ? img.webp({ lossless: true, effort: 6 }) : img.webp({ quality: QUALITY, alphaQuality: 100, effort: 6, smartSubsample: true })).toFile(OUT + name + '.webp');
  return { x: x0, y: y0, w, h };
}

const manifest = {};
const debugTiles = [];

for (const mood of MOODS) {
  const { data } = await sharp(ROOT + mood + '.webp').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const A = (i) => data[i * 4 + 3];
  const opaque = new Uint8Array(N), strict = new Uint8Array(N), loose = new Uint8Array(N), white = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const a = A(i), r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const { mx, s } = hsv(r, g, b);
    opaque[i] = a >= 40 ? 1 : 0;
    white[i] = a >= 200 && mx >= 175 && s < 0.17 ? 1 : 0;
    strict[i] = a >= 40 && mx >= 150 && s < 0.3 ? 1 : 0;
    loose[i] = a >= 40 && ((mx >= 130 && s < 0.34) || (mx >= 200 && s < 0.45 && b >= 110) || (a < 215 && s < 0.45 && mx >= 110)) ? 1 : 0;
  }
  const transparentNb = (p) => {
    const x = p % W, y = (p / W) | 0; let n = 0;
    for (const [dx, dy] of N4) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H || A(ny * W + nx) < 40) n++; }
    return n;
  };

  // distance (<=6) to the background
  const tdist = new Int8Array(N).fill(99);
  { let fr = []; for (let i = 0; i < N; i++) if (A(i) < 40) { tdist[i] = 0; fr.push(i); }
    for (let d = 1; d <= 6; d++) { const nf = []; for (const p of fr) { const x = p % W, y = (p / W) | 0; for (const [dx, dy] of N4) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (tdist[n] > d) { tdist[n] = d; nf.push(n); } } } fr = nf; } }
  // 1. wing seeds: big light low-saturation regions that border the background
  const sc = components(strict);
  const seed = new Uint8Array(N);
  const eyeCands = [];
  for (const px of sc.comps) {
    let edge = 0, nearBg = 0; for (const p of px) { if (transparentNb(p)) edge++; if (tdist[p] <= 5) nearBg++; }
    if ((px.length >= 150 && edge >= 10) || (px.length >= 1000 && nearBg >= 20)) for (const p of px) seed[p] = 1;
    
  }
  for (const px of components(white).comps) {
    if (px.length < 25 || px.some((p) => seed[p] || tdist[p] <= 6)) continue;
    eyeCands.push(px);
  }
  // 2. grow seeds through the looser wing class (veins, translucent membrane)
  const wing = new Uint8Array(N);
  const q = [];
  for (let i = 0; i < N; i++) if (seed[i]) { wing[i] = 1; q.push(i); }
  while (q.length) {
    const p = q.pop(); const x = p % W, y = (p / W) | 0;
    for (const [dx, dy] of N8) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx; if (!wing[n] && loose[n]) { wing[n] = 1; q.push(n); }
    }
  }
  // 3. faint fringe (alpha < 40) follows whichever opaque layer is nearest
  const owner = new Int8Array(N).fill(-1); // 0 body, 1 wing
  let front = [];
  for (let i = 0; i < N; i++) if (opaque[i]) { owner[i] = wing[i] ? 1 : 0; front.push(i); }
  for (let d = 0; d < 3; d++) {
    const nf = [];
    for (const p of front) {
      const x = p % W, y = (p / W) | 0;
      for (const [dx, dy] of N4) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx; if (owner[n] < 0 && A(n) > 0) { owner[n] = owner[p]; nf.push(n); }
      }
    }
    front = nf;
  }
  for (let i = 0; i < N; i++) if (owner[i] === 1) wing[i] = 1;

  // 4. separate wings; drop specks back into the body
  const wc = components(wing);
  const wings = [];
  for (const px of wc.comps) {
    if (px.length >= 150) wings.push(px); else for (const p of px) wing[p] = 0;
  }

  // 5. fx: opaque islands detached from the main silhouette
  const oc = components(opaque);
  let main = 0; oc.comps.forEach((c, k) => { if (c.length > oc.comps[main].length) main = k; });
  const fxGroups = [];
  const isFx = new Uint8Array(N);
  oc.comps.forEach((px, k) => {
    if (k === main || px.length < 12) return;
    if (px.some((p) => wing[p])) return;
    let r = 0, g = 0, b = 0; for (const p of px) { r += data[p * 4]; g += data[p * 4 + 1]; b += data[p * 4 + 2]; }
    r /= px.length; g /= px.length; b /= px.length;
    const kind = b > r + 25 ? 'blue' : r > 170 && g > 110 ? 'spark' : 'lines';
    // include the faint fringe around the island
    const all = [...px];
    for (const p of px) { const x = p % W, y = (p / W) | 0; for (const [dx, dy] of N8) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (!opaque[n] && A(n) > 0 && !isFx[n]) { all.push(n); isFx[n] = 1; } } }
    for (const p of px) isFx[p] = 1;
    fxGroups.push({ kind, px: all, cx: bbox(px).x0 });
  });

  // 6. eyes: enclosed white regions in the head, grouped per eye
  let eyes = [];
  if (BLINK.has(mood)) {
    const boxes = eyeCands.filter((px) => { const b = bbox(px); return (b.y0 + b.y1) / 2 < H * 0.5; }).map((px) => ({ ...bbox(px), n: px.length, px }));
    let merged = true;
    while (merged) {
      merged = false;
      for (let i = 0; i < boxes.length && !merged; i++) for (let j = i + 1; j < boxes.length && !merged; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.x0 - 4 <= b.x1 && b.x0 - 4 <= a.x1 && a.y0 - 4 <= b.y1 && b.y0 - 4 <= a.y1) {
          boxes[i] = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), n: a.n + b.n, px: [...a.px, ...b.px] };
          boxes.splice(j, 1); merged = true;
        }
      }
    }
    eyes = boxes.filter((b) => b.n >= 100).sort((a, b) => a.x0 - b.x0);
    if (eyes.length !== 2) console.warn(mood, 'eye groups', eyes);
  }
  // grow each sclera through non-skin pixels (outline, pupil, highlights); skin and blush stop it
  const skin = (i) => { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]; const { mx, s } = hsv(r, g, b); return mx >= 150 && s >= 0.35; };
  const eyeMask = new Uint8Array(N);
  const eyeEll = eyes.map((e) => {
    const g = new Uint8Array(N); let fr = [];
    for (const p of e.px) { g[p] = 1; fr.push(p); }
    for (let d = 0; d < 26 && fr.length; d++) {
      const nf = [];
      for (const p of fr) { const x = p % W, y = (p / W) | 0; for (const [dx, dy] of N8) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (!g[n] && A(n) >= 40 && !skin(n)) { g[n] = 1; nf.push(n); } } }
      fr = nf;
    }
    // opening (erode 3, dilate 3 within the grown area) trims thin brow strands that touch the eye
    { let core = g.slice();
      for (let d = 0; d < 3; d++) { const nx = core.slice(); for (let i = 0; i < N; i++) if (core[i]) { const x = i % W, y = (i / W) | 0; for (const [dx, dy] of N8) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H || !core[yy * W + xx]) { nx[i] = 0; break; } } } core = nx; }
      for (let d = 0; d < 3; d++) { const nx = core.slice(); for (let i = 0; i < N; i++) if (core[i]) { const x = i % W, y = (i / W) | 0; for (const [dx, dy] of N8) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const n = yy * W + xx; if (g[n]) nx[n] = 1; } } core = nx; }
      g.set(core); }
    for (let d = 0; d < 2; d++) { const add = []; for (let i = 0; i < N; i++) if (g[i]) { const x = i % W, y = (i / W) | 0; for (const [dx, dy] of N8) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (!g[n] && A(n) >= 40) add.push(n); } } for (const n of add) g[n] = 1; }
    const px = []; for (let i = 0; i < N; i++) if (g[i]) { px.push(i); eyeMask[i] = 1; }
    const b = bbox(px);
    return { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, px, grew: fr.length };
  });
  eyeEll.forEach((e, k) => { if (e.grew) console.warn(mood, 'eye', k, 'growth hit the limit'); });

  // ---- build layers ----
  const layers = { mood, body: null, wings: [], eyes: [], fx: [] };

  // body: original minus wings & fx, eyes inpainted (Laplace fill from surrounding skin)
  const body = Buffer.from(data);
  for (let i = 0; i < N; i++) if (wing[i] || isFx[i]) body[i * 4 + 3] = 0;
  if (eyeEll.length) {
    const U = []; const inU = new Uint8Array(N);
    for (const e of eyeEll) for (const p of e.px) if (A(p) >= 40) { U.push(p); inU[p] = 1; }
    const val = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) val[i * 3 + c] = data[i * 4 + c];
    // seed with ring average
    for (const e of eyeEll) {
      let s = [0, 0, 0], n = 0;
      for (const p of e.px) { const x = p % W, y = (p / W) | 0; for (const [dx, dy] of N4) { const k = (y + dy) * W + x + dx; if (!eyeMask[k] && A(k) >= 200 && skin(k)) { for (let c = 0; c < 3; c++) s[c] += data[k * 4 + c]; n++; } } }
      for (const p of e.px) for (let c = 0; c < 3; c++) val[p * 3 + c] = s[c] / Math.max(n, 1);
    }
    for (let it = 0; it < 600; it++) {
      for (const p of U) {
        const x = p % W, y = (p / W) | 0; let s0 = 0, s1 = 0, s2 = 0, n = 0;
        for (const [dx, dy] of N4) { const k = (y + dy) * W + x + dx; if (inU[k] || (A(k) >= 200 && skin(k))) { s0 += val[k * 3]; s1 += val[k * 3 + 1]; s2 += val[k * 3 + 2]; n++; } }
        if (n) { val[p * 3] = s0 / n; val[p * 3 + 1] = s1 / n; val[p * 3 + 2] = s2 / n; }
      }
    }
    for (const p of U) for (let c = 0; c < 3; c++) body[p * 4 + c] = Math.round(val[p * 3 + c]);
  }
  layers.body = await writeLayer(`${mood}-body`, body, { x0: 0, y0: 0, x1: W - 1, y1: H - 1 });

  // wings: original membrane + a hidden underlay that extends under the body so a flap never opens a gap
  const dist = new Int16Array(N);
  for (const [k, px] of wings.entries()) {
    const layer = Buffer.alloc(N * 4);
    const near = new Int32Array(N).fill(-1);
    dist.fill(-1);
    let fr = [];
    for (const p of px) { for (let c = 0; c < 4; c++) layer[p * 4 + c] = data[p * 4 + c]; near[p] = p; dist[p] = 0; fr.push(p); }
    // underlay colour: the membrane's average tone along the root, flat so nothing streaky can show
    const flat = [0, 0, 0]; let fn = 0;
    for (const p of px) { const x = p % W, y = (p / W) | 0; if (N8.some(([dx, dy]) => { const n = (y + dy) * W + x + dx; return !wing[n] && A(n) >= 200; })) { for (let c = 0; c < 3; c++) flat[c] += data[p * 4 + c]; fn++; } }
    for (let c = 0; c < 3; c++) flat[c] = Math.round(flat[c] / Math.max(fn, 1));
    const all = [...px];
    for (let d = 1; d <= 9; d++) {
      const nf = [];
      for (const p of fr) {
        const x = p % W, y = (p / W) | 0;
        for (const [dx, dy] of N4) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const n = ny * W + nx;
          if (dist[n] >= 0 || wing[n] || A(n) < 245 || transparentNb(n)) continue;
          // stay 2px clear of the body's outer edge so the underlay never peeks out as a halo
          let clear = true;
          for (let yy = -2; yy <= 2 && clear; yy++) for (let xx = -2; xx <= 2; xx++) { const mx = nx + xx, my = ny + yy; if (mx < 0 || my < 0 || mx >= W || my >= H || (A(my * W + mx) < 40)) { clear = false; break; } }
          if (!clear) continue;
          dist[n] = d; near[n] = near[p]; nf.push(n); all.push(n);
          layer[n * 4] = flat[0]; layer[n * 4 + 1] = flat[1]; layer[n * 4 + 2] = flat[2]; layer[n * 4 + 3] = 255;
        }
      }
      fr = nf;
    }
    // pivot: where the membrane meets the body
    let sx = 0, sy = 0, sn = 0;
    for (const p of px) {
      const x = p % W, y = (p / W) | 0;
      for (const [dx, dy] of N8) { const n = (y + dy) * W + x + dx; if (!wing[n] && A(n) >= 200 && !isFx[n]) { sx += x; sy += y; sn++; break; } }
    }
    const b = bbox(all);
    const box = await writeLayer(`${mood}-wing${k}`, layer, b);
    const pv = sn ? [sx / sn, sy / sn] : [(b.x0 + b.x1) / 2, b.y1];
    const side = pv[0] > (bbox(px).x0 + bbox(px).x1) / 2 ? 'left' : 'right'; // wing extends to the left of its root => left wing
    layers.wings.push({ ...box, px: +(((pv[0] - box.x) / box.w) * 100).toFixed(1), py: +(((pv[1] - box.y) / box.h) * 100).toFixed(1), side, n: px.length });
  }

  // eyes: untouched original pixels inside each eye ellipse
  for (const [k, e] of eyeEll.entries()) {
    const layer = Buffer.alloc(N * 4);
    for (const p of e.px) for (let c = 0; c < 4; c++) layer[p * 4 + c] = data[p * 4 + c];
    const b = bbox(e.px);
    const box = await writeLayer(`${mood}-eye${k}`, layer, b, true);
    // closed-eye lid: a soft lash arc in the sprite's own dark brown, tilted with the head
    const tilt = eyeEll.length === 2 ? (Math.atan2(eyeEll[1].cy - eyeEll[0].cy, eyeEll[1].cx - eyeEll[0].cx) * 180) / Math.PI : 0;
    const ew = box.w - 8, x0 = (box.w - ew * 0.86) / 2, x1 = box.w - x0, ym = box.h * 0.56, sag = ew * 0.16;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${box.w}" height="${box.h}" viewBox="0 0 ${box.w} ${box.h}">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#57311b"/><stop offset="1" stop-color="#2f170b"/></linearGradient></defs>
      <g transform="rotate(${tilt.toFixed(2)} ${box.w / 2} ${ym})">
        <path d="M${x0} ${ym} Q${box.w / 2} ${ym + sag * 2} ${x1} ${ym}" fill="none" stroke="url(#g)" stroke-width="${Math.max(3, box.w * 0.075).toFixed(2)}" stroke-linecap="round"/>
      </g></svg>`;
    await sharp(Buffer.from(svg)).webp({ lossless: true, effort: 6 }).toFile(OUT + `${mood}-lid${k}.webp`);
    layers.eyes.push(box);
  }

  // fx islands
  fxGroups.sort((a, b) => a.cx - b.cx);
  for (const [k, { kind, px }] of fxGroups.entries()) {
    const layer = Buffer.alloc(N * 4);
    for (const p of px) for (let c = 0; c < 4; c++) layer[p * 4 + c] = data[p * 4 + c];
    const box = await writeLayer(`${mood}-fx${k}`, layer, bbox(px));
    layers.fx.push({ kind, ...box });
  }
  manifest[mood] = layers;
  console.log(mood, 'wings', layers.wings.map((w) => `${w.side}:${w.n}px pivot ${w.px}%,${w.py}%`).join(' '), '| eyes', layers.eyes.length, '| fx', layers.fx.map((f) => f.kind).join(','));

  // debug tile: body grey-tinted, wings cyan, eyes red, fx yellow, underlay blue
  const dbg = Buffer.alloc(N * 4);
  for (let i = 0; i < N; i++) {
    const a = A(i); if (!a) { dbg.set([255, 0, 255, 255], i * 4); continue; }
    let col = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    if (wing[i]) col = [0, 220, 255]; else if (isFx[i]) col = [255, 230, 0]; else if (eyeMask[i]) col = [255, 40, 40];
    dbg.set([...col, 255], i * 4);
  }
  debugTiles.push(await sharp(dbg, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer());
}

if (DEBUG) await sharp({ create: { width: W * 5, height: H * 2, channels: 4, background: '#444' } })
  .composite(debugTiles.map((input, i) => ({ input, left: (i % 5) * W, top: Math.floor(i / 5) * H })))
  .png().toFile(DEBUG + 'masks.png');
if (DEBUG) writeFileSync(DEBUG + 'manifest.json', JSON.stringify(manifest, null, 1));

// ---- TS manifest ----
const out = [
  '// Generated by split-layers.mjs from the pose sprites in ../ (see Hachi.tsx). Do not edit by hand.',
  '// Imported with ?no-inline so the small layers stay separate files instead of bloating the JS bundle.',
  '// Every box is [x, y, w, h] in sprite pixels on the shared 301x360 canvas; pivots are % of the layer box.',
  '',
];
const entries = [];
const ident = (f) => f.replace(/-(\w)/g, (_, c) => c.toUpperCase());
const imp = (f) => { out.push(`import ${ident(f)} from './${f}.webp?no-inline';`); return ident(f); };
const list = (items) => (items.length ? '[\n' + items.map((x) => `      ${x},\n`).join('') + '    ]' : '[]');
for (const mood of MOODS) {
  const l = manifest[mood];
  const b = imp(`${mood}-body`);
  const wings = l.wings.map((w, k) => `{ src: ${imp(`${mood}-wing${k}`)}, box: [${w.x}, ${w.y}, ${w.w}, ${w.h}], pivot: [${w.px}, ${w.py}], side: '${w.side}' }`);
  const eyes = l.eyes.map((e, k) => `{ src: ${imp(`${mood}-eye${k}`)}, lid: ${imp(`${mood}-lid${k}`)}, box: [${e.x}, ${e.y}, ${e.w}, ${e.h}] }`);
  const fx = l.fx.map((f, k) => `{ src: ${imp(`${mood}-fx${k}`)}, box: [${f.x}, ${f.y}, ${f.w}, ${f.h}], kind: '${f.kind}' }`);
  entries.push(`  ${mood}: {\n    body: ${b},\n    wings: ${list(wings)},\n    eyes: ${list(eyes)},\n    fx: ${list(fx)},\n  },`);
}
out.push(
  '',
  'export type LayerBox = readonly [x: number, y: number, w: number, h: number];',
  "export type FxKind = 'spark' | 'blue' | 'lines';",
  'export interface HachiLayerSet {',
  '  body: string;',
  "  wings: readonly { src: string; box: LayerBox; pivot: readonly [number, number]; side: 'left' | 'right' }[];",
  '  eyes: readonly { src: string; lid: string; box: LayerBox }[];',
  '  fx: readonly { src: string; box: LayerBox; kind: FxKind }[];',
  '}',
  '',
  'export const HACHI_LAYERS = {',
  ...entries,
  '} satisfies Record<string, HachiLayerSet>;',
  '',
);
writeFileSync(OUT + 'index.ts', out.join('\n'));
