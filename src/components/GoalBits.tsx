import type { KeyboardEvent } from 'react';
import type { AppState, Goal, Tx } from '../lib/types';
import { daysToOpen, goalStats, isAlkansya, isBroken, isReady, missionGoals, sealProgress, suggestedToday, type GoalStats, type GoalStatus } from '../lib/calc';
import { money, pctLabel } from '../lib/format';
import { fmtDate, fmtTime, fromKey, monthShort, relDay } from '../lib/dates';
import { t, tn, type Key } from '../lib/i18n';
import { photoBlur } from '../lib/photo';
import { Bar, Pill, cx, tap } from './ui';
import { Icon } from './Icon';
import { EmojiIcon, EmojiText } from './EmojiIcon';
import { AlkansyaJar } from './Alkansya';
import { openSheet, push } from '../lib/ui';

/** "Jul 2028" */
export const monthYear = (d: Date) => `${monthShort(d.getMonth())} ${d.getFullYear()}`;

/**
 * A goal's photo, blurred by how much is still to save: heavy at 0%, clear at 100% (it sharpens
 * smoothly as the percent grows). `blur` is the blur at 0% in px; scale it with the photo's size.
 * Slightly zoomed while blurred, so the soft edge never shows inside its frame.
 */
export function GoalPhoto({ src, pct, blur, className, alt = '' }: { src: string; pct: number; blur: number; className?: string; alt?: string }) {
  const b = photoBlur(pct, blur);
  return (
    <span className={cx('goal-photo relative block shrink-0 overflow-hidden bg-muted', className)}>
      <img src={src} alt={alt} draggable={false} className="h-full w-full object-cover" style={{ filter: b > 0 ? `blur(${b}px)` : undefined, transform: b > 0 ? `scale(${1 + Math.min(0.25, b / 40)})` : undefined }} />
    </span>
  );
}

/**
 * The goal's mark inside the neutral 40px tile (or any square `size`): the alkansya jar (cracked once
 * broken), the goal's photo (blurred by `pct`), or its icon.
 */
export function GoalGlyph({ goal, pct = 0, size = 20, tile = 40 }: { goal: Goal; pct?: number; size?: number; tile?: number }) {
  if (isAlkansya(goal)) return <AlkansyaJar size={Math.round(tile * 0.9)} state={isBroken(goal) ? 'broken' : 'sealed'} />;
  if (goal.photo) return <GoalPhoto src={goal.photo} pct={pct} blur={Math.max(2, tile * 0.14)} className="h-full w-full rounded-[inherit]" />;
  return <EmojiIcon emoji={goal.emoji} size={size} />;
}

/** "Sealed · 2 drops": what a sealed alkansya shows wherever an amount would be. */
export const sealedLabel = (st: GoalStats) => `${t('alk.sealed')} · ${tn('alk.drops', st.drops)}`;

/** A quiet line under a total that leaves sealed alkansyas out ("plus 1 sealed alkansya"). */
export function SealedNote({ n, kind = 'plus', className }: { n: number; kind?: 'plus' | 'notCounted'; className?: string }) {
  if (!n) return null;
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-[12px] leading-4 font-semibold', className)}>
      <Icon name="lock" size={12} stroke={2.2} />
      {tn(kind === 'plus' ? 'alk.plusSealed' : 'alk.notCounted', n)}
    </span>
  );
}

/** Finish line for a goal: "By Jul 2028" when it has a deadline, "~Jul 2028" from the current pace, else "No deadline". */
export function finishLabel(goal: Goal, st: GoalStats) {
  if (goal.seal?.brokenAt) return t(goal.seal.early ? 'alk.openedEarlyOn' : 'alk.openedOn', { date: fmtDate(goal.seal.brokenAt) });
  if (goal.seal) return isReady(goal) ? t('alk.ready') : t('alk.opens', { date: fmtDate(goal.seal.opensOn, true) });
  if (st.done) return goal.completedAt ? t('goal.completedOn', { date: fmtDate(goal.completedAt) }) : t('status.done');
  if (goal.deadline) return t('goal.by', { date: monthYear(fromKey(goal.deadline)) });
  if (st.eta) return t('ui.etaShort', { date: monthYear(st.eta) });
  return t('goal.noDeadline');
}

/** Soft tint of the goal's own colour (kept for callers; the calm theme uses honey instead). */
export const goalTint = (g: Goal, pct = 13) => `color-mix(in srgb, ${g.color} ${pct}%, var(--card))`;

/**
 * What to save today: the first of the top three open goals that still needs money today, and how
 * much is left for it. Shared by Home's "Today" card and the Plan screen's "Today" row.
 */
