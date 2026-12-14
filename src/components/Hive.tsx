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

// Streak cell colours that change with the theme, as CSS variables on the cell (literal class
// strings so Tailwind generates them). Saved cells are honey in every theme; today's open cell is
// wax with a dashed ink wall in light, a honey dashed wall in dark; missed cells are quiet grey.
const CELL_LIGHT =
  '[--hc-today-fill:#FFF4D1] [--hc-today-line:#2B1A0E] [--hc-today-depth:#E3C27A] [--hc-today-ink:#111113] [--hc-miss-fill:#f2f2f4] [--hc-miss-line:#b9b9c0] [--hc-miss-depth:#dcdce0] [--hc-miss-ink:#5f5f67] [--hc-ring:#111113]';
const CELL_DARK =
  '[--hc-today-fill:rgb(255_196_46/0.12)] [--hc-today-line:#FFC42E] [--hc-today-depth:rgb(255_196_46/0.4)] [--hc-today-ink:#FFD36B] [--hc-miss-fill:rgb(255_255_255/0.06)] [--hc-miss-line:rgb(255_255_255/0.22)] [--hc-miss-depth:rgb(255_255_255/0.1)] [--hc-miss-ink:rgb(255_255_255/0.55)] [--hc-ring:#ffffff]';
const CELL_AUTO_DARK =
  'dark:[--hc-today-fill:rgb(255_196_46/0.12)] dark:[--hc-today-line:#FFC42E] dark:[--hc-today-depth:rgb(255_196_46/0.4)] dark:[--hc-today-ink:#FFD36B] dark:[--hc-miss-fill:rgb(255_255_255/0.06)] dark:[--hc-miss-line:rgb(255_255_255/0.22)] dark:[--hc-miss-depth:rgb(255_255_255/0.1)] dark:[--hc-miss-ink:rgb(255_255_255/0.55)] dark:[--hc-ring:#ffffff]';

const CELL_HEX = '22,2 41,13 41,37 22,48 3,37 3,13';
const CELL_DEPTH = '22,12 33.3,18.5 33.3,31.5 22,38 10.7,31.5 10.7,18.5'; // the inner line that gives the cell depth
const CELL_RING = '22,-1.9 44.2,11 44.2,39 22,51.9 -0.2,39 -0.2,11'; // today's ring, just outside the wall

/**
 * One streak cell: a pointy-top hexagon (an SVG polygon, so outlines follow the shape) with an
 * outlined wall, an inner depth line and the weekday letter inside, or a plus on today's empty
 * cell. Saved cells are honey with a warm ink wall and a light top edge; today's saved cell also
 * gets a ring. `width` sets the size (38 by default; the height follows the hexagon).
 * `tone="dark"` is for a dark hero in either theme; otherwise the cell follows the app theme.
 */
export function HiveCell({ state, letter, width = 38, tone = 'light' }: { state: CellState; letter: string; width?: number; tone?: 'light' | 'dark' }) {
  const id = 'hc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const filled = state === 'saved' || state === 'savedToday';
  const key = state === 'today' ? 'today' : 'miss';
  const fill = filled ? `url(#${id})` : `var(--hc-${key}-fill)`;
  const stroke = filled ? '#2B1A0E' : `var(--hc-${key}-line)`;
  const depth = filled ? '#E8900E' : `var(--hc-${key}-depth)`;
  const ink = filled ? '#111113' : `var(--hc-${key}-ink)`;
  const h = Math.round((width * 50) / 44);
  const small = width < 30;
  return (
    <span className={`relative grid place-items-center ${tone === 'dark' ? CELL_DARK : `${CELL_LIGHT} ${CELL_AUTO_DARK}`}`} style={{ width, height: h }}>
      <svg width={width} height={h} viewBox="0 0 44 50" aria-hidden="true" className={'hive-cell absolute inset-0 overflow-visible' + (filled ? ' glow-mark' : '')}>
        {filled && (
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFD766" />
              <stop offset="1" stopColor="#F5A51B" />
            </linearGradient>
          </defs>
        )}
        {state === 'savedToday' && <polygon points={CELL_RING} fill="none" stroke="var(--hc-ring)" strokeWidth="1.8" strokeLinejoin="round" />}
        <polygon
          points={CELL_HEX}
          fill={fill}
          stroke={stroke}
          strokeWidth={filled ? 2.4 : state === 'today' ? 2.2 : 1.6}
          strokeLinejoin="round"
          strokeDasharray={state === 'today' ? '4 3.4' : undefined}
        />
        <polygon points={CELL_DEPTH} fill="none" stroke={depth} strokeWidth="1.2" strokeLinejoin="round" />
        {filled && <polyline points="9,15.5 22,8 35,15.5" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <span aria-hidden="true" className={`relative leading-none ${small ? 'text-[10px] font-bold' : 'text-[12px] font-bold'}`} style={{ color: ink }}>
        {state === 'today' ? '+' : letter}
      </span>
    </span>
  );
}
