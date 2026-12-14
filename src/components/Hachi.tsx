import type { ReactNode } from 'react';
import { cx } from './ui';
import { BEE, FACE, HEAD_NO_SMILE, WING_BACK, WING_FRONT, type Shape } from './splashArt';

/**
 * Hachi's moods. Each one is readable at a glance from the face (eyes, brows, mouth, cheeks), the
 * posture (body tilt, wing angle) and at most one small mark around the head.
 *
 * wave       neutral, hovering (default, normal chat answers)
 * proud      happy closed eyes, a sparkle (saved today, a badge, a streak)
 * cheer      celebrating: open smile, raised wings, sparkles (a save, a goal reached)
 * star       star eyes and sparkles (milestones)
 * love       grateful: happy eyes, rosy cheeks, hearts
 * think      eyes up, side mouth, thought dots (typing)
 * curious    one brow up, small "o" mouth, a question mark (asking to confirm)
 * surprised  wide eyes, open "O" mouth, raised wings, two surprise ticks
 * worried    worried brows, wobbly mouth, sweat drop (warnings, refusals, risky topics)
 * determined set brows, firm smile, leaning in (behind on a goal, streak at risk)
 * sad        worried brows, frown, drooping wings (a withdrawal, a missed day)
 * cry        closed eyes, tears, drooping wings
 * sleepy     closed eyes, small mouth, "z z" (late, empty states)
 */
export type HachiMood =
  | 'wave'
  | 'proud'
  | 'cheer'
  | 'star'
  | 'love'
  | 'think'
  | 'curious'
  | 'surprised'
  | 'worried'
  | 'determined'
  | 'sad'
  | 'cry'
  | 'sleepy';

export const HACHI_MOODS: HachiMood[] = ['wave', 'proud', 'cheer', 'star', 'love', 'think', 'curious', 'surprised', 'worried', 'determined', 'sad', 'cry', 'sleepy'];

type Mark = 'dots' | 'question' | 'zz' | 'ticks';
type Pose = {
  tilt: number; // whole bee, degrees (negative leans back, chin up)
  wing: number; // added to both wings' resting angle (negative spreads them up and back)
  eyes: Shape[];
  /** replaces the built-in smile; leave out to keep it */
  mouth?: Shape[];
  /** drawn over the face: brows, blush, tears, sweat */
  face?: Shape[];
  /** coloured props around the head: sparkles, hearts */
  props?: Shape[];
  /** theme-coloured stroke marks */
  mark?: Mark;
  /** eyes are open dots, so they can blink */
  blink?: boolean;
};

const POSE: Record<HachiMood, Pose> = {
  wave: { tilt: 0, wing: 0, eyes: BEE.eyes, blink: true },
  proud: { tilt: -5, wing: -6, eyes: FACE.eyesHappy, props: FACE.sparkle },
  cheer: { tilt: -8, wing: -14, eyes: FACE.eyesHappy, mouth: FACE.mouthOpen, props: FACE.sparkles },
  star: { tilt: -6, wing: -12, eyes: FACE.eyesStar, mouth: FACE.mouthGrin, props: FACE.sparkles.slice(0, 4) },
  love: { tilt: -3, wing: -4, eyes: FACE.eyesHappy, face: FACE.blush, props: FACE.hearts },
  think: { tilt: -4, wing: 4, eyes: FACE.eyesUp, mouth: FACE.mouthSide, mark: 'dots', blink: true },
  curious: { tilt: 7, wing: -4, eyes: BEE.eyes, mouth: FACE.mouthSmallO, face: FACE.browUp, mark: 'question', blink: true },
  surprised: { tilt: -4, wing: -18, eyes: FACE.eyesWide, mouth: FACE.mouthO, mark: 'ticks' },
  worried: { tilt: 3, wing: 8, eyes: BEE.eyes, mouth: FACE.mouthWobble, face: [...FACE.browsWorried, ...FACE.sweat], blink: true },
  determined: { tilt: 5, wing: -8, eyes: BEE.eyes, mouth: FACE.mouthSet, face: FACE.browsSet, blink: true },
  sad: { tilt: 8, wing: 22, eyes: BEE.eyes, mouth: FACE.mouthFrown, face: FACE.browsWorried, blink: true },
  cry: { tilt: 9, wing: 24, eyes: FACE.eyesClosed, mouth: FACE.mouthFrown, face: [...FACE.browsWorried, ...FACE.tears] },
  sleepy: { tilt: 10, wing: 18, eyes: FACE.eyesClosed, mouth: FACE.mouthSmallO, mark: 'zz' },
};

const HALO = '#FFF3D6'; // the cream sticker edge (dark theme), as on the launch screen
const HALO_W = 4.4;
const paths = (s: Shape[]) => s.map((p, i) => <path key={i} d={p.d} fill={p.fill} />);
const edges = (s: Shape[]) => s.map((p, i) => <path key={i} d={p.d} />);
const haloProps = { className: 'hachi-h', fill: HALO, stroke: HALO, strokeWidth: HALO_W, strokeLinejoin: 'round' } as const;

