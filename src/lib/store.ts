import { useSyncExternalStore } from 'react';
import type { AppState, Challenge, ChatMsg, Debt, DebtDir, DebtPayment, Goal, Settings, Tx, TxType } from './types';
import { dropCount, goalSaved, goalStats, isBroken, isSealed } from './calc';
import { newlyUnlocked, type Badge } from './achievements';
import { round2, setCurrency, uid } from './format';
import { addDays, dayKey, diffDays, startOfDay } from './dates';
import { setLang, t } from './i18n';
import { debtLeft } from './debts';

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
    debts: [],
  };
}

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Safe defaults for fields added after 1.0 (data saved before them simply lacks them): a goal photo
 * must be an image data URL, an alkansya seal needs a valid opening day (an alkansya never has a
 * photo), and the view-only `sealed` flag is never kept on an entry.
 */
function cleanGoals(goals: Goal[]): Goal[] {
  return goals.map((g) => {
    if (!g || typeof g !== 'object') return g;
    const out = { ...g };
    if (out.seal && (typeof out.seal !== 'object' || typeof out.seal.opensOn !== 'string' || !DAY_KEY_RE.test(out.seal.opensOn))) delete out.seal;
    if (out.photo !== undefined && (typeof out.photo !== 'string' || !out.photo.startsWith('data:image/') || out.seal)) delete out.photo;
    return out;
  });
}
function cleanTxs(txs: Tx[]): Tx[] {
  return txs.map((x) => {
    if (!x || typeof x !== 'object' || !('sealed' in x)) return x;
    const { sealed: _drop, ...rest } = x;
    return rest;
  });
}

export const DEBT_NAME_MAX = 40;
export const DEBT_NOTE_MAX = 60;
const isPos = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const isIso = (d: unknown): d is string => typeof d === 'string' && !Number.isNaN(Date.parse(d));
const isDayKey = (d: unknown): d is string => typeof d === 'string' && DAY_KEY_RE.test(d);

/** Keeps `settledAt` in step with the payments: set once they reach the amount, cleared if not. */
function syncDebt(d: Debt): Debt {
  const settled = debtLeft(d) <= 0.004;
  if (settled && !d.settledAt) return { ...d, settledAt: new Date().toISOString() };
  if (!settled && d.settledAt) {
    const { settledAt: _drop, ...rest } = d;
    return rest;
  }
  return d;
}

/**
 * The Utang & Pautang list, checked on load and on restore: data saved before it existed has no
 * list (an empty one then), and an entry or payment that is not well formed is left out rather
 * than breaking the app. Names and notes are plain text, trimmed to their limits.
 */
