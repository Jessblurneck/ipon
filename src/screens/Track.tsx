import { useMemo, useState } from 'react';
import { useApp, toggleNoSpend } from '../lib/store';
import { dayTotals, missedDays, monthBreakdown, monthFlow, streakInfo } from '../lib/calc';
import { dayKey, fmtDate, fmtMonth, fromKey, weekdayInitials } from '../lib/dates';
import { money } from '../lib/format';
import { t, tn, type Key } from '../lib/i18n';
import { closeSheet, openSheet, push, useUI } from '../lib/ui';
import { Button, PageHeader, ScreenTitle, Segmented, Toggle, cx, tap } from '../components/ui';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { EmojiTile, SealedNote, TxRow, todayFocus } from '../components/GoalBits';
import { HistoryList } from './Goals';
import { EmojiText } from '../components/EmojiIcon';
import { Hachi } from '../components/Hachi';

/**
 * The streak as a small honey ring: how far the current run is toward the best one (a full ring
 * means this is the best run yet), with a flame in the middle. Decorative; the numbers are text.
 */
function StreakRing({ current, best }: { current: number; best: number }) {
  const size = 68;
  const w = 7;
  const r = (size - w) / 2;
  const c = 2 * Math.PI * r;
  const p = best > 0 ? Math.min(1, current / best) : 0;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={w} />
        {p > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--honey)" strokeWidth={w} strokeLinecap="round" className="glow-mark" strokeDasharray={`${c * p} ${c}`} />}
      </svg>
      <Icon name="flame" size={24} duo filled={current > 0} className={current > 0 ? 'text-foreground' : 'text-muted-foreground'} />
    </span>
  );
}

/**
 * Plan, top to bottom: one summary card (the streak with a ring toward the best run, and this
 * month's savings), the "Today" card with Hachi and the one Save button, a light calendar (saved
 * days in soft honey, small marks under the number, the month's counts as its legend), the month's
 * money flow as one card, then the tools (calculator, challenges, statistics).
 */
