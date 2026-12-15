import { useId, type CSSProperties } from 'react';
import { INK, PEN, type Pt, type Shape } from './splashArt';
import { cx } from './ui';
import '../styles/alkansya.css';

/*
 * The alkansya: a hand-drawn clay coin jar in the same 2D brush as Hachi (flat fills, ink outlines
 * that are tapered ribbons, generated once from fixed seeds), on the bee's 108-unit grid (-54..54).
 * A round terracotta belly with painted cream bands, a short neck and a rim with a coin slot. It
 * cracks down the middle when broken: the two halves fall apart and the coins spill out.
 */

const CLAY = '#D9733A';
const CLAY_DARK = '#B5552A';
const RIM = '#E9905A';
const CREAM = '#FFF3D6';
const GLOSS = '#F5B183';
const HONEY = '#FFC42E';
const HONEY_DEEP = '#F29A0E';
const HALO = '#FFF3D6';

/** The jar's silhouette, clockwise from the top left of the neck. */
const BODY: Pt[] = [
  [-12, -29], [-13.5, -24], [-20, -17], [-30, -8], [-36, 4], [-36.5, 16], [-32, 28], [-22, 37.5], [-8, 41.5],
  [8, 41.5], [22, 37.5], [32, 28], [36.5, 16], [36, 4], [30, -8], [20, -17], [13.5, -24], [12, -29], [0, -30.5],
];
const bodyPath = PEN.path(BODY, true);
const outline = PEN.sample(BODY.concat([BODY[0], BODY[1]]), 64);

/** Everything drawn under the outline (clipped to the body), then the outline and the rim on top. */
const INSIDE: Shape[] = [
  PEN.fill(PEN.path(PEN.blob('alk-shade', 0, 39, 34, 11, 14, 0.03), true), CLAY_DARK),
  PEN.line('alk-band1', [[-37, -2], [-18, 3.4], [0, 5], [18, 3.4], [37, -2]], 18, 2.6, CREAM, 0.25),
  PEN.line('alk-wave', [[-31, 10.5], [-24, 16.5], [-16, 11.5], [-8, 17.6], [0, 12.4], [8, 17.6], [16, 11.5], [24, 16.5], [31, 10.5]], 36, 2, CREAM, 0.15),
  PEN.line('alk-band2', [[-37.5, 21], [-18, 26.2], [0, 27.6], [18, 26.2], [37.5, 21]], 18, 2.6, CREAM, 0.25),
  PEN.line('alk-gloss', [[-26.5, -5], [-30.4, 5], [-30, 13]], 10, 3.2, GLOSS, 0.2),
];
const OUTLINE: Shape = PEN.ribbon('alk-out', outline, 3.4);
const RIM_ART: Shape[] = [
  PEN.fill(PEN.path(PEN.blob('alk-rim', 0, -29.6, 14, 4.6, 16, 0.03), true), RIM),
  PEN.fill(PEN.path(PEN.blob('alk-slot', 0, -29.8, 7.4, 1.6, 12, 0.04), true), INK),
  PEN.ribbon('alk-rimo', PEN.loop('alk-rimol', 0, -29.6, 14.4, 5, 160, 382, 26, 0.03, -0.04), 2.6),
];

/** The crack, top to bottom: short straight pen strokes. */
const CRACK: Pt[] = [[1, -34], [1.5, -25.5], [-3.5, -17], [3.5, -8], [-3, 1], [4, 10], [-2.5, 19], [3, 28], [-1, 36], [0.5, 44]];
const crackD = `M${CRACK.map(([x, y]) => `${x} ${y}`).join('L')}`;
const crackRibbon = PEN.ribbon('alk-crack', PEN.sample(CRACK, 40), 2.2);
const LEFT_CLIP = `M-60 -60L1 -60L${CRACK.map(([x, y]) => `${x} ${y}`).join('L')}L0.5 60L-60 60Z`;
const RIGHT_CLIP = `M60 -60L1 -60L${CRACK.map(([x, y]) => `${x} ${y}`).join('L')}L0.5 60L60 60Z`;

