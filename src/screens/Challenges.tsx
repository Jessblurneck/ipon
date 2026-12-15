import { useEffect, useState } from 'react';
import { useApp, addChallenge, deleteChallenge, toggleChallengeCell, cellAmount, toggleNoSpend, getState } from '../lib/store';
import { activeGoals, isAlkansya } from '../lib/calc';
import { addDays, dayKey, diffDays, fromKey, startOfDay, weekdayShort } from '../lib/dates';
import { currencySymbol, money, parseAmount } from '../lib/format';
import { t, tn, type Key } from '../lib/i18n';
import { celebrate, closeSheet, confirmDialog, openSheet, toast, useUI } from '../lib/ui';
import { txFeedback } from '../lib/feedback';
import { Bar, Button, Field, IconButton, PageHeader, Pill, cx, tap } from '../components/ui';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import type { Challenge } from '../lib/types';
import { EmojiIcon, EmojiText } from '../components/EmojiIcon';

const TEMPLATES: { key: 'weekly' | 'daily' | 'custom'; emoji: string; title: Key; desc: Key; base: number; count: number; kind: 'weekly' | 'daily' }[] = [
  { key: 'weekly', emoji: '📅', title: 'chal.weekly.title', desc: 'chal.weekly.desc', base: 20, count: 52, kind: 'weekly' },
  { key: 'daily', emoji: '🔥', title: 'chal.daily.title', desc: 'chal.daily.desc', base: 50, count: 30, kind: 'daily' },
  { key: 'custom', emoji: '✨', title: 'chal.custom.title', desc: 'chal.custom.desc', base: 100, count: 60, kind: 'daily' },
];

const unitWord = (c: { kind: 'weekly' | 'daily' }, n: number) => tn(c.kind === 'weekly' ? 'unit.weekWord' : 'unit.dayWord', n);
const cellName = (c: { kind: 'weekly' | 'daily' }, i: number) => t(c.kind === 'weekly' ? 'challenge.weekN' : 'challenge.dayN', { n: i + 1 });

