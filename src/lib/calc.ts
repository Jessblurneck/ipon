import type { AppState, Goal, Tx } from './types';
import { addDays, dayKey, diffDays, fromKey, startOfDay } from './dates';
import { t } from './i18n';

/** Round UP to the centavo so a plan never falls short (₱42,000 / 180 = ₱233.34) */
export const roundUp = (n: number) => Math.ceil(n * 100 - 1e-6) / 100;
export const signed = (t: Tx) => (t.type === 'deposit' ? t.amount : -t.amount);

export function savedByGoal(txs: Tx[]): Record<string, number> {
  const m: Record<string, number> = {};
  for (const t of txs) m[t.goalId] = (m[t.goalId] ?? 0) + signed(t);
  return m;
}

export function goalSaved(goalId: string, txs: Tx[]): number {
  let s = 0;
  for (const t of txs) if (t.goalId === goalId) s += signed(t);
  return Math.max(0, s);
}

// ───────────────────────── alkansya (sealed coin bank) ─────────────────────────

/** Any alkansya, sealed or already broken open. */
export const isAlkansya = (g: Goal) => !!g.seal;
/** A sealed alkansya: its balance and its drops' amounts are hidden everywhere. */
export const isSealed = (g: Goal) => !!g.seal && !g.seal.brokenAt;
/** An alkansya that has been broken open: a finished goal with its full amount. */
export const isBroken = (g: Goal) => !!g.seal?.brokenAt;
/** A sealed alkansya whose opening day has come: it opens with one tap, no confirmations. */
export const isReady = (g: Goal, now = new Date()) => isSealed(g) && !!g.seal && dayKey(now) >= g.seal.opensOn;
/** The sealed alkansyas still in use (not archived): the ones a total leaves out. */
export const sealedGoals = (s: AppState) => s.goals.filter((g) => !g.archived && isSealed(g));
/** Days until a sealed alkansya opens (0 on and after its opening day). */
export const daysToOpen = (g: Goal, now = new Date()) => (g.seal ? Math.max(0, diffDays(fromKey(g.seal.opensOn), startOfDay(now))) : 0);
/** How far a sealed alkansya is from its start to its opening day, 0..100 (time only, never money). */
export function sealProgress(g: Goal, now = new Date()) {
  if (!g.seal) return 0;
  const total = Math.max(1, diffDays(fromKey(g.seal.opensOn), startOfDay(g.createdAt)));
  return Math.min(100, Math.max(0, (diffDays(startOfDay(now), startOfDay(g.createdAt)) / total) * 100));
}
/** Drops (deposits) into a pocket: a count only, which never reveals an amount. */
export const dropCount = (goalId: string, txs: Tx[]) => txs.filter((t) => t.goalId === goalId && t.type === 'deposit').length;

export type GoalStatus = 'done' | 'ontrack' | 'behind' | 'open' | 'new';

export interface GoalStats {
  saved: number;
  remaining: number;
  pct: number;
  done: boolean;
  daysLeft: number | null;
  daily: number | null;
  weekly: number | null;
  monthly: number | null;
  /** average net saved per day recently */
  pace: number | null;
  eta: Date | null;
  status: GoalStatus;
  /** + = ahead of deadline by N days, − = behind */
  aheadDays: number | null;
  savedToday: number;
  /** a sealed alkansya: show "Sealed" and the drops, never `saved` */
  sealed: boolean;
  /** number of deposits ("drops") */
  drops: number;
}

export function planFor(remaining: number, days: number) {
  const daily = roundUp(remaining / Math.max(1, days));
  return { daily, weekly: roundUp(daily * 7), monthly: roundUp(daily * 30) };
}

