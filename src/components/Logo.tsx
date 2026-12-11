import HACHI_HEAD from '../assets/logo/hachi-head.png';

/**
 * IPON's app icon: Hachi's head (green cap, curly antennae, big brown eyes) on a warm honey
 * tile with a faint honeycomb, the same pointy-top cells the launch screen builds.
 *
 * The head is cut from the real mascot art, not redrawn, so the icon is true to Hachi:
 * src/assets/logo/hachi-head.png is a 192x198 px crop of src/assets/hachi/proud.webp
 * (offset 48,4) with the neck, shirt collar and wing masked off.
 *
 * Everything sits on a 120-unit grid. Used by scripts/make-icons.tsx (`npm run icons`).
 */
export const LOGO = {
  honeyLight: '#FFC94A', // tile centre glow
  honey: '#F59E00', // tile edge, close to --honey
  comb: '#FFF3D1', // honeycomb lines (--honey-soft)
  shadow: '#7A4500', // soft drop shadow under the head
  ink: '#16140F', // splash / launch-screen background
} as const;

/** Native size of the head crop, in pixels. */
export const HEAD = { href: HACHI_HEAD, w: 192, h: 198 } as const;

/** Pointy-top honeycomb covering the 120 grid (cell radius 13). */
const COMB_PATH = (() => {
  const r = 13;
  const dx = Math.sqrt(3) * r;
  const dy = 1.5 * r;
  let d = '';
  for (let row = -1; row < 120 / dy + 2; row++) {
    for (let col = -1; col < 120 / dx + 2; col++) {
      const cx = col * dx + (row % 2 ? dx / 2 : 0);
      const cy = row * dy;
      const pts = Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
      });
      d += `M${pts.join('L')}Z`;
    }
  }
  return d;
})();

/** Full-bleed honey background (120x120): radial glow behind the head plus the honeycomb. */
export function LogoBackground({ id = 'logo' }: { id?: string }) {
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-bg`} cx="50%" cy="38%" r="75%">
          <stop offset="0" stopColor={LOGO.honeyLight} />
          <stop offset="1" stopColor={LOGO.honey} />
        </radialGradient>
      </defs>
      <rect width="120" height="120" fill={`url(#${id}-bg)`} />
      <path d={COMB_PATH} fill="none" stroke={LOGO.comb} strokeOpacity=".28" strokeWidth="1.4" strokeLinejoin="round" />
    </g>
  );
}

/**
 * Hachi's head, optically centred in the 120 grid at the given height (in grid units).
 * The crop's box includes the antennae on the left, so it is nudged left and down a touch
 * to put the face, not the box, in the middle.
 */
export function LogoMark({ height = 78, shadow = true, id = 'logo' }: { height?: number; shadow?: boolean; id?: string }) {
  const h = height;
  const w = (h * HEAD.w) / HEAD.h;
  const x = (120 - w) / 2 - 0.031 * h;
  const y = (120 - h) / 2 + 0.019 * h;
  return (
    <g>
      {shadow && (
        <defs>
          <filter id={`${id}-shadow`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy={(h * 0.028).toFixed(2)} stdDeviation={(h * 0.03).toFixed(2)} floodColor={LOGO.shadow} floodOpacity=".35" />
          </filter>
        </defs>
      )}
      <image
        href={HEAD.href}
        x={x.toFixed(2)}
        y={y.toFixed(2)}
        width={w.toFixed(2)}
        height={h.toFixed(2)}
        preserveAspectRatio="none"
        filter={shadow ? `url(#${id}-shadow)` : undefined}
      />
    </g>
  );
}

/** Rounded honey tile + Hachi's head, e.g. for in-app use of the app icon. */
export function LogoTile({ size = 48, radius = 27, id = 'logo-tile' }: { size?: number; radius?: number; id?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <clipPath id={`${id}-clip`}>
          <rect width="120" height="120" rx={radius} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <LogoBackground id={id} />
        <LogoMark id={id} />
      </g>
    </svg>
  );
}