function cleanDebts(debts: unknown): Debt[] {
  if (!Array.isArray(debts)) return [];
  const out: Debt[] = [];
  const seen = new Set<string>();
  for (const raw of debts) {
    if (!raw || typeof raw !== 'object') continue;
    const x = raw as Partial<Debt>;
    if (typeof x.id !== 'string' || !x.id || seen.has(x.id)) continue;
    if (typeof x.person !== 'string' || !x.person.trim() || (x.dir !== 'owedToMe' && x.dir !== 'iOwe') || !isPos(x.amount)) continue;
    seen.add(x.id);
    const createdAt = isIso(x.createdAt) ? x.createdAt : new Date().toISOString();
    const payments: DebtPayment[] = (Array.isArray(x.payments) ? x.payments : [])
      .filter((p): p is DebtPayment => !!p && typeof p === 'object' && typeof p.id === 'string' && isPos(p.amount) && isIso(p.date))
      .map((p) => ({
        id: p.id,
        amount: round2(p.amount),
        date: p.date,
        ...(typeof p.goalId === 'string' && p.goalId ? { goalId: p.goalId } : {}),
        ...(typeof p.txId === 'string' && p.txId ? { txId: p.txId } : {}),
      }));
    const note = typeof x.note === 'string' ? x.note.trim().slice(0, DEBT_NOTE_MAX) : '';
    out.push(
      syncDebt({
        id: x.id,
        person: x.person.trim().slice(0, DEBT_NAME_MAX),
        dir: x.dir,
        amount: round2(x.amount),
        ...(note ? { note } : {}),
        startedOn: isDayKey(x.startedOn) ? x.startedOn : dayKey(createdAt),
        ...(isDayKey(x.dueOn) ? { dueOn: x.dueOn } : {}),
        payments,
        ...(isIso(x.settledAt) ? { settledAt: x.settledAt } : {}),
        createdAt,
      }),
    );
  }
  return out;
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as AppState;
      // The coach was called Yani before 1.2; keep old chat history readable.
      const chat = (p.chat ?? []).map((m) => ((m.role as string) === 'yani' ? { ...m, role: 'hachi' as const } : m));
      return {
        ...initial(),
        ...p,
        goals: cleanGoals(p.goals ?? []),
        txs: cleanTxs(p.txs ?? []),
        debts: cleanDebts(p.debts),
        chat,
        settings: { ...defaultSettings, ...p.settings, reminder: { ...defaultSettings.reminder, ...p.settings?.reminder } },
      };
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
let storageListener: (() => void) | null = null;
/** Biggest the stored state may grow to (characters of JSON) when a goal photo is added: browsers
    give about 5 MB, so this leaves room for the ordinary saves that come after. */
const PHOTO_ROOM = 3_500_000;

/**
 * The state as the rest of the app sees it. A sealed alkansya's entries keep their date, type and
 * note but read as 0 and carry `sealed: true`, so no total, chart, list, coach reply, badge or
 * subtraction anywhere can reveal what is inside. Only the store itself (breakAlkansya, the
 * backup export) reads the real amounts.
 */
function mask(s: AppState): AppState {
  const ids = new Set(s.goals.filter(isSealed).map((g) => g.id));
  if (!ids.size) return s;
  return { ...s, txs: s.txs.map((x) => (ids.has(x.goalId) ? { ...x, amount: 0, sealed: true } : x)) };
}
let maskedFor: AppState | null = null;
let masked: AppState = state;

export const getState = (): AppState => {
  if (maskedFor !== state) {
    maskedFor = state;
    masked = mask(state);
  }
  return masked;
};
export const onBadges = (fn: (b: Badge[]) => void) => {
  badgeListener = fn;
};
/** Called whenever a save could not be written (storage full): the app says so. */
export const onStorageFail = (fn: () => void) => {
  storageListener = fn;
};

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/**
 * Saves the state. Returns false when storage refused it (full, or private mode), and tells the app
 * so it can say this was not saved. With `strict` (everything that moves money, goals and photos),
 * a refused save changes nothing, so the app never shows money that is not stored; otherwise (chat,
 * settings, small marks) the app keeps the change in memory as before.
 */
function commit(next: AppState, strict = false): boolean {
  let ok = true;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full / private mode */
    ok = false;
    storageListener?.();
    if (strict) return false;
  }
  state = next;
  setCurrency(next.settings.currency);
  setLang(next.settings.language);
  listeners.forEach((l) => l());
  return ok;
}

function set(fn: (s: AppState) => AppState, strict = false): boolean {
  let next = fn(state);
  let unlocked: Badge[] = [];
  if (next.onboarded) {
    // badges read the masked view, so a sealed alkansya can never unlock an amount badge
    unlocked = newlyUnlocked(mask(next));
    if (unlocked.length) {
      const now = new Date().toISOString();
      next = { ...next, badges: { ...next.badges, ...Object.fromEntries(unlocked.map((b) => [b.id, now])) } };
    }
  }
  const ok = commit(next, strict);
  if ((ok || !strict) && unlocked.length) setTimeout(() => badgeListener?.(unlocked), 50);
  return ok;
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
  /** makes the goal a sealed alkansya that opens on this day (no target, no starting balance) */
  seal?: { opensOn: string };
}

/** Adds a goal (and its starting balance). Returns null when it could not be stored (storage full). */
export function addGoal(g: NewGoal): Goal | null {
  const sealed = !!g.seal;
  const goal: Goal = {
    id: uid(),
    name: g.name.trim() || t(sealed ? 'alk.defaultName' : g.kind && g.kind !== 'goal' ? 'fund.defaultName' : 'goal.defaultName'),
    emoji: g.emoji,
    color: g.color,
    target: sealed ? 0 : round2(Math.max(0, g.target)),
    deadline: sealed ? undefined : g.deadline,
    kind: sealed ? 'goal' : g.kind ?? 'goal',
    priority: g.priority ?? 2,
    where: g.where,
    createdAt: new Date().toISOString(),
    ...(g.seal ? { seal: { opensOn: g.seal.opensOn } } : {}),
  };
  const ok = set((s) => {
    const txs = [...s.txs];
    if (!sealed && g.initial && g.initial > 0)
      txs.push({ id: uid(), goalId: goal.id, amount: round2(g.initial), type: 'deposit', date: new Date().toISOString(), initial: true });
    return syncCompletion({ ...s, goals: [...s.goals, goal], txs });
  }, true);
  return ok ? goal : null;
}

