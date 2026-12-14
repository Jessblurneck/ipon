import { useEffect, useId, useState } from 'react';
import { t } from '../lib/i18n';
import { cx } from './ui';
import '../styles/splash.css';

// Total launch time is exactly HOLD + EXIT = 3500 ms, unhurried so the bees can be enjoyed.
// The animation itself is pure CSS on one 3.9 s timeline (see src/styles/splash.css).
const HOLD = 3050;
const EXIT = 450;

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

const hexPts = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  });
const hexPoly = (cx: number, cy: number, r: number) => hexPts(cx, cy, r).join(' ');
// walls are paths (not polygons) so pathLength, which drives the draw-on, works in every browser
const hexPath = (cx: number, cy: number, r: number) => `M${hexPts(cx, cy, r).join(' L')} Z`;

// Five bees, each on its own route: in (from → hover over a cell, control points c1, c2) and
// out (hover → to, control points o1, o2). Each bee keeps one facing and a small fixed tilt for its
// whole flight. Its timing (when it starts, hovers, drops its honey and leaves) lives in the CSS.
type Pt = [number, number];
type Route = { flip: boolean; tilt: number; from: Pt; c1: Pt; c2: Pt; hover: Pt; o1: Pt; o2: Pt; to: Pt };
const BEES: Route[] = [
  // swoops up from the lower left, drops into the top-left cell, carries on up and to the right
  { flip: false, tilt: -6, from: [-110, 190], c1: [-30, 40], c2: [40, 30], hover: [92, 72], o1: [150, 70], o2: [230, 20], to: [340, -50] },
  // glides in from the right, drops into the top-right cell, leaves high over to the left
  { flip: true, tilt: 4, from: [380, 30], c1: [300, 110], c2: [230, 40], hover: [172, 66], o1: [120, 50], o2: [40, -10], to: [-100, -70] },
  // dives from the top left, hovers off the left edge, loops away up and right
  { flip: false, tilt: 8, from: [-40, -120], c1: [-20, 0], c2: [20, 110], hover: [56, 116], o1: [70, 40], o2: [150, -20], to: [260, -130] },
  // climbs from the lower right, hovers off the right edge, crosses back over to the left
  { flip: true, tilt: -5, from: [380, 280], c1: [300, 250], c2: [250, 150], hover: [206, 114], o1: [180, 50], o2: [100, 10], to: [-90, -40] },
  // drops in from straight above, tops up the middle, drifts off to the upper left
  { flip: true, tilt: 6, from: [200, -130], c1: [190, -40], c2: [150, 20], hover: [130, 58], o1: [100, 30], o2: [50, -20], to: [-60, -110] },
];
const routePath = (b: Route) => `M${b.from} C${b.c1} ${b.c2} ${b.hover} C${b.o1} ${b.o2} ${b.to}`;

// little air bubbles suspended in the honey (they rise with it)
const BUBBLES: [number, number, number][] = [
  [100, 152, 1.7],
  [156, 176, 1.3],
  [122, 204, 1.9],
  [176, 158, 1.1],
];

const WAVE = `M-40 ${COMB_TOP} q 15 -6 30 0` + ' t 30 0'.repeat(13);

/**
 * A small flying Hachi, facing right: warm ink outline, honey body with an amber underside and a
 * light top, two stripes, outlined wings with veins, green cap. Carries a honey drop until `carry`
 * (a CSS class on the shared timeline) lets it go. `clip` is the id of the body clip path.
 */
