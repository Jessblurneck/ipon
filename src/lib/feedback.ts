import type { TxResult } from './store';
import type { AppState } from './types';
import { goalStats, isFund, streakInfo } from './calc';
import { fmtDate, humanDays } from './dates';
import { money, pctLabel } from './format';
import { t } from './i18n';

/** Instant feedback: tell the user what this entry did for them. */
export function txFeedback(r: TxResult, s: AppState): string {
  const st = goalStats(r.goal, s.txs);
  const g = r.goal;
  // a drop into a sealed alkansya: the count and the day it opens, never an amount
  if (r.sealed && g.seal) return t('alk.fb', { n: r.drops, date: fmtDate(g.seal.opensOn, true) });
  const openFund = isFund(g) && g.target <= 0;

  if (r.tx.type === 'withdraw') {
    if (openFund) return t('fb.fundOut', { name: g.name, balance: money(st.saved) });
    if (st.daily) return t('fb.withdrawPlan', { name: g.name, pct: pctLabel(st.pct), daily: money(st.daily) });
    return t('fb.withdraw', { name: g.name, pct: pctLabel(st.pct) });
  }
  if (r.completed) return t('fb.completed', { name: g.name });

  const parts: string[] = [];
  if (openFund) parts.push(t('fb.fundIn', { name: g.name, balance: money(st.saved) }));
  else {
    if (r.milestone) parts.push(t('fb.milestone', { n: r.milestone }));
    if (st.daily && r.tx.amount >= st.daily)
      parts.push(r.tx.amount > st.daily * 1.05 ? t('fb.coversExtra', { daily: money(st.daily), extra: money(r.tx.amount - st.daily) }) : t('fb.covers', { daily: money(st.daily) }));
    else if (st.daily) parts.push(t('fb.toGoPlan', { left: money(st.remaining), daily: money(st.daily) }));
    else parts.push(t('fb.toGo', { left: money(st.remaining) }));
    if (st.eta && st.aheadDays != null && st.aheadDays > 0) parts.push(t('fb.early', { time: humanDays(st.aheadDays), date: fmtDate(st.eta) }));
  }
  if (r.firstToday) {
    const streak = streakInfo(s.txs).current;
    parts.push(streak > 1 ? t('fb.streak', { n: streak }) : t('fb.streakStart'));
  }
  return parts.join(' ');
}
