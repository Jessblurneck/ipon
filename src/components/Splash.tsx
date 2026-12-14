import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { t } from '../lib/i18n';
import { cx } from './ui';
import { BEE, CARRY, WING_BACK, WING_FRONT, cellPoints, linePath, nudge, openPath, type Pt, type Shape } from './splashArt';
import '../styles/splash.css';

// Total launch time is exactly HOLD + EXIT = 3500 ms, unhurried so the bees can be enjoyed.
// The animation itself is pure CSS on one 3.9 s timeline (see src/styles/splash.css).
const HOLD = 3050;
const EXIT = 450;
const TIMELINE = 3900; // ms, the shared `.sp-a` timeline

/** True while the launch screen is up, so work hidden under it (like count-ups) can skip itself. */
export const isSplashShowing = () => typeof document !== 'undefined' && document.querySelector('.splash') !== null;

// Stage geometry (px). A 7-cell honeycomb sits in the lower part of a 260×240 stage.
const W = 260;
const H = 240;
const R = 24; // cell radius (pointy-top hexagons)
const DX = Math.sqrt(3) * R; // horizontal spacing
const CELLS: [number, number][] = [
  [130 - DX / 2, 124],
  [130 + DX / 2, 124],
  [130 - DX, 160],
  [130, 160],
  [130 + DX, 160],
  [130 - DX / 2, 196],
  [130 + DX / 2, 196],
];
const COMB_TOP = 100; // honey surface when the comb is full (the honey group starts 126 px lower)
const WALL = R - 1.6; // wall line radius; the empty cells and the honey clip use the same shape
const DEPTH = 13; // the inner line that gives each cell depth

// The comb is drawn by hand: every cell is a slightly crooked hexagon whose sides bend a little.
// The ink wall and the wax line inside it are two separate pen lines that wander apart a little,
// so the ink shows thicker in some places and thinner in others. A static drawing: nothing here
// moves. The walls are short straight strokes rather than curves because they are redrawn every
// frame while they draw on, and straight strokes are much cheaper to redraw.
const CELL_PTS = CELLS.map(([x, y], i) => cellPoints(x, y, WALL, `cell${i}`, 0.6, 1));
const CELL_D = CELL_PTS.map(linePath);
const WAX_D = CELL_PTS.map((p, i) => linePath(nudge(p, CELLS[i][0], CELLS[i][1], `wax${i}`, 0.75)));
// the depth line: three sides of a smaller cell, from the lower-left corner over the top
const DEPTH_D = CELLS.map(([x, y], i) => {
  const p = cellPoints(x, y, DEPTH, `depth${i}`, 0.5);
  return openPath([...p.slice(12), ...p.slice(0, 4)]);
});
// the seven cells as one CSS clip path for the honey layer (the same shape as the ink walls)
const COMB_CLIP = `path('${CELL_D.join(' ')}')`;

/*
 * Four bees, each from a different side of the screen, each with its own cell. A route runs
 * through the bee's centre: in (from → hover point over its cell, control points c1, c2) and out
 * (hover → to, control points o1, o2). `face` is the way the bee looks on the way in (1 = right);
 * a bee that `turn`s swings round at its cell after dropping its honey and leaves facing the other
 * way. `tilt` is a small fixed lean (degrees, + = nose down), `scale` its size. Times are in ms of
 * the shared timeline: sets off, reaches its hover point, lets go of its drop, leaves, is gone.
 */