export function goalStats(goal: Goal, txs: Tx[], now = new Date()): GoalStats {
  const mine = txs.filter((t) => t.goalId === goal.id);
  const saved = Math.max(0, mine.reduce((a, t) => a + signed(t), 0));
  const sealed = isSealed(goal);
  const drops = mine.filter((t) => t.type === 'deposit').length;
  // a broken alkansya is finished for good, whatever is taken out of it afterwards
  const broken = isBroken(goal);
  const remaining = broken ? 0 : Math.max(0, goal.target - saved);
  const pct = broken ? 100 : goal.target > 0 ? Math.min(100, (saved / goal.target) * 100) : 0;
  const done = broken || (goal.target > 0 && remaining < 0.005);
  const today = startOfDay(now);
  const todayK = dayKey(now);

  const daysLeft = goal.deadline ? Math.max(0, diffDays(fromKey(goal.deadline), today)) : null;
  const plan = !done && daysLeft != null ? planFor(remaining, daysLeft) : null;

  // pace: net saved over the last 30 days (min window 7 days to avoid wild ETAs)
  const windowStart = addDays(today, -29);
  const created = startOfDay(goal.createdAt);
  const from = created > windowStart ? created : windowStart;
  const span = Math.max(7, diffDays(today, from) + 1);
  const net = mine.filter((t) => !t.initial && new Date(t.date) >= from).reduce((a, t) => a + signed(t), 0);
  // a sealed alkansya has no pace: a pace is an amount per day
  const pace = net > 0 && !sealed ? net / span : null;

  const eta = done ? null : pace ? addDays(today, Math.ceil(remaining / pace)) : null;
  const dl = goal.deadline ? fromKey(goal.deadline) : null;
  const aheadDays = dl && eta ? diffDays(dl, eta) : null;

  let status: GoalStatus;
  if (done) status = 'done';
  else if (!dl) status = 'open';
  else if (!eta) status = 'new';
  else status = eta <= dl ? 'ontrack' : 'behind';

  const savedToday = mine.filter((t) => t.type === 'deposit' && dayKey(t.date) === todayK).reduce((a, t) => a + t.amount, 0);

  return {
    saved,
    remaining,
    pct,
    done,
    daysLeft,
    daily: done ? 0 : plan?.daily ?? null,
    weekly: done ? 0 : plan?.weekly ?? null,
    monthly: done ? 0 : plan?.monthly ?? null,
    pace,
    eta,
    status,
    aheadDays,
    savedToday: sealed ? 0 : savedToday,
    sealed,
    drops,
  };
}

/**
 * Today's target, fixed for the whole day (computed from the balance at the start of today,
 * so it doesn't shrink as you save). No deadline: pace, or 1% of remaining, min 20.
 */
export function suggestedToday(s: GoalStats): number {
  if (s.done) return 0;
  if (s.daily != null && s.daysLeft != null) return roundUp((s.remaining + s.savedToday) / Math.max(1, s.daysLeft));
  if (s.pace) return Math.max(20, Math.round(s.pace / 10) * 10);
  return Math.max(20, Math.round((s.remaining * 0.01) / 10) * 10);
}

/** Funds (incl. the emergency fund) are open-ended pockets; goals have a target and usually a deadline. */
export const isFund = (g: Goal) => g.kind !== 'goal';

