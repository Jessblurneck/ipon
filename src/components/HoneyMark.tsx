/**
 * IPON's minimalist mark: one honeycomb cell drawn in a single black line, partly filled with
 * honey, and a small bee perched on its top-right corner after a looping flight. The launch
 * screen animates exactly this composition; the app icon is its final frame.
 *
 * Geometry is on a 120×120 grid.
 */
export const HONEY = {
  ink: '#0D0D0D',
  honey: '#F7B733',
  honeyDeep: '#EC9510',
  bee: '#FFC83A',
  wing: '#FFFFFF',
  tileTop: '#FFFFFF',
  tileBottom: '#EFEFF3',
};

export const CELL = { cx: 60, cy: 68, r: 38 };
/** Honey surface (y) when the cell shows as "full enough" in the icon (~62%). */
export const HONEY_LEVEL = 60;
/** Where the bee perches: just above the cell's top-right corner. */
export const PERCH = { x: 81, y: 26 };
/** The bee's flight on the 120 grid; it ends heading down-right onto the perch. */
export const FLIGHT = 'M -50 82 C -10 20, 40 20, 50 56 C 58 88, 98 92, 104 60 C 109 34, 74 6, 60 14 C 66 12, 74 18, 81 26';
/** Short trail shown in the icon (the tail end of the flight). */
export const ICON_TRAIL = 'M 14 62 C 16 34, 40 22, 50 36 C 58 47, 64 18, 76 22';

/** Flat-top hexagon points. */
export function hexPoints(cx: number, cy: number, r: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
}

/** Hexagon as a closed path starting at the top-left corner, so a stroke can "draw" it. */
export function hexPath(cx: number, cy: number, r: number) {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * (i + 4); // start at 240° (top-left) and go clockwise
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
  return `M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L')} Z`;
}

/** Honey surface: a gentle wave across [x0, x1] at height y, filled down to `bottom`. */
export function honeyPath(y: number, x0 = 10, x1 = 150, bottom = 120) {
  let d = `M${x0} ${y} Q${x0 + 5} ${y - 2.6} ${x0 + 10} ${y}`;
  for (let x = x0 + 20; x <= x1; x += 10) d += ` T${x} ${y}`;
  return `${d} V${bottom} H${x0} Z`;
}

/** The little bee, facing right, centred on (0, 0) and ~22 units wide. Outlined so it reads on light tiles. */
export function BeeGlyph({ wingsClass }: { wingsClass?: string }) {
  const ink = HONEY.ink;
  return (
    <g>
      <g className={wingsClass}>
        <ellipse cx="-2.6" cy="-7.4" rx="4.6" ry="6.6" transform="rotate(-24 -2.6 -7.4)" fill={HONEY.wing} stroke={ink} strokeWidth="1.3" />
        <ellipse cx="3" cy="-7.8" rx="4.1" ry="6" transform="rotate(18 3 -7.8)" fill={HONEY.wing} stroke={ink} strokeWidth="1.3" />
      </g>
      <path d="M-10.4 1.2 L-13.6 2.4 L-10.2 3.6 Z" fill={ink} />
      <ellipse cx="0" cy="1.5" rx="10.2" ry="7.4" fill={HONEY.bee} stroke={ink} strokeWidth="1.4" />
      <path d="M-4.2 -5.4 Q-5.8 1.5 -4.2 8.4 L-1.4 8.8 Q-2.9 1.5 -1.4 -5.8 Z" fill={ink} />
      <path d="M1.8 -5.8 Q0.3 1.5 1.8 8.8 L4.4 8.4 Q2.9 1.5 4.4 -5.4 Z" fill={ink} />
      <circle cx="7.4" cy="0" r="1.25" fill={ink} />
      <path d="M8 -5.2 q1.6 -3.4 4 -3.6" stroke={ink} strokeWidth="1.2" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** The app icon: white tile, line-drawn honey cell ~62% full, bee perched, short dotted trail. */
export function HoneyIconArt({ withTile = true, clipId = 'hm' }: { withTile?: boolean; clipId?: string }) {
  const { cx, cy, r } = CELL;
  return (
    <g>
      <defs>
        <linearGradient id={`${clipId}t`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={HONEY.tileTop} />
          <stop offset="1" stopColor={HONEY.tileBottom} />
        </linearGradient>
        <linearGradient id={`${clipId}h`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={HONEY.honey} />
          <stop offset="1" stopColor={HONEY.honeyDeep} />
        </linearGradient>
        <clipPath id={`${clipId}c`}>
          <polygon points={hexPoints(cx, cy, r - 3.4)} />
        </clipPath>
      </defs>
      {withTile && <rect width="120" height="120" fill={`url(#${clipId}t)`} />}
      <path d={ICON_TRAIL} fill="none" stroke={HONEY.ink} strokeOpacity=".28" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="0.1 5.2" />
      <g clipPath={`url(#${clipId}c)`}>
        <path d={honeyPath(HONEY_LEVEL)} fill={`url(#${clipId}h)`} />
      </g>
      <path d={hexPath(cx, cy, r)} fill="none" stroke={HONEY.ink} strokeWidth="5.5" strokeLinejoin="round" strokeLinecap="round" />
      <g transform={`translate(${PERCH.x} ${PERCH.y})`}>
        <BeeGlyph />
      </g>
    </g>
  );
}
