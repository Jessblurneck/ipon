/*
 * Hand-drawn artwork for the launch screen (src/components/Splash.tsx): the flat 2D bee and the
 * wobbly honeycomb.
 *
 * Nothing here is stored as path data. Every shape is generated once, when the module loads, from
 * fixed seeds, so it comes out the same on every launch and matches the approved design. The bee
 * follows the approved "Hand-drawn bee (2D)" artboard: a chubby bumblebee in a 108-unit box
 * (-54..54, facing right) with flat fills and ink outlines that are filled brush ribbons (variable
 * width, tapered ends). The boiling line comes from three slightly different redraws of the body
 * and head (frames 0, 1 and 2) that the splash swaps about 7 times a second.
 */

export type Pt = [number, number];
/** One filled shape: SVG path data and its fill colour. */
export type Shape = { d: string; fill: string };

export const INK = '#2B1A0E';

// ---------- seeded noise ----------

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
/** A small seeded random number generator (mulberry32), 0..1. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const f = (n: number) => {
  const v = Math.round(n * 10) / 10;
  return (Object.is(v, -0) ? 0 : v).toString();
};
/** Smooth wobble along a line (t = 0..1): a few sine harmonics with random phases, about -1.6..1.6. */
function mkNoise(r: Rand, h = [2, 3, 5]) {
  const ph = h.map(() => r() * 6.2832);
  const am = h.map(() => 0.5 + r() * 0.5);
  const s = am.reduce((a, b) => a + b, 0);
  return (t: number) => (h.reduce((acc, k, i) => acc + Math.sin(t * 6.2832 * k + ph[i]) * am[i], 0) / s) * 1.6;
}

// ---------- curves ----------

/** A smooth path through the points (Catmull-Rom turned into cubic Béziers). */
function crPath(pts: Pt[], closed: boolean) {
  const n = pts.length;
  const get = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
}
/** `n` points along a Catmull-Rom curve through the control points. */
function crSample(ctrl: Pt[], n: number): Pt[] {
  const m = ctrl.length - 1;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * m;
    const s = Math.min(m - 1, Math.floor(u));
    const t = u - s;
    const p0 = ctrl[Math.max(0, s - 1)];
    const p1 = ctrl[s];
    const p2 = ctrl[s + 1];
    const p3 = ctrl[Math.min(m, s + 2)];
    const t2 = t * t;
    const t3 = t2 * t;
    const c = (a: number, b: number, cc: number, d: number) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
    out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
  }
  return out;
}
/** Nudges each point sideways (along the normal) by a smooth wobble. */
function jitterLine(pts: Pt[], r: Rand, amp: number): Pt[] {
  const nz = mkNoise(r, [1, 2, 3]);
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    const k = amp * nz(i / (n - 1));
    return [p[0] - (dy / l) * k, p[1] + (dx / l) * k];
  });
}
/** Points around an ellipse, like a pen going round once (and a bit more, `sweep` degrees). */
function loopPts(r: Rand, cx: number, cy: number, rx: number, ry: number, a0: number, sweep: number, n: number, jit: number, drift: number): Pt[] {
  const nz = mkNoise(r, [2, 3, 4]);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = ((a0 + sweep * t) * Math.PI) / 180;
    const s = 1 + jit * nz(t) + drift * (t - 0.5);
    pts.push([cx + Math.cos(a) * rx * s, cy + Math.sin(a) * ry * s]);
  }
  return pts;
}
/** A slightly lumpy ellipse (closed), optionally rotated by `rot` degrees. */
function blobPts(r: Rand, cx: number, cy: number, rx: number, ry: number, n: number, jit: number, rot = 0): Pt[] {
  const nz = mkNoise(r, [2, 3, 5]);
  const pts: Pt[] = [];
  const ca = Math.cos((rot * Math.PI) / 180);
  const sa = Math.sin((rot * Math.PI) / 180);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const s = 1 + jit * nz(i / n);
    const x = Math.cos(a) * rx * s;
    const y = Math.sin(a) * ry * s;
    pts.push([cx + x * ca - y * sa, cy + x * sa + y * ca]);
  }
  return pts;
}
/** A variable-width ink line: a filled ribbon around a centre line, tapered at both ends. */
function ribbon(pts: Pt[], base: number, r: Rand, taper = 0.16, minW = 0.35) {
  const n = pts.length;
  const nz = mkNoise(r, [1, 2, 3]);
  const L: Pt[] = [];
  const R: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    let tp = Math.min(1, t / taper, (1 - t) / taper);
    tp = minW + (1 - minW) * Math.sqrt(Math.max(0, tp));
    const w = (base * (1 + 0.3 * nz(t)) * tp) / 2;
    L.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    R.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  return crPath(L.concat(R.reverse()), true);
}
const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${f(cx - rx)} ${f(cy)}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;