type Route = { from: Pt; c1: Pt; c2: Pt; hover: Pt; o1: Pt; o2: Pt; to: Pt };
type Bee = Route & {
  face: 1 | -1;
  turn: boolean;
  tilt: number;
  scale: number;
  cell: number;
  at: { start: number; hover: number; release: number; leave: number; gone: number };
  /** seconds into its own loops (boil, wing flutter, bob) so the four bees do not move in step */
  phase: { boil: number; flap: number; bob: number };
};
const BEES: Bee[] = [
  // dives in from the top left, drops into the top-left cell, carries on up and away to the right
  {
    from: [-120, -150], c1: [-50, -120], c2: [30, 60], hover: [100, 70], o1: [160, 80], o2: [250, -20], to: [380, -150],
    face: 1, turn: false, tilt: 4, scale: 1, cell: 0,
    at: { start: 60, hover: 800, release: 900, leave: 1130, gone: 1800 },
    phase: { boil: 0, flap: 0, bob: 0 },
  },
  // flies in level from the right edge, fills the right-hand cell, turns and drops away lower right
  {
    from: [370, 175], c1: [310, 190], c2: [240, 96], hover: [192, 104], o1: [230, 112], o2: [290, 200], to: [390, 330],
    face: -1, turn: true, tilt: -4, scale: 0.94, cell: 4,
    at: { start: 300, hover: 1150, release: 1290, leave: 1560, gone: 2250 },
    phase: { boil: 0.15, flap: 0.05, bob: 0.9 },
  },
  // climbs from the lower left, fills the left-hand cell, turns and heads back out to the upper left
  {
    from: [-115, 420], c1: [-40, 400], c2: [10, 150], hover: [66, 108], o1: [40, 100], o2: [-20, 50], to: [-140, -10],
    face: 1, turn: true, tilt: 5, scale: 1.04, cell: 2,
    at: { start: 620, hover: 1600, release: 1770, leave: 2050, gone: 2750 },
    phase: { boil: 0.3, flap: 0.09, bob: 1.7 },
  },
  // swoops down from the top right, fills the top-right cell, carries on up and away to the left
  {
    from: [350, -240], c1: [300, -160], c2: [220, 40], hover: [158, 62], o1: [110, 50], o2: [40, -20], to: [-130, -150],
    face: -1, turn: false, tilt: 4, scale: 0.97, cell: 1,
    at: { start: 1050, hover: 2100, release: 2250, leave: 2440, gone: 3000 },
    phase: { boil: 0.07, flap: 0.03, bob: 0.4 },
  },
];
const FALL = 350; // ms from letting go of the drop to it landing in the cell
const HONEY_STEP = 300; // ms the honey takes to rise one step after a drop lands
const HONEY_LEVELS = [126, 94, 62, 30, 0]; // the honey group's offset: empty, after each drop, full

/*
 * Smoothness on iPhone: everything that moves is a plain HTML layer animated with `transform` or
 * `opacity` only, so Safari hands it to the compositor, which keeps it going at the display's rate
 * without repainting and without waiting on JavaScript. CSS motion paths (`offset-path`), SVG masks
 * and animations inside an SVG are repainted by the page itself every frame, so the bee routes are
 * turned into plain `translate` keyframes below and the trails into small groups of dots that fade in.
 */
type Seg = [Pt, Pt, Pt, Pt];
const bezierAt = ([a, b, c, d]: Seg, u: number): Pt => {
  const v = 1 - u;
  const k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
  return [k[0] * a[0] + k[1] * b[0] + k[2] * c[0] + k[3] * d[0], k[0] * a[1] + k[1] * b[1] + k[2] * c[1] + k[3] * d[1]];
};
/** A CSS `cubic-bezier()` timing function. */
const cubicBezier = (x1: number, y1: number, x2: number, y2: number) => (x: number) => {
  const at = (p1: number, p2: number, u: number) => 3 * (1 - u) * (1 - u) * u * p1 + 3 * (1 - u) * u * u * p2 + u * u * u;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const u = (lo + hi) / 2;
    if (at(x1, x2, u) < x) lo = u;
    else hi = u;
  }
  return at(y1, y2, (lo + hi) / 2);
};
const EASE_IN = cubicBezier(0.22, 0.7, 0.3, 1); // towards the hover point
const EASE_OUT = cubicBezier(0.55, 0, 0.85, 0.45); // away from it
const EASE_IN_OUT = cubicBezier(0.42, 0, 0.58, 1); // CSS `ease-in-out`
const STEPS = 400; // samples per curve for the arc-length table

