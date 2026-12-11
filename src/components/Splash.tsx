import { useEffect, useRef, useState } from 'react';
import { t } from '../lib/i18n';
import { cx } from './ui';
import '../styles/splash.css';

// Total launch time is exactly HOLD + EXIT = 3500 ms, unhurried so the bees can be enjoyed.
const HOLD = 3050;
const EXIT = 450;

// Stage geometry (px). A 7-cell honeycomb sits in the lower part of a 260×240 stage.
const W = 260;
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
const COMB_TOP = 100;
const COMB_H = 120; // top of the top row to the bottom of the bottom row

const hex = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');

// Five bees, each on its own route. A route is two cubic Bézier curves: in (from → hover, with
// control points c1, c2) and out (hover → to, with control points o1, o2). Every bee keeps
// facing one way for its whole flight, so nobody flips in mid-air; it banks into the curve
// instead. Each one hovers beside a different cell and drops its honey into it.
type Pt = [number, number];
type Route = { start: number; flyIn: number; hold: number; flyOut: number; face: 1 | -1; size: number; from: Pt; c1: Pt; c2: Pt; hover: Pt; cell: number; o1: Pt; o2: Pt; to: Pt };
const BEES: Route[] = [
  // swoops up from the lower left, drops into the top-left cell, carries on up and to the right
  { start: 100, flyIn: 680, hold: 400, flyOut: 640, face: 1, size: 1, from: [-110, 190], c1: [-30, 40], c2: [40, 30], hover: [92, 72], cell: 0, o1: [150, 70], o2: [230, 20], to: [340, -50] },
  // glides in from the right, drops into the top-right cell, leaves high over to the left
  { start: 460, flyIn: 640, hold: 380, flyOut: 660, face: -1, size: 0.92, from: [380, 30], c1: [300, 110], c2: [230, 40], hover: [172, 66], cell: 1, o1: [120, 50], o2: [40, -10], to: [-100, -70] },
  // dives from the top left, hovers off the left edge, loops away up and right
  { start: 820, flyIn: 700, hold: 380, flyOut: 620, face: 1, size: 1.04, from: [-40, -120], c1: [-20, 0], c2: [20, 110], hover: [56, 116], cell: 2, o1: [70, 40], o2: [150, -20], to: [260, -130] },
  // climbs from the lower right, hovers off the right edge, crosses back over to the left
  { start: 1160, flyIn: 660, hold: 380, flyOut: 660, face: -1, size: 0.96, from: [380, 280], c1: [300, 250], c2: [250, 150], hover: [206, 114], cell: 4, o1: [180, 50], o2: [100, 10], to: [-90, -40] },
  // drops in from straight above, tops up the middle, drifts off to the upper left
  { start: 1480, flyIn: 620, hold: 400, flyOut: 640, face: -1, size: 1, from: [200, -130], c1: [190, -40], c2: [150, 20], hover: [130, 58], cell: 3, o1: [100, 30], o2: [50, -20], to: [-60, -110] },
];
const BEE = 54; // rendered bee size (px)

/** A small flying Hachi: green cap, striped body, flapping wings. Faces right. */
function FlyingBee() {
  return (
    <svg viewBox="-20 -20 40 40" width={BEE} height={BEE} className="hb-hover" aria-hidden="true" style={{ overflow: 'visible' }}>
      <g className="hb-wings">
        <ellipse cx="-5" cy="-10" rx="5.5" ry="9" transform="rotate(-28 -5 -10)" fill="#fff" opacity=".85" />
        <ellipse cx="0" cy="-11" rx="5" ry="8" transform="rotate(14 0 -11)" fill="#fff" opacity=".7" />
      </g>
      <clipPath id="hbBody">
        <ellipse cx="-4" cy="4" rx="10.5" ry="8.5" />
      </clipPath>
      <ellipse cx="-4" cy="4" rx="10.5" ry="8.5" fill="#F6B42C" />
      <g clipPath="url(#hbBody)" fill="#5A3317">
        <rect x="-11" y="-6" width="3.2" height="20" />
        <rect x="-4.5" y="-6" width="3.2" height="20" />
      </g>
      <path d="M-14.5 4.5 -18 5.5 -14.5 7" fill="#5A3317" />
      <rect x="-3" y="5" width="9" height="6" rx="3" fill="#2F7D32" />
      <path d="M4 -9c-1-4-3-6-5-7M9 -9.5c1-4 3-6 5-6.5" stroke="#5A3317" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="-1.2" cy="-16.2" r="1.6" fill="#5A3317" />
      <circle cx="14.2" cy="-16" r="1.6" fill="#5A3317" />
      <circle cx="7" cy="-1" r="8.5" fill="#FFC93C" />
      <path d="M-1.4 -3.2a8.6 8.6 0 0 1 16.8-.4z" fill="#2F7D32" />
      <path d="M12 -3.6h6.5a1.4 1.4 0 0 1 0 2.8H12z" fill="#256B28" />
      <circle cx="10" cy="0.8" r="1.9" fill="#2B1A0E" />
      <circle cx="10.6" cy="0.1" r=".6" fill="#fff" />
      <ellipse cx="11.6" cy="4.2" rx="1.9" ry="1.1" fill="#FF8A65" opacity=".6" />
      <path d="M7.6 4.6q1.6 1.4 3 .2" stroke="#2B1A0E" strokeWidth="1" fill="none" strokeLinecap="round" />
      <circle className="hb-carry" cx="2" cy="14.5" r="3" fill="#FFB020" />
    </svg>
  );
}