/** Everything you can save into: goals and funds, highest priority first. */
export const activeGoals = (s: AppState) =>
  s.goals.filter((g) => !g.archived).sort((a, b) => a.priority - b.priority || (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'));

export const goalsOnly = (s: AppState) => activeGoals(s).filter((g) => !isFund(g));

/** Emergency fund first, then the rest in creation order. */
export const fundsOnly = (s: AppState) =>
  s.goals.filter((g) => !g.archived && isFund(g)).sort((a, b) => Number(b.kind === 'emergency') - Number(a.kind === 'emergency') || a.createdAt.localeCompare(b.createdAt));

/** Goals and targeted funds that get a daily amount on Home. */
export const missionGoals = (s: AppState) => activeGoals(s).filter((g) => g.kind !== 'fund' && g.target > 0);

export function totals(s: AppState, now = new Date()) {
  const live = new Set(s.goals.filter((g) => !g.archived).map((g) => g.id));
  const byGoal = savedByGoal(s.txs);
  let total = 0;
  for (const id of live) total += Math.max(0, byGoal[id] ?? 0);

  const y = now.getFullYear();
  const m = now.getMonth();
  const todayK = dayKey(now);
  const weekStart = addDays(startOfDay(now), -6);
  const prevWeekStart = addDays(weekStart, -7);
  let thisMonth = 0, lastMonth = 0, today = 0, week = 0, prevWeek = 0;
  for (const t of s.txs) {
    if (t.initial) continue;
    const d = new Date(t.date);
    const v = signed(t);
    if (d.getFullYear() === y && d.getMonth() === m) thisMonth += v;
    const lm = new Date(y, m - 1, 1);
    if (d.getFullYear() === lm.getFullYear() && d.getMonth() === lm.getMonth()) lastMonth += v;
    if (dayKey(d) === todayK) today += v;
    if (d >= weekStart) week += v;
    else if (d >= prevWeekStart) prevWeek += v;
  }
  // Progress only counts money inside targeted pockets, capped at each target, so extra in one goal
  // (or an open-ended fund) never makes another goal look funded.
  const targeted = s.goals.filter((g) => live.has(g.id) && g.target > 0);
  const targetSum = targeted.reduce((a, g) => a + g.target, 0);
  const towardTargets = targeted.reduce((a, g) => a + Math.min(g.target, Math.max(0, byGoal[g.id] ?? 0)), 0);
  const overall = targetSum > 0 ? Math.min(100, (towardTargets / targetSum) * 100) : 0;
  // sealed alkansyas are never in these sums (their entries reach the app as 0); say how many are left out
  const sealedCount = sealedGoals(s).length;
  return { total, thisMonth, lastMonth, today, week, prevWeek, targetSum, towardTargets, overall, sealedCount };
}

export function depositDays(txs: Tx[]): Set<string> {
  return new Set(txs.filter((t) => t.type === 'deposit' && !t.initial).map((t) => dayKey(t.date)));
}

export function streakInfo(txs: Tx[], now = new Date()) {
  const days = depositDays(txs);
  const savedToday = days.has(dayKey(now));
  let current = 0;
  let d = savedToday ? startOfDay(now) : addDays(startOfDay(now), -1);
  while (days.has(dayKey(d))) {
    current++;
    d = addDays(d, -1);
  }
  let best = 0, run = 0;
  let prev: Date | null = null;
  for (const k of [...days].sort()) {
    const dt = fromKey(k);
    run = prev && diffDays(dt, prev) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = dt;
  }
  return { current, best: Math.max(best, current), savedToday, atRisk: !savedToday && current > 0, days };
}

/** Net savings per day for the last n days (oldest first) */
export function dailySeries(txs: Tx[], n: number, now = new Date()) {
  const start = addDays(startOfDay(now), -(n - 1));
  const map: Record<string, number> = {};
  for (const t of txs) {
    if (t.initial) continue;
    const d = new Date(t.date);
    if (d < start) continue;
    const k = dayKey(d);
    map[k] = (map[k] ?? 0) + signed(t);
  }
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(start, i);
    const key = dayKey(date);
    return { key, date, value: map[key] ?? 0 };
  });
}

/** Cumulative balance at the end of each of the last n days */
export function balanceSeries(txs: Tx[], n: number, now = new Date()) {
  const start = addDays(startOfDay(now), -(n - 1));
  let base = 0;
  const map: Record<string, number> = {};
  for (const t of txs) {
    const d = new Date(t.date);
    if (d < start) base += signed(t);
    else map[dayKey(d)] = (map[dayKey(d)] ?? 0) + signed(t);
  }
  let run = base;
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(start, i);
    run += map[dayKey(date)] ?? 0;
    return { date, value: Math.max(0, run) };
  });
}

export function dayTotals(txs: Tx[]): Record<string, { dep: number; wd: number }> {
  const m: Record<string, { dep: number; wd: number }> = {};
  for (const t of txs) {
    if (t.initial) continue;
    const k = dayKey(t.date);
    m[k] ??= { dep: 0, wd: 0 };
    if (t.type === 'deposit') m[k].dep += t.amount;
    else m[k].wd += t.amount;
  }
  return m;
}