// ---------- the bee ----------

/** The random stream for one part of one frame (k = 0, 1, 2). */
const S = (name: string, k: number) => rng(hash(name) + k * 7919 + 13);
const P = (d: string, fill: string): Shape => ({ d, fill });
const rib = (pts: Pt[], w: number, r: Rand, color = INK) => P(ribbon(pts, w, r), color);
const line = (name: string, k: number, ctrl: Pt[], n: number, w: number, color = INK, jit = 0.35) =>
  rib(jitterLine(crSample(ctrl, n), S(name + 'j', k), jit), w, S(name + 'w', k), color);

/** A body stripe: a band across the body ellipse, bowed like the body is round. */
function stripe(r: Rand, cx: number, cy: number, rx: number, ry: number, xc: number, w: number, bow: number) {
  const hx = ry * Math.sqrt(Math.max(0, 1 - ((xc - cx) / rx) ** 2));
  const n = 7;
  const L: Pt[] = [];
  const Rr: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const y = cy - hx + (2 * hx * i) / (n - 1);
    const v = (y - cy) / ry;
    const off = bow * v * v;
    L.push([xc - w / 2 + off + (r() - 0.5) * 1.1, y]);
    Rr.push([xc + w / 2 + off + (r() - 0.5) * 1.1, y]);
  }
  const pts = L.concat(Rr.reverse()).map(([x, y]): Pt => {
    const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
    if (q <= 0.93) return [x, y];
    const k = Math.sqrt(0.93 / q);
    return [cx + (x - cx) * k, cy + (y - cy) * k];
  });
  return crPath(pts, true);
}

const BODY = { cx: -14, cy: 12, rx: 27, ry: 23 };
const HEAD = { cx: 20, cy: -1, r: 18.8 };

/** A wing drawn upright from its hinge at (0, 0): fill, a vein, then the outline. */
function wing(k: number, name: string, rx: number, ry: number, fill: string): Shape[] {
  const cy = -ry + 0.5;
  return [
    P(crPath(blobPts(S(name + 'f', k), 0, cy, rx * 0.97, ry * 0.97, 16, 0.03), true), fill),
    line(name + 'v', k, [[0, -2], [-1, -ry * 0.9], [1.2, -ry * 1.6]], 10, 1.3, '#8FA6CC', 0.25),
    rib(loopPts(S(name + 'o', k), 0, cy, rx, ry, 90, 384, 26, 0.035, -0.05), 2.3, S(name + 'ow', k)),
  ];
}

/** Legs, stinger, the round striped body and its outline. */
function bodySet(k: number): Shape[] {
  const r = S('st', k);
  const j = () => (r() - 0.5) * 1.2;
  return [
    line('lg1', k, [[-22, 31], [-23.5, 36], [-25.5, 40.5]], 8, 2.8),
    line('lg2', k, [[-8.5, 32], [-8, 37], [-6.8, 41.5]], 8, 2.8),
    P(crPath([[-38 + j(), 7 + j()], [-44 + j(), 10 + j()], [-50 + j(), 13.8 + j()], [-44 + j(), 17 + j()], [-38 + j(), 19.5 + j()], [-36, 13]], true), INK),
    P(crPath(blobPts(S('bf', k), BODY.cx, BODY.cy, BODY.rx - 0.6, BODY.ry - 0.6, 18, 0.025), true), '#FFC42E'),
    P(stripe(S('s1', k), BODY.cx, BODY.cy, BODY.rx, BODY.ry, -28, 7.4, 3.2), INK),
    P(stripe(S('s2', k), BODY.cx, BODY.cy, BODY.rx, BODY.ry, -13, 7.4, 3.2), INK),
    rib(loopPts(S('bo', k), BODY.cx, BODY.cy, BODY.rx, BODY.ry, 196, 380, 36, 0.03, -0.04), 3.5, S('bow', k)),
  ];
}