/**
 * Launch screen (3.5 s): five little bees fly in one after another and drop honey into the
 * hive, and the honey level is the loading progress. Each bee drifts off and fades once it has
 * dropped its honey. Below it the IPON wordmark.
 */
export function Splash({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const bees = useRef<(HTMLDivElement | null)[]>([]);
  const drops = useRef<(HTMLDivElement | null)[]>([]);
  const honey = useRef<SVGGElement>(null);

  useEffect(() => {
    document.getElementById('boot')?.remove();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const hold = reduce ? 350 : HOLD;
    const t1 = setTimeout(() => setLeaving(true), hold);
    const t2 = setTimeout(onDone, hold + EXIT);
    const anims: Animation[] = [];

    if (reduce) {
      if (honey.current) honey.current.style.transform = 'translateY(0)';
    } else {
      const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, u: number): Pt => {
        const v = 1 - u;
        return [0, 1].map((j) => v * v * v * p0[j] + 3 * v * v * u * p1[j] + 3 * v * u * u * p2[j] + u * u * u * p3[j]) as Pt;
      };
      const pose = ([x, y]: Pt, face: number, tilt: number, sc: number) => `translate(${(x - BEE / 2).toFixed(1)}px, ${(y - BEE / 2).toFixed(1)}px) scaleX(${face}) rotate(${tilt.toFixed(1)}deg) scale(${sc})`;
      // bank into the flight direction: nose down when descending, up when climbing (same sign for both facings)
      const bank = (a: Pt, b: Pt) => Math.max(-20, Math.min(20, (Math.atan2(b[1] - a[1], Math.abs(b[0] - a[0]) + 1e-3) * 180) / Math.PI / 2.2));
      const N = 16; // samples per curve: dense enough that the linear steps read as a smooth arc

      BEES.forEach((b, i) => {
        const el = bees.current[i];
        const drop = drops.current[i];
        if (!el || !drop) return;
        const total = b.flyIn + b.hold + b.flyOut;
        const at = (ms: number) => ms / total;
        const frames: Keyframe[] = [];
        const curve = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, t0: number, dur: number, ease: (u: number) => number, alpha: (u: number) => number, scale: (u: number) => number, skipFirst: boolean) => {
          for (let n = skipFirst ? 1 : 0; n <= N; n++) {
            const u = n / N;
            const e = ease(u);
            const p = bez(p0, p1, p2, p3, e);
            const q = bez(p0, p1, p2, p3, Math.min(1, e + 0.04));
            const prev = bez(p0, p1, p2, p3, Math.max(0, e - 0.04));
            frames.push({ offset: at(t0 + u * dur), transform: pose(p, b.face, bank(prev, q) * (1 - (u > 0.85 && p3 === b.hover ? (u - 0.85) / 0.15 : 0)), scale(u) * b.size), opacity: alpha(u) });
          }
        };
        // in: ease out, fade in over the first fifth
        curve(b.from, b.c1, b.c2, b.hover, 0, b.flyIn, (u) => 1 - Math.pow(1 - u, 2.4), (u) => Math.min(1, u * 5), () => 1, false);
        // hover: a soft figure-eight wobble with a little dip as the honey is let go
        const H = 10;
        for (let n = 1; n <= H; n++) {
          const u = n / H;
          const dip = Math.exp(-Math.pow((u - 0.35) / 0.12, 2)) * 4;
          const wob: Pt = [b.hover[0] + Math.sin(u * Math.PI * 2) * 2.5, b.hover[1] + Math.sin(u * Math.PI * 4) * 1.5 + dip];
          frames.push({ offset: at(b.flyIn + u * b.hold), transform: pose(wob, b.face, Math.sin(u * Math.PI * 2) * 3, b.size), opacity: 1 });
        }
        // out: ease in, shrink a touch and fade as the bee flies off into the distance
        curve(b.hover, b.o1, b.o2, b.to, b.flyIn + b.hold, b.flyOut, (u) => Math.pow(u, 1.7), (u) => (u < 0.25 ? 1 : Math.max(0, 1 - (u - 0.25) / 0.55)), (u) => 1 - 0.22 * u, true);
        anims.push(el.animate(frames, { duration: total, delay: b.start, fill: 'both' }));

        // the bee stops carrying its drop as it lets go
        const release = b.start + b.flyIn + b.hold * 0.35;
        const carry = el.querySelector('.hb-carry');
        if (carry) anims.push(carry.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 60, delay: release, fill: 'forwards' }));

        // the drop falls from the bee into its cell
        const [hx, hy] = b.hover;
        const [cx, cy] = CELLS[b.cell];
        const mx = hx + (cx - hx) * 0.35;
        anims.push(
          drop.animate(
            [
              { transform: `translate(${hx}px, ${hy + 18}px) scale(.9)`, opacity: 1 },
              { transform: `translate(${mx}px, ${(hy + cy) / 2 + 4}px) scale(.85, 1.15)`, opacity: 1, offset: 0.5 },
              { transform: `translate(${cx}px, ${cy - 6}px) scale(.8, 1.3)`, opacity: 1, offset: 0.88 },
              { transform: `translate(${cx}px, ${cy - 2}px) scale(1.5, .4)`, opacity: 0 },
            ],
            { duration: 360, delay: release, easing: 'cubic-bezier(.45,0,.9,.6)', fill: 'forwards' },
          ),
        );

        // and the honey level rises one step: honey in the hive is the progress
        const g = honey.current;
        if (g) {
          const from = COMB_H * (1 - i / BEES.length) + 6;
          const to = i === BEES.length - 1 ? 0 : COMB_H * (1 - (i + 1) / BEES.length) + 6;
          anims.push(g.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }], { duration: 400, delay: b.start + b.flyIn + b.hold * 0.35 + 300, easing: 'cubic-bezier(.3,.9,.4,1.15)', fill: 'forwards' }));
        }
      });
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      anims.forEach((a) => a.cancel());
    };
  }, [onDone]);

  return (
    <div className={cx('splash', leaving && 'splash-out')} role="status" aria-label={t('splash.loading')}>
      <div className="splash-center">
        <div className="relative" style={{ width: W, height: 240 }}>
          <div className="hb-glow" aria-hidden="true" />
          <svg viewBox={`0 0 ${W} 240`} width={W} height="240" className="absolute inset-0" aria-hidden="true">
            <defs>
              <linearGradient id="hbHoney" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#FFCB45" />
                <stop offset="1" stopColor="#F29A0E" />
              </linearGradient>
              <clipPath id="hbComb">
                {CELLS.map(([x, y], i) => (
                  <polygon key={i} points={hex(x, y, R - 3.2)} />
                ))}
              </clipPath>
            </defs>
            {/* empty cells */}
            {CELLS.map(([x, y], i) => (
              <polygon key={i} points={hex(x, y, R - 3.2)} fill="rgba(255,255,255,.06)" className="hb-cell hb-empty" style={{ animationDelay: `${i * 60}ms` }} />
            ))}
            {/* honey, clipped to the cells, rises step by step */}
            <g clipPath="url(#hbComb)">
              <g ref={honey} style={{ transform: `translateY(${COMB_H + 6}px)` }}>
                <path className="hb-wave" d={`M-40 ${COMB_TOP} q 15 -6 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 V 240 H -40 Z`} fill="url(#hbHoney)" />
                <rect x="0" y={COMB_TOP + 4} width={W} height="3" fill="#FFE08A" opacity=".55" />
              </g>
            </g>
            {/* comb walls on top */}
            {CELLS.map(([x, y], i) => (
              <polygon key={i} points={hex(x, y, R - 1.6)} fill="none" stroke="#F6B42C" strokeWidth="3.2" strokeLinejoin="round" className="hb-cell" style={{ animationDelay: `${i * 60}ms` }} />
            ))}
          </svg>
          {BEES.map((_, i) => (
            <div key={`d${i}`} ref={(el) => void (drops.current[i] = el)} className="hb-drop" style={{ opacity: 0 }} />
          ))}
          {BEES.map((_, i) => (
            <div key={`b${i}`} ref={(el) => void (bees.current[i] = el)} className="hb-bee" style={{ opacity: 0 }}>
              <FlyingBee />
            </div>
          ))}
        </div>
        <h1 className="sp-word" aria-hidden="true">
          IPON
        </h1>
      </div>
    </div>
  );
}
