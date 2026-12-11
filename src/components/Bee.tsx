import { useId } from 'react';
import { t } from '../lib/i18n';
import { cx } from './ui';
import { HachiDefs, HachiHead, Wing, type Mood } from './HachiParts';

const ARM = '#F5A51B';

/**
 * Hachi peeking over an edge, hands gripping it. The bottom of the drawing (y = 92 on the
 * 120×100 grid) is the edge line: place the component so that line sits on the card's top
 * border. The head bobs, blinks and glances around while the hands stay put; `rise` plays the
 * pop-up-from-behind entrance.
 */
export function BeePeek({ width = 104, mood = 'happy', rise = false, animate = true, className, delay = 0 }: { width?: number; mood?: Mood; rise?: boolean; animate?: boolean; className?: string; delay?: number }) {
  const id = useId().replace(/:/g, '');
  const a = (c: string) => (animate ? c : undefined);
  return (
    <svg width={width} height={(width * 100) / 120} viewBox="0 0 120 100" className={className} role="img" aria-label={t('mascot.label')} style={{ overflow: 'visible' }}>
      <defs>
        <HachiDefs id={id} />
        <clipPath id={`pe${id}`}>
          <rect x="-30" y="-40" width="180" height="132" />
        </clipPath>
      </defs>

      {/* everything above the edge; the head can slide down behind it */}
      <g clipPath={`url(#pe${id})`}>
        <g className={cx(rise && 'peek-rise')} style={rise ? { animationDelay: `${delay}ms` } : undefined}>
          <g className={a('peek-bob')}>
            <g className={a('peek-wing-l')}>
              <Wing id={id} cx={22} cy={68} rx={13} ry={19} rot={-38} />
            </g>
            <g className={a('peek-wing-r')}>
              <Wing id={id} cx={98} cy={68} rx={13} ry={19} rot={38} />
            </g>
            <HachiHead id={id} hx={60} hy={72} mood={mood} animate={animate} />
          </g>
        </g>
      </g>

      {/* hands on the edge (in front of whatever Hachi is peeking over) */}
      <g className={cx(rise && 'peek-hands')} style={rise ? { animationDelay: `${delay + 260}ms` } : undefined}>
        {[33, 87].map((x) => (
          <g key={x}>
            <ellipse cx={x} cy="93" rx="9.5" ry="6.2" fill={ARM} />
            <ellipse cx={x - 1.5} cy="91" rx="5.6" ry="2.4" fill="#FFE08A" opacity=".75" />
            <path d={`M${x - 3.3} 92.6v4.2M${x + 3.3} 92.6v4.2`} stroke="#B86F05" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/**
 * Hachi's bee house: a soft white skep hive with an arched door, drawn in the app's
 * indigo tints (no gold) so it sits well on light cards and on the dark splash.
 */
export function Hive({ size = 96, className, glow = false }: { size?: number; className?: string; glow?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`hv${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".6" stopColor="#E7EAFF" />
          <stop offset="1" stopColor="#C7CDFE" />
        </linearGradient>
        <clipPath id={`hc${id}`}>
          <path d="M17 86 C 12 60, 27 20, 50 18 C 73 20, 88 60, 83 86 Z" />
        </clipPath>
      </defs>
      {glow && <circle cx="50" cy="56" r="44" fill="#9B7BFF" opacity=".25" />}
      <ellipse cx="50" cy="93" rx="38" ry="4.5" fill="#000" opacity=".14" />
      <rect x="44" y="11" width="12" height="9" rx="3" fill="#C7CDFE" />
      <path d="M17 86 C 12 60, 27 20, 50 18 C 73 20, 88 60, 83 86 Z" fill={`url(#hv${id})`} />
      <g clipPath={`url(#hc${id})`} stroke="#A5B4FC" strokeWidth="3.2" strokeLinecap="round" fill="none">
        <path d="M20 34 Q50 40 80 34" />
        <path d="M14 50 Q50 57 86 50" />
        <path d="M12 66 Q50 74 88 66" />
        <path d="M12 80 Q50 88 88 80" opacity=".8" />
      </g>
      <path d="M30 30 C 34 24, 40 21, 46 20" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".9" />
      <path d="M40 86 V77 a10 10 0 0 1 20 0 V86 Z" fill="#3B2A80" />
      <rect x="10" y="85" width="80" height="7" rx="3.5" fill="#A5B4FC" />
    </svg>
  );
}

/**
 * Hachi sitting on an edge: body resting on it, legs dangling in front and swinging, hands
 * on the ledge (one waves when excited). The edge line is y = 118 on the 120×150 grid; place
 * the component so that line sits on the card's top border.
 */
export function HachiSit({ width = 132, mood = 'happy', animate = true, className }: { width?: number; mood?: Mood; animate?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '');
  const a = (c: string) => (animate ? c : undefined);
  const cheer = mood === 'excited' || mood === 'proud';
  return (
    <svg width={width} height={(width * 150) / 120} viewBox="0 0 120 150" className={className} role="img" aria-label={t('mascot.label')} style={{ overflow: 'visible' }}>
      <defs>
        <HachiDefs id={id} />
        <clipPath id={`sb${id}`}>
          <ellipse cx="60" cy="100" rx="25" ry="21" />
        </clipPath>
      </defs>

      {/* legs dangle in front of the card, below the edge */}
      {[
        { x: 52, cls: 'sit-leg-l' },
        { x: 68, cls: 'sit-leg-r' },
      ].map((l) => (
        <g key={l.x} className={a(l.cls)}>
          <path d={`M${l.x} 114 L${l.x + (l.x < 60 ? -2 : 2)} 134`} stroke="#F5A51B" strokeWidth="6" strokeLinecap="round" />
          <ellipse cx={l.x + (l.x < 60 ? -3 : 3)} cy="136" rx="5.6" ry="3.8" fill="#231A3D" />
        </g>
      ))}

      <g className={a('sit-sway')}>
        <g className={a('hachi-wing-l')}>
          <Wing id={id} cx={24} cy={60} rx={14} ry={21} rot={-34} />
          <Wing id={id} cx={28} cy={86} rx={9} ry={13} rot={-62} />
        </g>
        <g className={a('hachi-wing-r')}>
          <Wing id={id} cx={96} cy={60} rx={14} ry={21} rot={34} />
          <Wing id={id} cx={92} cy={86} rx={9} ry={13} rot={62} />
        </g>

        <ellipse cx="60" cy="100" rx="25" ry="21" fill={`url(#hd${id})`} />
        <g clipPath={`url(#sb${id})`}>
          <path d="M30 97 Q60 106 90 97 L90 105 Q60 114 30 105 Z" fill="#231A3D" />
          <path d="M32 111 Q60 119 88 111 L88 119 Q60 127 32 119 Z" fill="#231A3D" />
          <ellipse cx="52" cy="90" rx="9" ry="4" fill="#fff" opacity=".35" />
        </g>

        <HachiHead id={id} hx={60} hy={54} mood={mood} animate={animate} />
      </g>

      {/* hands on the ledge; the right one waves when cheering */}
      <ellipse cx="36" cy="117" rx="7" ry="4.6" fill="#F5A51B" />
      {cheer ? (
        <g className={a('sit-wave')}>
          <ellipse cx="88" cy="88" rx="5" ry="8.5" transform="rotate(35 88 88)" fill="#F5A51B" />
        </g>
      ) : (
        <ellipse cx="84" cy="117" rx="7" ry="4.6" fill="#F5A51B" />
      )}
    </svg>
  );
}

/**
 * Hachi standing and waving: fuzzy two-part body, big glossy eyes, shimmering wings and a
 * small leather coin pouch on a strap (its savings signature). Used as the Home hero.
 * Drawn on a 120×150 grid; `width` sets the size.
 */
export function HachiStand({ width = 124, mood = 'happy', animate = true, className }: { width?: number; mood?: Mood; animate?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '');
  const a = (c: string) => (animate ? c : undefined);
  return (
    <svg width={width} height={(width * 150) / 120} viewBox="0 0 120 150" className={className} role="img" aria-label={t('mascot.label')} style={{ overflow: 'visible' }}>
      <defs>
        <HachiDefs id={id} />
        <clipPath id={`st${id}`}>
          <ellipse cx="60" cy="108" rx="26" ry="24" />
        </clipPath>
        <linearGradient id={`pu${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D69A5C" />
          <stop offset="1" stopColor="#A86A33" />
        </linearGradient>
      </defs>

      <ellipse cx="60" cy="145" rx="30" ry="4.5" fill="#000" opacity=".12" />

      <g className={a('stand-breathe')}>
        {/* wings */}
        <g className={a('stand-wing-l')}>
          <Wing id={id} cx={26} cy={70} rx={15} ry={22} rot={-30} />
          <Wing id={id} cx={30} cy={96} rx={9.5} ry={14} rot={-60} />
        </g>
        <g className={a('stand-wing-r')}>
          <Wing id={id} cx={94} cy={70} rx={15} ry={22} rot={30} />
          <Wing id={id} cx={90} cy={96} rx={9.5} ry={14} rot={60} />
        </g>

        {/* legs and little boots */}
        <path d="M51 128 L49 138" stroke="#E8900E" strokeWidth="6" strokeLinecap="round" />
        <path d="M69 128 L71 138" stroke="#E8900E" strokeWidth="6" strokeLinecap="round" />
        <ellipse cx="47.5" cy="140.5" rx="7.4" ry="4.4" fill="#231A3D" />
        <ellipse cx="72.5" cy="140.5" rx="7.4" ry="4.4" fill="#231A3D" />

        {/* fuzzy striped body */}
        <ellipse cx="60" cy="108" rx="26" ry="24" fill={`url(#hd${id})`} />
        <g clipPath={`url(#st${id})`}>
          <path d="M30 103 Q60 113 90 103 L90 111 Q60 121 30 111 Z" fill="#231A3D" />
          <path d="M32 118 Q60 127 88 118 L88 126 Q60 135 32 126 Z" fill="#231A3D" />
          <ellipse cx="51" cy="95" rx="9" ry="4.6" fill="#fff" opacity=".32" />
        </g>
        <ellipse cx="60" cy="108" rx="26" ry="24" fill="none" stroke="#FFE08A" strokeWidth="2.6" strokeDasharray="0.1 3.4" strokeLinecap="round" opacity=".9" />

        {/* coin pouch on a strap */}
        <path d="M43 89 C 54 98, 66 108, 78 118" stroke="#7A4A1F" strokeWidth="3" fill="none" strokeLinecap="round" />
        <g transform="rotate(-8 80 121)">
          <rect x="71" y="113" width="18" height="15" rx="4.5" fill={`url(#pu${id})`} />
          <path d="M71 118 Q80 124 89 118 L89 117 Q89 113 84.5 113 L75.5 113 Q71 113 71 117 Z" fill="#8E5626" />
          <circle cx="80" cy="121" r="3.4" fill="#FFD45A" stroke="#B57B12" strokeWidth=".9" />
        </g>

        {/* arms: left on the strap, right waving */}
        <ellipse cx="38" cy="100" rx="5.2" ry="8.6" transform="rotate(22 38 100)" fill="#F5A51B" />
        <g className={a('stand-wave')}>
          <ellipse cx="88" cy="82" rx="5.2" ry="9.2" transform="rotate(38 88 82)" fill="#F5A51B" />
        </g>

        <HachiHead id={id} hx={60} hy={52} mood={mood} animate={animate} />
      </g>
    </svg>
  );
}

/**
 * Soft honey-meadow backdrop for the Home header: warm sky, two rolling hills with tiny
 * flowers and a distant hive. Fades into the page at the bottom. Purely decorative.
 */
export function MeadowScene({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  const flowers = [
    [36, 214, 1], [70, 228, 0], [118, 220, 1], [168, 236, 0], [214, 226, 1], [262, 238, 0], [306, 222, 1], [352, 232, 0], [94, 246, 0], [238, 250, 1], [330, 252, 0], [150, 254, 1],
  ];
  return (
    <svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMin slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--meadow-sky)' }} />
          <stop offset="1" style={{ stopColor: 'var(--bg)' }} />
        </linearGradient>
        <linearGradient id={`fade${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset=".55" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        <mask id={`m${id}`}>
          <rect width="390" height="300" fill={`url(#fade${id})`} />
        </mask>
      </defs>
      <g mask={`url(#m${id})`}>
        <rect width="390" height="300" fill={`url(#sky${id})`} />
        <circle cx="318" cy="64" r="70" style={{ fill: 'var(--meadow-sun)' }} opacity=".22" />
        <circle cx="318" cy="64" r="34" style={{ fill: 'var(--meadow-sun)' }} opacity=".35" />
        <path d="M0 196 C 70 160, 140 168, 210 186 S 330 170, 390 158 V300 H0 Z" style={{ fill: 'var(--hill-back)' }} />
        {/* distant hive on the far hill */}
        <g transform="translate(300 150)" opacity=".75">
          <path d="M-12 18 C -14 6, -8 -6, 0 -7 C 8 -6, 14 6, 12 18 Z" fill="#F3D79A" />
          <path d="M-12 6 H12 M-13 12 H13" stroke="#E2BC6E" strokeWidth="1.6" />
          <path d="M-3 18 V14 a3 3 0 0 1 6 0 V18 Z" fill="#8E6A2A" />
          <rect x="-15" y="17.5" width="30" height="3" rx="1.5" fill="#D7C08A" />
        </g>
        <path d="M0 224 C 90 196, 170 206, 250 222 S 350 214, 390 206 V300 H0 Z" style={{ fill: 'var(--hill-front)' }} />
        {flowers.map(([x, y, kind], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <circle r="3.4" fill={kind ? '#FFFFFF' : '#FFE08A'} />
            <circle r="1.3" fill={kind ? '#F5B83D' : '#E8900E'} />
          </g>
        ))}
      </g>
    </svg>
  );
}