/** Days in the given month (up to yesterday, after first activity) with no deposit */
export function missedDays(txs: Tx[], month: Date, now = new Date()): string[] {
  const real = txs.filter((t) => !t.initial);
  if (!real.length) return [];
  const first = startOfDay(real.reduce((a, t) => (t.date < a ? t.date : a), real[0].date));
  const days = depositDays(txs);
  const mStart = new Date(month.getFullYear(), month.getMonth(), 1);
  const mEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const yesterday = addDays(startOfDay(now), -1);
  const from = first > mStart ? first : mStart;
  const to = yesterday < mEnd ? yesterday : mEnd;
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (!days.has(dayKey(d))) out.push(dayKey(d));
  return out;
}

/** Overall daily pace across all goals (last 30 days) */
export function overallPace(txs: Tx[], now = new Date()): number {
  const s = dailySeries(txs, 30, now);
  const net = s.reduce((a, d) => a + d.value, 0);
  return Math.max(0, net / 30);
}

/** Simple, explainable priority ranking used by the coach. */
export function rankGoals(s: AppState, now = new Date()) {
  const ef = s.goals.find((g) => g.kind === 'emergency' && !g.archived);
  return missionGoals(s)
    .map((g) => {
      const st = goalStats(g, s.txs, now);
      let score = 0;
      const reasons: string[] = [];
      if (st.done) return { goal: g, st, score: -1, reasons: [] };
      if (g.kind === 'emergency') {
        const months = s.settings.monthlyExpenses > 0 ? st.saved / s.settings.monthlyExpenses : st.pct / 100 * 6;
        if (months < 3) { score += 50; reasons.push(t('rank.safety')); }
        else score += 15;
      }
      if (st.status === 'behind') { score += 25; reasons.push(t('rank.behind')); }
      if (st.status === 'new') { score += 15; reasons.push(t('rank.new')); }
      if (st.daysLeft != null && st.daysLeft < 60) { score += 20; reasons.push(t('rank.deadline', { n: st.daysLeft })); }
      if (st.pct >= 75) { score += 12; reasons.push(t('rank.almost')); }
      score += (4 - g.priority) * 6;
      if (ef && g.id !== ef.id && !reasons.length) reasons.push(t('rank.steady'));
      return { goal: g, st, score, reasons };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score);
}

/** Money in / out for one pocket (or all when goalId is null) in a calendar month. Starting balances count as money in. */
export function monthFlow(txs: Tx[], goalId: string | null, month: Date) {
  let inflow = 0, outflow = 0;
  for (const t of txs) {
    if (goalId && t.goalId !== goalId) continue;
    const d = new Date(t.date);
    if (d.getFullYear() !== month.getFullYear() || d.getMonth() !== month.getMonth()) continue;
    if (t.type === 'deposit') inflow += t.amount;
    else outflow += t.amount;
  }
  return { inflow, outflow, net: inflow - outflow };
}

/** Last n calendar months of money in / out, oldest first. */
export function flowSeries(txs: Tx[], goalId: string | null, n = 6, now = new Date()) {
  return Array.from({ length: n }, (_, i) => {
    const month = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1);
    return { month, ...monthFlow(txs, goalId, month) };
  });
}

/** Net change per pocket in a month (real activity only), biggest movement first. */
export function monthBreakdown(s: AppState, month: Date) {
  return s.goals
    .map((g) => ({ goal: g, ...monthFlow(s.txs.filter((t) => !t.initial), g.id, month) }))
    .filter((x) => x.inflow > 0 || x.outflow > 0)
    .sort((a, b) => b.inflow + b.outflow - (a.inflow + a.outflow));
}

/** The last n days (oldest first) as saved / no-spend / missed, for the honeycomb grid. */
export function lastDays(s: AppState, n = 30, now = new Date()) {
  const saved = depositDays(s.txs);
  const noSpend = new Set(s.noSpend);
  return Array.from({ length: n }, (_, i) => {
    const key = dayKey(addDays(startOfDay(now), i - (n - 1)));
    const state: 'saved' | 'nospend' | 'missed' = saved.has(key) ? 'saved' : noSpend.has(key) ? 'nospend' : 'missed';
    return { key, state };
  });
}