/** The big round head with curly antennae, the green cap, pink cheeks and a small smile. */
function headSet(k: number): Shape[] {
  const out: Shape[] = [
    P(crPath(blobPts(S('hf', k), HEAD.cx, HEAD.cy, HEAD.r - 0.5, HEAD.r - 0.5, 16, 0.025), true), '#FFD45A'),
    rib(loopPts(S('ho', k), HEAD.cx, HEAD.cy, HEAD.r, HEAD.r, 125, 382, 34, 0.03, -0.045), 3.4, S('how', k)),
    // antennae (their roots hide under the cap)
    line('an1', k, [[13, -15], [10.5, -26], [5.5, -34.5]], 12, 2.5),
    P(crPath(blobPts(S('ab1', k), 5, -37, 3.6, 3.4, 9, 0.08), true), INK),
    line('an2', k, [[26, -16], [29.5, -27], [35.5, -33.5]], 12, 2.5),
    P(crPath(blobPts(S('ab2', k), 37, -35, 3.5, 3.5, 9, 0.08), true), INK),
  ];
  // cap: dome, brim, gloss tick
  const dome: Pt[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (Math.PI * i) / 8;
    dome.push([20 + Math.cos(a) * 17.6, -10.5 + Math.sin(a) * 13.6]);
  }
  dome.push([30, -9.2], [20, -8.6], [10, -9.2]);
  const dr = S('cd', k);
  const dj = dome.map(([x, y]): Pt => [x + (dr() - 0.5) * 0.9, y + (dr() - 0.5) * 0.9]);
  const brimTilt = (9 * Math.PI) / 180;
  out.push(
    P(crPath(dj, true), '#2F7D32'),
    rib(jitterLine(crSample(dj.concat([dj[0], dj[1]]), 30), S('cdj', k), 0.3), 2.8, S('cdw', k)),
    P(crPath(blobPts(S('br', k), 40.5, -10.2, 8.4, 3.1, 12, 0.05, 9), true), '#256B28'),
    rib(
      loopPts(S('bro', k), 40.5, -10.2, 8.8, 3.5, 160, 376, 20, 0.04, -0.06).map(([x, y]): Pt => {
        const dx = x - 40.5;
        const dy = y + 10.2;
        return [40.5 + dx * Math.cos(brimTilt) - dy * Math.sin(brimTilt), -10.2 + dx * Math.sin(brimTilt) + dy * Math.cos(brimTilt)];
      }),
      2.2,
      S('brw', k),
    ),
    line('gl', k, [[8.5, -15.5], [12, -19.8], [17.5, -21.6]], 8, 2.2, '#6FBF72', 0.2),
    // cheeks and smile
    P(crPath(blobPts(S('c1', k), 8.6, 7.4, 3.7, 2.3, 10, 0.07), true), '#FF9E80'),
    P(crPath(blobPts(S('c2', k), 33, 6.6, 3.3, 2.2, 10, 0.07), true), '#FF9E80'),
    line('sm', k, [[16.4, 7.4], [20.4, 11], [24.6, 7]], 10, 2.1, INK, 0.2),
  );
  return out;
}

/** The dot eyes with a shine. They do not boil; the splash blinks them as one layer. */
const EYES: Shape[] = [
  [13.5, 1],
  [27, 0.5],
].flatMap(([x, y]) => [P(ellipse(x, y, 2.9, 3.9), INK), P(ellipse(x + 0.9, y - 1.4, 1.1, 1.1), '#FFFFFF')]);

