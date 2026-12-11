/**
 * Hachi's drawing kit, shared by the full-body mascot and the peeking pose so both stay
 * identical. Everything is plain SVG on a 120-unit grid; gradients are namespaced by `id`.
 */
export type Mood = 'happy' | 'excited' | 'worried' | 'sleepy' | 'proud';

export const INK = '#231A3D';
const SKIN_EDGE = '#E8900E';

export function HachiDefs({ id }: { id: string }) {
  return (
    <>
      <radialGradient id={`hd${id}`} cx="36%" cy="28%" r="80%">
        <stop offset="0" stopColor="#FFEFA6" />
        <stop offset=".42" stopColor="#FFCC45" />
        <stop offset=".85" stopColor="#F5A51B" />
        <stop offset="1" stopColor={SKIN_EDGE} />
      </radialGradient>
      <radialGradient id={`ir${id}`} cx="50%" cy="78%" r="70%">
        <stop offset="0" stopColor="#8B7CF6" />
        <stop offset=".45" stopColor="#4C3BA8" />
        <stop offset="1" stopColor="#1B1236" />
      </radialGradient>
      <linearGradient id={`wg${id}`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity=".97" />
        <stop offset=".55" stopColor="#E0E7FF" stopOpacity=".85" />
        <stop offset="1" stopColor="#BAE6FD" stopOpacity=".75" />
      </linearGradient>
    </>
  );
}

/** One wing (ellipse + vein), rotated about its own centre. */
export function Wing({ id, cx, cy, rx, ry, rot }: { id: string; cx: number; cy: number; rx: number; ry: number; rot: number }) {
  return (
    <g transform={`rotate(${rot} ${cx} ${cy})`}>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#wg${id})`} stroke="#A5B4FC" strokeWidth="1.4" />
      <path d={`M${cx} ${cy + ry * 0.8} Q${cx - rx * 0.25} ${cy} ${cx} ${cy - ry * 0.75}`} stroke="#A5B4FC" strokeWidth="1.1" fill="none" strokeLinecap="round" opacity=".75" />
      <ellipse cx={cx - rx * 0.35} cy={cy - ry * 0.35} rx={rx * 0.22} ry={ry * 0.18} fill="#fff" opacity=".9" />
    </g>
  );
}

/** Curly antenna from the head (x0, y0) out to a round tip; `dir` −1 = left, 1 = right. */
export function Antenna({ x0, y0, dir, className }: { x0: number; y0: number; dir: 1 | -1; className?: string }) {
  const tx = x0 + dir * 17;
  const ty = y0 - 19;
  return (
    <g className={className}>
      <path d={`M${x0} ${y0} C ${x0 + dir * 2} ${y0 - 12}, ${x0 + dir * 9} ${y0 - 20}, ${tx} ${ty}`} stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx={tx} cy={ty} r="4.6" fill={INK} />
      <circle cx={tx - 1.4} cy={ty - 1.5} r="1.5" fill="#fff" opacity=".75" />
    </g>
  );
}

/** Big glossy eye with an indigo iris and two catchlights. */
function Eye({ id, x, y, look = 0, sparkle = false, className }: { id: string; x: number; y: number; look?: number; sparkle?: boolean; className?: string }) {
  return (
    <g className={className}>
      <ellipse cx={x} cy={y} rx="9.2" ry="10.6" fill={`url(#ir${id})`} />
      <ellipse cx={x} cy={y} rx="9.2" ry="10.6" fill="none" stroke={INK} strokeWidth="1.6" />
      <circle cx={x + 3.2 + look} cy={y - 4.2} r={sparkle ? 4.2 : 3.6} fill="#fff" />
      <circle cx={x - 3 + look} cy={y + 4.4} r="1.7" fill="#fff" opacity=".85" />
      {sparkle && <path d={`M${x - 3.4} ${y - 3.2} l.9 2 2 .9 -2 .9 -.9 2 -.9 -2 -2 -.9 2 -.9z`} fill="#fff" />}
    </g>
  );
}

/**
 * Hachi's head (face, antennae, fuzz) centred at (hx, hy) with radius 34.
 * `blinkClass` / `lookClass` / `antennaClass` hook up the idle animations.
 */
export function HachiHead({ id, hx, hy, mood, animate }: { id: string; hx: number; hy: number; mood: Mood; animate: boolean }) {
  const a = (c: string) => (animate ? c : undefined);
  const cheer = mood === 'excited' || mood === 'proud';
  const ey = hy + 2;
  return (
    <g>
      <Antenna x0={hx - 9} y0={hy - 30} dir={-1} className={a('hachi-ant-l')} />
      <Antenna x0={hx + 9} y0={hy - 30} dir={1} className={a('hachi-ant-r')} />

      <circle cx={hx} cy={hy} r="34" fill={`url(#hd${id})`} />
      {/* fuzz tuft and gloss */}
      <path d={`M${hx - 6} ${hy - 32.5} q2.2 -6.5 6 -1.6 q3.2 -6 6.2 1.4`} fill="#FFD75E" stroke={SKIN_EDGE} strokeWidth="1.2" strokeLinejoin="round" />
      <ellipse cx={hx - 14} cy={hy - 18} rx="10.5" ry="6" transform={`rotate(-32 ${hx - 14} ${hy - 18})`} fill="#fff" opacity=".55" />

      {/* eyes */}
      {mood === 'sleepy' ? (
        <>
          <path d={`M${hx - 20} ${ey} q8 6 16 0`} stroke={INK} strokeWidth="3.2" fill="none" strokeLinecap="round" />
          <path d={`M${hx + 4} ${ey} q8 6 16 0`} stroke={INK} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        </>
      ) : mood === 'proud' ? (
        <>
          <path d={`M${hx - 20} ${ey + 2} q8 -10 16 0`} stroke={INK} strokeWidth="3.4" fill="none" strokeLinecap="round" />
          <path d={`M${hx + 4} ${ey + 2} q8 -10 16 0`} stroke={INK} strokeWidth="3.4" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <g className={a('hachi-look')}>
          <Eye id={id} x={hx - 12} y={ey} sparkle={mood === 'excited'} className={a('hachi-eye')} />
          <Eye id={id} x={hx + 12} y={ey} sparkle={mood === 'excited'} className={a('hachi-eye')} />
        </g>
      )}
      {mood === 'worried' && (
        <>
          <path d={`M${hx - 21} ${ey - 13} L${hx - 8} ${ey - 17}`} stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
          <path d={`M${hx + 21} ${ey - 13} L${hx + 8} ${ey - 17}`} stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
          <path d={`M${hx + 27} ${ey - 10} q3.4 6 0 8.6 q-3.4 -2.6 0 -8.6z`} fill="#7DD3FC" />
        </>
      )}

      {/* cheeks */}
      {[-1, 1].map((d) => (
        <g key={d}>
          <ellipse cx={hx + d * 22.5} cy={ey + 10} rx="6" ry="3.6" fill="#FF7A93" opacity=".6" />
          <circle cx={hx + d * 22.5 + 2} cy={ey + 9} r="1" fill="#fff" opacity=".8" />
        </g>
      ))}

      {/* mouth */}
      {cheer ? (
        <>
          <path d={`M${hx - 6.5} ${ey + 10.5} Q${hx} ${ey + 21} ${hx + 6.5} ${ey + 10.5} Z`} fill={INK} />
          <ellipse cx={hx} cy={ey + 16.4} rx="3.6" ry="2" fill="#FF6B81" />
        </>
      ) : mood === 'worried' ? (
        <path d={`M${hx - 5} ${ey + 15} q5 -4.5 10 0`} stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      ) : mood === 'sleepy' ? (
        <ellipse cx={hx} cy={ey + 13} rx="3" ry="2.6" fill={INK} />
      ) : (
        <path d={`M${hx - 5.5} ${ey + 11.5} q2.75 3.6 5.5 0 q2.75 3.6 5.5 0`} stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </g>
  );
}
