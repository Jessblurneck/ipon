import { useCallback, useEffect, useState } from 'react';
import { useApp, onBadges, getState } from './lib/store';
import { handleBack, toast, useUI, type Route } from './lib/ui';
import { onBackButton, haptic } from './lib/native';
import { playSound } from './lib/fx';
import { t } from './lib/i18n';
import { TabBar } from './components/TabBar';
import { Toasts, ConfirmDialog, CelebrationOverlay } from './components/Overlays';
import { Splash } from './components/Splash';
import { Home } from './screens/Home';
import { Savings, GoalDetail } from './screens/Goals';
import { FundDetail, FundEditorSheet } from './screens/Funds';
import { Track, DaySheet, History } from './screens/Track';
import { Coach } from './screens/Coach';
import { Calculator } from './screens/Tools';
import { Challenges, ChallengeSheet } from './screens/Challenges';
import { Profile } from './screens/Profile';
import { Onboarding } from './screens/Onboarding';
import { QuickSaveSheet } from './screens/QuickSave';
import { GoalEditorSheet } from './screens/GoalEditor';
import { StatSheet } from './screens/StatSheet';
import { Stats } from './screens/Stats';

const THEME_COLOR = { light: '#F5F5F7', dark: '#0B0B0C' };

function useTheme() {
  const { settings } = useApp();
  const [sysDark, setSysDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const fn = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq?.addEventListener('change', fn);
    return () => mq?.removeEventListener('change', fn);
  }, []);
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && sysDark);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? THEME_COLOR.dark : THEME_COLOR.light);
  }, [dark]);
}

function Page({ route }: { route: Route }) {
  switch (route.name) {
    case 'goal':
      return <GoalDetail id={route.id} />;
    case 'fund':
      return <FundDetail id={route.id} />;
    case 'history':
      return <History />;
    case 'calculator':
      return <Calculator />;
    case 'challenges':
      return <Challenges />;
    case 'profile':
      return <Profile />;
    case 'stats':
      return <Stats />;
  }
}

export default function App() {
  useTheme();
  const s = useApp();
  const ui = useUI();
  const [booting, setBooting] = useState(true);
  const endBoot = useCallback(() => setBooting(false), []);

  useEffect(() => {
    onBadges((badges) => {
      const st = getState().settings;
      // the bells ring with the first badge toast, after the save sound has finished
      playSound('badge', st.sound, getState().txs.length ? 1.8 : 0);
      void haptic('success', st.haptics);
      badges.forEach((b, i) => setTimeout(() => toast({ text: t('badge.unlocked', { name: b.title }), sub: b.desc(), icon: b.icon, tone: 'badge' }, 3600), i * 900 + (getState().txs.length ? 1800 : 0)));
    });
    let off: (() => void) | undefined;
    void onBackButton(handleBack).then((fn) => (off = fn));
    // Escape = back on desktop/web
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleBack();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      off?.();
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <>
      {!s.onboarded ? (
        <div className="app-frame">
          <Onboarding />
          <Toasts />
        </div>
      ) : (
        <div className="app-frame">
          {/* Everything under a sheet: shrinks back and dims while a sheet is open (iOS stacked sheet). */}
          <div className="app-stage">
          <main key={ui.tab} className={ui.tab === 'coach' ? 'absolute inset-0' : 'scroll'}>
            {ui.tab === 'home' && <Home />}
            {ui.tab === 'savings' && <Savings />}
            {ui.tab === 'track' && <Track />}
            {ui.tab === 'coach' && <Coach />}
          </main>
          <TabBar />

          {ui.stack.map((r, i) => (
            <div
              key={`${r.name}-${i}`}
              className="scroll z-30 bg-background"
            >
              <Page route={r} />
            </div>
          ))}
          {/* solid ground colour behind the status bar: scrolled content never runs under the clock */}
          <div className="status-band" aria-hidden="true" />
          </div>

          <QuickSaveSheet />
          <GoalEditorSheet />
          <FundEditorSheet />
          <DaySheet />
          <StatSheet />
          <ChallengeSheet />
          <CelebrationOverlay />
          <ConfirmDialog />
          <Toasts />
        </div>
      )}
      {booting && <Splash onDone={endBoot} />}
    </>
  );
}