/** A route measured along its length: points, the distance to each, and the hover point's distance. */
function measure(b: Route) {
  const pts: Pt[] = [];
  const len: number[] = [];
  let total = 0;
  ([[b.from, b.c1, b.c2, b.hover], [b.hover, b.o1, b.o2, b.to]] as Seg[]).forEach((seg, si) => {
    for (let i = si ? 1 : 0; i <= STEPS; i++) {
      const p = bezierAt(seg, i / STEPS);
      if (pts.length) total += Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]);
      pts.push(p);
      len.push(total);
    }
  });
  return { pts, len, total, hover: len[STEPS] };
}
type Measured = ReturnType<typeof measure>;
type Flight = [number, number, number, number];
const pointAt = (m: Measured, s: number): Pt => {
  let lo = 0;
  let hi = m.len.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (m.len[mid] < s) lo = mid;
    else hi = mid;
  }
  const f = m.len[hi] === m.len[lo] ? 0 : (s - m.len[lo]) / (m.len[hi] - m.len[lo]);
  return [m.pts[lo][0] + (m.pts[hi][0] - m.pts[lo][0]) * f, m.pts[lo][1] + (m.pts[hi][1] - m.pts[lo][1]) * f];
};
/** How far along its route (0..1) a bee is at `p` % of the timeline. */
const progressAt = (m: Measured, [a, b, c, d]: Flight, p: number) => {
  const h = m.hover / m.total;
  if (p <= a) return 0;
  if (p < b) return h * EASE_IN((p - a) / (b - a));
  if (p <= c) return h;
  if (p < d) return h + (1 - h) * EASE_OUT((p - c) / (d - c));
  return 1;
};
/** The first moment (% of the timeline) a bee has flown `s` along its route. */
const timeAt = (m: Measured, f: Flight, s: number) => {
  const target = s / m.total;
  let lo = 0;
  let hi = 100;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (progressAt(m, f, mid) < target) lo = mid;
    else hi = mid;
  }
  return hi;
};

const SAMPLES = 48; // keyframes per flight leg; linear in between, a few ms apart
const DOT_GAP = 5.6; // the trail's dot spacing
const DOTS_PER_GROUP = 6; // dots that fade in together as the bee passes them
const BEE_HALF = 27; // half of the 54 px bee box: the route runs through the bee's centre
const UNIT = 54 / 108; // px per bee art unit
const BOB_ORIGIN: Pt = [27, 29.7]; // the bob-and-wiggle pivot (50% 55% of the bee box)

/** % of the shared timeline, as a keyframe selector. */
const pc = (ms: number) => `${+((Math.max(0, Math.min(TIMELINE, ms)) / TIMELINE) * 100).toFixed(2)}%`;
const px = (v: number) => `${+v.toFixed(2)}px`;
const rotateAbout = ([x, y]: Pt, [ox, oy]: Pt, deg: number): Pt => {
  const a = (deg * Math.PI) / 180;
  const dx = x - ox;
  const dy = y - oy;
  return [ox + dx * Math.cos(a) - dy * Math.sin(a), oy + dx * Math.sin(a) + dy * Math.cos(a)];
};
/** The bob-and-wiggle loop (`spBob`, 2.6 s, ease-in-out) at `sec` seconds into its own time. */
const bobAt = (sec: number) => {
  const c = (((sec % 2.6) + 2.6) % 2.6) / 2.6;
  const u = c < 0.5 ? EASE_IN_OUT(c / 0.5) : 1 - EASE_IN_OUT((c - 0.5) / 0.5);
  return { rot: -4 + 8 * u, y: 1.62 - 3.24 * u };
};
/** Where (stage px) a bee's carried drop is at the moment it lets go, through all its layers. */
function carryAt(b: Bee): Pt {
  const bob = bobAt(b.at.release / 1000 + b.phase.bob);
  let p: Pt = [BEE_HALF + CARRY[0] * UNIT, BEE_HALF + CARRY[1] * UNIT + bob.y];
  p = rotateAbout(p, BOB_ORIGIN, bob.rot);
  p = rotateAbout(p, [BEE_HALF, BEE_HALF], b.tilt);
  p = [BEE_HALF + b.face * (p[0] - BEE_HALF), p[1]];
  p = [BEE_HALF + b.scale * (p[0] - BEE_HALF), BEE_HALF + b.scale * (p[1] - BEE_HALF)];
  return [b.hover[0] - BEE_HALF + p[0], b.hover[1] - BEE_HALF + p[1]];
}

