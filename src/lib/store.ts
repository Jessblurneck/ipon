import { useSyncExternalStore } from 'react';
import type { AppState, Challenge, ChatMsg, Goal, Settings, Tx, TxType } from './types';
import { goalStats } from './calc';
import { newlyUnlocked, type Badge } from './achievements';
import { round2, setCurrency, uid } from './format';
import { addDays, dayKey, startOfDay } from './dates';
import { setLang, t } from './i18n';

const KEY = 'ipon:v1';

export const GOAL_COLORS = ['#6C47FF', '#0EA5E9', '#12B76A', '#F97316', '#F43F5E', '#8B5CF6', '#14B8A6', '#EC4899'];
export const EMERGENCY_COLOR = '#14B8A6';

const defaultSettings: Settings = {
  currency: '₱',
  language: 'en',
  theme: 'system',
  sound: true,
  haptics: true,
  reminder: { enabled: false, time: '20:00' },
  monthlyExpenses: 0,
  emergencyMonths: 6,
};

function initial(): AppState {
  return {
    v: 1,
    onboarded: false,
    name: '',
    createdAt: new Date().toISOString(),
    settings: { ...defaultSettings },
    goals: [],
    txs: [],
    challenges: [],
    noSpend: [],
    badges: {},
    chat: [],
  };
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as AppState;
      // The coach was called Yani before 1.2; keep old chat history readable.
      const chat = (p.chat ?? []).map((m) => ((m.role as string) === 'yani' ? { ...m, role: 'hachi' as const } : m));
      return { ...initial(), ...p, chat, settings: { ...defaultSettings, ...p.settings, reminder: { ...defaultSettings.reminder, ...p.settings?.reminder } } };
    }
  } catch {
    /* corrupted storage: start fresh */
  }
  return initial();
}

let state: AppState = load();
setCurrency(state.settings.currency);
setLang(state.settings.language);
const listeners = new Set<() => void>();
let badgeListener: ((b: Badge[]) => void) | null = null;

export const getState = () => state;
export const onBadges = (fn: (b: Badge[]) => void) => {
  badgeListener = fn;
};

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

function commit(next: AppState) {
  state = next;
  setCurrency(next.settings.currency);
  setLang(next.settings.language);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full / private mode */
  }
  listeners.forEach((l) => l());
}

function set(fn: (s: AppState) => AppState) {
  let next = fn(state);
  let unlocked: Badge[] = [];
  if (next.onboarded) {
    unlocked = newlyUnlocked(next);
    if (unlocked.length) {
      const now = new Date().toISOString();
      next = { ...next, badges: { ...next.badges, ...Object.fromEntries(unlocked.map((b) => [b.id, now])) } };
    }
  }
  commit(next);
  if (unlocked.length) setTimeout(() => badgeListener?.(unlocked), 50);
}