/** A honey drop drawn around (0, 0), 11 units wide: fill, a light tick, ink outline. */
function dropSet(): Shape[] {
  const ctrl: Pt[] = [
    [0, -8.6], [2.6, -4.4], [5.2, -0.4], [5.8, 3], [4, 6.6], [0, 8], [-4, 6.6], [-5.8, 3], [-5.2, -0.4], [-2.6, -4.4],
  ];
  const outline = jitterLine(crSample(ctrl.concat([ctrl[0], ctrl[1]]), 26), S('drj', 0), 0.2);
  return [
    P(crPath(ctrl, true), '#F29A0E'),
    line('drh', 0, [[-2.6, 0.6], [-2.8, 3.2], [-1.4, 5]], 6, 1.4, '#FFD27A', 0.1),
    rib(outline, 2.2, S('drw', 0)),
  ];
}

/**
 * The bee, facing right, in a -54..54 box. Wings are drawn upright from their hinge (place them
 * with WING_BACK and WING_FRONT). The body and head have three frames for the boiling line; the
 * wings, which flutter all the time anyway, use their first frame only, and the eyes and the drop
 * have one drawing.
 */
export const BEE = {
  wingBack: wing(0, 'wb', 8, 13, '#EAF2FF'),
  wingFront: wing(0, 'wf', 9, 15, '#FFFFFF'),
  body: [0, 1, 2].map(bodySet),
  head: [0, 1, 2].map(headSet),
  eyes: EYES,
  drop: dropSet(),
};
/** Where each wing is hinged on the body, and its resting angle (bee units, degrees). */
export const WING_BACK = { x: -18, y: -9, rot: -28 };
export const WING_FRONT = { x: -7, y: -10, rot: 14 };
/** Where the bee carries its honey drop, between its legs (bee units). */
export const CARRY: Pt = [-15, 44];

// ---------- the honeycomb ----------

/**
 * A hand-drawn hexagon cell (pointy top) as a closed point list, starting at the top corner and
 * going clockwise: each corner a little off, and `bends` points per side that bow in or out a
 * touch, so the sides are not ruler-straight. 6 × (1 + bends) points in all.
 */
export function cellPoints(cx: number, cy: number, r: number, seed: string, wobble = 0.55, bends = 2): Pt[] {
  const rand = rng(hash(seed));
  const off = () => (rand() - 0.5) * 2 * wobble;
  const corners = Array.from({ length: 6 }, (_, i): Pt => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return [cx + r * Math.cos(a) + off(), cy + r * Math.sin(a) + off()];
  });
  const pts: Pt[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 6];
    pts.push(a);
    for (let k = 1; k <= bends; k++) {
      const t = k / (bends + 1);
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      const l = Math.hypot(x - cx, y - cy) || 1;
      const bow = off() * 0.8;
      pts.push([x + ((x - cx) / l) * bow, y + ((y - cy) / l) * bow]);
    }
  });
  return pts;
}
/** The same outline, each point nudged in or out by up to `amp` (for a second pen line). */
export function nudge(pts: Pt[], cx: number, cy: number, seed: string, amp: number): Pt[] {
  const rand = rng(hash(seed));
  return pts.map(([x, y]) => {
    const l = Math.hypot(x - cx, y - cy) || 1;
    const k = (rand() - 0.5) * 2 * amp;
    return [x + ((x - cx) / l) * k, y + ((y - cy) / l) * k];
  });
}
/** A closed path of short straight pen strokes through a cell's points. */
export const linePath = (pts: Pt[]) => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
/** A smooth open path through the points. */
export const openPath = (pts: Pt[]) => crPath(pts, false);

// ---------- the in-app mascot's faces and marks ----------
//
// The app shows the same bee (src/components/Hachi.tsx) with different faces. These parts are drawn
// over BEE.head[0] in the same brush style; their seeds are new names, so nothing above changes.