/** Per bee: its flight, visibility, turn, drop and ripple as keyframes (CSS text), and its trail as groups of dots. */
const FLIGHTS = BEES.map((b, i) => {
  const m = measure(b);
  const { start, hover, release, leave, gone } = b.at;
  const f = [start, hover, leave, gone].map((ms) => (ms / TIMELINE) * 100) as Flight;
  const s = b.scale;
  // visibility, in the same keyframes as the flight (one animation less per bee): it fades in as
  // it sets off, then shrinks a little and fades as it flies away
  const shown = ((start + 130) / TIMELINE) * 100;
  const fading = ((leave + (gone - leave) * 0.55) / TIMELINE) * 100;
  const fade = (p: number) => Math.min(1, Math.max(0, (f[3] - p) / (f[3] - fading)));
  const opacityAt = (p: number) => (p <= f[0] ? 0 : p < shown ? (p - f[0]) / (shown - f[0]) : p <= fading ? 1 : fade(p));
  const scaleAt = (p: number) => (p <= fading ? s : s * (0.78 + 0.22 * fade(p)));
  const times = [0, f[0], shown];
  for (let k = 1; k < SAMPLES; k++) times.push(f[0] + ((f[1] - f[0]) * k) / SAMPLES);
  times.push(f[1], f[2], fading);
  for (let k = 1; k < SAMPLES; k++) times.push(f[2] + ((f[3] - f[2]) * k) / SAMPLES);
  times.push(f[3], 100);
  const frames = [...new Set(times.map((p) => +p.toFixed(3)))]
    .sort((a, c) => a - c)
    .map((p) => {
      const [x, y] = pointAt(m, progressAt(m, f, p) * m.total);
      return `${p}%{opacity:${+opacityAt(p).toFixed(3)};transform:translate(${(x - BEE_HALF).toFixed(2)}px,${(y - BEE_HALF).toFixed(2)}px) scale(${+scaleAt(p).toFixed(3)})}`;
    });

  const land = release + FALL;
  const from = carryAt(b);
  const [cx0, cy0] = CELLS[b.cell];
  const to: Pt = [cx0, cy0 - 4];
  // the drop falls like a stone: sideways at a steady pace, downwards faster and faster
  const fall = [0, 0.25, 0.5, 0.75, 1].map((u) => {
    const x = from[0] + (to[0] - from[0]) * u;
    const y = from[1] + (to[1] - from[1]) * u * u;
    const sc = u < 0.5 ? `${0.9 * s}` : u < 1 ? `${0.85 * s},${1.15 * s}` : `${0.8 * s},${1.3 * s}`;
    return `${pc(release + FALL * u)}{opacity:1;transform:translate(${px(x)},${px(y)}) scale(${sc})}`;
  });
  const css = [
    `.sp-b${i}{animation-name:spB${i}}.sp-o${i}{animation-name:spO${i}}.sp-c${i}{animation-name:spC${i}}.sp-d${i}{animation-name:spD${i}}.sp-r${i}{animation-name:spR${i}}`,
    `@keyframes spB${i}{${frames.join('')}}`,
    // its trail shows while it flies, then fades
    `@keyframes spO${i}{0%,${pc(start)}{opacity:0}${pc(start + 120)},${pc(gone)}{opacity:1}${pc(gone + 350)},100%{opacity:0}}`,
    // it lets go of the drop it carries...
    `@keyframes spC${i}{0%,${pc(release)}{opacity:1}${pc(release + 40)},100%{opacity:0}}`,
    // ...which falls into its cell and splats...
    `@keyframes spD${i}{0%,${pc(release - 1)}{opacity:0;transform:translate(${px(from[0])},${px(from[1])}) scale(${0.9 * s})}${fall.join('')}${pc(land + 45)},100%{opacity:0;transform:translate(${px(to[0])},${px(to[1] + 3)}) scale(${1.5 * s},${0.4 * s})}}`,
    // ...with a ripple
    `@keyframes spR${i}{0%,${pc(land - 20)}{opacity:0;transform:translate(${px(cx0)},${px(cy0)}) scale(.3)}${pc(land + 20)}{opacity:.9;transform:translate(${px(cx0)},${px(cy0)}) scale(.4)}${pc(land + 420)},100%{opacity:0;transform:translate(${px(cx0)},${px(cy0)}) scale(1.6)}}`,
  ];
  // a bee that turns round swings its facing over (through edge-on) just before it leaves
  if (b.turn) {
    css.push(
      `.sp-t${i}{animation-name:spT${i}}`,
      `@keyframes spT${i}{0%,${pc(leave - 200)}{transform:scaleX(${b.face});animation-timing-function:ease-in-out}${pc(leave - 50)},100%{transform:scaleX(${-b.face})}}`,
    );
  }

  // the dotted trail: one dot every DOT_GAP, grouped (never across the hover point) so each group
  // is a tiny layer that fades in while the bee flies over it, like the old mask that drew on
  const legs: number[][] = [[], []];
  for (let d = 0.05; d <= m.total; d += DOT_GAP) legs[d <= m.hover ? 0 : 1].push(d);
  const groups = legs.flatMap((leg) =>
    Array.from({ length: Math.ceil(leg.length / DOTS_PER_GROUP) }, (_, g) => {
      const ss = leg.slice(g * DOTS_PER_GROUP, (g + 1) * DOTS_PER_GROUP);
      const dots = ss.map((d) => pointAt(m, d));
      const xs = dots.map((d) => d[0]);
      const ys = dots.map((d) => d[1]);
      const box = [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) - Math.min(...xs) + 2, Math.max(...ys) - Math.min(...ys) + 2];
      const begin = (timeAt(m, f, ss[0]) / 100) * TIMELINE;
      const end = (timeAt(m, f, ss[ss.length - 1]) / 100) * TIMELINE;
      return { dots, box, delay: Math.round(begin), duration: Math.max(16, Math.round(end - begin)) };
    }),
  );
  return { css: css.join('\n'), groups, land };
});

