import { useId } from 'react';
import { t } from '../lib/i18n';
import { HachiDefs, HachiHead, INK, Wing, type Mood } from './HachiParts';

export type { Mood };

/**
 * Hachi — IPON's mascot: a chubby honeybee with a big head, glossy indigo eyes and
 * shimmering wings. Pure SVG + CSS: hover bob, wing flutter, curling antennae, blinking,
 * glancing around. Drawn on a 120×140 grid; `size` is the width.
 */
export function Mascot({ size = 96, mood = 'happy', animate = true, className = '', squish = false }: { size?: number; mood?: Mood; animate?: boolean; className?: string; squish?: boolean }) {
  const id = useId().replace(/:/g, '');
  const a = (c: string) => (animate ? c : undefined);
  const cheer = mood === 'excited' || mood === 'proud';
  return (
    <svg width={size} height={(size * 140) / 120} viewBox="0 0 120 140" className={className} role="img" aria-label={t('mascot.label')} style={{ overflow: 'visible' }}>
      <defs>
        <HachiDefs id={id} />
        <clipPath id={`bd${id}`}>
          <ellipse cx="60" cy="102" rx="25" ry="22" />
        </clipPath>
      </defs>

      <ellipse cx="60" cy="135" rx="24" ry="4" fill="#3B2A80" opacity=".14" className={a('hachi-shadow')} />

      <g className={a('hachi-bob')}>
        <g className={squish ? 'hachi-squish' : undefined}>
          {/* wings behind everything */}
          <g className={a('hachi-wing-l')}>
            <Wing id={id} cx={24} cy={60} rx={14} ry={21} rot={-34} />
            <Wing id={id} cx={28} cy={86} rx={9} ry={13} rot={-62} />
          </g>
          <g className={a('hachi-wing-r')}>
            <Wing id={id} cx={96} cy={60} rx={14} ry={21} rot={34} />
            <Wing id={id} cx={92} cy={86} rx={9} ry={13} rot={62} />
          </g>

          {/* stinger, body and stripes */}
          <path d="M55.5 121 L60 131 L64.5 121 Z" fill={INK} />
          <ellipse cx="60" cy="102" rx="25" ry="22" fill={`url(#hd${id})`} />
          <g clipPath={`url(#bd${id})`}>
            <path d="M30 99 Q60 108 90 99 L90 107 Q60 116 30 107 Z" fill={INK} />
            <path d="M32 113 Q60 121 88 113 L88 121 Q60 129 32 121 Z" fill={INK} />
            <ellipse cx="52" cy="92" rx="9" ry="4" fill="#fff" opacity=".35" />
          </g>

          {/* arms: at rest by the body, up and waving when cheering */}
          {cheer ? (
            <>
              <g className={a('hachi-wave')}>
                <ellipse cx="31" cy="84" rx="5" ry="8.5" transform="rotate(-38 31 84)" fill="#F5A51B" />
              </g>
              <ellipse cx="89" cy="84" rx="5" ry="8.5" transform="rotate(38 89 84)" fill="#F5A51B" />
            </>
          ) : (
            <>
              <ellipse cx="36" cy="104" rx="5" ry="8" transform="rotate(28 36 104)" fill="#F5A51B" />
              <ellipse cx="84" cy="104" rx="5" ry="8" transform="rotate(-28 84 104)" fill="#F5A51B" />
            </>
          )}

          <HachiHead id={id} hx={60} hy={54} mood={mood} animate={animate} />
        </g>
      </g>
      {mood === 'sleepy' && (
        <text x="98" y="30" fontSize="14" fontWeight="800" fill="currentColor" opacity=".5">
          z
        </text>
      )}
    </svg>
  );
}

/** A peso coin in the app's indigo (no gold), used for small savings flourishes. */
export function Coin({ size = 44, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" className={className} aria-hidden="true">
      <circle cx="22" cy="23" r="20" fill="#5532E6" />
      <circle cx="22" cy="21" r="20" fill="#7C5CFC" />
      <circle cx="22" cy="21" r="15" fill="none" stroke="#C4B5FD" strokeWidth="2" />
      <text x="22" y="28" textAnchor="middle" fontSize="19" fontWeight="900" fill="#fff" fontFamily="Arial, sans-serif">
        ₱
      </text>
    </svg>
  );
}
