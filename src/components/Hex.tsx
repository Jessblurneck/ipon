import { useId, type ReactNode } from 'react';

/** Pointy-top hexagon points around (50, 50) on a 100×100 grid. */
const HEX = Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 3) * i - Math.PI / 2;
  return `${(50 + 43 * Math.cos(a)).toFixed(2)},${(50 + 43 * Math.sin(a)).toFixed(2)}`;
}).join(' ');

/** Soft rounded hexagon tile (honeycomb cell) behind an emoji or icon. */
export function HexTile({ color, size = 44, children, solid = false, className }: { color: string; size?: number; children?: ReactNode; solid?: boolean; className?: string }) {
  return (
    <div className={`relative grid shrink-0 place-items-center ${className ?? ''}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <g opacity={solid ? 1 : 0.15}>
          <polygon points={HEX} fill={color} stroke={color} strokeWidth="12" strokeLinejoin="round" />
        </g>
      </svg>
      <span className="relative grid place-items-center" style={solid ? { color: '#fff' } : { color }}>
        {children}
      </span>
    </div>
  );
}

/**
 * Honeycomb progress: a row of cells that fill left to right (the last one partially).
 * Used on the brand hero, so cells are white on indigo.
 */
export function HoneyProgress({ pct, cells = 12 }: { pct: number; cells?: number }) {
  const uid = useId().replace(/:/g, '');
  const p = Math.max(0, Math.min(100, pct));
  const filled = (p / 100) * cells;
  const w = 24;
  return (
    <svg viewBox={`0 0 ${cells * w} 26`} className="w-full" role="img" aria-label={`${Math.round(pct)}%`}>
      <defs>
        {Array.from({ length: cells }, (_, i) => (
          <clipPath key={i} id={`hp${uid}${i}`}>
            <rect x={i * w} y="0" width={w * Math.max(0, Math.min(1, filled - i))} height="26" />
          </clipPath>
        ))}
      </defs>
      {Array.from({ length: cells }, (_, i) => {
        const cx = i * w + w / 2;
        const pts = Array.from({ length: 6 }, (_, k) => {
          const a = (Math.PI / 3) * k - Math.PI / 2;
          return `${(cx + 10 * Math.cos(a)).toFixed(2)},${(13 + 10 * Math.sin(a)).toFixed(2)}`;
        }).join(' ');
        return (
          <g key={i}>
            <g opacity=".16">
              <polygon points={pts} fill="#fff" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
            </g>
            <polygon points={pts} fill="#fff" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" clipPath={`url(#hp${uid}${i})`} />
          </g>
        );
      })}
    </svg>
  );
}

export type DayState = 'saved' | 'missed' | 'nospend';

/** Flat-top hexagon on a 40×34 cell (wide, so a row of them reads like the reference's pills). */
const CELL = '10,2 30,2 38,17 30,32 10,32 2,17';

/**
 * Last-N-days honeycomb: one cell per day, oldest first, 10 per row.
 * Saved = solid ink, missed = soft grey, no-spend = dashed outline, today = honey ring.
 */
export function DayHoneycomb({ days, today, cols = 10 }: { days: { key: string; state: DayState }[]; today: string; cols?: number }) {
  return (
    <div className="grid gap-x-1.5 gap-y-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {days.map((d) => {
        const isToday = d.key === today;
        return (
          <svg key={d.key} viewBox="0 0 40 40" className="w-full" aria-hidden="true">
            {d.state === 'saved' && <rect x="3" y="3" width="34" height="34" rx="6" fill="var(--honey)" />}
            {d.state === 'missed' && <rect x="3" y="3" width="34" height="34" rx="6" fill="var(--muted)" />}
            {d.state === 'nospend' && <rect x="4" y="4" width="32" height="32" rx="5" fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="3 3" />}
            {isToday && <rect x="1" y="1" width="38" height="38" rx="8" fill="none" stroke="var(--foreground)" strokeWidth="1.5" />}
          </svg>
        );
      })}
    </div>
  );
}