export function Track() {
  const s = useApp();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const st = useMemo(() => streakInfo(s.txs), [s.txs]);
  const totalsByDay = useMemo(() => dayTotals(s.txs), [s.txs]);
  const missed = useMemo(() => new Set(missedDays(s.txs, month)), [s.txs, month]);
  const noSpend = useMemo(() => new Set(s.noSpend), [s.noSpend]);
  const flow = useMemo(() => monthFlow(s.txs.filter((x) => !x.initial), null, month), [s.txs, month]);
  const thisMonth = useMemo(() => monthFlow(s.txs.filter((x) => !x.initial), null, new Date()), [s.txs]);
  const breakdown = useMemo(() => monthBreakdown(s, month), [s, month]);
  const today = useMemo(() => todayFocus(s), [s]);
  const todayK = dayKey();

  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const lead = month.getDay();
  const monthKeys = Array.from({ length: daysInMonth }, (_, i) => dayKey(new Date(month.getFullYear(), month.getMonth(), i + 1)));
  const activeDays = monthKeys.filter((k) => (totalsByDay[k]?.dep ?? 0) > 0).length;
  const nsCount = monthKeys.filter((k) => noSpend.has(k)).length;
  const isCurrent = month.getFullYear() === new Date().getFullYear() && month.getMonth() === new Date().getMonth();
  const initials = weekdayInitials();
  const { focus, focusLeft } = today;
  const hasFocus = !!focus && focusLeft > 0;
  const goMonth = (step: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + step, 1));
  const flowSum = flow.inflow + flow.outflow;

  return (
    <div className="flex flex-col gap-6 px-5 pt-safe pb-[calc(var(--tb-bottom)+82px)]">
      <ScreenTitle
        title={t('track.title')}
        className="pt-1.5"
        right={
          <button onClick={() => (tap(), push({ name: 'history' }))} className="press -mr-1 flex h-11 items-center gap-1 px-1 text-[14px] font-semibold text-muted-foreground hover:text-foreground">
            <Icon name="clock" size={17} />
            {t('history.title')}
          </button>
        }
      />

      {/* ══ how am I doing (streak and this month), then the one thing to do today ══ */}
      <div className="-mt-2 flex flex-col gap-3">
        <section className="card glow-hero overflow-hidden">
          <button
            onClick={() => (tap(), openSheet({ name: 'stat', kind: 'streak' }))}
            className="press flex w-full items-center gap-4 px-5 pt-[18px] pb-4 text-left hover:bg-muted/40"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="eyebrow">{t('track.currentStreak')}</span>
              <span className="mt-1 flex items-baseline gap-1.5">
                <span className="num font-display text-[40px] leading-[44px]">{st.current}</span>
                <span className="text-[17px] font-bold text-muted-foreground">{tn('unit.dayWord', st.current)}</span>
              </span>
              <span className="mt-1 text-[13px] leading-[18px] text-muted-foreground">{st.current > 0 ? t('track.best', { n: st.best }) : t('track.start')}</span>
            </span>
            <StreakRing current={st.current} best={st.best} />
          </button>
          <div className="mx-5 h-px bg-border" />
          <button onClick={() => (tap(), openSheet({ name: 'stat', kind: 'month' }))} className="press flex min-h-[64px] w-full items-center gap-3 px-5 py-3 text-left hover:bg-muted/40">
            <span className="chip h-10 w-10 text-foreground">
              <Icon name="coins" size={20} />
            </span>
            <span className="min-w-0 flex-1 text-[14px] font-medium text-muted-foreground">{t('track.savedMonth')}</span>
            <span className="num font-display text-[20px] leading-6">{money(thisMonth.inflow, { compact: thisMonth.inflow >= 100000 })}</span>
            <Icon name="right" size={16} className="-mr-1 shrink-0 text-muted-foreground" />
          </button>
        </section>

        {/* today: Hachi, the nudge and the one primary action on the screen */}
        <section className="card flex items-center gap-3 py-3.5 pr-3.5 pl-3">
          <Hachi mood={st.savedToday ? 'love' : st.atRisk ? 'determined' : 'wave'} size={48} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="eyebrow">{t('home.today')}</span>
            <span className="mt-0.5 text-[15px] leading-5 font-semibold text-pretty">{hasFocus ? t('home.nudge.start', { amount: money(focusLeft), name: focus.g.name }) : t(st.savedToday ? 'track.logged' : st.atRisk ? 'track.atRisk' : 'track.start')}</span>
          </div>
          <button
            onClick={() => {
              tap('medium');
              openSheet(hasFocus ? { name: 'save', goalId: focus.g.id, amount: focusLeft } : { name: 'save' });
            }}
            className="press ink-pill flex h-11 shrink-0 items-center justify-center rounded-full px-5 text-[15px]"
          >
            {t('common.save')}
          </button>
        </section>
      </div>

      {/* ══ calendar: light day numbers, saved days in soft honey, marks under the number ══ */}
      <section className="card px-3 pt-2.5 pb-0">
        <div className="flex items-center justify-between pl-2">
          <h2 className="section-title">{fmtMonth(month)}</h2>
          <div className="flex items-center gap-2 py-1 pr-1">
            <button onClick={() => (tap(), goMonth(-1))} aria-label={t('track.prevMonth')} className="press icon-btn">
              <Icon name="left" size={18} />
            </button>
            <button onClick={() => !isCurrent && (tap(), goMonth(1))} disabled={isCurrent} aria-label={t('track.nextMonth')} className="press icon-btn disabled:opacity-30">
              <Icon name="right" size={18} />
            </button>
          </div>
        </div>
        <div className="mt-1 grid grid-cols-7 text-center">
          {initials.map((w, i) => (
            <span key={i} className="pb-1 text-[12px] leading-5 font-semibold text-muted-foreground">
              {w}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`l${i}`} />
          ))}
          {monthKeys.map((k, i) => {
            const dep = totalsByDay[k]?.dep ?? 0;
            const future = k > todayK;
            const isToday = k === todayK;
            const ns = noSpend.has(k);
            const miss = missed.has(k) && !ns;
            const marks = [dep > 0 && t('track.legend.saved'), miss && t('track.legend.missed'), ns && t('track.legend.noSpend')].filter(Boolean).join(', ');
            return (
              <button
                key={k}
                disabled={future}
                onClick={() => {
                  tap();
                  openSheet({ name: 'day', key: k });
                }}
                className="press flex h-11 flex-col items-center justify-start gap-[2px] disabled:opacity-45"
                aria-label={`${fmtDate(k)}${isToday ? `, ${t('date.today')}` : ''}${dep ? `, ${t('track.savedAmount', { amount: money(dep) })}` : ''}${marks && !dep ? `, ${marks}` : ns && dep ? `, ${t('track.legend.noSpend')}` : ''}`}
                aria-current={isToday ? 'date' : undefined}
              >
                <span
                  className={cx(
                    'num grid h-8 w-8 place-items-center rounded-full text-[14px] leading-none',
                    dep > 0 ? 'bg-honey-tint font-bold text-honey-ink' : isToday ? 'font-bold text-foreground' : future ? 'font-medium text-muted-foreground' : 'font-medium text-foreground',
                    isToday && 'ring-2 ring-foreground',
                  )}
                >
                  {i + 1}
                </span>
                <span className="flex h-2 items-center justify-center gap-[3px]" aria-hidden="true">
                  {dep > 0 && <span className="h-[5px] w-[5px] rounded-full bg-honey-deep" />}
                  {miss && <span className="h-[2px] w-[8px] rounded-full bg-destructive" />}
                  {ns && <Icon name="leaf" size={10} className="text-success" />}
                </span>
              </button>
            );
          })}
        </div>
        {/* the month's counts double as the legend */}
        <div className="-mx-3 mt-1 grid grid-cols-3 divide-x divide-border border-t border-border">
          {(
            [
              ['saved', activeDays, 'track.legend.saved'],
              ['missed', missed.size, 'track.legend.missed'],
              ['ns', nsCount, 'track.legend.noSpend'],
            ] as const
          ).map(([m, n, label]) => (
            <span key={m} className="flex flex-col items-center gap-0.5 py-3">
              <span className="num font-display text-[17px] leading-[22px]">{n}</span>
              <span className="flex items-center gap-1.5 text-[12px] leading-4 font-medium text-muted-foreground">
                <span className="grid w-2.5 place-items-center" aria-hidden="true">
                  {m === 'saved' ? <span className="h-[6px] w-[6px] rounded-full bg-honey-deep" /> : m === 'missed' ? <span className="h-[2px] w-[9px] rounded-full bg-destructive" /> : <Icon name="leaf" size={11} className="text-success" />}
                </span>
                {t(label)}
              </span>
            </span>
          ))}
        </div>
      </section>

      {/* ══ the month's money flow: in / out / net, one proportional bar, then each pocket ══ */}
      <section className="flex flex-col gap-3">
        <h2 className="section-title">{t('track.flow', { month: fmtMonth(month, false) })}</h2>
        <div className="list-card">
          <div className="px-4 pt-4 pb-4">
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ['fund.in', money(flow.inflow, { compact: true, sign: flow.inflow > 0 }), '', 'bg-foreground'],
                  ['fund.out', money(-flow.outflow, { compact: true }), flow.outflow > 0 ? 'text-destructive' : '', 'bg-destructive'],
                  ['fund.net', money(flow.net, { sign: flow.net > 0, compact: true }), flow.net > 0 ? 'text-success' : flow.net < 0 ? 'text-destructive' : '', ''],
                ] as [Key, string, string, string][]
              ).map(([k, v, c, dot]) => (
                <div key={k} className="flex min-w-0 flex-col gap-1">
                  <span className="flex items-center gap-1.5 text-[12px] leading-4 font-medium text-muted-foreground">
                    {dot && <span className={cx('h-2 w-2 rounded-full', dot)} aria-hidden="true" />}
                    {t(k)}
                  </span>
                  <span className={cx('num font-display truncate text-[18px] leading-6', c)}>{v}</span>
                </div>
              ))}
            </div>
            <div className="mt-3.5 flex h-2 gap-[3px] overflow-hidden rounded-full bg-track" aria-hidden="true">
              {flow.inflow > 0 && <span className="h-full rounded-full bg-foreground" style={{ flexGrow: flow.inflow / flowSum, flexBasis: 0 }} />}
              {flow.outflow > 0 && <span className="h-full min-w-[4px] rounded-full bg-destructive" style={{ flexGrow: flow.outflow / flowSum, flexBasis: 0 }} />}
            </div>
          </div>
          {breakdown.length > 0 ? (
            breakdown.map((b) => {
              const max = Math.max(...breakdown.map((x) => x.inflow + x.outflow));
              return (
                <button key={b.goal.id} onClick={() => (tap(), push(b.goal.kind === 'goal' ? { name: 'goal', id: b.goal.id } : { name: 'fund', id: b.goal.id }))} className="press flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/60">
                  <EmojiTile goal={b.goal} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[15px] font-semibold">
                        <EmojiText text={b.goal.name} />
                      </p>
                      <p className={cx('num font-display text-[14px]', b.net < 0 && 'text-destructive')}>{money(b.net, { sign: b.net > 0 })}</p>
                    </div>
                    <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-track">
                      <div className="h-full bg-foreground" style={{ width: `${(b.inflow / max) * 100}%` }} />
                      <div className="h-full bg-destructive" style={{ width: `${(b.outflow / max) * 100}%` }} />
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <p className="px-4 py-4 text-center text-[14px] text-muted-foreground">{t('track.noActivity')}</p>
          )}
        </div>
      </section>

      {/* ── tools ── */}
      <section className="flex flex-col gap-3">
        <h2 className="section-title">{t('ui.tools')}</h2>
        <div className="list-card">
          {(
            [
              ['calc', 'home.action.calc', () => push({ name: 'calculator' })],
              ['flag', 'chal.title', () => push({ name: 'challenges' })],
              ['chart', 'stats.title', () => push({ name: 'stats' })],
              ['swap', 'debt.title', () => push({ name: 'debts' })],
            ] as const
          ).map(([icon, label, go]) => (
            <button
              key={label}
              onClick={() => {
                tap();
                go();
              }}
              className="press flex min-h-[56px] w-full items-center gap-3 px-4 text-left hover:bg-muted/60"
            >
              <span className="chip h-10 w-10 text-foreground">
                <Icon name={icon} size={20} />
              </span>
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{t(label)}</span>
              <Icon name="right" size={16} className="text-muted-foreground" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

/** Every entry across goals and funds, filterable by direction and pocket. */
export function History() {
  const s = useApp();
  const [dir, setDir] = useState<'all' | 'in' | 'out'>('all');
  const [pocket, setPocket] = useState<string>('');
  const live = s.goals.filter((g) => !g.archived);
  const txs = useMemo(
    () =>
      s.txs
        .filter((x) => (dir === 'all' ? true : dir === 'in' ? x.type === 'deposit' : x.type === 'withdraw') && (!pocket || x.goalId === pocket))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [s.txs, dir, pocket],
  );
  const sumIn = txs.filter((x) => x.type === 'deposit').reduce((a, x) => a + x.amount, 0);
  const sumOut = txs.filter((x) => x.type === 'withdraw').reduce((a, x) => a + x.amount, 0);

  return (
    <div className="pb-16">
      <PageHeader title={t('history.title')} sub={tn('history.count', txs.length)} />
      <div className="flex flex-col gap-4 px-5">
        <Segmented
          value={dir}
          onChange={setDir}
          options={[
            { value: 'all', label: t('history.all') },
            { value: 'in', label: t('fund.in') },
            { value: 'out', label: t('fund.out') },
          ]}
        />
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
          <button onClick={() => (tap(), setPocket(''))} className={cx('press pill', !pocket ? 'pill-on' : 'hover:bg-muted')}>
            {t('history.everything')}
          </button>
          {live.map((g) => (
            <button key={g.id} onClick={() => (tap(), setPocket(g.id))} className={cx('press pill', pocket === g.id ? 'pill-on' : 'hover:bg-muted')}>
              <EmojiText text={`${g.emoji} ${g.name}`} />
            </button>
          ))}
        </div>
        <div className="flex gap-4 px-1 text-[13px] font-semibold">
          <span className="num flex items-center gap-1.5">
            <Icon name="arrowIn" size={14} /> {money(sumIn)}
          </span>
          <span className="num flex items-center gap-1.5 text-destructive">
            <Icon name="arrowOut" size={14} /> {money(sumOut)}
          </span>
          {/* drops into a sealed alkansya are listed, but never in these sums */}
          <SealedNote n={new Set(txs.filter((x) => x.sealed).map((x) => x.goalId)).size} kind="notCounted" className="min-w-0 text-muted-foreground" />
        </div>
        <HistoryList txs={txs} showGoal={!pocket} />
      </div>
    </div>
  );
}

export function DaySheet() {
  const { sheet } = useUI();
  const s = useApp();
  const open = sheet?.name === 'day';
  const key = sheet?.name === 'day' ? sheet.key : dayKey();
  const items = s.txs.filter((x) => dayKey(x.date) === key && !x.initial).sort((a, b) => a.date.localeCompare(b.date));
  const ns = s.noSpend.includes(key);
  const net = items.reduce((a, x) => a + (x.type === 'deposit' ? x.amount : -x.amount), 0);
  return (
    <Sheet open={open} onClose={closeSheet} title={fmtDate(fromKey(key), true)}>
      <div className="flex flex-col gap-4 pb-3">
        <div className="flex flex-col gap-1">
          <p className="text-[13px] font-medium text-muted-foreground">{t('day.net')}</p>
          <p className={cx('money-xl', net < 0 && 'text-destructive')}>{money(net, { sign: net > 0 })}</p>
          <SealedNote n={new Set(items.filter((x) => x.sealed).map((x) => x.goalId)).size} kind="notCounted" className="text-muted-foreground" />
        </div>
        {items.length ? (
          <div className="list-card">
            {items.map((x) => (
              <div key={x.id} className="px-4">
                <TxRow tx={x} goal={s.goals.find((g) => g.id === x.goalId)} showDate={false} />
              </div>
            ))}
          </div>
        ) : (
          <p className="card px-4 py-5 text-center text-[14px] text-muted-foreground">{t('day.empty')}</p>
        )}
        <div className="card flex items-center gap-3 px-4 py-3.5">
          <span className="chip h-10 w-10 text-foreground">
            <Icon name="leaf" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">{t('day.noSpend')}</p>
            <p className="text-[13px] text-muted-foreground">{t('day.noSpendHint')}</p>
          </div>
          <Toggle on={ns} onChange={() => toggleNoSpend(key)} label={t('day.noSpend')} />
        </div>
        <Button size="lg" block icon="plus" onClick={() => openSheet({ name: 'save', date: key })}>
          {t('day.add')}
        </Button>
      </div>
    </Sheet>
  );
}