function FlyingBee({ clip, carry }: { clip: string; carry: string }) {
  return (
    <svg viewBox="-24 -24 48 48" width="54" height="54" aria-hidden="true" style={{ overflow: 'visible', display: 'block' }}>
      <g className="sp-wing">
        <ellipse cx="-5" cy="-11" rx="5.6" ry="9" transform="rotate(-28 -5 -11)" fill="#EAF2FF" stroke="#2B1A0E" strokeWidth="1.3" />
        <path d="M-4.4 -3.4 Q-7.6 -10 -7.8 -18" fill="none" stroke="#8FA6CC" strokeWidth=".9" strokeLinecap="round" />
        <ellipse cx="1.5" cy="-12" rx="5" ry="8" transform="rotate(14 1.5 -12)" fill="#FFFFFF" stroke="#2B1A0E" strokeWidth="1.3" />
        <path d="M0.4 -4.6 Q2.4 -11 3.6 -18.6" fill="none" stroke="#8FA6CC" strokeWidth=".9" strokeLinecap="round" />
      </g>
      <path d="M-7 12 l-1.2 2.6 M-2 12.6 l-.4 2.8" stroke="#2B1A0E" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      <path d="M-14.4 3.4 L-19.2 5.4 L-14.4 7.4 Z" fill="#2B1A0E" stroke="#2B1A0E" strokeWidth="1" strokeLinejoin="round" />
      <ellipse cx="-4" cy="4" rx="11" ry="8.8" fill="#FFC42E" />
      <g clipPath={`url(#${clip})`}>
        <ellipse cx="-3" cy="10.5" rx="12" ry="6" fill="#E8900E" />
        <ellipse cx="-6" cy="-0.6" rx="4.6" ry="2" fill="#FFE08A" />
        <rect x="-11.6" y="-6" width="3.4" height="20" fill="#2B1A0E" />
        <rect x="-4.8" y="-6" width="3.4" height="20" fill="#2B1A0E" />
      </g>
      <ellipse cx="-4" cy="4" rx="11" ry="8.8" fill="none" stroke="#2B1A0E" strokeWidth="1.6" />
      <circle cx="7" cy="-1" r="9" fill="#FFD45A" stroke="#2B1A0E" strokeWidth="1.6" />
      <path d="M0.4 4.4 Q7 9.6 13.6 4.4" fill="none" stroke="#F0A92A" strokeWidth="2" strokeLinecap="round" />
      <path d="M4.2 -9.6 C3.4 -13 1.8 -15.4 -0.4 -16.6 M9.8 -9.8 C10.8 -13.4 12.6 -15.4 14.8 -16" fill="none" stroke="#2B1A0E" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="-0.8" cy="-16.8" r="1.7" fill="#2B1A0E" />
      <circle cx="15.2" cy="-16" r="1.7" fill="#2B1A0E" />
      <path d="M-1.6 -2.6 A8.8 8.8 0 0 1 15.6 -3 Z" fill="#2F7D32" stroke="#2B1A0E" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M2 -6.4 Q4.6 -9.6 8.6 -9.8" fill="none" stroke="#5DAE60" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M12.6 -4 H19.2 a1.5 1.5 0 0 1 0 3 H12.6 Z" fill="#256B28" stroke="#2B1A0E" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="10.2" cy="0.8" r="2" fill="#2B1A0E" />
      <circle cx="10.9" cy="0.1" r=".7" fill="#FFFFFF" />
      <ellipse cx="12.2" cy="4.4" rx="1.9" ry="1.1" fill="#FF8A65" opacity=".8" />
      <path d="M7.4 4.4 q1.6 1.5 3.1 .2" fill="none" stroke="#2B1A0E" strokeWidth="1.1" strokeLinecap="round" />
      <path className={cx('sp-a', carry)} d="M2 11.6 C3.8 14 4.6 15.4 4.6 16.6 A2.6 2.6 0 0 1 -0.6 16.6 C-0.6 15.4 0.2 14 2 11.6 Z" fill="#F29A0E" stroke="#2B1A0E" strokeWidth="1" />
    </svg>
  );
}

/**
 * Launch screen (3.5 s): the comb walls draw outward from the middle cell, then five bees fly in
 * one after another on their own routes, leaving fading dotted trails, and drop honey into the
 * hive. Each drop lands with a ripple and the honey rises a step with a small wobble: the honey
 * level is the loading progress. When the comb is full a shine sweeps across it, and the IPON
 * letters rise one by one below. With reduced motion it shows the finished frame, without bees.
 */
