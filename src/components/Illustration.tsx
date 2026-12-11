/**
 * Simple flat illustrations for onboarding and empty states: navy line work on soft tints,
 * in the spirit of minimal fintech onboarding art. Colors follow the theme variables.
 */
export function SavingsArt({ size = 220 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 220 220" fill="none" aria-hidden="true">
      <circle cx="110" cy="110" r="96" fill="var(--muted)" />
      {/* phone */}
      <rect x="66" y="40" width="88" height="148" rx="16" fill="var(--card)" stroke="var(--primary)" strokeWidth="3" />
      <rect x="96" y="48" width="28" height="5" rx="2.5" fill="var(--primary)" opacity=".2" />
      {/* balance block */}
      <rect x="78" y="64" width="64" height="30" rx="8" fill="var(--primary)" />
      <rect x="86" y="72" width="22" height="4" rx="2" fill="#fff" opacity=".6" />
      <rect x="86" y="81" width="36" height="6" rx="3" fill="#fff" />
      {/* growth bars */}
      <rect x="82" y="138" width="12" height="20" rx="3" fill="var(--primary)" opacity=".25" />
      <rect x="99" y="126" width="12" height="32" rx="3" fill="var(--primary)" opacity=".5" />
      <rect x="116" y="110" width="12" height="48" rx="3" fill="var(--primary)" />
      <path d="M84 120 L104 108 L118 112 L136 96" stroke="var(--success)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="136" cy="96" r="4" fill="var(--success)" />
      <rect x="80" y="168" width="60" height="8" rx="4" fill="var(--muted)" />
      {/* coin */}
      <g>
        <circle cx="168" cy="70" r="20" fill="var(--card)" stroke="var(--primary)" strokeWidth="3" />
        <path d="M163 62h7a5 5 0 0 1 0 10h-7v-10zM163 72v8M160 66h14M160 70h14" stroke="var(--primary)" strokeWidth="2.4" strokeLinecap="round" />
      </g>
      {/* check badge */}
      <g>
        <circle cx="52" cy="148" r="16" fill="var(--success)" />
        <path d="m45 148 5 5 9-10" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function ReminderArt({ size = 160 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" fill="none" aria-hidden="true">
      <circle cx="80" cy="80" r="70" fill="var(--muted)" />
      <g>
        <path d="M80 36a26 26 0 0 0-26 26v18l-8 14h68l-8-14V62a26 26 0 0 0-26-26z" fill="var(--card)" stroke="var(--primary)" strokeWidth="3" strokeLinejoin="round" />
        <path d="M70 102a10 10 0 0 0 20 0" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" />
      </g>
      <circle cx="104" cy="48" r="11" fill="var(--destructive)" />
      <path d="M104 43v6M104 53v.01" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
