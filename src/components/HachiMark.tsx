/**
 * Hachi's flat brand mark: a chubby bee sitting on a honeycomb cell, centred on a bright
 * violet tile. Bold flat shapes with one soft highlight each, so it reads at 16 px and at
 * 1024 px. Used for the app icon and the launch screen; the detailed mascot is Mascot.tsx.
 *
 * Geometry is on a 120×120 grid. Animation hooks (classes) are opt-in via `animate`.
 */
export const MARK = {
  bgTop: '#2A2A2A',
  bgBottom: '#0D0D0D',
  head: '#FFC83A',
  headShade: '#F4A91F',
  ink: '#141414',
  antenna: '#F4F4F5',
  wing: '#FFFFFF',
  seat: '#C6EBDD',
  seatShade: '#9AD6C0',
  cheek: '#FF8FA8',
};

const HEX_SEAT = (() => {
  const cx = 60, cy = 101, r = 27;
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
})();

/** The art without a background; parts carry classes for the launch animation. */
export function HachiMarkArt({ animate = false }: { animate?: boolean }) {
  const a = (c: string) => (animate ? c : undefined);
  return (
    <g>
      {/* honeycomb seat */}
      <g className={a('mark-seat')}>
        <polygon points={HEX_SEAT} fill={MARK.seat} stroke={MARK.seat} strokeWidth="7" strokeLinejoin="round" />
        <polygon points={HEX_SEAT} fill="none" stroke={MARK.seatShade} strokeWidth="2.4" strokeLinejoin="round" transform="translate(60 101) scale(.72) translate(-60 -101)" />
        <ellipse cx="60" cy="80.5" rx="20" ry="3.4" fill={MARK.seatShade} opacity=".9" />
      </g>

      <g className={a('mark-bee')}>
        {/* wings */}
        <g className={a('mark-wing-l')}>
          <ellipse cx="38" cy="50" rx="10.5" ry="16" transform="rotate(-38 38 50)" fill={MARK.wing} />
        </g>
        <g className={a('mark-wing-r')}>
          <ellipse cx="82" cy="50" rx="10.5" ry="16" transform="rotate(38 82 50)" fill={MARK.wing} />
        </g>

        {/* legs dangling over the cell's edge */}
        <g className={a('mark-legs')}>
          <path d="M54 76 l-1.6 9" stroke={MARK.ink} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M66 76 l1.6 9" stroke={MARK.ink} strokeWidth="3.2" strokeLinecap="round" />
          <ellipse cx="52" cy="86.2" rx="3.4" ry="2.4" fill={MARK.ink} />
          <ellipse cx="68" cy="86.2" rx="3.4" ry="2.4" fill={MARK.ink} />
        </g>

        {/* body */}
        <ellipse cx="60" cy="66" rx="17.5" ry="15" fill={MARK.head} />
        <path d="M44.3 62.5 Q60 67 75.7 62.5 L76.6 68.6 Q60 73 43.4 68.6 Z" fill={MARK.ink} />
        <path d="M46.5 74.4 Q60 78.2 73.5 74.4 L71 78.4 Q60 81.6 49 78.4 Z" fill={MARK.ink} />

        {/* arms: left resting, right waving */}
        <ellipse cx="42.6" cy="70" rx="3.6" ry="6" transform="rotate(25 42.6 70)" fill={MARK.headShade} />
        <g className={a('mark-arm')}>
          <ellipse cx="78.5" cy="56" rx="3.6" ry="6.4" transform="rotate(32 78.5 56)" fill={MARK.headShade} />
        </g>

        {/* antennae */}
        <g className={a('mark-ant-l')}>
          <path d="M52.5 25 C 50.5 18, 47 13.5, 43.5 11.5" stroke={MARK.antenna} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <circle cx="42.5" cy="10.8" r="3.9" fill={MARK.antenna} />
        </g>
        <g className={a('mark-ant-r')}>
          <path d="M67.5 25 C 69.5 18, 73 13.5, 76.5 11.5" stroke={MARK.antenna} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <circle cx="77.5" cy="10.8" r="3.9" fill={MARK.antenna} />
        </g>

        {/* head */}
        <circle cx="60" cy="40" r="21.5" fill={MARK.head} />
        <path d="M41.2 47.5 A21.5 21.5 0 0 0 78.8 47.5 A24 20 0 0 1 41.2 47.5 Z" fill={MARK.headShade} opacity=".55" />
        <ellipse cx="50.5" cy="28.5" rx="7" ry="4" transform="rotate(-30 50.5 28.5)" fill="#fff" opacity=".45" />

        {/* face */}
        <g className={a('mark-eyes')}>
          {[51.6, 68.4].map((x) => (
            <g key={x} className={a('mark-eye')}>
              <ellipse cx={x} cy="40" rx="6.6" ry="7.6" fill="#fff" stroke={MARK.ink} strokeWidth="2.8" />
              <circle cx={x + 0.4} cy="41.4" r="3.6" fill={MARK.ink} />
              <circle cx={x + 1.8} cy="39.6" r="1.25" fill="#fff" />
            </g>
          ))}
        </g>
        <ellipse cx="44.8" cy="48.4" rx="3.6" ry="2.2" fill={MARK.cheek} opacity=".85" />
        <ellipse cx="75.2" cy="48.4" rx="3.6" ry="2.2" fill={MARK.cheek} opacity=".85" />
        <path d="M56.6 49.2 q3.4 3.6 6.8 0" stroke={MARK.ink} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </g>
    </g>
  );
}

/** The complete mark on its rounded tile (what the launcher shows). */
export function HachiIcon({ size = 64, radius = 27, animate = false, className }: { size?: number; radius?: number; animate?: boolean; className?: string }) {
  const id = `hi${size}${radius}${animate ? 'a' : ''}`;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <clipPath id={`${id}c`}>
          <rect width="120" height="120" rx={radius} />
        </clipPath>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={MARK.bgTop} />
          <stop offset="1" stopColor={MARK.bgBottom} />
        </linearGradient>
        <radialGradient id={`${id}l`} cx="50%" cy="38%" r="55%">
          <stop offset="0" stopColor="#C6EBDD" stopOpacity=".3" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="120" height="120" fill={`url(#${id}g)`} />
        <circle cx="60" cy="48" r="52" fill={`url(#${id}l)`} />
        <HachiMarkArt animate={animate} />
      </g>
    </svg>
  );
}

/** A tiny flat bee (faces right) for swarms and flourishes. 28×22 grid. */
export function MiniBee({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={(size * 22) / 28} viewBox="0 0 28 22" className={className} aria-hidden="true" style={{ overflow: 'visible' }}>
      <g className="mini-wings">
        <ellipse cx="10.5" cy="3.5" rx="5" ry="7" transform="rotate(-25 10.5 3.5)" fill="#fff" opacity=".95" />
        <ellipse cx="16" cy="3.5" rx="4.4" ry="6.2" transform="rotate(20 16 3.5)" fill="#EDE7FF" opacity=".95" />
      </g>
      <path d="M3.5 14 L0.5 15.2 L3.6 16.4 Z" fill={MARK.ink} />
      <ellipse cx="13" cy="14" rx="10" ry="7.2" fill={MARK.head} />
      <path d="M9 7.6 Q7.4 14 9 20.4 L12 20.9 Q10.3 14 12 7.1 Z" fill={MARK.ink} />
      <path d="M15 7.1 Q13.4 14 15 20.9 L17.6 20.5 Q16.1 14 17.6 7.6 Z" fill={MARK.ink} />
      <circle cx="20.6" cy="12.4" r="1.6" fill={MARK.ink} />
    </svg>
  );
}