export function Challenges() {
  const s = useApp();
  const today = startOfDay();
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const nsWeek = week.filter((d) => s.noSpend.includes(dayKey(d))).length;

  return (
    <div className="pb-16">
      <PageHeader title={t('chal.title')} />
      <div className="flex flex-col gap-4 px-5">
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <span className="chip h-10 w-10 text-foreground">
              <Icon name="leaf" size={19} />
            </span>
            <div className="flex-1">
              <h2 className="section-title">{t('chal.noSpend')}</h2>
              <p className="text-[13px] text-muted-foreground">{t('chal.noSpendSub')}</p>
            </div>
            <span className="num rounded-full bg-honey-tint px-2.5 py-1 text-[13px] font-semibold text-honey-ink">{`${nsWeek}/7`}</span>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-1.5">
            {week.map((d) => {
              const k = dayKey(d);
              const on = s.noSpend.includes(k);
              const today = k === dayKey();
              return (
                <button
                  key={k}
                  onClick={() => {
                    tap('medium');
                    toggleNoSpend(k);
                  }}
                  aria-pressed={on}
                  aria-label={`${weekdayShort(d.getDay())} ${d.getDate()}`}
                  className={cx(
                    'press flex flex-col items-center gap-1.5 rounded-full pt-2.5 pb-3 transition-colors',
                    on ? 'bg-honey text-honey-foreground' : today ? 'shadow-[inset_0_0_0_2px_var(--foreground)] text-foreground' : 'bg-muted text-muted-foreground',
                  )}
                >
                  <span className="text-[12px] font-medium">{weekdayShort(d.getDay())}</span>
                  <span className="grid h-6 w-6 place-items-center">
                    {on ? <Icon name="leaf" size={14} /> : <span className="num text-[13px] font-semibold">{d.getDate()}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[12px] text-muted-foreground">{tn('chal.noSpendTotal', s.noSpend.length)}</p>
        </div>

        {s.challenges.map((c) => (
          <ChallengeCard key={c.id} c={c} />
        ))}

        <h2 className="section-title pt-2">{t('chal.start')}</h2>
        {/* list: icon, title + reward line, button */}
        <div className="card divide-y divide-border px-4">
          {TEMPLATES.map((tp) => (
            <div key={tp.key} className="flex items-center gap-3 py-3.5">
              <span className="chip h-10 w-10 text-foreground">
                <EmojiIcon emoji={tp.emoji} size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold">{t(tp.title)}</p>
                <p className="text-[13px] leading-snug text-muted-foreground">{t(tp.desc, { a: money(tp.base), b: money(tp.base * 2), z: money(tp.base * 52) })}</p>
              </div>
              <button
                onClick={() => {
                  tap();
                  openSheet({ name: 'challenge', template: tp.key });
                }}
                className="press h-11 shrink-0 rounded-full bg-primary px-5 text-[14px] font-bold text-primary-foreground hover:bg-primary/90"
                aria-label={`${t('ui.go')}: ${t(tp.title)}`}
              >
                {t('ui.go')}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ChallengeCard({ c }: { c: Challenge }) {
  const s = useApp();
  const goal = s.goals.find((g) => g.id === c.goalId);
  const doneIdx = Object.keys(c.done).map(Number);
  const total = Array.from({ length: c.count }, (_, i) => cellAmount(c, i)).reduce((a, b) => a + b, 0);
  const saved = doneIdx.reduce((a, i) => a + cellAmount(c, i), 0);
  const elapsed = diffDays(new Date(), fromKey(c.startDate));
  const currentIdx = Math.min(c.count - 1, Math.max(0, c.kind === 'weekly' ? Math.floor(elapsed / 7) : elapsed));
  const [lastTapped, setLastTapped] = useState<number | null>(null);

  const toggle = (i: number) => {
    tap('medium');
    setLastTapped(i);
    const r = toggleChallengeCell(c.id, i);
    if (r.result) {
      const res = r.result;
      celebrate({ amount: res.tx.amount, kind: 'deposit', goal: res.goal, beforePct: res.beforePct, afterPct: res.afterPct, milestone: res.milestone, completed: res.completed, message: txFeedback(res, getState()) });
    } else if (r.checked) toast({ text: t('chal.cellDone', { cell: cellName(c, i) }), sub: money(cellAmount(c, i)) });
  };

  return (
    <div className="card p-4">
      <div className="flex items-center gap-3">
        <EmojiIcon emoji={c.emoji} size={24} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate section-title">{c.title}</p>
          <p className="truncate text-[13px] text-muted-foreground">
            {`${doneIdx.length}/${c.count} ${unitWord(c, c.count)} · `}
            {goal ? <EmojiText text={`${goal.emoji} ${goal.name}`} /> : t('chal.notLinked')}
          </p>
        </div>
        <IconButton
          icon="trash"
          label={t('chal.remove')}
          onClick={async () => {
            if (await confirmDialog({ title: t('chal.quitTitle', { name: c.title }), message: t('chal.quitBody'), confirm: t('common.remove'), danger: true })) deleteChallenge(c.id);
          }}
        />
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <p className="num font-display text-[20px]">{money(saved)}</p>
        <p className="num text-[13px] text-muted-foreground">{t('common.of', { amount: money(total) })}</p>
      </div>
      <Bar pct={(saved / total) * 100} className="mt-1.5" />
      <div className="mt-4 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${c.count > 31 ? 13 : 10}, minmax(0, 1fr))` }}>
        {Array.from({ length: c.count }, (_, i) => {
          const done = i in c.done;
          const isNow = i === currentIdx && !done;
          return (
            <button
              key={i}
              onClick={() => toggle(i)}
              title={`${cellName(c, i)}: ${money(cellAmount(c, i))}`}
              aria-pressed={done}
              className={cx(
                'press grid aspect-square place-items-center rounded-sm text-[12px] font-medium transition-colors',
                done ? 'bg-honey text-honey-foreground' : isNow ? 'text-foreground ring-2 ring-foreground ring-inset' : 'bg-muted text-muted-foreground',
              )}
            >
              {done ? <Icon name="check" size={11} stroke={2.4} /> : i + 1}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[12px] text-muted-foreground">
        {t('chal.current', { cell: cellName(c, currentIdx) })} <b className="text-foreground">{money(cellAmount(c, currentIdx))}</b>. {t(goal ? 'chal.tapLinked' : 'chal.tap')}
      </p>
    </div>
  );
}

export function ChallengeSheet() {
  const { sheet } = useUI();
  const s = useApp();
  const open = sheet?.name === 'challenge';
  const tpl = TEMPLATES.find((x) => sheet?.name === 'challenge' && x.key === sheet.template) ?? TEMPLATES[0];
  // a challenge's cells are amounts, so it can never be linked to an alkansya (it would show what went in)
  const goals = activeGoals(s).filter((g) => !isAlkansya(g));
  const [base, setBase] = useState('');
  const [count, setCount] = useState('');
  const [title, setTitle] = useState('');
  const [goalId, setGoalId] = useState('');

  useEffect(() => {
    if (!open) return;
    setBase(String(tpl.base));
    setCount(String(tpl.count));
    setTitle(tpl.key === 'custom' ? '' : t(tpl.title));
    setGoalId(goals[0]?.id ?? '');
  }, [open, tpl.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const b = parseAmount(base) ?? 0;
  const n = Math.max(1, Math.min(tpl.kind === 'weekly' ? 52 : 365, parseInt(count || '0', 10) || 0));
  const total = tpl.kind === 'weekly' ? (b * n * (n + 1)) / 2 : b * n;

  const start = () => {
    if (b <= 0) return;
    addChallenge({ kind: tpl.kind, title: title.trim() || `${money(b)} × ${n} ${unitWord(tpl, n)}`, emoji: tpl.emoji, base: b, count: n, startDate: dayKey(), goalId: goalId || undefined });
    closeSheet();
    toast({ text: t('chal.started'), sub: t('chal.startedSub', { amount: money(total) }), emoji: tpl.emoji });
  };

  return (
    <Sheet open={open} onClose={closeSheet} title={<EmojiText text={`${tpl.emoji} ${t(tpl.title)}`} />}>
      <div className="flex flex-col gap-4 pb-3">
        {tpl.key === 'custom' && (
          <Field label={t('chal.name')}>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('chal.namePh', { amount: money(100) })} className="field" />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t(tpl.kind === 'weekly' ? 'chal.week1' : 'chal.perDay')}>
            <div className="relative">
              <span className="absolute top-1/2 left-3.5 -translate-y-1/2 font-semibold text-muted-foreground">{currencySymbol()}</span>
              <input inputMode="decimal" value={base} onChange={(e) => setBase(e.target.value.replace(/[^\d.]/g, ''))} className="field num pl-8 font-semibold" />
            </div>
          </Field>
          <Field label={t(tpl.kind === 'weekly' ? 'calc.weeks' : 'calc.days')}>
            <input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ''))} className="field num font-semibold" />
          </Field>
        </div>
        <Field label={t('chal.logTo')}>
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {goals.map((g) => (
              <button
                key={g.id}
                onClick={() => {
                  tap();
                  setGoalId(g.id);
                }}
                className={cx('press pill', goalId === g.id ? 'pill-on' : 'hover:bg-muted')}
              >
                <EmojiText text={`${g.emoji} ${g.name}`} />
              </button>
            ))}
            <button onClick={() => setGoalId('')} className={cx('press pill', !goalId ? 'pill-on' : 'hover:bg-muted')}>
              {t('chal.justTrack')}
            </button>
          </div>
        </Field>
        <div className="inset-panel p-4 text-center">
          <p className="text-[13px] font-medium text-muted-foreground">{t('chal.youSave')}</p>
          <p className="num font-display text-[30px]">{money(total)}</p>
          <p className="text-[13px] text-muted-foreground">{t('chal.in', { n, unit: unitWord(tpl, n) })}</p>
        </div>
        <Button size="lg" block disabled={b <= 0} onClick={start}>
          {t('chal.startBtn')}
        </Button>
      </div>
    </Sheet>
  );
}