// the honey level: one step up just after each drop lands, with a small overshoot (the wobble);
// the last step ends at 2.913 s, as the shine starts its sweep
const LANDINGS = FLIGHTS.map((fl) => fl.land).sort((a, b) => a - b);
const WOBBLE = 'animation-timing-function:cubic-bezier(0.3, 0.9, 0.4, 1.15)';
const HONEY_CSS = `@keyframes spHoney{${LANDINGS.map((l, k) => {
  const last = k === LANDINGS.length - 1;
  return (
    `${k ? '' : '0%,'}${pc(l + 13)}{transform:translateY(${HONEY_LEVELS[k]}px);${WOBBLE}}` +
    `${pc(l + 13 + HONEY_STEP)}${last ? ',100%' : ''}{transform:translateY(${HONEY_LEVELS[k + 1]}px)}`
  );
}).join('')}}`;
const SPLASH_CSS = FLIGHTS.map((f) => f.css).join('\n') + '\n' + HONEY_CSS;

// little air bubbles suspended in the honey (they rise with it)
const BUBBLES: [number, number, number][] = [
  [100, 152, 1.7],
  [156, 176, 1.3],
  [122, 204, 1.9],
  [176, 158, 1.1],
];

const WAVE = `M-40 ${COMB_TOP} q 15 -6 30 0` + ' t 30 0'.repeat(13);