/** A coin around (0, 0), radius 6: honey fill, a deeper inner ring, an ink edge. */
const COIN: Shape[] = [
  PEN.fill(PEN.path(PEN.blob('alk-coin', 0, 0, 5.8, 5.8, 12, 0.02), true), HONEY),
  PEN.ribbon('alk-coinr', PEN.loop('alk-coinrl', 0, 0, 3.4, 3.4, 200, 300, 16, 0.03, 0), 1.2, HONEY_DEEP),
  PEN.ribbon('alk-coino', PEN.loop('alk-coinol', 0, 0, 6, 6, 120, 380, 22, 0.03, -0.03), 1.8),
];
/** Where the spilled coins land, and where they fly through on the way (the reveal only). */
const PILE: { at: Pt; mid: Pt; r: number }[] = [
  { at: [-15, 40], mid: [-30, -36], r: -40 },
  { at: [-4, 42.5], mid: [-12, -50], r: 30 },
  { at: [8, 41.5], mid: [14, -48], r: -25 },
  { at: [18.5, 40], mid: [34, -32], r: 45 },
  { at: [-9.5, 34.5], mid: [-22, -42], r: 20 },
  { at: [2.5, 35.5], mid: [4, -54], r: -35 },
  { at: [13, 34], mid: [26, -44], r: 25 },
  { at: [-3, 28.5], mid: [-4, -40], r: 10 },
];

const paths = (s: Shape[]) => s.map((p, i) => <path key={i} d={p.d} fill={p.fill} />);

function JarArt({ clip }: { clip: string }) {
  return (
    <>
      {/* the cream sticker edge (dark theme only, as on Hachi) */}
      <path className="hachi-h" d={OUTLINE.d} fill={HALO} stroke={HALO} strokeWidth={4.4} strokeLinejoin="round" />
      <path d={bodyPath} fill={CLAY} />
      <g clipPath={`url(#${clip})`}>{paths(INSIDE)}</g>
      {paths([OUTLINE])}
      {paths(RIM_ART)}
    </>
  );
}

export type JarState = 'sealed' | 'cracking' | 'broken';

/**
 * The alkansya jar. `sealed` is the whole jar; `cracking` shakes it and draws the crack; `broken`
 * shows the two halves apart with the coins in front. With `animate`, `broken` plays the split and
 * the coins flying out (the reveal); without it the broken jar is drawn at rest. All motion is off
 * under prefers-reduced-motion. Decorative unless it gets a `label`.
 */
export function AlkansyaJar({ size = 120, state = 'sealed', animate = false, className, label }: { size?: number; state?: JarState; animate?: boolean; className?: string; label?: string }) {
  const id = useId().replace(/:/g, '');
  const body = `alkb${id}`;
  return (
    <span className={cx('pointer-events-none relative inline-grid shrink-0 select-none', className)} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <span className="hachi-glow" />
      <svg className={cx('alk relative', animate && 'alk-animate')} data-state={state} width={size} height={size} viewBox="-54 -54 108 108" overflow="visible">
        <defs>
          <clipPath id={body}>
            <path d={bodyPath} />
          </clipPath>
          <clipPath id={`${body}l`}>
            <path d={LEFT_CLIP} />
          </clipPath>
          <clipPath id={`${body}r`}>
            <path d={RIGHT_CLIP} />
          </clipPath>
        </defs>
        {state === 'broken' ? (
          <>
            {/* each half pivots on its outer foot */}
            <g transform="translate(-30 42)">
              <g className="alk-half-l">
                <g transform="translate(30 -42)">
                  <g clipPath={`url(#${body}l)`}>
                    <JarArt clip={body} />
                  </g>
                  <path d={crackRibbon.d} fill={INK} clipPath={`url(#${body})`} />
                </g>
              </g>
            </g>
            <g transform="translate(30 42)">
              <g className="alk-half-r">
                <g transform="translate(-30 -42)">
                  <g clipPath={`url(#${body}r)`}>
                    <JarArt clip={body} />
                  </g>
                  <path d={crackRibbon.d} fill={INK} clipPath={`url(#${body})`} />
                </g>
              </g>
            </g>
            {PILE.map((c, i) => (
              <g
                key={i}
                className="alk-coin"
                style={{ '--px': `${c.at[0]}px`, '--py': `${c.at[1]}px`, '--mx': `${c.mid[0]}px`, '--my': `${c.mid[1]}px`, '--rot': `${c.r}deg`, '--d': `${i * 45}ms` } as CSSProperties}
              >
                <g transform="scale(0.95)">{paths(COIN)}</g>
              </g>
            ))}
          </>
        ) : (
          <g transform="translate(0 42)">
            <g className="alk-shake">
              <g transform="translate(0 -42)">
                <JarArt clip={body} />
                {state === 'cracking' && <path className="alk-crack-line" d={crackD} pathLength={100} fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" clipPath={`url(#${body})`} />}
              </g>
            </g>
          </g>
        )}
      </svg>
    </span>
  );
}

/** One coin, for small marks (a drop in a list). */
export function AlkansyaCoin({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="-8 -8 16 16" aria-hidden="true">
      {paths(COIN)}
    </svg>
  );
}
