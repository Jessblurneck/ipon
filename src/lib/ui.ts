import { useSyncExternalStore } from 'react';
import type { DebtDir, Goal, TxType } from './types';
import type { Badge } from './achievements';
import type { IconName } from '../components/Icon';
import { uid } from './format';

export type Tab = 'home' | 'savings' | 'track' | 'coach';
export type SavingsView = 'all' | 'goals' | 'funds';

export type Route =
  | { name: 'goal'; id: string }
  | { name: 'calculator' }
  | { name: 'fund'; id: string }
  | { name: 'history' }
  | { name: 'challenges' }
  | { name: 'profile' }
  | { name: 'stats' }
  | { name: 'debts' };

export type Sheet =
  | { name: 'save'; goalId?: string; amount?: number; kind?: TxType; date?: string }
  | { name: 'goal'; id?: string; preset?: Partial<Goal> & { initial?: number } }
  | { name: 'fund'; id?: string; preset?: string }
  | { name: 'day'; key: string }
  | { name: 'challenge'; template: 'weekly' | 'daily' | 'custom' }
  | { name: 'stat'; kind: StatKind }
  /** Utang & Pautang: add or edit an entry, see one, record a payment, write a reminder */
  | { name: 'debtEdit'; id?: string; dir?: DebtDir }
  | { name: 'debtView'; id: string }
  | { name: 'debtPay'; id: string }
  | { name: 'debtRemind'; id: string };

export type StatKind = 'total' | 'month' | 'streak' | 'week';

export interface Celebration {
  amount: number;
  kind: TxType;
  goal: Goal;
  beforePct: number;
  afterPct: number;
  message: string;
  milestone?: number;
  completed?: boolean;
}

/** The alkansya reveal: what was hidden inside, shown once as the jar cracks open. */
export interface Reveal {
  goalId: string;
  name: string;
  total: number;
  drops: number;
  days: number;
  early: boolean;
}

export interface Toast {
  id: string;
  text: string;
  sub?: string;
  /** a stored emoji, drawn as its outline icon */
  emoji?: string;
  /** an outline icon from the app set */
  icon?: IconName;
  tone?: 'default' | 'badge' | 'danger';
}

export interface ConfirmReq {
  /** a new id for every dialog, so a dialog that follows another is a new element, never a reused one */
  id: string;
  title: string;
  message?: string;
  confirm?: string;
  danger?: boolean;
  /** an icon above the title (a second, heavier confirmation looks different from the first) */
  icon?: IconName;
  /** the confirm button stays disabled this long (ms) after the dialog opens, so a fast double tap
      on the dialog before cannot land on it */
  armAfter?: number;
  resolve: (ok: boolean) => void;
}

interface UIState {
  tab: Tab;
  savingsView: SavingsView;
  stack: Route[];
  leaving: boolean;
  sheet: Sheet | null;
  celebrate: Celebration | null;
  reveal: Reveal | null;
  toasts: Toast[];
  confirm: ConfirmReq | null;
  badgeQueue: Badge[];
}

let ui: UIState = { tab: 'home', savingsView: 'all', stack: [], leaving: false, sheet: null, celebrate: null, reveal: null, toasts: [], confirm: null, badgeQueue: [] };
const ls = new Set<() => void>();
const set = (p: Partial<UIState>) => {
  ui = { ...ui, ...p };
  ls.forEach((l) => l());
};
const sub = (l: () => void) => {
  ls.add(l);
  return () => ls.delete(l);
};
export const getUI = () => ui;
export const useUI = () => useSyncExternalStore(sub, getUI, getUI);

export const setTab = (tab: Tab) => set({ tab, stack: [] });
export const setSavingsView = (savingsView: SavingsView) => set({ savingsView });
/** Jump to the Savings tab on a given view (e.g. Home → Funds). */
export const openSavings = (savingsView: SavingsView) => set({ tab: 'savings', savingsView, stack: [] });
export const push = (r: Route) => set({ stack: [...ui.stack, r], leaving: false });
export function back() {
  if (!ui.stack.length || ui.leaving) return;
  // no exit animation: the page closes at once
  set({ stack: ui.stack.slice(0, -1), leaving: false });
}
export const openSheet = (s: Sheet) => set({ sheet: s });
export const closeSheet = () => set({ sheet: null });
export const celebrate = (c: Celebration | null) => set({ celebrate: c });
export const showReveal = (r: Reveal | null) => set({ reveal: r });

export function toast(t: Omit<Toast, 'id'>, ms = 2800) {
  const id = uid();
  set({ toasts: [...ui.toasts, { ...t, id }].slice(-3) });
  setTimeout(() => set({ toasts: ui.toasts.filter((x) => x.id !== id) }), ms);
}

export function confirmDialog(o: Omit<ConfirmReq, 'resolve' | 'id'>): Promise<boolean> {
  return new Promise((resolve) =>
    set({
      confirm: {
        ...o,
        id: uid(),
        resolve: (ok) => {
          set({ confirm: null });
          resolve(ok);
        },
      },
    }),
  );
}

/** Handles Android back: returns true if something was closed */
export function handleBack(): boolean {
  if (ui.confirm) {
    ui.confirm.resolve(false);
    return true;
  }
  if (ui.reveal) {
    set({ reveal: null });
    return true;
  }
  if (ui.celebrate) {
    set({ celebrate: null });
    return true;
  }
  if (ui.sheet) {
    closeSheet();
    return true;
  }
  if (ui.stack.length) {
    back();
    return true;
  }
  if (ui.tab !== 'home') {
    setTab('home');
    return true;
  }
  return false;
}