// ---------- the bee ----------

const BEE_VB = '-54 -54 108 108';
const FRAMES = [0, 1, 2] as const;
const HALO = '#FFF3D6'; // the cream sticker edge around each bee on the dark theme
const HALO_W = 4.4; // its stroke, in bee units (it shows about 1 px past the ink)
const wingAt = (w: typeof WING_BACK) => `translate(${w.x} ${w.y}) rotate(${w.rot})`;
const paths = (shapes: Shape[]) => shapes.map((s, j) => <path key={j} d={s.d} fill={s.fill} />);
const outline = (shapes: Shape[]) => shapes.map((s, j) => <path key={j} d={s.d} />);
const haloProps = { fill: HALO, stroke: HALO, strokeWidth: HALO_W, strokeLinejoin: 'round' } as const;

/**
 * The bee artwork, defined once and reused by every bee with `<use>`: the two wings, three frames
 * of the body with its head, the eyes, the honey drop, and the cream sticker edges for the dark
 * theme (frame 0 only; the edge sits under the ink, so its boil does not show).
 */
function BeeDefs({ id }: { id: (name: string) => string }) {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <g id={id('wb')} transform={wingAt(WING_BACK)}>
          {paths(BEE.wingBack)}
        </g>
        <g id={id('wf')} transform={wingAt(WING_FRONT)}>
          {paths(BEE.wingFront)}
        </g>
        {FRAMES.map((k) => (
          <g key={k} id={id(`bee${k}`)}>
            {paths(BEE.body[k])}
            {paths(BEE.head[k])}
          </g>
        ))}
        <g id={id('eyes')}>{paths(BEE.eyes)}</g>
        <g id={id('drop')}>{paths(BEE.drop)}</g>
        <g id={id('hwb')} transform={wingAt(WING_BACK)} {...haloProps}>
          {outline(BEE.wingBack)}
        </g>
        <g id={id('hwf')} transform={wingAt(WING_FRONT)} {...haloProps}>
          {outline(BEE.wingFront)}
        </g>
        <g id={id('hbee')} {...haloProps}>
          {outline(BEE.body[0])}
          {outline(BEE.head[0])}
        </g>
        <g id={id('hdrop')} {...haloProps}>
          {outline(BEE.drop)}
        </g>
      </defs>
    </svg>
  );
}

/** One 54 px layer of bee art (the -54..54 box), showing shared definitions. */
function Art({ children }: { children: ReactNode }) {
  return (
    <svg className="sp-art" viewBox={BEE_VB} width="54" height="54">
      {children}
    </svg>
  );
}

/**
 * A small flying Hachi, facing right, as stacked layers so the compositor moves everything: the
 * sticker edge (dark theme only), the back wing, the front wing, the body with its head, the
 * blinking eyes and the carried drop. Each wing flutters on its own hinge. The body with its head
 * has three hand-drawn frames, swapped about 7 times a second (the boiling line); they are one
 * layer per frame, which is why both wings sit behind the body (the front wing's root tucks under
 * the body's outline instead of over it, too small to see at this size). `carry` is the CSS class
 * that lets the drop go; `blink` (s) is when the eyes' double blink comes round.
 */