/** Stroke marks in the text colour, so they read on both themes. */
function MarkArt({ mark, flip }: { mark: Mark; flip: boolean }) {
  const s = flip ? -1 : 1; // marks stay on the side the bee faces, and letters are never mirrored
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  if (mark === 'dots')
    return (
      <g fill="currentColor" opacity={0.45}>
        <circle cx={s * 42} cy={-20} r={1.8} />
        <circle cx={s * 46.5} cy={-28} r={2.5} />
        <circle cx={s * 50} cy={-38} r={3.3} />
      </g>
    );
  if (mark === 'question')
    return (
      <g {...common} opacity={0.6} transform={`translate(${s * 46} -32) rotate(${s * 12})`}>
        <path d="M-3.6 -4.2 C-3.6 -8.6 3.8 -8.8 3.8 -4 C3.8 -0.6 0 0 0 3.4" />
        <circle cx={0} cy={8.2} r={0.4} strokeWidth={3} />
      </g>
    );
  if (mark === 'ticks')
    return (
      <g {...common} opacity={0.55}>
        <path d={`M${s * 40} -30 L${s * 44} -36`} />
        <path d={`M${s * 45} -21 L${s * 51} -23.5`} />
      </g>
    );
  return (
    <g {...common} strokeWidth={2.6} opacity={0.6}>
      <path d={`M${s * 42 - 4.5} -30 h9 l-9 10 h9`} />
      <path d={`M${s * 53 - 3} -49 h6 l-6 7 h6`} strokeWidth={2.1} />
    </g>
  );
}

const wingAt = (w: typeof WING_BACK, d: number, art: ReactNode) => (
  <g transform={`translate(${w.x} ${w.y})`}>
    <g className="hachi-flap">
      <g transform={`rotate(${w.rot + d})`}>{art}</g>
    </g>
  </g>
);

/** The eyes, wrapped so the blink scales them about their own centre line. */
const blinking = (eyes: ReactNode, on: boolean) =>
  on ? (
    <g transform="translate(20 1)">
      <g className="hachi-blink">
        <g transform="translate(-20 -1)">{eyes}</g>
      </g>
    </g>
  ) : (
    eyes
  );

type Common = { mood?: HachiMood; size?: number; className?: string; label?: string };

/** The outer element: decorative (aria-hidden) unless it has a label. */
function Frame({ size, className, label, live, children, viewBox }: { size: number; className?: string; label?: string; live?: boolean; children: ReactNode; viewBox: string }) {
  return (
    <span
      className={cx('hachi-wrap pointer-events-none relative inline-grid shrink-0 select-none', live && 'hachi-live', className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <span className="hachi-glow" />
      <svg className="hachi relative" width={size} height={size} viewBox={viewBox} overflow="visible">
        {children}
      </svg>
    </span>
  );
}

/**
 * Hachi, the savings buddy: the same hand-drawn 2D bee as the launch screen, in the pose for
 * `mood`. `size` is the square box in px (use 40 px or more; below that use HachiBadge). `facing`
 * turns him toward the content he sits beside. With `animate` he hovers, flutters and blinks; keep
 * that to one or two places per screen. Motion is off under prefers-reduced-motion.
 */
export function Hachi({ mood = 'wave', size = 120, className, animate = false, facing = 'right', label }: Common & { animate?: boolean; facing?: 'left' | 'right' }) {
  const p = POSE[mood];
  const flip = facing === 'left';
  const head = p.mouth ? HEAD_NO_SMILE : BEE.head[0];
  const body = (halo: boolean) => {
    const draw = halo ? edges : paths;
    return (
      <>
        {wingAt(WING_BACK, p.wing, draw(BEE.wingBack))}
        {wingAt(WING_FRONT, p.wing * 0.7, draw(BEE.wingFront))}
        {draw(BEE.body[0])}
        {draw(halo ? BEE.head[0] : head)}
      </>
    );
  };
  return (
    <Frame size={size} className={className} label={label} live={animate} viewBox="-54 -54 108 108">
      <g className="hachi-bob">
        <g transform={`${flip ? 'scale(-1 1) ' : ''}rotate(${p.tilt})`}>
          {p.props && <g {...haloProps}>{edges(p.props)}</g>}
          <g {...haloProps}>{body(true)}</g>
          {body(false)}
          {p.mouth && paths(p.mouth)}
          {blinking(paths(p.eyes), !!p.blink && animate)}
          {p.face && paths(p.face)}
          {p.props && paths(p.props)}
        </g>
        {p.mark && <MarkArt mark={p.mark} flip={flip} />}
      </g>
    </Frame>
  );
}

/**
 * The small Hachi for 20 to 40 px: his head only (cap, antennae, face), cut from the same art, so
 * it stays crisp where the whole bee would turn to mush. Same moods, without the props.
 */
export function HachiBadge({ mood = 'wave', size = 28, className, label }: Common) {
  const p = POSE[mood];
  return (
    <Frame size={size} className={className} label={label} viewBox="-11 -42.5 62 62">
      <g {...haloProps}>{edges(BEE.head[0])}</g>
      {paths(p.mouth ? HEAD_NO_SMILE : BEE.head[0])}
      {p.mouth && paths(p.mouth)}
      {paths(p.eyes)}
      {p.face && paths(p.face)}
    </Frame>
  );
}
