import { useId, type CSSProperties } from 'react';

/*
 * Beehive decoration for Home: a faint honeycomb of pointy-top hexagon outlines (no fills except a
 * few honey cells), and the hexagon cells of the streak strip. Purely presentational; the comb is
 * drawn with an SVG <pattern> in `currentColor`, so it follows the light and dark themes.
 */

const R = 22; // centre-to-corner radius of a pointy-top comb cell
const COMB_W = R * Math.sqrt(3); // cell width (flat side to flat side)
const ROW = 1.5 * R; // vertical distance between rows

/** Pointy-top hexagon corner points around (cx, cy). */
export function hexPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
}

/** Centre of the comb cell in column `col`, row `row` (odd rows shift half a cell left). */
const cell = (col: number, row: number) => ({ x: COMB_W / 2 + COMB_W * col - (row % 2) * (COMB_W / 2), y: R + ROW * row });

/**
 * One honeycomb tile, `COMB_W` wide and three radii tall: a full cell in the middle and the cells
 * of the rows above and below cut by the tile edges, so neighbouring tiles join seamlessly.
 */
function CombPattern({ id }: { id: string }) {
  const h = 3 * R;
  return (
    <pattern id={id} width={COMB_W} height={h} patternUnits="userSpaceOnUse">
      <g fill="none" stroke="currentColor" strokeWidth="1">
        <polygon points={hexPoints(COMB_W / 2, R, R)} />
        <polygon points={hexPoints(0, R + ROW, R)} />
        <polygon points={hexPoints(COMB_W, R + ROW, R)} />
        <polygon points={hexPoints(0, R - ROW, R)} />
        <polygon points={hexPoints(COMB_W, R - ROW, R)} />
      </g>
    </pattern>
  );
}

// a few honey cells in the top-right corner, counted from the right edge (col 0 = rightmost)
const HONEY_CELLS: [number, number, number][] = [
  [1, 0, 0.3],
  [0, 1, 0.3],
  [2, 2, 0.14],
];

/**
 * The comb behind the top of Home. It is anchored to the top-right corner, strongest there, and
 * fades out toward the middle of the screen and the left edge, so the name and total sit on
 * clean ground. The lines are drawn opaque inside the pattern and the whole layer is made faint
 * with `opacity`, so shared edges never double up.
 */
export function HiveBackdrop({ className }: { className?: string }) {
  const id = `comb${useId().replace(/:/g, '')}`;
  const W = 260; // the comb cluster in the top-right corner
  const H = 230;
  const cols = Math.ceil(W / COMB_W);
  const mask: CSSProperties = {
    WebkitMaskImage: 'radial-gradient(100% 100% at 100% 0%, #000 0%, rgb(0 0 0 / 0.7) 45%, transparent 92%)',
    maskImage: 'radial-gradient(100% 100% at 100% 0%, #000 0%, rgb(0 0 0 / 0.7) 45%, transparent 92%)',
  };
  return (
    <svg
      aria-hidden="true"
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      className={`hive-backdrop pointer-events-none absolute top-0 right-0 ${className ?? ''}`}
      style={mask}
    >
      <defs>
        <CombPattern id={id} />
      </defs>
      {HONEY_CELLS.map(([c, r, o]) => {
        const p = cell(cols - 1 - c, r);
        return <polygon key={`${c}-${r}`} points={hexPoints(p.x, p.y, R - 0.5)} fill="var(--honey)" opacity={o} />;
      })}
      <rect width={W} height={H} fill={`url(#${id})`} className="hive-lines" />
    </svg>
  );
}

/**
 * Comb for the inside of the honey Today card: ink outlines over the right part of the card and
 * one softly filled cell. Placed in a layer clipped to the card's rounded shape, so Hachi (who
 * overlaps the card's top edge) is never cut off.
 */
export function HiveCardBackdrop() {
  const id = `combc${useId().replace(/:/g, '')}`;
  const mask = 'linear-gradient(to right, transparent 0%, #000 35%)';
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[24px]">
      <div className="absolute inset-y-0 right-0 w-[55%] text-[#17171a]" style={{ WebkitMaskImage: mask, maskImage: mask }}>
        <svg className="block h-full w-full">
          <defs>
            <CombPattern id={id} />
          </defs>
          <polygon points={hexPoints(COMB_W * 2.5, R + ROW, R - 0.5)} fill="#17171a" opacity="0.06" />
          <rect width="100%" height="100%" fill={`url(#${id})`} opacity="0.09" />
        </svg>
      </div>
    </div>
  );
}

export type CellState = 'saved' | 'today' | 'savedToday' | 'missed';

/**
 * One streak cell: a pointy-top hexagon (an SVG polygon, so outlines follow the shape) with the
 * weekday letter inside, or a plus on today's empty cell. `width` sets the size (38 by default;
 * the height follows the hexagon). `tone="dark"` is for the dark hero: missed cells are faint white
 * outlines and today's ring is white.
 */
export function HiveCell({ state, letter, width = 38, tone = 'light' }: { state: CellState; letter: string; width?: number; tone?: 'light' | 'dark' }) {
  const id = 'hc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const filled = state === 'saved' || state === 'savedToday';
  const dark = tone === 'dark';
  const ring = dark ? '#ffffff' : 'var(--foreground)';
  // saved cells are lit honey with a soft top highlight; missed cells are a quiet honey-tint comb;
  // today's open cell is a dashed honey outline with a plus
  const fill = filled ? `url(#${id})` : state === 'missed' ? (dark ? 'rgb(255 255 255 / 0.08)' : 'var(--muted)') : 'transparent';
  const stroke = state === 'savedToday' ? ring : filled ? 'var(--honey-deep)' : state === 'today' ? 'var(--honey)' : dark ? 'rgb(255 255 255 / 0.16)' : 'var(--input)';
  const h = Math.round((width * 50) / 44);
  const small = width < 30;
  const ink = filled ? '#111113' : state === 'missed' ? (dark ? 'rgb(255 255 255 / 0.5)' : 'var(--faint)') : dark ? '#ffffff' : 'var(--honey-ink)';
  return (
    <span className="relative grid place-items-center" style={{ width, height: h }}>
      <svg width={width} height={h} viewBox="0 0 44 50" aria-hidden="true" className={'hive-cell absolute inset-0 overflow-visible' + (filled ? ' glow-mark' : '')}>
        {filled && (
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--honey-hi)" />
              <stop offset="1" stopColor="var(--honey)" />
            </linearGradient>
          </defs>
        )}
        <polygon
          points="22,2 41,13 41,37 22,48 3,37 3,13"
          fill={fill}
          stroke={stroke}
          strokeWidth={state === 'missed' ? 1.4 : small ? 2.6 : 2.3}
          strokeLinejoin="round"
          strokeDasharray={state === 'today' ? (small ? '4.5 4' : '4 4') : undefined}
        />
        {filled && <polyline points="8,15.5 22,7.5 36,15.5" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <span aria-hidden="true" className={`relative leading-none ${small ? 'text-[10px] font-bold' : 'text-[12px] font-bold'}`} style={{ color: ink }}>
        {state === 'today' ? '+' : letter}
      </span>
    </span>
  );
}