function FlyingBee({ id, carry, blink }: { id: (name: string) => string; carry: string; blink: number }) {
  const use = (name: string, halo?: boolean) => <use className={halo ? 'sp-h' : undefined} href={`#${id(name)}`} />;
  return (
    <>
      <Art>{use('hbee', true)}</Art>
      <div className="sp-wb">
        <Art>
          {use('hwb', true)}
          {use('wb')}
        </Art>
      </div>
      <div className="sp-wf">
        <Art>
          {use('hwf', true)}
          {use('wf')}
        </Art>
      </div>
      {FRAMES.map((k) => (
        <div key={k} className={`sp-frame sp-k${k}`}>
          <Art>{use(`bee${k}`)}</Art>
        </div>
      ))}
      <div className="sp-eyes" style={{ animationDelay: `${blink.toFixed(2)}s` }}>
        <Art>{use('eyes')}</Art>
      </div>
      <div className={cx('sp-carry sp-a', carry)}>
        <Art>
          <use className="sp-h" href={`#${id('hdrop')}`} x={CARRY[0]} y={CARRY[1]} />
          <use href={`#${id('drop')}`} x={CARRY[0]} y={CARRY[1]} />
        </Art>
      </div>
    </>
  );
}

/**
 * Launch screen (3.5 s): the hand-drawn comb walls draw outward from the middle cell, then four
 * bees fly in from four sides on their own routes, leaving fading dotted trails, and drop honey
 * into the hive. Each drop lands with a ripple and the honey rises a step with a small wobble: the
 * honey level is the loading progress. When the comb is full a shine sweeps across it, and the
 * IPON letters rise one by one below. With reduced motion it shows the finished frame, without bees.
 */