export function Splash({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = (name: string) => `sp${uid}${name}`;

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
          <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
            <defs>
              <clipPath id={id('body')}>
                <ellipse cx="-4" cy="4" rx="11" ry="8.8" />
              </clipPath>
            </defs>
          </svg>

          {/* dotted flight trails, revealed behind each bee by a mask that draws on with it */}
          <svg className="sp-trails" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
            <defs>
              {BEES.map((b, i) => (
                <mask key={i} id={id(`m${i}`)} maskUnits="userSpaceOnUse" x="-300" y="-300" width="900" height="900">
                  <path className={`sp-a sp-t${i}`} d={routePath(b)} pathLength={100} strokeDasharray="100 100" fill="none" stroke="#ffffff" strokeWidth="10" />
                </mask>
              ))}
            </defs>
            <g fill="none" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0.1 5.5">
              {BEES.map((b, i) => (
                <path key={i} className={`sp-trail sp-a sp-o${i}`} mask={`url(#${id(`m${i}`)})`} stroke="#2B1A0E" strokeOpacity=".32" d={routePath(b)} />
              ))}
            </g>
          </svg>

          {/* the comb */}
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0 }}>
            <defs>
              <linearGradient id={id('honey')} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#FFD45A" />
                <stop offset="1" stopColor="#EE9410" />
              </linearGradient>
              <clipPath id={id('comb')}>
                {CELLS.map(([x, y], i) => (
                  <polygon key={i} points={hexPoly(x, y, WALL)} />
                ))}
              </clipPath>
            </defs>
            {/* empty wax cells with an inner depth line */}
            <g fill="#FFF4D1">
              {CELLS.map(([x, y], i) => (
                <polygon key={i} className={`sp-a sp-f${i}`} points={hexPoly(x, y, WALL)} />
              ))}
            </g>
            <g fill="none" stroke="#E3C27A" strokeWidth="1.2" strokeLinejoin="round">
              {CELLS.map(([x, y], i) => (
                <polygon key={i} className={`sp-a sp-f${i}`} points={hexPoly(x, y, DEPTH)} />
              ))}
            </g>
            {/* honey, clipped to the cells, rises step by step; a shine sweeps it once it is full */}
            <g clipPath={`url(#${id('comb')})`}>
              <g className="sp-a sp-honey">
                <g className="sp-wave">
                  <path d={`${WAVE} V 260 H -40 Z`} fill={`url(#${id('honey')})`} />
                  <path d={WAVE} fill="none" stroke="#FFE7A0" strokeWidth="2.4" />
                </g>
                {BUBBLES.map(([x, y, r], i) => (
                  <circle key={i} cx={x} cy={y} r={r} fill="#FFE7A0" opacity=".85" />
                ))}
              </g>
              <g transform="skewX(-20)">
                <rect className="sp-a sp-shine" x="-40" y="90" width="26" height="150" fill="#FFFFFF" opacity=".45" />
              </g>
            </g>
            {/* comb walls: an ink outline with a wax line inside, drawn on from the middle cell out.
                Round caps close the corner where each dashed outline starts and ends; the gap is a
                touch longer than the dash so no dot shows there before the wall draws on. */}
            <g fill="none" stroke="#2B1A0E" strokeWidth="6.2" strokeLinejoin="round" strokeLinecap="round">
              {CELLS.map(([x, y], i) => (
                <path key={i} className={`sp-a sp-w${i}`} d={hexPath(x, y, WALL)} pathLength={100} strokeDasharray="100 101" />
              ))}
            </g>
            <g fill="none" stroke="#F7DFA0" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">
              {CELLS.map(([x, y], i) => (
                <path key={i} className={`sp-a sp-w${i}`} d={hexPath(x, y, WALL)} pathLength={100} strokeDasharray="100 101" />
              ))}
            </g>
          </svg>

          {BEES.map((_, i) => (
            <div key={`r${i}`} className={`sp-ring sp-a sp-r${i}`} aria-hidden="true" />
          ))}
          {BEES.map((_, i) => (
            <div key={`d${i}`} className={`sp-drop sp-a sp-d${i}`} aria-hidden="true" />
          ))}
          {BEES.map((b, i) => (
            <div key={`b${i}`} className={`sp-bee sp-a sp-b${i}`} style={{ offsetPath: `path('${routePath(b)}')` }} aria-hidden="true">
              <div className={`sp-a sp-v${i}`}>
                <div style={{ transform: b.flip ? 'scaleX(-1)' : undefined, rotate: `${b.tilt}deg` }}>
                  <div className="sp-hov">
                    <FlyingBee clip={id('body')} carry={`sp-c${i}`} />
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