const EYE_AT: Pt[] = [
  [13.5, 1],
  [27, 0.5],
];
const eyeDots = (dx: number, dy: number, rx: number, ry: number, shine: number) =>
  EYE_AT.flatMap(([x, y]) => [P(ellipse(x + dx, y + dy, rx, ry), INK), P(ellipse(x + dx + rx * 0.32, y + dy - ry * 0.36, shine, shine), '#FFFFFF')]);
const arcs = (name: string, up: boolean, w: number) =>
  EYE_AT.map(([x, y], i) => line(name + i, 0, up ? [[x - 3.2, y + 1.5], [x, y - 2.5], [x + 3.2, y + 1.5]] : [[x - 3.1, y - 0.4], [x, y + 2.1], [x + 3.1, y - 0.4]], 10, w, INK, 0.15));
/** A small closed drop around (x, y), pointing up: fill, then a thin ink edge. */
function smallDrop(name: string, x: number, y: number, s: number, fill: string): Shape[] {
  const c: Pt[] = [[x, y - 2.8 * s], [x + 1.7 * s, y + 0.2 * s], [x + 1.5 * s, y + 1.9 * s], [x, y + 2.7 * s], [x - 1.5 * s, y + 1.9 * s], [x - 1.7 * s, y + 0.2 * s]];
  return [P(crPath(c, true), fill), rib(jitterLine(crSample(c.concat([c[0], c[1]]), 16), S(name + 'j', 0), 0.08), 1.3, S(name + 'w', 0))];
}
/** A heart around (x, y), s units wide-ish: honey-pink fill, ink edge. */
function heart(name: string, x: number, y: number, s: number): Shape[] {
  const c: Pt[] = [[x, y - 1.2 * s], [x + 1.2 * s, y - 2.1 * s], [x + 2.2 * s, y - 1.2 * s], [x + 1.9 * s, y + 0.4 * s], [x, y + 2 * s], [x - 1.9 * s, y + 0.4 * s], [x - 2.2 * s, y - 1.2 * s], [x - 1.2 * s, y - 2.1 * s]];
  return [P(crPath(c, true), '#FF7A8A'), rib(jitterLine(crSample(c.concat([c[0], c[1]]), 24), S(name + 'j', 0), 0.1), 1.6, S(name + 'w', 0))];
}
/** A four-point sparkle around (x, y) with radius r: honey fill, ink edge. */
function sparkle(name: string, x: number, y: number, r: number): Shape[] {
  const c: Pt[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4 - Math.PI / 2;
    const d = i % 2 ? r * 0.36 : r;
    c.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
  }
  return [P(linePath(c), '#FFC42E'), rib(jitterLine(c.concat([c[0], c[1]]), S(name + 'j', 0), 0.1), 1.4, S(name + 'w', 0))];
}

/**
 * Face parts and small marks for the mascot's moods, in bee units. Eyes replace BEE.eyes; a mouth
 * replaces the smile at the end of BEE.head[0] (use HEAD_NO_SMILE under it). Marks are props drawn
 * around the head; `ink` marks are plain strokes that the component colours for the theme.
 */