export function Splash({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = (name: string) => `sp${uid}${name}`;
  // trail dots left or right of the screen are never seen; skipping them keeps every animation on
  // the compositor (browsers may run an animation that is entirely off screen on the main thread)
  const side = Math.max(0, (window.innerWidth - W) / 2) + 2;
  const onScreen = ([x, , w]: number[]) => x + w > -side && x < W + side;

  useEffect(() => {
    document.getElementById('boot')?.remove();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const hold = reduce ? 350 : HOLD;
    const t1 = setTimeout(() => setLeaving(true), hold);
    const t2 = setTimeout(onDone, hold + EXIT);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onDone]);

  return (
    <div className={cx('splash', leaving && 'splash-out')} role="status" aria-label={t('splash.loading')}>
      <div className="splash-center">
        <div className="sp-stage">
          <div className="sp-glow sp-a" aria-hidden="true" />
          <BeeDefs id={id} />

          {/* each bee's flight, visibility, turn, drop and ripple keyframes and the honey level,
              generated from the routes and times above */}
          <style>{SPLASH_CSS}</style>

          {/* dotted flight trails: small groups of dots fade in as the bee flies over them, then
              the whole trail fades */}
          <div className="sp-trails" aria-hidden="true">
            {FLIGHTS.map((f, i) => (
              <div key={i} className={`sp-trail sp-a sp-o${i}`}>
                {f.groups.filter((g) => onScreen(g.box)).map((g, k) => (
                  <svg
                    key={k}
                    className="sp-dots"
                    viewBox={g.box.map((v) => v.toFixed(2)).join(' ')}
                    width={g.box[2].toFixed(2)}
                    height={g.box[3].toFixed(2)}
                    style={{ left: `${g.box[0].toFixed(2)}px`, top: `${g.box[1].toFixed(2)}px`, animationDelay: `${g.delay}ms`, animationDuration: `${g.duration}ms` }}
                  >
                    {g.dots.map(([x, y], j) => (
                      <circle key={j} cx={x.toFixed(2)} cy={y.toFixed(2)} r="0.8" />
                    ))}
                  </svg>
                ))}
              </div>
            ))}
          </div>

          {/* the comb, in layers: empty wax cells (each fades in on its own), the honey clipped to
              the cells, then the walls */}
          {CELLS.map(([x, y], i) => (
            <svg key={i} className={`sp-cell sp-a sp-f${i}`} viewBox={`${x - 26} ${y - 26} 52 52`} width="52" height="52" style={{ left: `${x - 26}px`, top: `${y - 26}px` }} aria-hidden="true">
              <path d={CELL_D[i]} fill="#FFF4D1" />
              <path d={DEPTH_D[i]} fill="none" stroke="#E3C27A" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          ))}
          {/* honey, clipped to the cells, rises step by step; a shine sweeps it once it is full */}
          <div className="sp-comb" style={{ clipPath: COMB_CLIP }} aria-hidden="true">
            <div className="sp-a sp-honey">
              <div className="sp-wave">
                <svg viewBox="-40 92 420 170" width="420" height="170" style={{ left: '-40px', top: '92px' }}>
                  <path d={`${WAVE} V 260 H -40 Z`} fill="#FFC42E" />
                  <path d={WAVE} fill="none" stroke="#FFE08A" strokeWidth="2.4" />
                </svg>
              </div>
              <svg viewBox="96 148 84 60" width="84" height="60" style={{ left: '96px', top: '148px' }}>
                {BUBBLES.map(([x, y, r], i) => (
                  <circle key={i} cx={x} cy={y} r={r} fill="#FFE7A0" opacity=".85" />
                ))}
              </svg>
            </div>
            <div className="sp-skew">
              <div className="sp-a sp-shine" />
            </div>
          </div>
          {/* comb walls: an ink line with a wax line inside, drawn on from the middle cell out.
              Round caps close the corner where each dashed outline starts and ends; the gap is a
              touch longer than the dash so no dot shows there before the wall draws on. This is
              the one part the page repaints itself, and only for the first 0.94 s. */}
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0 }}>
            <g fill="none" stroke="#2B1A0E" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
              {CELL_D.map((d, i) => (
                <path key={i} className={`sp-a sp-wall sp-w${i}`} d={d} pathLength={100} strokeDasharray="100 101" />
              ))}
            </g>
            <g fill="none" stroke="#F7DFA0" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">
              {WAX_D.map((d, i) => (
                <path key={i} className={`sp-a sp-wall sp-w${i}`} d={d} pathLength={100} strokeDasharray="100 101" />
              ))}
            </g>
          </svg>

          {BEES.map((_, i) => (
            <div key={`r${i}`} className={`sp-ring sp-a sp-r${i}`} aria-hidden="true" />
          ))}
          {BEES.map((_, i) => (
            <div key={`d${i}`} className={`sp-drop sp-a sp-d${i}`} aria-hidden="true">
              <svg className="sp-art" viewBox="-9 -11 18 22" width="9" height="11">
                <use className="sp-h" href={`#${id('hdrop')}`} />
                <use href={`#${id('drop')}`} />
              </svg>
            </div>
          ))}
          {BEES.map((b, i) => (
            <div
              key={`b${i}`}
              className={`sp-bee sp-a sp-b${i}`}
              aria-hidden="true"
              style={{ '--boil': `${-b.phase.boil}s`, '--flap': `${-b.phase.flap}s`, '--bob': `${-b.phase.bob}s` } as CSSProperties}
            >
              <div className={b.turn ? `sp-a sp-t${i}` : undefined} style={b.turn || b.face === 1 ? undefined : { transform: 'scaleX(-1)' }}>
                <div style={{ transform: `rotate(${b.tilt}deg)` }}>
                  <div className="sp-hov">
                    {/* the double blink (88-97 % of its 4.2 s loop) comes round as the bee reaches its cell */}
                    <FlyingBee id={id} carry={`sp-c${i}`} blink={b.at.hover / 1000 - 3.75} />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        <h1 className="sp-word" aria-hidden="true">
          {'IPON'.split('').map((ch, i) => (
            <span key={i} className={`sp-ltr sp-a sp-l${i}`}>
              {ch}
            </span>
          ))}
        </h1>
      </div>
    </div>
  );
}
