/**
 * Utang & Pautang: read-only helpers over the ledger (the store keeps and changes it). Nothing here
 * touches goals or savings totals: money owed is not savings, and money the user owes is not taken
 * off them.
 */
import type { AppState, Debt } from './types';
import { dayKey, diffDays, fmtDate, fromKey } from './dates';
import { money, round2 } from './format';
import { t, tn } from './i18n';

/** What has been paid on an entry so far. */
export const debtPaid = (d: Debt) => round2(d.payments.reduce((a, p) => a + p.amount, 0));
/** What is still left on an entry (never below 0). */
export const debtLeft = (d: Debt) => Math.max(0, round2(d.amount - debtPaid(d)));

/** How far the payments are along, 0-100. */
export const debtPct = (d: Debt) => (d.amount > 0 ? Math.min(100, (debtPaid(d) / d.amount) * 100) : 0);

/** Days past the due date (0 or less when not past due, or no due date). */
export const daysOverdue = (d: Debt, now = new Date()) => (d.dueOn && !d.settledAt ? diffDays(now, fromKey(d.dueOn)) : 0);

/**
 * The ledger at a glance. Open "they owe me" entries run past-due first (longest first), then by due
 * date, then oldest; open "I owe" entries run smallest amount left first (clearing one small debt
 * fully first keeps people going); settled entries newest first.
 */
export function ledger(s: AppState, now = new Date()) {
  const open = s.debts.filter((d) => !d.settledAt);
  const byDue = (a: Debt, b: Debt) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999') || a.startedOn.localeCompare(b.startedOn);
  const owedToMe = open.filter((d) => d.dir === 'owedToMe').sort(byDue);
  const iOwe = open.filter((d) => d.dir === 'iOwe').sort((a, b) => debtLeft(a) - debtLeft(b) || byDue(a, b));
  const settled = s.debts.filter((d) => d.settledAt).sort((a, b) => (b.settledAt ?? '').localeCompare(a.settledAt ?? ''));
  const sum = (xs: Debt[]) => Math.round(xs.reduce((a, d) => a + debtLeft(d), 0) * 100) / 100;
  return {
    owedToMe,
    iOwe,
    settled,
    owedTotal: sum(owedToMe),
    oweTotal: sum(iOwe),
    open: open.length,
    overdue: open.filter((d) => daysOverdue(d, now) > 0).length,
  };
}

/** "Due 3 days ago" · "Due today" · "Due Dec 20" (calm wording; nothing when there is no due date). */
export function dueLabel(d: Debt, now = new Date()): string {
  if (!d.dueOn) return '';
  const late = daysOverdue(d, now);
  if (late > 0) return tn('debt.overdue', late);
  if (d.dueOn === dayKey(now)) return t('debt.dueToday');
  return t('debt.dueOn', { date: fmtDate(d.dueOn) });
}

/** Names already used, most recent first, without repeats (for the name suggestions). */
export function knownNames(s: AppState): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const d of [...s.debts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const k = d.person.trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(d.person.trim());
  }
  return out;
}

export type RemindTone = 'gentle' | 'direct';

/**
 * A short, polite reminder in the app's language with the person's name, what is left, and (when
 * set) what it was for and the due date. Never rude, never shaming: the user can edit it before
 * sending.
 */
export function reminderText(d: Debt, tone: RemindTone): string {
  const left = debtLeft(d);
  const amount = t(debtPaid(d) > 0 ? 'debt.msg.rest' : 'debt.msg.full', { amount: money(left) });
  const what = d.note ? t('debt.msg.what', { note: d.note }) : '';
  const due = d.dueOn ? t('debt.msg.due', { date: fmtDate(d.dueOn, true) }) : '';
  // the name as the user typed it ("Tita Baby" stays whole), and editable before it is sent
  return t(tone === 'gentle' ? 'debt.msg.gentle' : 'debt.msg.direct', { name: d.person.trim(), amount, what, due });
}
