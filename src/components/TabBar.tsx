import type { CSSProperties } from 'react';
import { setTab, useUI, type Tab } from '../lib/ui';
import { NavIcon, type NavIconName } from './Icon';
import { cx, tap } from './ui';
import { t, type Key } from '../lib/i18n';
import '../styles/tabbar.css';

type Slot = { id: Tab; icon: NavIconName; label: Key };

const TABS: Slot[] = [
  { id: 'home', icon: 'home', label: 'tab.home' },
  { id: 'savings', icon: 'wallet', label: 'tab.savings' },
  { id: 'track', icon: 'plan', label: 'tab.track' },
  { id: 'coach', icon: 'bee', label: 'tab.coach' },
];

/**
 * Tab bar: a compact white capsule centred above the safe area, four icon-only tabs (each named for
 * screen readers). An ink disc springs to the active tab, and that tab's glyph turns from a grey
 * Phosphor outline into its solid white form (inverted in dark mode). A faint, short fade in the
 * ground colour sits under the bar's lower half; content above it stays crisp.
 */
export function TabBar() {
  const { tab } = useUI();
  const active = Math.max(0, TABS.findIndex((s) => s.id === tab));

  return (
    <>
      {/* Hachi's composer has its own solid ground above the bar */}
      {tab !== 'coach' && <span className="tb-fade" aria-hidden="true" />}
      <nav aria-label="Main" className="tb" style={{ '--tb-n': TABS.length, '--tb-i': active } as CSSProperties}>
        <span className="tb-dot" aria-hidden="true" />
        {TABS.map((sl, k) => {
          const on = k === active;
          return (
            <button
              key={sl.id}
              type="button"
              onClick={() => {
                if (on) return;
                tap();
                setTab(sl.id);
              }}
              className={cx('tb-tab', on && 'tb-tab-on')}
              aria-current={on ? 'page' : undefined}
              aria-label={t(sl.label)}
            >
              <span className="tb-glyph" aria-hidden="true">
                <NavIcon name={sl.icon} className="tb-line" />
                <NavIcon name={sl.icon} active className="tb-solid" />
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