export const FACE = {
  eyesHappy: arcs('eh', true, 2.5),
  eyesClosed: arcs('ec', false, 2.3),
  eyesUp: eyeDots(0.9, -1.4, 2.7, 3.6, 1),
  eyesWide: eyeDots(0, -0.4, 3.5, 4.6, 1.35),
  eyesStar: EYE_AT.flatMap(([x, y], i) => sparkle('es' + i, x, y, 4.6)),
  browsWorried: [line('bw0', 0, [[10.3, -4.4], [13.6, -5.4], [16.9, -7.2]], 8, 1.9, INK, 0.1), line('bw1', 0, [[23.6, -7.4], [27, -5.8], [30.3, -4.8]], 8, 1.9, INK, 0.1)],
  browsSet: [line('bs0', 0, [[10.3, -7.2], [13.6, -6.1], [16.9, -4.3]], 8, 2.2, INK, 0.1), line('bs1', 0, [[23.6, -4.6], [27, -6.4], [30.3, -7.4]], 8, 2.2, INK, 0.1)],
  browUp: [line('bu', 0, [[23.4, -6.4], [27, -8.6], [30.6, -7.4]], 8, 1.9, INK, 0.1)],
  mouthOpen: [P(crPath([[15.6, 7.1], [20.4, 7.7], [25.2, 6.9], [24.1, 10.8], [20.4, 13.4], [16.7, 10.9]], true), INK), P(ellipse(20.5, 11.5, 2.1, 1.05), '#FF7A6B')],
  mouthO: [P(ellipse(20.4, 10, 2.1, 2.6), INK)],
  mouthSmallO: [P(ellipse(20.6, 9.6, 1.4, 1.7), INK)],
  mouthFrown: [line('mf', 0, [[16.8, 11.4], [20.4, 8.8], [24.2, 11]], 10, 2.1, INK, 0.15)],
  mouthWobble: [line('mw', 0, [[16.4, 10], [18.4, 8.8], [20.4, 10], [22.4, 8.8], [24.4, 10]], 14, 1.9, INK, 0.1)],
  mouthSide: [line('ms', 0, [[17.6, 9.6], [20.8, 9.8], [23.9, 7.8]], 8, 2, INK, 0.15)],
  mouthSet: [line('md', 0, [[16.4, 8.4], [20.4, 10.1], [24.4, 8.2]], 10, 2.2, INK, 0.15)],
  mouthGrin: [P(crPath([[16, 7.3], [20.4, 7.9], [24.8, 7.1], [23.2, 10.2], [20.4, 11.4], [17.5, 10.3]], true), INK)],
  tears: [...smallDrop('t0', 10.6, 7.8, 1.1, '#7CC6F0'), ...smallDrop('t1', 30.4, 7.2, 1, '#7CC6F0')],
  sweat: smallDrop('sw', 43.5, 0.5, 1.4, '#9AD6F5'),
  blush: [P(crPath(blobPts(S('bl1', 0), 8.4, 7.4, 4.6, 2.8, 10, 0.06), true), '#FF8A7A'), P(crPath(blobPts(S('bl2', 0), 33, 6.6, 4.1, 2.7, 10, 0.06), true), '#FF8A7A')],
  hearts: [...heart('h0', 44, -24, 2.6), ...heart('h1', 51, -36, 1.8)],
  sparkles: [...sparkle('s0', -42, -34, 5.5), ...sparkle('s1', 47, -22, 4), ...sparkle('s2', -48, -14, 3)],
  sparkle: sparkle('s3', 47, -24, 4.4),
};
/** The head without its smile (headSet draws the smile last), for faces with another mouth. */
export const HEAD_NO_SMILE = BEE.head[0].slice(0, -1);

// ---------- the pen, for other art in the same line ----------

/**
 * The same brush for other hand-drawn art that has to match the bee (the alkansya jar in
 * src/components/Alkansya.tsx): smooth fills, jittered centre lines and tapered ink ribbons. Callers
 * use their own seed names, so nothing drawn above changes.
 */
export const PEN = {
  /** a filled shape */
  fill: P,
  /** a smooth path through the points */
  path: crPath,
  /** points along a smooth curve through the control points */
  sample: crSample,
  /** a slightly lumpy ellipse as points */
  blob: (name: string, cx: number, cy: number, rx: number, ry: number, n: number, jit: number, rot = 0) => blobPts(S(name, 0), cx, cy, rx, ry, n, jit, rot),
  /** a pen going once round an ellipse (and a little more), as points */
  loop: (name: string, cx: number, cy: number, rx: number, ry: number, a0: number, sweep: number, n: number, jit: number, drift: number) => loopPts(S(name, 0), cx, cy, rx, ry, a0, sweep, n, jit, drift),
  /** a variable-width ink line along the points */
  ribbon: (name: string, pts: Pt[], w: number, color = INK) => rib(jitterLine(pts, S(name + 'j', 0), 0.3), w, S(name + 'w', 0), color),
  /** a variable-width line through control points */
  line: (name: string, ctrl: Pt[], n: number, w: number, color = INK, jit = 0.35) => line(name, 0, ctrl, n, w, color, jit),
  ellipse,
};
