import type { AppState } from './types';
import { goalStats, streakInfo, totals } from './calc';
import { money } from './format';
import { t, type Key } from './i18n';
import type { IconName } from '../components/Icon';

export interface Badge {
  id: string;
  /** outline icon from the app set (was an emoji before the black-and-white icon pass) */
  icon: IconName;
  /** localized at read time */
  readonly title: string;
  desc: () => string;
  test: (s: AppState, d: Derived) => boolean;
}

interface Derived {
  total: number;
  streakBest: number;
  maxPct: number;
  completed: number;
  efSaved: number;
}

function derive(s: AppState): Derived {
  const live = s.goals.filter((g) => !g.archived);
  const stats = live.map((g) => ({ g, st: goalStats(g, s.txs) }));
  const ef = stats.find((x) => x.g.kind === 'emergency');
  return {
    total: totals(s).total,
    streakBest: streakInfo(s.txs).best,
    maxPct: Math.max(0, ...stats.filter((x) => x.g.target > 0).map((x) => x.st.pct)),
    completed: s.goals.filter((g) => g.completedAt).length,
    efSaved: ef?.st.saved ?? 0,
  };
}

function badge(id: string, icon: IconName, desc: () => string, test: Badge['test']): Badge {
  return {
    id,
    icon,
    get title() {
      return t(`badge.${id}` as Key);
    },
    desc,
    test,
  };
}

export const BADGES: Badge[] = [
  badge('first_save', 'coins', () => t('badge.first_save.desc'), (s) => s.txs.some((x) => x.type === 'deposit' && !x.initial)),
  badge('streak_3', 'flame', () => t('badge.streak.desc', { n: 3 }), (_, d) => d.streakBest >= 3),
  badge('streak_7', 'zap', () => t('badge.streak.desc', { n: 7 }), (_, d) => d.streakBest >= 7),
  badge('streak_30', 'crown', () => t('badge.streak.desc', { n: 30 }), (_, d) => d.streakBest >= 30),
  badge('halfway', 'halfway', () => t('badge.halfway.desc'), (_, d) => d.maxPct >= 50),
  badge('goal_done', 'trophy', () => t('badge.goal_done.desc'), (_, d) => d.completed >= 1),
  badge('total_1k', 'banknote', () => t('badge.total.desc', { amount: money(1000) }), (_, d) => d.total >= 1000),
  badge('total_10k', 'gem', () => t('badge.total.desc', { amount: money(10000) }), (_, d) => d.total >= 10000),
  badge('total_100k', 'rocket', () => t('badge.total.desc', { amount: money(100000) }), (_, d) => d.total >= 100000),
  badge('planner', 'map', () => t('badge.planner.desc'), (s) => s.goals.filter((g) => !g.archived).length >= 3),
  badge('safety_net', 'lifeBuoy', () => t('badge.safety_net.desc'), (_, d) => d.efSaved > 0),
  badge('one_month', 'shield', () => t('badge.one_month.desc'), (s, d) => s.settings.monthlyExpenses > 0 && d.efSaved >= s.settings.monthlyExpenses),
  badge('challenger', 'target', () => t('badge.challenger.desc'), (s) => s.challenges.length > 0),
  badge('no_spend_7', 'leaf', () => t('badge.no_spend_7.desc'), (s) => s.noSpend.length >= 7),
  badge('early_bird', 'sunrise', () => t('badge.early_bird.desc'), (s) => s.txs.some((x) => x.type === 'deposit' && !x.initial && new Date(x.date).getHours() < 8)),
];

export function newlyUnlocked(s: AppState): Badge[] {
  const d = derive(s);
  return BADGES.filter((b) => !s.badges[b.id] && b.test(s, d));
}

const LEVELS = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200, 4000];

export function xpOf(s: AppState): number {
  const deposits = s.txs.filter((x) => x.type === 'deposit' && !x.initial).length;
  const days = new Set(s.txs.filter((x) => x.type === 'deposit' && !x.initial).map((x) => x.date.slice(0, 10))).size;
  return deposits * 10 + days * 5 + Object.keys(s.badges).length * 40 + s.goals.filter((g) => g.completedAt).length * 150 + s.noSpend.length * 5;
}

export function levelOf(s: AppState) {
  const xp = xpOf(s);
  let i = 0;
  while (i < LEVELS.length - 1 && xp >= LEVELS[i + 1]) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1] ?? cur + 1000;
  return { level: i + 1, title: t(`level.${i + 1}` as Key), xp, into: xp - cur, need: next - cur, pct: Math.min(100, ((xp - cur) / (next - cur)) * 100) };
}
