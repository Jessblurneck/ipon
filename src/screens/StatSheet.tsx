import { useMemo, type ReactNode } from 'react';
import { useApp } from '../lib/store';
import { activeGoals, balanceSeries, dailySeries, flowSeries, lastDays, streakInfo, totals } from '../lib/calc';
import { dayKey, monthShort, weekdayShort } from '../lib/dates';
import { money } from '../lib/format';
import { t, type Key } from '../lib/i18n';
import { closeSheet, useUI, type StatKind } from '../lib/ui';
import { Sheet } from '../components/Sheet';
import { AnimatedNumber } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { SealedNote } from '../components/GoalBits';
import { AreaChart, FlowBars, WeekBars } from '../components/Charts';
import { DayHoneycomb } from '../components/Hex';

const META: Record<StatKind, { cap: Key; unit: Key; icon: IconName; chart: Key }> = {
  total: { cap: 'stat.allTime', unit: 'stat.totalSub', icon: 'wallet', chart: 'home.trend30' },
  month: { cap: 'common.thisMonth', unit: 'stat.monthSub', icon: 'trend', chart: 'fund.sixMonths' },
  streak: { cap: 'home.streakTile', unit: 'stat.streakSub', icon: 'flame', chart: 'home.last30' },
  week: { cap: 'stat.weekCap', unit: 'stat.weekSub', icon: 'calendar', chart: 'home.dailySavings' },
};

/**
 * Detail sheet for a Home tile (the reference's "3.2k reps logged" sheet): caption, a big
 * number that counts up, one plain sentence, and the chart that explains the number.
 */
export function StatSheet() {
  const { sheet } = useUI();
  const s = useApp();
  const open = sheet?.name === 'stat';
  const kind: StatKind = sheet?.name === 'stat' ? sheet.kind : 'total';
  const tot = useMemo(() => totals(s), [s]);
  const st = useMemo(() => streakInfo(s.txs), [s.txs]);
  const m = META[kind];

  let value = 0;
  let format = (n: number) => money(n, { cents: false });
  let body = '';
  let chart: ReactNode = null;

  if (kind === 'total') {
    value = tot.total;
    body = t('stat.totalBody', { n: activeGoals(s).length, amount: money(tot.thisMonth, { sign: true }) });
    chart = <AreaChart values={balanceSeries(s.txs, 30).map((d) => d.value)} height={130} />;
  } else if (kind === 'month') {
    value = tot.thisMonth;
    const flows = flowSeries(s.txs.filter((x) => !x.initial), null, 6);
    const cur = flows[flows.length - 1];
    body = t('stat.monthBody', { last: money(tot.lastMonth), in: money(cur.inflow), out: money(cur.outflow) });
    chart = <FlowBars data={flows.map((f, i) => ({ label: monthShort(f.month.getMonth()), inflow: f.inflow, outflow: f.outflow, current: i === flows.length - 1 }))} />;
  } else if (kind === 'streak') {
    value = st.current;
    format = (n) => String(Math.round(n));
    body = t('stat.streakBody', { best: st.best });
    chart = <DayHoneycomb days={lastDays(s, 30)} today={dayKey()} />;
  } else {
    value = tot.week;
    body = t('stat.weekBody', { avg: money(tot.week / 7) });
    chart = <WeekBars data={dailySeries(s.txs, 7).map((d, i, a) => ({ label: weekdayShort(d.date.getDay()).slice(0, 2), value: Math.max(0, d.value), today: i === a.length - 1 }))} />;
  }

  return (
    <Sheet open={open} onClose={closeSheet} title={t(m.cap)}>
      <div className="flex flex-col gap-1 pb-4">
        <AnimatedNumber value={value} format={format} className="money-xl block" />
        <p className="mt-1 text-[15px] font-semibold">{t(m.unit)}</p>
        <p className="text-[15px] leading-[22px] text-muted-foreground">{body}</p>
        {kind !== 'streak' && <SealedNote n={tot.sealedCount} kind="notCounted" className="mt-1 text-muted-foreground" />}
        <div className="card mt-4 p-4">
          <p className="eyebrow mb-3 flex items-center gap-1.5">
            <Icon name={m.icon} size={15} /> {t(m.chart)}
          </p>
          {chart}
        </div>
      </div>
    </Sheet>
  );
}