export function todayFocus(s: AppState) {
  const open = missionGoals(s)
    .map((g) => ({ g, st: goalStats(g, s.txs) }))
    .filter((x) => !x.st.done);
  const mission = open.slice(0, 3).map((x) => ({ ...x, need: suggestedToday(x.st) }));
  const pending = mission.filter((m) => m.st.savedToday < m.need);
  const focus = pending[0];
  return {
    open,
    mission,
    focus,
    focusLeft: focus ? Math.max(0, focus.need - focus.st.savedToday) : 0,
    allDone: mission.length > 0 && pending.length === 0,
  };
}

const open = (g: Goal) => {
  tap();
  push(g.kind === 'goal' ? { name: 'goal', id: g.id } : { name: 'fund', id: g.id });
};

/**
 * One goal as a row inside a list card: the name, "saved of target" and a thin honey bar. With
 * `detail` it also shows the finish line, the percentage and a quick "save" button.
 */
export function GoalRow({ goal, st, detail = false }: { goal: Goal; st: GoalStats; detail?: boolean }) {
  const go = () => open(goal);
  if (st.sealed) return <AlkansyaRow goal={goal} st={st} detail={detail} />;
  const broken = isBroken(goal);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={goal.name}
      onClick={go}
      onKeyDown={(e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), go())}
      className="press flex cursor-pointer flex-col gap-2.5 px-4 py-3.5 text-left hover:bg-muted/60"
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          {goal.photo ? (
            <GoalPhoto src={goal.photo} pct={st.pct} blur={4} className="h-7 w-7 self-center rounded-[8px]" />
          ) : broken ? (
            <AlkansyaJar size={22} state="broken" className="self-center" />
          ) : (
            <EmojiIcon emoji={goal.emoji} size={18} className="shrink-0 self-center text-foreground" />
          )}
          <span className="truncate text-[15px] font-semibold">
            <EmojiText text={goal.name} />
          </span>
        </span>
        <span className="num shrink-0 text-[13px] text-muted-foreground">
          {broken ? money(st.saved) : t('common.ofAmount', { saved: money(st.saved), target: money(goal.target, { compact: goal.target >= 100000 }) })}
        </span>
      </div>
      <Bar pct={st.pct} label={t('wallet.saved', { pct: pctLabel(st.pct) })} />
      {detail && (
        <div className="-mt-0.5 flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2 text-[12px] text-muted-foreground">
            <span className="truncate">{finishLabel(goal, st)}</span>
            {st.done ? <Pill tone="accent">{t('ui.goalDone')}</Pill> : st.status === 'behind' && <StatusPill status={st.status} />}
          </span>
          {!st.done ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                tap('medium');
                openSheet({ name: 'save', goalId: goal.id, amount: st.daily ?? undefined });
              }}
              className="press -my-2 flex h-11 shrink-0 items-center gap-1 rounded-full px-1 text-[13px] font-semibold text-foreground"
              aria-label={`${t('save.title')}: ${goal.name}`}
            >
              <Icon name="plus" size={15} /> {t('ui.ipon')}
            </button>
          ) : (
            <span className="num text-[12px] font-medium text-muted-foreground">{pctLabel(st.pct)}</span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A sealed alkansya as a row: the jar, the name, "Sealed · 2 drops" where the amount would be, and a
 * honey bar for the time to its opening day (time only, never money). With `detail` it also shows
 * the opening day (or "Ready to open") and the quick "save" button.
 */
function AlkansyaRow({ goal, st, detail }: { goal: Goal; st: GoalStats; detail: boolean }) {
  const go = () => open(goal);
  const ready = isReady(goal);
  const days = daysToOpen(goal);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${goal.name}, ${sealedLabel(st)}, ${ready ? t('alk.ready') : tn('alk.opensIn', days)}`}
      onClick={go}
      onKeyDown={(e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), go())}
      className="press flex cursor-pointer flex-col gap-2.5 px-4 py-3.5 text-left hover:bg-muted/60"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <AlkansyaJar size={24} className="-my-1" />
          <span className="truncate text-[15px] font-semibold">
            <EmojiText text={goal.name} />
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[13px] text-muted-foreground">
          <Icon name="lock" size={13} stroke={2.2} />
          {sealedLabel(st)}
        </span>
      </div>
      <Bar pct={sealProgress(goal)} label={ready ? t('alk.ready') : tn('alk.opensIn', days)} />
      {detail && (
        <div className="-mt-0.5 flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2 text-[12px] text-muted-foreground">
            {ready ? <Pill tone="accent">{t('alk.ready')}</Pill> : <span className="truncate">{finishLabel(goal, st)}</span>}
          </span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              tap('medium');
              openSheet({ name: 'save', goalId: goal.id });
            }}
            className="press -my-2 flex h-11 shrink-0 items-center gap-1 rounded-full px-1 text-[13px] font-semibold text-foreground"
            aria-label={`${t('save.title')}: ${goal.name}`}
          >
            <Icon name="plus" size={15} /> {t('ui.ipon')}
          </button>
        </div>
      )}
    </div>
  );
}

/** Goal card (kept for callers): the same content as a detailed GoalRow, in its own card. */
export function GoalTile({ goal, st, className }: { goal: Goal; st: GoalStats; i?: number; wide?: boolean; className?: string }) {
  return (
    <div className={cx('list-card', className)}>
      <GoalRow goal={goal} st={st} detail />
    </div>
  );
}

const MILESTONES = [25, 50, 75, 100] as const;
/** Pointy-top hexagon on a 28×32 box. */
const HEX_PTS = '14,1.5 26.5,8.75 26.5,23.25 14,30.5 1.5,23.25 1.5,8.75';

/**
 * Honeycomb milestone track (25 / 50 / 75 / 100 %): a rail that fills to `pct`, a hexagon at each
 * milestone and the amount it stands for underneath. Reached cells are honey with a check.
 */
export function HexMilestones({ pct, target }: { pct: number; target: number; tone?: 'scene' | 'card' }) {
  const next = MILESTONES.find((m) => pct < m);
  return (
    <div className="relative px-[22px]" role="img" aria-label={`${pctLabel(pct)} · ${MILESTONES.map((m) => `${m}% ${money((target * m) / 100, { compact: true })}`).join(', ')}`}>
      <div className="absolute top-[15px] right-[22px] left-[22px] h-[4px] overflow-hidden rounded-full bg-track">
        <div className="h-full rounded-full bg-honey" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
      </div>
      <div className="relative flex justify-between">
        {MILESTONES.map((m) => {
          const hit = pct >= m;
          const isNext = m === next;
          return (
            <div key={m} className="relative flex w-0 flex-col items-center">
              <span className="relative block h-8 w-7">
                <svg viewBox="0 0 28 32" className="absolute inset-0 h-full w-full" aria-hidden="true">
                  <polygon points={HEX_PTS} fill={hit ? 'var(--honey)' : 'var(--card)'} stroke={hit ? 'var(--honey)' : isNext ? 'var(--foreground)' : 'var(--input)'} strokeWidth={1.5} strokeLinejoin="round" />
                </svg>
                <span className={cx('absolute inset-0 grid place-items-center', hit ? 'text-honey-foreground' : 'text-foreground')}>
                  {hit ? <Icon name="check" size={12} stroke={2.4} /> : m === 100 ? <Icon name="star" size={11} /> : null}
                </span>
              </span>
              <span className={cx('num mt-1.5 px-1 text-[12px] font-medium whitespace-nowrap', hit || isNext ? 'text-foreground' : 'text-muted-foreground')}>{m === 100 ? money(target, { compact: true }) : `${m}%`}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const STATUS: Record<GoalStatus, { key: Key; tone: 'brand' | 'success' | 'accent' | 'danger' | 'neutral' }> = {
  done: { key: 'status.done', tone: 'accent' },
  ontrack: { key: 'status.ontrack', tone: 'accent' },
  behind: { key: 'status.behind', tone: 'danger' },
  open: { key: 'status.open', tone: 'neutral' },
  new: { key: 'status.new', tone: 'neutral' },
};

export function StatusPill({ status }: { status: GoalStatus }) {
  const s = STATUS[status];
  return <Pill tone={s.tone}>{t(s.key)}</Pill>;
}

/**
 * A goal's or fund's icon on the one neutral tile used for every category icon in the app: 40px,
 * 12px radius, a soft grey fill and a 20px ink line icon. The pocket's stored colour is not shown
 * (`size` is accepted for older callers and ignored, so every tile matches).
 */
export function EmojiTile({ goal }: { goal: Goal; size?: number }) {
  return (
    <span className="chip h-10 w-10 text-foreground">
      {isAlkansya(goal) ? <AlkansyaJar size={34} state={isBroken(goal) ? 'broken' : 'sealed'} /> : <EmojiIcon emoji={goal.emoji} size={20} />}
    </span>
  );
}

/** Goal card for grids (kept for callers): icon, name, saved / target and a honey bar. */
export function GoalCard({ goal, st }: { goal: Goal; st: GoalStats; i?: number }) {
  const foot = st.done ? (goal.completedAt ? t('goal.completedOn', { date: fmtDate(goal.completedAt) }) : t('status.done')) : st.daysLeft != null ? tn('home.daysLeft', st.daysLeft) : st.eta ? t('goal.eta', { date: fmtDate(st.eta) }) : t('goal.noDeadline');
  return (
    <button onClick={() => open(goal)} className="press card block w-full p-4 text-left">
      <div className="flex items-center gap-3">
        <EmojiTile goal={goal} size={36} />
        <p className="font-display min-w-0 flex-1 truncate text-[15px]">
          <EmojiText text={goal.name} />
        </p>
        {(st.status === 'behind' || st.done) && <StatusPill status={st.status} />}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="num font-display text-[15px]">{st.sealed ? sealedLabel(st) : money(st.saved)}</span>
        <span className="num text-[13px] text-muted-foreground">{money(goal.target)}</span>
      </div>
      <Bar pct={st.pct} className="mt-2" />
      <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
        <span className="truncate text-muted-foreground">{foot}</span>
        <span className="num font-medium">{pctLabel(st.pct)}</span>
      </div>
    </button>
  );
}

/** Fund tile (kept for callers): icon, name, balance and this month's in / out. */
export function FundCard({ goal, st, flow }: { goal: Goal; st: GoalStats; flow: { inflow: number; outflow: number }; i?: number }) {
  return (
    <button onClick={() => open(goal)} className="press card flex h-full flex-col p-4 text-left">
      <EmojiTile goal={goal} size={36} />
      <p className="mt-3 truncate text-[13px] font-medium text-muted-foreground">
        <EmojiText text={goal.name} />
      </p>
      <p className="num font-display truncate text-[20px] leading-tight">{money(st.saved, { compact: st.saved >= 100000 })}</p>
      {goal.target > 0 ? <Bar pct={st.pct} className="mt-2.5" /> : <p className="mt-2.5 text-[12px] text-muted-foreground">{t('fund.noTarget')}</p>}
      <div className="mt-auto flex items-center gap-3 pt-2.5 text-[12px] font-medium">
        <span className="num flex items-center gap-0.5">
          <Icon name="arrowIn" size={13} />
          {money(flow.inflow, { compact: true })}
        </span>
        <span className={cx('num flex items-center gap-0.5', flow.outflow > 0 ? 'text-destructive' : 'text-muted-foreground')}>
          <Icon name="arrowOut" size={13} />
          {money(flow.outflow, { compact: true })}
        </span>
      </div>
    </button>
  );
}

export function txLabel(tx: Tx, goal?: Goal) {
  if (tx.initial) return t('tx.starting');
  if (tx.note) return tx.note;
  const name = goal?.name ?? '';
  return tx.type === 'deposit' ? t('tx.savedTo', { name }) : t('tx.withdrewFrom', { name });
}

/** One entry: an icon tile, the label and when, the signed amount and an optional delete button. */
export function TxRow({ tx, goal, onDelete, showDate = true, showGoal = true }: { tx: Tx; goal?: Goal; onDelete?: () => void; showDate?: boolean; showGoal?: boolean }) {
  const dep = tx.type === 'deposit';
  const label = txLabel(tx, goal);
  const goalPrefix = showGoal && goal && (tx.note || tx.initial) ? `${goal.name} · ` : '';
  return (
    <div className="flex min-h-[60px] items-center gap-3 py-2.5">
      {showGoal && goal ? (
        <EmojiTile goal={goal} size={40} />
      ) : (
        <div className="chip h-10 w-10 text-foreground">
          <Icon name={dep ? 'arrowIn' : 'arrowOut'} size={20} />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">
          <EmojiText text={label} />
        </p>
        <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
          <EmojiText text={goalPrefix} />
          {showDate ? `${relDay(tx.date)}, ` : ''}
          {fmtTime(tx.date)}
        </p>
      </div>
      {tx.sealed ? (
        // a drop into a sealed alkansya: no amount, ever, until it is broken open
        <p className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-muted-foreground">
          <Icon name="lock" size={13} stroke={2.2} />
          {t('alk.sealed')}
        </p>
      ) : (
        <p className={cx('num font-display shrink-0 text-[15px]', dep ? 'text-foreground' : 'text-destructive')}>
          {dep ? '+' : '−'}
          {money(tx.amount)}
        </p>
      )}
      {onDelete && (
        <button aria-label={t('tx.delete')} onClick={onDelete} className="press -mr-2 grid h-11 w-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground">
          <Icon name="trash" size={16} />
        </button>
      )}
    </div>
  );
}
