import type { Lang } from './i18n';

/** goal = target + optional deadline · fund = open-ended pocket (Savings, Clothes…) · emergency = the safety-net fund */
export type GoalKind = 'goal' | 'emergency' | 'fund';
export type Priority = 1 | 2 | 3; // 1 = high

export interface Goal {
  id: string;
  name: string;
  emoji: string;
  color: string;
  /** 0 = no target (funds only) */
  target: number;
  /** yyyy-mm-dd, optional */
  deadline?: string;
  kind: GoalKind;
  priority: Priority;
  /** where the money is kept: an e-wallet, bank, cash or alkansya id (see components/Place) */
  where?: string;
  createdAt: string;
  archived?: boolean;
  completedAt?: string;
  /**
   * Alkansya mode: a sealed coin bank with no target (kind stays 'goal'). While it is sealed (no
   * `brokenAt`) its balance and every drop's amount are hidden everywhere in the app; it opens on
   * `opensOn` (yyyy-mm-dd) or when broken early. Breaking it sets `brokenAt` and its target to the
   * total, so it becomes a finished goal.
   */
  seal?: { opensOn: string; brokenAt?: string; early?: boolean };
  /** Optional photo (normal goals only): a JPEG data URL, at most ~600px on the long side and ~100 KB. */
  photo?: string;
}

export type TxType = 'deposit' | 'withdraw';

export interface Tx {
  id: string;
  goalId: string;
  amount: number; // always positive
  type: TxType;
  date: string; // ISO datetime
  note?: string;
  /** starting balance when a goal was created — excluded from pace & streaks */
  initial?: boolean;
  challengeId?: string;
  /**
   * View only, never stored: set by the store on the entries of a sealed alkansya, whose `amount`
   * the rest of the app then sees as 0 (see `getState` in store.ts).
   */
  sealed?: boolean;
}

export type ChallengeKind = 'weekly' | 'daily';

export interface Challenge {
  id: string;
  kind: ChallengeKind;
  title: string;
  emoji: string;
  /** weekly: week n saves base × n. daily: every day saves base. */
  base: number;
  count: number;
  startDate: string; // yyyy-mm-dd
  goalId?: string;
  /** index -> tx id ('' when not linked to a goal) */
  done: Record<number, string>;
  createdAt: string;
}

export interface Settings {
  currency: string;
  language: Lang;
  theme: 'system' | 'light' | 'dark';
  sound: boolean;
  haptics: boolean;
  reminder: { enabled: boolean; time: string };
  monthlyExpenses: number;
  emergencyMonths: number;
}

export interface LogAction {
  kind: TxType;
  amount: number;
  goalId: string;
}

export interface ChatMsg {
  id: string;
  role: 'user' | 'hachi';
  text: string;
  at: string;
  action?: LogAction;
  chips?: string[];
  resolved?: 'done' | 'cancelled';
}

/** owedToMe = pautang (someone owes the user) · iOwe = utang (the user owes someone) */
export type DebtDir = 'owedToMe' | 'iOwe';

export interface DebtPayment {
  id: string;
  amount: number; // always positive
  date: string; // ISO datetime
  /** a repayment the user put into a goal: that goal, and the deposit it made there */
  goalId?: string;
  txId?: string;
}

/**
 * One entry in the Utang & Pautang list. It is kept apart from the goals: money owed to the user is
 * not savings and money the user owes is not taken off them. Only a repayment put into a goal
 * becomes a real deposit (a normal Tx on that goal).
 */
export interface Debt {
  id: string;
  /** the other person's name, as typed */
  person: string;
  dir: DebtDir;
  amount: number;
  /** what it was for */
  note?: string;
  /** yyyy-mm-dd */
  startedOn: string;
  /** yyyy-mm-dd, optional */
  dueOn?: string;
  payments: DebtPayment[];
  /** set when the payments reach the amount */
  settledAt?: string;
  createdAt: string;
}

export interface AppState {
  v: 1;
  onboarded: boolean;
  name: string;
  /** Optional profile photo: a small square JPEG data URL (256x256), set from Profile. */
  avatar?: string;
  createdAt: string;
  settings: Settings;
  goals: Goal[];
  txs: Tx[];
  challenges: Challenge[];
  noSpend: string[];
  badges: Record<string, string>;
  chat: ChatMsg[];
  /** Utang & Pautang (added after 1.x: data saved before it has none, and loads with an empty list) */
  debts: Debt[];
}