export function updateGoal(id: string, patch: Partial<Goal>) {
  set((s) => syncCompletion({ ...s, goals: s.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
}

/**
 * Sets a goal's photo (a data URL from lib/photo), or removes it when given nothing. Returns false
 * when it could not be stored (storage full): nothing changes then, so no saved data is lost.
 * A sealed or broken alkansya never takes a photo.
 */
export function setGoalPhoto(id: string, photo?: string): boolean {
  const goal = state.goals.find((g) => g.id === id);
  if (!goal || (photo && goal.seal)) return false;
  const apply = (s: AppState): AppState => ({ ...s, goals: s.goals.map((g) => (g.id === id ? { ...g, photo: photo || undefined } : g)) });
  // a photo that would leave too little room for the saves after it is refused like a full storage
  if (photo && JSON.stringify(apply(state)).length > PHOTO_ROOM) return false;
  return set(apply, true);
}

export interface BreakResult {
  goalId: string;
  name: string;
  /** the amount that was hidden inside */
  total: number;
  drops: number;
  /** days from the day it was made to the day it was opened (at least 1) */
  days: number;
  /** broken before its opening day */
  early: boolean;
}

/**
 * Opens a sealed alkansya (on its day, or early after the two confirmations on its page): its
 * amount becomes visible everywhere and it turns into a finished goal whose target is what was
 * inside. Returns what the reveal shows, or null when it is not a sealed alkansya.
 */
export function breakAlkansya(id: string): BreakResult | null {
  const goal = state.goals.find((g) => g.id === id);
  if (!goal || !goal.seal || !isSealed(goal)) return null;
  const now = new Date();
  const total = round2(goalSaved(id, state.txs));
  const early = dayKey(now) < goal.seal.opensOn;
  const result: BreakResult = {
    goalId: id,
    name: goal.name,
    total,
    drops: dropCount(id, state.txs),
    days: Math.max(1, diffDays(startOfDay(now), startOfDay(goal.createdAt)) + 1),
    early,
  };
  const at = now.toISOString();
  const ok = set(
    (s) =>
      syncCompletion({
        ...s,
        goals: s.goals.map((g) => (g.id === id && g.seal ? { ...g, target: total, completedAt: at, seal: { ...g.seal, brokenAt: at, early } } : g)),
      }),
    true,
  );
  return ok ? result : null;
}

export function deleteGoal(id: string): boolean {
  return set(
    (s) => ({
      ...s,
      goals: s.goals.filter((g) => g.id !== id),
      txs: s.txs.filter((t) => t.goalId !== id),
      challenges: s.challenges.map((c) => (c.goalId === id ? { ...c, goalId: undefined } : c)),
    }),
    true,
  );
}

export interface TxResult {
  tx: Tx;
  goal: Goal;
  beforePct: number;
  afterPct: number;
  milestone?: number;
  completed: boolean;
  firstToday: boolean;
  /** a drop into a sealed alkansya: `tx.amount` reads 0 and nothing may show the amount again */
  sealed: boolean;
  /** the pocket's number of drops (deposits) after this entry */
  drops: number;
}

type TxInput = { goalId: string; amount: number; type: TxType; note?: string; date?: string; challengeId?: string };
type PreparedTx = { tx: Tx; goal: Goal; before: ReturnType<typeof goalStats>; firstToday: boolean; todayK: string };

/** Checks an entry against the current state and builds it, without storing anything. */
function prepareTx(input: TxInput): PreparedTx | null {
  const goal = state.goals.find((g) => g.id === input.goalId);
  if (!goal || !(input.amount > 0)) return null;
  // a sealed alkansya cannot be withdrawn from (only broken), and a broken one takes no new drops
  if (input.type === 'withdraw' && isSealed(goal)) return null;
  if (input.type === 'deposit' && isBroken(goal)) return null;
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
  return { tx, goal, before, firstToday, todayK };
}

export function addTx(input: TxInput): TxResult | null {
  const p = prepareTx(input);
  if (!p) return null;
  // not stored (storage full) = not saved: nothing changes and the app says so
  if (!set((s) => syncCompletion({ ...s, txs: [...s.txs, p.tx] }), true)) return null;
  return txResult(p);
}

/** What a stored entry did, read from the state after it was stored. */
function txResult({ tx, goal, before, firstToday, todayK }: PreparedTx): TxResult {
  const after = goalStats(goal, state.txs);
  const milestone = [25, 50, 75, 100].filter((m) => before.pct < m && after.pct >= m).pop();
  const drops = dropCount(goal.id, state.txs);
  if (isSealed(goal))
    return { tx: { ...tx, amount: 0, sealed: true }, goal, beforePct: 0, afterPct: 0, completed: false, firstToday: firstToday && dayKey(tx.date) === todayK, sealed: true, drops };
  return { tx, goal, beforePct: before.pct, afterPct: after.pct, milestone, completed: !before.done && after.done, firstToday: firstToday && dayKey(tx.date) === todayK, sealed: false, drops };
}

export function deleteTx(id: string): boolean {
  return set(
    (s) =>
      syncCompletion({
        ...s,
        txs: s.txs.filter((t) => t.id !== id),
        challenges: s.challenges.map((c) => {
          const entry = Object.entries(c.done).find(([, tx]) => tx === id);
          if (!entry) return c;
          const done = { ...c.done };
          delete done[Number(entry[0])];
          return { ...c, done };
        }),
      }),
    true,
  );
}

// ───────────────────────── Utang & Pautang ─────────────────────────

export interface NewDebt {
  person: string;
  dir: DebtDir;
  amount: number;
  note?: string;
  /** yyyy-mm-dd */
  startedOn: string;
  /** yyyy-mm-dd */
  dueOn?: string;
}

function debtFields(d: NewDebt) {
  const note = d.note?.trim().slice(0, DEBT_NOTE_MAX);
  return {
    person: d.person.trim().slice(0, DEBT_NAME_MAX),
    dir: d.dir,
    amount: round2(d.amount),
    note: note || undefined,
    startedOn: isDayKey(d.startedOn) ? d.startedOn : dayKey(),
    dueOn: isDayKey(d.dueOn) ? d.dueOn : undefined,
  };
}

/** Adds an entry. Returns null when it is not valid or could not be stored (storage full). */
export function addDebt(d: NewDebt): Debt | null {
  const f = debtFields(d);
  if (!f.person || !(f.amount > 0)) return null;
  const debt: Debt = { id: uid(), ...f, payments: [], createdAt: new Date().toISOString() };
  return set((s) => ({ ...s, debts: [...s.debts, debt] }), true) ? debt : null;
}

/** Edits an entry (its payments stay). False when not valid or not stored; nothing changes then. */
export function updateDebt(id: string, d: NewDebt): boolean {
  const cur = state.debts.find((x) => x.id === id);
  const f = debtFields(d);
  if (!cur || !f.person || !(f.amount > 0)) return false;
  // once there are payments the direction stays (a repayment put into a goal only fits "they owe me")
  const next = syncDebt({ ...cur, ...f, dir: cur.payments.length ? cur.dir : f.dir });
  return set((s) => ({ ...s, debts: s.debts.map((x) => (x.id === id ? next : x)) }), true);
}

/** Deletes an entry. A repayment already put into a goal stays there: that money is real. */
export function deleteDebt(id: string): boolean {
  return set((s) => ({ ...s, debts: s.debts.filter((x) => x.id !== id) }), true);
}

export interface DebtPayResult {
  debt: Debt;
  /** this payment settled the entry */
  settled: boolean;
  /** the deposit made when the repayment was put into a goal */
  tx: TxResult | null;
}

/**
 * Why a payment was not recorded: `goal` (the goal is gone, archived, broken, or a sealed alkansya,
 * whose drops must never be shown again, as the ledger would), `invalid` (no such open entry, a
 * date before it started, or nothing to pay) or `full` (storage refused it; the app has said so).
 */
export type DebtPayError = { error: 'goal' | 'invalid' | 'full' };

/**
 * Records a payment on an entry (at most what is left). With `goalId` (only on an entry someone
 * owes the user) the same money also goes into that goal as a normal deposit. The payment and the
 * deposit are stored in one save, so both happen or neither does (nothing changes on any error).
 */
export function addDebtPayment(id: string, input: { amount: number; date?: string; goalId?: string; note?: string }): DebtPayResult | DebtPayError {
  const debt = state.debts.find((x) => x.id === id);
  if (!debt || debt.settledAt) return { error: 'invalid' };
  const amount = round2(Math.min(input.amount, debtLeft(debt)));
  if (!(amount > 0)) return { error: 'invalid' };
  const date = input.date ?? new Date().toISOString();
  if (dayKey(date) < debt.startedOn) return { error: 'invalid' };
  let prep: PreparedTx | null = null;
  if (input.goalId) {
    const goal = state.goals.find((g) => g.id === input.goalId);
    if (debt.dir !== 'owedToMe' || !goal || goal.archived || isSealed(goal) || isBroken(goal)) return { error: 'goal' };
    prep = prepareTx({ goalId: input.goalId, amount, type: 'deposit', note: input.note, date });
    if (!prep) return { error: 'goal' };
  }
  const pay: DebtPayment = { id: uid(), amount, date, ...(prep ? { goalId: prep.goal.id, txId: prep.tx.id } : {}) };
  const next = syncDebt({ ...debt, payments: [...debt.payments, pay] });
  const deposit = prep?.tx;
  const ok = set((s) => {
    const withDebt = { ...s, debts: s.debts.map((x) => (x.id === id ? next : x)) };
    return deposit ? syncCompletion({ ...withDebt, txs: [...withDebt.txs, deposit] }) : withDebt;
  }, true);
  if (!ok) return { error: 'full' };
  return { debt: next, settled: !!next.settledAt, tx: prep ? txResult(prep) : null };
}

/** Removes one payment from an entry. A deposit it made in a goal stays (remove it there if needed). */
export function deleteDebtPayment(id: string, paymentId: string): boolean {
  const debt = state.debts.find((x) => x.id === id);
  if (!debt) return false;
  const next = syncDebt({ ...debt, payments: debt.payments.filter((p) => p.id !== paymentId) });
  return set((s) => ({ ...s, debts: s.debts.map((x) => (x.id === id ? next : x)) }), true);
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
    const ok = set((s) => syncCompletion({ ...s, txs: txId ? s.txs.filter((t) => t.id !== txId) : s.txs, challenges: s.challenges.map((x) => (x.id === id ? { ...x, done } : x)) }), true);
    return { checked: !ok, result: null };
  }
  let result: TxResult | null = null;
  if (c.goalId && state.goals.some((g) => g.id === c.goalId)) {
    result = addTx({ goalId: c.goalId, amount: cellAmount(c, i), type: 'deposit', note: t(c.kind === 'weekly' ? 'challenge.weekN' : 'challenge.dayN', { n: i + 1 }) + ` · ${c.title}`, challengeId: c.id });
    // the money could not be stored: the cell stays unchecked
    if (!result) return { checked: false, result: null };
  }
  const txId = result?.tx.id ?? '';
  const ok = set((s) => ({ ...s, challenges: s.challenges.map((x) => (x.id === id ? { ...x, done: { ...x.done, [i]: txId } } : x)) }), true);
  return { checked: ok, result };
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

/**
 * After a drop into a sealed alkansya: rewrites these chat messages and their chips with `blank` (the coach blanks
 * the drop's amount) and clears the amount kept on their action.
 */
export function maskChatAmounts(ids: string[], blank: (text: string) => string) {
  set((s) => ({
    ...s,
    chat: s.chat.map((m) => (ids.includes(m.id) ? { ...m, text: blank(m.text), chips: m.chips?.map(blank), action: m.action && { ...m.action, amount: 0 } } : m)),
  }));
}

export function exportBackup(): string {
  return JSON.stringify({ app: 'IPON', exportedAt: new Date().toISOString(), data: state }, null, 2);
}

/** Restores a backup: 'ok', 'bad' (not an IPON backup) or 'full' (storage refused it; nothing changed). */
export function importBackup(json: string): 'ok' | 'bad' | 'full' {
  try {
    const parsed = JSON.parse(json);
    const data = (parsed.data ?? parsed) as AppState;
    if (!Array.isArray(data.goals) || !Array.isArray(data.txs)) return 'bad';
    // a backup from before goal photos and alkansyas simply has neither; strict, so a backup too big
    // for storage leaves the current data as it was
    const ok = commit({ ...initial(), ...data, goals: cleanGoals(data.goals), txs: cleanTxs(data.txs), debts: cleanDebts(data.debts), settings: { ...defaultSettings, ...data.settings }, onboarded: true }, true);
    return ok ? 'ok' : 'full';
  } catch {
    return 'bad';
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
  // a sealed alkansya, started seven weeks ago, that opens in four months
  goals.push({ ...mk('g_alk', t('alk.demoName'), '💰', '#C2410C', 0, 49, null, 'goal', 2), seal: { opensOn: dayKey(addDays(today, 120)) } });
  const kept: Record<string, string> = { g_ef: 'bpi', g_lap: 'gcash', g_jp: 'gotyme', g_ph: 'maya', g_sav: 'bdo', g_clo: 'piggy', g_alk: 'piggy' };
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
    // spare coins into the alkansya every few days
    if (i <= 48 && i % 4 === 1) txs.push({ id: uid(), goalId: 'g_alk', amount: [20, 50, 35, 100, 25][i % 5], type: 'deposit', date: iso(day, 21, 10), note: t('demo.note.coins') });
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
  const pre = newlyUnlocked(mask(s));
  s.badges = Object.fromEntries(pre.map((b) => [b.id, new Date().toISOString()]));
  commit(syncCompletion(s));
}