export function useApp(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/** keep completedAt in sync with balances */
function syncCompletion(s: AppState): AppState {
  let changed = false;
  const goals = s.goals.map((g) => {
    const done = goalStats(g, s.txs).done;
    if (done && !g.completedAt) {
      changed = true;
      return { ...g, completedAt: new Date().toISOString() };
    }
    if (!done && g.completedAt) {
      changed = true;
      return { ...g, completedAt: undefined };
    }
    return g;
  });
  return changed ? { ...s, goals } : s;
}

// ───────────────────────── actions ─────────────────────────

export interface NewGoal {
  name: string;
  emoji: string;
  color: string;
  target: number;
  deadline?: string;
  kind?: Goal['kind'];
  priority?: Goal['priority'];
  initial?: number;
  where?: string;
}

export function addGoal(g: NewGoal): Goal {
  const goal: Goal = {
    id: uid(),
    name: g.name.trim() || t(g.kind && g.kind !== 'goal' ? 'fund.defaultName' : 'goal.defaultName'),
    emoji: g.emoji,
    color: g.color,
    target: round2(Math.max(0, g.target)),
    deadline: g.deadline,
    kind: g.kind ?? 'goal',
    priority: g.priority ?? 2,
    where: g.where,
    createdAt: new Date().toISOString(),
  };
  set((s) => {
    const txs = [...s.txs];
    if (g.initial && g.initial > 0)
      txs.push({ id: uid(), goalId: goal.id, amount: round2(g.initial), type: 'deposit', date: new Date().toISOString(), initial: true });
    return syncCompletion({ ...s, goals: [...s.goals, goal], txs });
  });
  return goal;
}

export function updateGoal(id: string, patch: Partial<Goal>) {
  set((s) => syncCompletion({ ...s, goals: s.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
}

export function deleteGoal(id: string) {
  set((s) => ({
    ...s,
    goals: s.goals.filter((g) => g.id !== id),
    txs: s.txs.filter((t) => t.goalId !== id),
    challenges: s.challenges.map((c) => (c.goalId === id ? { ...c, goalId: undefined } : c)),
  }));
}

export interface TxResult {
  tx: Tx;
  goal: Goal;
  beforePct: number;
  afterPct: number;
  milestone?: number;
  completed: boolean;
  firstToday: boolean;
}

export function addTx(input: { goalId: string; amount: number; type: TxType; note?: string; date?: string; challengeId?: string }): TxResult | null {
  const goal = state.goals.find((g) => g.id === input.goalId);
  if (!goal || !(input.amount > 0)) return null;
  const before = goalStats(goal, state.txs);
  const todayK = dayKey();
  const firstToday = input.type === 'deposit' && !state.txs.some((t) => t.type === 'deposit' && !t.initial && dayKey(t.date) === todayK);
  const tx: Tx = {
    id: uid(),
    goalId: goal.id,
    amount: round2(input.type === 'withdraw' ? Math.min(input.amount, before.saved) : input.amount),
    type: input.type,
    date: input.date ?? new Date().toISOString(),
    note: input.note?.trim() || undefined,
    challengeId: input.challengeId,
  };
  if (tx.amount <= 0) return null;
  set((s) => syncCompletion({ ...s, txs: [...s.txs, tx] }));
  const after = goalStats(goal, state.txs);
  const milestone = [25, 50, 75, 100].filter((m) => before.pct < m && after.pct >= m).pop();
  return { tx, goal, beforePct: before.pct, afterPct: after.pct, milestone, completed: !before.done && after.done, firstToday: firstToday && dayKey(tx.date) === todayK };
}

export function deleteTx(id: string) {
  set((s) => ({
    ...s,
    txs: s.txs.filter((t) => t.id !== id),
    challenges: s.challenges.map((c) => {
      const entry = Object.entries(c.done).find(([, tx]) => tx === id);
      if (!entry) return c;
      const done = { ...c.done };
      delete done[Number(entry[0])];
      return { ...c, done };
    }),
  }));
  set((s) => syncCompletion(s));
}

export function toggleNoSpend(key: string) {
  set((s) => ({ ...s, noSpend: s.noSpend.includes(key) ? s.noSpend.filter((k) => k !== key) : [...s.noSpend, key].sort() }));
}

export function addChallenge(c: Omit<Challenge, 'id' | 'done' | 'createdAt'>) {
  set((s) => ({ ...s, challenges: [...s.challenges, { ...c, id: uid(), done: {}, createdAt: new Date().toISOString() }] }));
}

export function deleteChallenge(id: string) {
  set((s) => ({ ...s, challenges: s.challenges.filter((c) => c.id !== id) }));
}

export const cellAmount = (c: Challenge, i: number) => (c.kind === 'weekly' ? c.base * (i + 1) : c.base);

/** returns a TxResult when the cell was checked and money was logged */
export function toggleChallengeCell(id: string, i: number): { checked: boolean; result: TxResult | null } {
  const c = state.challenges.find((x) => x.id === id);
  if (!c) return { checked: false, result: null };
  if (i in c.done) {
    const txId = c.done[i];
    const done = { ...c.done };
    delete done[i];
    set((s) => syncCompletion({ ...s, txs: txId ? s.txs.filter((t) => t.id !== txId) : s.txs, challenges: s.challenges.map((x) => (x.id === id ? { ...x, done } : x)) }));
    return { checked: false, result: null };
  }
  let result: TxResult | null = null;
  if (c.goalId && state.goals.some((g) => g.id === c.goalId)) {
    result = addTx({ goalId: c.goalId, amount: cellAmount(c, i), type: 'deposit', note: t(c.kind === 'weekly' ? 'challenge.weekN' : 'challenge.dayN', { n: i + 1 }) + ` · ${c.title}`, challengeId: c.id });
  }
  const txId = result?.tx.id ?? '';
  set((s) => ({ ...s, challenges: s.challenges.map((x) => (x.id === id ? { ...x, done: { ...x.done, [i]: txId } } : x)) }));
  return { checked: true, result };
}

export function updateSettings(patch: Partial<Settings>) {
  set((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

export function setName(name: string) {
  set((s) => ({ ...s, name: name.trim() }));
}

/** Sets the profile photo (a small data URL), or removes it when given nothing. */
export function setAvatar(avatar?: string) {
  set((s) => ({ ...s, avatar: avatar || undefined }));
}

export function completeOnboarding(name: string) {
  set((s) => ({ ...s, name: name.trim(), onboarded: true }));
}

export function pushChat(msg: Omit<ChatMsg, 'id' | 'at'>): ChatMsg {
  const m: ChatMsg = { ...msg, id: uid(), at: new Date().toISOString() };
  set((s) => ({ ...s, chat: [...s.chat, m].slice(-80) }));
  return m;
}

export function resolveChat(id: string, resolved: ChatMsg['resolved']) {
  set((s) => ({ ...s, chat: s.chat.map((m) => (m.id === id ? { ...m, resolved } : m)) }));
}

export function clearChat() {
  set((s) => ({ ...s, chat: [] }));
}

export function exportBackup(): string {
  return JSON.stringify({ app: 'IPON', exportedAt: new Date().toISOString(), data: state }, null, 2);
}

export function importBackup(json: string): boolean {
  try {
    const parsed = JSON.parse(json);
    const data = (parsed.data ?? parsed) as AppState;
    if (!Array.isArray(data.goals) || !Array.isArray(data.txs)) return false;
    commit({ ...initial(), ...data, settings: { ...defaultSettings, ...data.settings }, onboarded: true });
    return true;
  } catch {
    return false;
  }
}

/** Erases all data but keeps how the app looks and reads. */
export function resetAll() {
  const base = initial();
  commit({ ...base, settings: { ...base.settings, language: state.settings.language, theme: state.settings.theme } });
}

// ───────────────────────── demo data ─────────────────────────

/** Deterministic pseudo-random so the demo looks the same each time */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export function loadDemo(name = 'Juan') {
  const r = rng(42);
  const today = startOfDay();
  const iso = (d: Date, h = 19, m = 0) => {
    const x = new Date(d);
    x.setHours(h, m, 0, 0);
    return x.toISOString();
  };
  const mk = (id: string, name: string, emoji: string, color: string, target: number, daysAgo: number, deadlineDays: number | null, kind: Goal['kind'] = 'goal', priority: Goal['priority'] = 2): Goal => ({
    id, name, emoji, color, target, kind, priority,
    createdAt: iso(addDays(today, -daysAgo), 9),
    deadline: deadlineDays == null ? undefined : dayKey(addDays(today, deadlineDays)),
  });
  const goals: Goal[] = [
    mk('g_ef', t('tpl.emergency'), '🛟', EMERGENCY_COLOR, 108000, 80, null, 'emergency', 1),
    mk('g_lap', t('tpl.laptop'), '💻', '#0EA5E9', 45000, 70, 300, 'goal', 2),
    mk('g_jp', t('demo.japan'), '✈️', '#EC4899', 60000, 60, 420, 'goal', 2),
    mk('g_ph', t('tpl.phone'), '📱', '#F97316', 28000, 55, 120, 'goal', 3),
    mk('g_sav', t('fundTpl.savings'), '💰', '#6C47FF', 0, 75, null, 'fund', 2),
    mk('g_clo', t('fundTpl.clothes'), '👕', '#8B5CF6', 5000, 62, null, 'fund', 3),
  ];
  const kept: Record<string, string> = { g_ef: 'bpi', g_lap: 'gcash', g_jp: 'gotyme', g_ph: 'maya', g_sav: 'bdo', g_clo: 'piggy' };
  for (const g of goals) g.where = kept[g.id];
  const txs: Tx[] = [
    { id: uid(), goalId: 'g_ef', amount: 30000, type: 'deposit', date: iso(addDays(today, -80), 9), initial: true },
    { id: uid(), goalId: 'g_lap', amount: 12000, type: 'deposit', date: iso(addDays(today, -70), 9), initial: true },
    { id: uid(), goalId: 'g_ph', amount: 19000, type: 'deposit', date: iso(addDays(today, -55), 9), initial: true },
    { id: uid(), goalId: 'g_sav', amount: 15000, type: 'deposit', date: iso(addDays(today, -75), 9), initial: true },
    { id: uid(), goalId: 'g_clo', amount: 1000, type: 'deposit', date: iso(addDays(today, -62), 9), initial: true },
  ];
  const notes = ['', '', '', t('demo.note.allowance'), t('demo.note.payday'), t('demo.note.coins'), t('demo.note.skipped'), t('demo.note.sideGig'), t('demo.note.cashback'), ''];
  for (let i = 62; i >= 1; i--) {
    const day = addDays(today, -i);
    // payday transfers into the funds
    if (day.getDate() === 15 || day.getDate() === 30) {
      txs.push({ id: uid(), goalId: 'g_sav', amount: 2000, type: 'deposit', date: iso(day, 18, 5), note: t('demo.note.payday') });
      txs.push({ id: uid(), goalId: 'g_clo', amount: 800, type: 'deposit', date: iso(day, 18, 10) });
    }
    // missed days here and there, but a 12-day streak at the end
    if (i > 12 && r() < 0.22) continue;
    const n = r() < 0.3 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const pick = r();
      const goalId = pick < 0.3 ? 'g_ef' : pick < 0.62 ? 'g_lap' : pick < 0.85 ? 'g_jp' : 'g_ph';
      const amount = [150, 200, 250, 300, 400, 500, 350, 600][Math.floor(r() * 8)] * (day.getDate() === 15 || day.getDate() === 30 ? 6 : 1);
      txs.push({ id: uid(), goalId, amount, type: 'deposit', date: iso(day, k ? 12 : 7 + Math.floor(r() * 14), Math.floor(r() * 59)), note: notes[Math.floor(r() * notes.length)] || undefined });
    }
  }
  txs.push({ id: uid(), goalId: 'g_ef', amount: 2500, type: 'withdraw', date: iso(addDays(today, -33), 15), note: t('demo.note.clinic') });
  txs.push({ id: uid(), goalId: 'g_clo', amount: 1850, type: 'withdraw', date: iso(addDays(today, -26), 16), note: t('demo.note.shoes') });
  txs.push({ id: uid(), goalId: 'g_clo', amount: 650, type: 'withdraw', date: iso(addDays(today, -9), 13), note: t('demo.note.uniform') });
  txs.push({ id: uid(), goalId: 'g_sav', amount: 1200, type: 'withdraw', date: iso(addDays(today, -18), 11), note: t('demo.note.birthday') });
  // a little fund activity in the last few days so 'this month' is never empty
  txs.push({ id: uid(), goalId: 'g_sav', amount: 1500, type: 'deposit', date: iso(addDays(today, -2), 20, 15), note: t('demo.note.sideGig') });
  txs.push({ id: uid(), goalId: 'g_clo', amount: 300, type: 'deposit', date: iso(addDays(today, -1), 19, 40), note: t('demo.note.allowance') });
  txs.push({ id: uid(), goalId: 'g_clo', amount: 480, type: 'withdraw', date: iso(addDays(today, -1), 12, 30), note: t('demo.note.uniform') });
  const noSpend = [3, 5, 9, 10, 16, 20].map((d) => dayKey(addDays(today, -d)));
  const chStart = addDays(today, -40);
  const challenges: Challenge[] = [
    { id: 'c_52', kind: 'weekly', title: t('chal.weekly.title'), emoji: '📅', base: 20, count: 52, startDate: dayKey(chStart), goalId: 'g_jp', done: { 0: '', 1: '', 2: '', 3: '', 4: '' }, createdAt: chStart.toISOString() },
  ];
  const s: AppState = {
    ...initial(),
    onboarded: true,
    name,
    goals,
    txs: txs.sort((a, b) => a.date.localeCompare(b.date)),
    challenges,
    noSpend,
    settings: { ...state.settings, monthlyExpenses: 18000, emergencyMonths: 6 },
  };
  // silently unlock what the demo has already earned
  const pre = newlyUnlocked(s);
  s.badges = Object.fromEntries(pre.map((b) => [b.id, new Date().toISOString()]));
  commit(syncCompletion(s));
}
