import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { addDebt, addDebtPayment, deleteDebt, deleteDebtPayment, getState, updateDebt, useApp, DEBT_NAME_MAX, DEBT_NOTE_MAX } from '../lib/store';
import { daysOverdue, debtLeft, debtPaid, debtPct, dueLabel, knownNames, ledger, reminderText, type RemindTone } from '../lib/debts';
import { activeGoals, goalStats, isBroken, isSealed } from '../lib/calc';
import { dayKey, fmtDate, fromKey } from '../lib/dates';
import { currencySymbol, money, parseAmount } from '../lib/format';
import { t, tn } from '../lib/i18n';
import { celebrate, closeSheet, confirmDialog, openSheet, push, toast, useUI } from '../lib/ui';
import { setBalancesHidden, useBalancesHidden } from '../lib/privacy';
import { haptic, shareText } from '../lib/native';
import { playSound } from '../lib/fx';
import { txFeedback } from '../lib/feedback';
import type { Debt, DebtDir } from '../lib/types';
import { Avatar, Bar, Button, Field, PageHeader, Pill, Section, Segmented, Toggle, cx, tap } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { Icon } from '../components/Icon';
import { Hachi } from '../components/Hachi';
import { EmojiIcon, EmojiText } from '../components/EmojiIcon';

/*
 * Utang & Pautang ("Lent & Borrowed"): money the user lent (someone owes them) and money they owe,
 * per person, kept apart from savings. Reached from Plan → Tools, and from a small card on Home
 * while entries are open. Every amount follows the shared "hide balances" switch. Names and notes
 * are the user's own text and are only ever rendered as text.
 */

/** Amounts, or the mask while balances are hidden. */
function useCash() {
  const hidden = useBalancesHidden();
  return { hidden, cash: (n: number) => (hidden ? `${currencySymbol()} ••••` : money(n)) };
}

/**
 * Amount field. With `masked` (balances hidden and the value came from an existing entry, not from
 * the user's typing) it shows dots instead of the number; typing replaces them with what is typed.
 */
function MoneyInput({ value, onChange, placeholder, label, masked, onUnmask }: { value: string; onChange: (v: string) => void; placeholder?: string; label: string; masked?: boolean; onUnmask?: () => void }) {
  return (
    <div className="relative">
      <span className="absolute top-1/2 left-3.5 -translate-y-1/2 font-semibold text-muted-foreground">{currencySymbol()}</span>
      <input
        inputMode="decimal"
        value={masked ? '••••' : value}
        onChange={(e) => {
          if (masked) onUnmask?.();
          onChange(e.target.value.replace(/[^\d.,k]/gi, ''));
        }}
        placeholder={placeholder}
        aria-label={label}
        className="field num pl-8 text-[20px] font-semibold"
      />
    </div>
  );
}

function DateInput({ value, onChange, min, max, label }: { value: string; onChange: (v: string) => void; min?: string; max?: string; label: string }) {
  return (
    <div className="flex h-12 items-center gap-2 rounded-[14px] border border-border bg-background px-3">
      <Icon name="calendar" size={16} className="shrink-0 text-foreground" />
      <input type="date" value={value} min={min} max={max} onChange={(e) => onChange(e.target.value)} className="h-10 min-w-0 flex-1 bg-transparent text-[14px] font-semibold outline-none" aria-label={label} />
    </div>
  );
}

/** A day key as a stored datetime: now for today, midday for another day (like a backdated save). */
function dayToIso(k: string): string | undefined {
  if (k === dayKey()) return undefined;
  const d = fromKey(k);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
}

// ───────────────────────── Hachi's cheer when an entry is settled ─────────────────────────

/** `then` runs once the cheer closes (the goal's own milestone moment, when the repayment made one). */
type Cheer = { title: string; sub: string; extra?: string; then?: () => void };
let cheer: Cheer | null = null;
const cheerLs = new Set<() => void>();
const setCheer = (c: Cheer | null) => {
  const done = cheer;
  cheer = c;
  cheerLs.forEach((l) => l());
  if (!c && done?.then) setTimeout(done.then, 180);
};
const cheerSub = (l: () => void) => {
  cheerLs.add(l);
  return () => cheerLs.delete(l);
};
const getCheer = () => cheer;

function SettledCheer() {
  const c = useSyncExternalStore(cheerSub, getCheer, getCheer);
  useEffect(() => {
    if (!c) return;
    const st = getState().settings;
    playSound('milestone', st.sound);
    void haptic('success', st.haptics);
    const id = setTimeout(() => setCheer(null), 3400);
    return () => clearTimeout(id);
  }, [c]);
  if (!c) return null;
  return (
    <div className="pt-safe pb-safe fixed inset-0 z-[60] flex flex-col items-center justify-center bg-background px-6 text-foreground" onClick={() => setCheer(null)} role="dialog" aria-live="polite" aria-label={`${c.title} ${c.sub}`}>
      <div className="flex w-full max-w-xs flex-col items-center text-center">
        <Hachi mood="cheer" size={140} animate />
        <p className="font-display mt-6 text-[30px] leading-9">{c.title}</p>
        <p className="mt-2 text-[15px] leading-5 font-medium opacity-80">{c.sub}</p>
        {c.extra && (
          <p className="mt-1 text-[14px] leading-5 opacity-70">
            <EmojiText text={c.extra} />
          </p>
        )}
      </div>
      <p className="absolute inset-x-0 bottom-[max(32px,calc(env(safe-area-inset-bottom)+20px))] text-center text-[13px] leading-[18px] opacity-70">{t('cel.tap')}</p>
    </div>
  );
}

// ───────────────────────── rows ─────────────────────────

function DebtRow({ d, cash }: { d: Debt; cash: (n: number) => string }) {
  const left = debtLeft(d);
  const paid = debtPaid(d);
  const settled = !!d.settledAt;
  const due = settled ? '' : dueLabel(d);
  const late = daysOverdue(d) > 0;
  return (
    <button
      onClick={() => (tap(), openSheet({ name: 'debtView', id: d.id }))}
      className="press flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/60"
      aria-label={`${d.person}, ${settled ? t('debt.settledOn', { date: fmtDate(d.settledAt!) }) : t('debt.left', { amount: cash(left) })}${due ? `, ${due}` : ''}`}
    >
      <Avatar name={d.person} size={40} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] leading-5 font-semibold">{d.person}</span>
          <span className={cx('num font-display shrink-0 text-[16px] leading-5', settled && 'text-muted-foreground')}>{cash(settled ? d.amount : left)}</span>
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-2 text-[13px] leading-[18px]">
          <span className="min-w-0 truncate text-muted-foreground">{settled ? t('debt.settledOn', { date: fmtDate(d.settledAt!) }) : d.note || t('debt.startedOn', { date: fmtDate(d.startedOn) })}</span>
          {!settled && due && <span className={cx('shrink-0', late ? 'font-semibold text-honey-ink' : 'text-muted-foreground')}>{due}</span>}
          {settled && <Icon name="checkCircle" size={16} className="shrink-0 text-success" />}
        </span>
        {!settled && paid > 0 && <Bar pct={debtPct(d)} height={4} className="mt-2" label={t('debt.paidOf', { paid: cash(paid), amount: cash(d.amount) })} />}
      </span>
    </button>
  );
}

// ───────────────────────── the page ─────────────────────────

export function Debts() {
  const s = useApp();
  const { hidden, cash } = useCash();
  const l = useMemo(() => ledger(s), [s]);
  const [showSettled, setShowSettled] = useState(false);
  const empty = !s.debts.length;
  const add = (dir?: DebtDir) => openSheet({ name: 'debtEdit', dir });

  return (
    <div className="pb-16">
      <PageHeader
        title={t('debt.title')}
        right={
          !empty && (
            <button onClick={() => (tap(), add())} className="press icon-btn-ink" aria-label={t('debt.add')}>
              <Icon name="plus" size={18} />
            </button>
          )
        }
      />
      {empty ? (
        <div className="flex flex-col items-center px-6 pt-8 text-center">
          <Hachi mood="wave" size={132} animate />
          <h2 className="mt-5 text-[20px] leading-[26px]">{t('debt.emptyTitle')}</h2>
          <p className="mt-1.5 max-w-[310px] text-[15px] leading-[22px] text-muted-foreground">{t('debt.emptyBody')}</p>
          <div className="mt-6 flex w-full max-w-[320px] flex-col gap-2.5">
            <Button size="lg" block icon="arrowIn" onClick={() => add('owedToMe')}>
              {t('debt.addOwed')}
            </Button>
            <Button size="lg" block variant="outline" icon="arrowOut" onClick={() => add('iOwe')}>
              {t('debt.addOwe')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-6 px-5">
          {/* ══ the two totals and the open count ══ */}
          <section className="card px-4 pt-3.5 pb-4" aria-label={t('debt.title')}>
            <div className="flex min-h-9 items-center justify-between gap-3">
              <span className="eyebrow">{l.open ? tn('debt.open', l.open) : t('debt.allSettled')}</span>
              <button onClick={() => (tap(), setBalancesHidden(!hidden))} className="press icon-btn" aria-pressed={hidden} aria-label={t('wallet.hide')}>
                <Icon name={hidden ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 divide-x divide-border">
              {(
                [
                  ['arrowIn', 'debt.owedToYou', l.owedTotal],
                  ['arrowOut', 'debt.youOwe', l.oweTotal],
                ] as const
              ).map(([icon, label, n], i) => (
                <div key={label} className={cx('flex min-w-0 flex-col justify-between', i ? 'pl-4' : 'pr-3')}>
                  <p className="flex items-start gap-1.5 text-[13px] leading-[18px] font-medium text-muted-foreground">
                    <Icon name={icon} size={14} className="mt-0.5 shrink-0" />
                    <span className="min-w-0">{t(label)}</span>
                  </p>
                  <p className="num font-display mt-1 truncate text-[24px] leading-[30px]">{cash(n)}</p>
                </div>
              ))}
            </div>
          </section>

          {l.owedToMe.length > 0 && (
            <Section title={t('debt.owedToYou')}>
              <div className="list-card">
                {l.owedToMe.map((d) => (
                  <DebtRow key={d.id} d={d} cash={cash} />
                ))}
              </div>
            </Section>
          )}

          {l.iOwe.length > 0 && (
            <Section title={t('debt.youOwe')}>
              <p className="-mt-1 px-1 text-[13px] leading-[18px] text-muted-foreground">{t('debt.oweHint')}</p>
              <div className="list-card">
                {l.iOwe.map((d) => (
                  <DebtRow key={d.id} d={d} cash={cash} />
                ))}
              </div>
            </Section>
          )}

          {!l.open && (
            <div className="flex flex-col gap-2.5">
              <Button block icon="arrowIn" onClick={() => add('owedToMe')}>
                {t('debt.addOwed')}
              </Button>
              <Button block variant="outline" icon="arrowOut" onClick={() => add('iOwe')}>
                {t('debt.addOwe')}
              </Button>
            </div>
          )}

          {l.settled.length > 0 && (
            <Section title={t('debt.settled')} action={showSettled ? t('debt.hideSettled') : t('debt.showSettled', { n: l.settled.length })} onAction={() => setShowSettled(!showSettled)}>
              {showSettled && (
                <div className="list-card">
                  {l.settled.map((d) => (
                    <DebtRow key={d.id} d={d} cash={cash} />
                  ))}
                </div>
              )}
            </Section>
          )}
        </div>
      )}
    </div>
  );
}

/** Home: a small card while there are open entries (hidden otherwise). Opens the list. */
export function DebtHomeCard() {
  const s = useApp();
  const { cash } = useCash();
  const l = useMemo(() => ledger(s), [s]);
  if (!l.open) return null;
  const parts = [l.owedToMe.length > 0 && t('debt.homeOwed', { amount: cash(l.owedTotal) }), l.iOwe.length > 0 && t('debt.homeOwe', { amount: cash(l.oweTotal) })].filter(Boolean) as string[];
  return (
    <button onClick={() => (tap(), push({ name: 'debts' }))} className="press card mt-4 flex w-full items-center gap-3 px-4 py-3.5 text-left" aria-label={`${t('debt.title')}. ${parts.join('. ')}`}>
      <span className="chip h-10 w-10 text-foreground">
        <Icon name="swap" size={20} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-display text-[15px] leading-5">{t('debt.title')}</span>
        <span className="num text-[13px] leading-[18px] text-muted-foreground">{parts.join(' · ')}</span>
        {l.overdue > 0 && <span className="text-[12px] leading-4 font-semibold text-honey-ink">{tn('debt.homePastDue', l.overdue)}</span>}
      </span>
      <Icon name="right" size={16} className="shrink-0 text-muted-foreground" />
    </button>
  );
}

// ───────────────────────── sheets ─────────────────────────

/** Every sheet of the feature, mounted once in App (they open through the shared sheet slot). */
export function DebtSheets() {
  return (
    <>
      <DebtEditSheet />
      <DebtViewSheet />
      <DebtPaySheet />
      <DebtRemindSheet />
      <SettledCheer />
    </>
  );
}

/*
 * Each sheet's form lives in a body that mounts when the sheet opens (keyed by its entry), so it
 * starts from that entry's values on the very first frame and never shows the previous one's.
 */

function DebtEditSheet() {
  const { sheet } = useUI();
  const s = useApp();
  if (sheet?.name !== 'debtEdit') return null;
  const editing = sheet.id ? s.debts.find((d) => d.id === sheet.id) : undefined;
  if (sheet.id && !editing) return null;
  return <DebtEditBody key={editing?.id ?? `new-${sheet.dir ?? ''}`} editing={editing} dir0={sheet.dir} />;
}

function DebtEditBody({ editing, dir0 }: { editing?: Debt; dir0?: DebtDir }) {
  const s = useApp();
  const { cash, hidden } = useCash();
  const [dir, setDir] = useState<DebtDir>(editing?.dir ?? dir0 ?? 'owedToMe');
  // with balances hidden, an existing entry's amount shows as dots until the user types a new one
  const [amountMasked, setAmountMasked] = useState(!!editing && hidden);
  const [person, setPerson] = useState(editing?.person ?? '');
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [startedOn, setStartedOn] = useState(editing?.startedOn ?? dayKey());
  const [dueOn, setDueOn] = useState(editing?.dueOn ?? '');

  const names = useMemo(() => knownNames(s), [s]);
  const q = person.trim().toLowerCase();
  const suggestions = names.filter((n) => n.toLowerCase() !== q && (!q || n.toLowerCase().includes(q))).slice(0, 6);
  const amt = parseAmount(amount) ?? 0;
  const paid = editing ? debtPaid(editing) : 0;
  const belowPaid = !!editing && amt > 0 && amt < paid - 0.004;
  const today = dayKey();
  // once there are payments the direction stays, and the start cannot move past the first payment
  const dirLocked = !!editing?.payments.length;
  const firstPaid = editing?.payments.length ? editing.payments.map((p) => dayKey(p.date)).sort()[0] : undefined;
  const startMax = firstPaid && firstPaid < today ? firstPaid : today;
  const valid = person.trim().length > 0 && amt > 0 && !belowPaid && !!startedOn && startedOn <= startMax && (!dueOn || dueOn >= startedOn);

  const save = () => {
    if (!valid) return;
    const input = { person, dir, amount: amt, note, startedOn, dueOn: dueOn || undefined };
    if (editing) {
      // not stored (storage full): the app says so and the sheet keeps what was typed
      if (!updateDebt(editing.id, input)) return;
      toast({ text: t('debt.updated'), icon: 'check' });
      openSheet({ name: 'debtView', id: editing.id });
      return;
    }
    if (!addDebt(input)) return;
    closeSheet();
    toast({ text: t('debt.added'), icon: 'check' });
  };

  const remove = async () => {
    if (!editing) return;
    const ok = await confirmDialog({ title: t('debt.deleteTitle', { name: editing.person }), message: t('debt.deleteBody'), confirm: t('common.delete'), danger: true, icon: 'trash' });
    if (!ok || !deleteDebt(editing.id)) return;
    closeSheet();
    toast({ text: t('debt.deleted') });
  };

  return (
    <Sheet open onClose={closeSheet} title={t(editing ? 'debt.edit' : 'debt.new')}>
      <div className="flex flex-col gap-5 pb-3">
        <div className="flex flex-col gap-2">
          <div className={cx(dirLocked && 'pointer-events-none opacity-55')} aria-disabled={dirLocked || undefined}>
            <Segmented<DebtDir>
              className="bg-muted"
              value={dir}
              onChange={(v) => !dirLocked && setDir(v)}
              options={[
                { value: 'owedToMe', label: t('debt.dir.owedToMe') },
                { value: 'iOwe', label: t('debt.dir.iOwe') },
              ]}
            />
          </div>
          {dirLocked && (
            <p className="flex items-center gap-1.5 px-1 text-[12px] leading-4 text-muted-foreground">
              <Icon name="lock" size={13} className="shrink-0" />
              {t('debt.dirLocked')}
            </p>
          )}
        </div>
        <Field label={t('debt.person')}>
          <input value={person} onChange={(e) => setPerson(e.target.value)} placeholder={t('debt.personPh')} className="field text-[17px] font-bold" maxLength={DEBT_NAME_MAX} autoComplete="off" enterKeyHint="next" />
        </Field>
        {suggestions.length > 0 && (
          <div className="no-scrollbar -mx-5 -mt-3 flex gap-2 overflow-x-auto px-5 py-1.5">
            {suggestions.map((n) => (
              <button key={n} onClick={() => (tap(), setPerson(n))} className="press chip-sm">
                {n}
              </button>
            ))}
          </div>
        )}
        <Field label={t('debt.amount')} hint={belowPaid ? <span className="text-destructive">{t('debt.belowPaid', { amount: cash(paid) })}</span> : undefined}>
          <MoneyInput value={amount} onChange={setAmount} placeholder="500" label={t('debt.amount')} masked={amountMasked && hidden} onUnmask={() => setAmountMasked(false)} />
        </Field>
        <Field label={t('debt.note')}>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('debt.notePh')} className="field" maxLength={DEBT_NOTE_MAX} autoComplete="off" />
        </Field>
        <div className="grid grid-cols-1 gap-5 min-[360px]:grid-cols-2 min-[360px]:gap-3">
          <Field label={t('debt.started')}>
            <DateInput value={startedOn} onChange={(v) => setStartedOn(v || today)} max={startMax} label={t('debt.started')} />
          </Field>
          <Field label={t('debt.due')}>
            <DateInput value={dueOn} onChange={setDueOn} min={startedOn} label={t('debt.due')} />
          </Field>
        </div>
        {dueOn && (
          <button onClick={() => (tap(), setDueOn(''))} className="press -mt-3 flex h-11 items-center gap-1.5 self-start text-[13px] font-medium text-muted-foreground hover:text-foreground">
            <Icon name="x" size={14} /> {t('debt.noDue')}
          </button>
        )}
        <Button size="lg" block disabled={!valid} onClick={save}>
          {t(editing ? 'common.saveChanges' : 'debt.create')}
        </Button>
        {editing && (
          <Button variant="danger" block icon="trash" onClick={remove}>
            {t('debt.delete')}
          </Button>
        )}
      </div>
    </Sheet>
  );
}

function DebtViewSheet() {
  const { sheet } = useUI();
  const s = useApp();
  const { cash } = useCash();
  const open = sheet?.name === 'debtView';
  const d = sheet?.name === 'debtView' ? s.debts.find((x) => x.id === sheet.id) : undefined;
  if (!open || !d) return null;

  const left = debtLeft(d);
  const paid = debtPaid(d);
  const settled = !!d.settledAt;
  const due = dueLabel(d);
  const late = daysOverdue(d) > 0;
  const owed = d.dir === 'owedToMe';
  const payments = [...d.payments].sort((a, b) => b.date.localeCompare(a.date));

  const removePayment = async (id: string, goalId?: string) => {
    const goal = goalId ? s.goals.find((g) => g.id === goalId) : undefined;
    const ok = await confirmDialog({
      title: t('debt.removePayTitle'),
      message: goal ? t('debt.removePayGoalBody', { goal: goal.name }) : t('debt.removePayBody'),
      confirm: t('common.remove'),
      danger: true,
    });
    if (ok) deleteDebtPayment(d.id, id);
  };

  return (
    <Sheet
      open
      onClose={closeSheet}
      title={d.person}
      actions={
        <button onClick={() => (tap(), openSheet({ name: 'debtEdit', id: d.id }))} className="press icon-btn" aria-label={t('debt.edit')}>
          <Icon name="edit" size={18} />
        </button>
      }
    >
      <div className="flex flex-col gap-4 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="brand">
              <Icon name={owed ? 'arrowIn' : 'arrowOut'} size={13} />
              {t(owed ? 'debt.owesYou' : 'debt.youOweThem')}
            </Pill>
            {settled && (
              <Pill tone="success">
                <Icon name="check" size={13} stroke={2.4} />
                {t('debt.settledOn', { date: fmtDate(d.settledAt!) })}
              </Pill>
            )}
          </div>
          <p className="money-xl mt-3 truncate">{cash(settled ? d.amount : left)}</p>
          <p className="num mt-0.5 text-[14px] text-muted-foreground">{t('debt.paidOf', { paid: cash(paid), amount: cash(d.amount) })}</p>
          <Bar pct={debtPct(d)} height={6} className="mt-3" />
        </div>

        <div className="inset-panel flex flex-col gap-2.5 px-4 py-3.5 text-[14px] leading-5">
          {d.note && (
            <p className="flex items-start gap-2.5">
              <Icon name="receipt" size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 break-words">{d.note}</span>
            </p>
          )}
          <p className="flex items-center gap-2.5">
            <Icon name="calendar" size={16} className="shrink-0 text-muted-foreground" />
            {t('debt.startedOn', { date: fmtDate(d.startedOn, true) })}
          </p>
          {d.dueOn && (
            <p className={cx('flex items-center gap-2.5', late && 'font-semibold text-honey-ink')}>
              <Icon name="clock" size={16} className="shrink-0 text-muted-foreground" />
              {settled ? t('debt.dueOn', { date: fmtDate(d.dueOn, true) }) : due}
            </p>
          )}
        </div>

        {!settled && (
          <div className="flex flex-col gap-2.5">
            <Button size="lg" block icon="check" onClick={() => openSheet({ name: 'debtPay', id: d.id })}>
              {t('debt.record')}
            </Button>
            {owed && (
              <Button size="lg" block variant="outline" icon="send" onClick={() => openSheet({ name: 'debtRemind', id: d.id })}>
                {t('debt.remind')}
              </Button>
            )}
          </div>
        )}

        <section className="flex flex-col gap-2.5">
          <h3 className="section-title">{t('debt.payments')}</h3>
          {payments.length ? (
            <div className="list-card">
              {payments.map((p) => {
                const goal = p.goalId ? s.goals.find((g) => g.id === p.goalId) : undefined;
                return (
                  <div key={p.id} className="flex min-h-[56px] items-center gap-3 py-2 pr-2 pl-4">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="num font-display text-[15px] leading-5">{cash(p.amount)}</span>
                      <span className="truncate text-[13px] leading-[18px] text-muted-foreground">
                        {fmtDate(p.date)}
                        {goal && (
                          <>
                            {' · '}
                            <EmojiText text={t('debt.toGoal', { goal: goal.name })} />
                          </>
                        )}
                      </span>
                    </span>
                    <button onClick={() => (tap(), void removePayment(p.id, p.goalId))} className="press icon-btn" aria-label={t('debt.removePay')}>
                      <Icon name="x" size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="card px-4 py-4 text-center text-[14px] text-muted-foreground">{t('debt.noPayments')}</p>
          )}
        </section>
      </div>
    </Sheet>
  );
}

function DebtPaySheet() {
  const { sheet } = useUI();
  const s = useApp();
  const d = sheet?.name === 'debtPay' ? s.debts.find((x) => x.id === sheet.id) : undefined;
  return d ? <DebtPayBody key={d.id} d={d} /> : null;
}

function DebtPayBody({ d }: { d: Debt }) {
  const s = useApp();
  const { hidden, cash } = useCash();
  // a broken alkansya takes no new drops, and a sealed one is not offered either: the ledger keeps
  // each payment's amount in view, which would show what went into the sealed jar
  const goals = useMemo(() => activeGoals(s).filter((g) => !isBroken(g) && !isSealed(g)), [s]);
  const [amount, setAmount] = useState('');
  // with balances hidden, an amount filled in by All or Half shows as dots
  const [amountMasked, setAmountMasked] = useState(false);
  const [date, setDate] = useState(dayKey());
  const [toGoal, setToGoal] = useState(false);
  // the first goal still open (as Add savings picks it), else the first one
  const [goalId, setGoalId] = useState(() => (goals.find((g) => !goalStats(g, s.txs).done) ?? goals[0])?.id ?? '');

  const owed = d.dir === 'owedToMe';
  const left = debtLeft(d);
  const amt = parseAmount(amount) ?? 0;
  const tooMuch = amt > left + 0.004;
  const goal = goals.find((g) => g.id === goalId);
  const wantsGoal = owed && toGoal;
  const today = dayKey();
  const beforeStart = !!date && date < d.startedOn;
  const valid = amt > 0 && !tooMuch && !!date && date <= today && !beforeStart;
  const fill = (n: number) => {
    tap();
    setAmount(String(n));
    setAmountMasked(hidden);
  };

  const save = () => {
    if (!valid) return;
    // the chosen goal went away (deleted, archived, opened or sealed) while the sheet was open
    if (wantsGoal && !goal) {
      toast({ text: t('debt.payGoalGone'), tone: 'danger' });
      return;
    }
    const r = addDebtPayment(d.id, { amount: amt, date: dayToIso(date), goalId: wantsGoal ? goal!.id : undefined, note: t('debt.txNote', { name: d.person }) });
    if ('error' in r) {
      // storage full: the app has already said so; the sheet keeps what was typed either way
      if (r.error === 'goal') toast({ text: t('debt.payGoalGone'), tone: 'danger' });
      else if (r.error === 'invalid') toast({ text: t('debt.payFailed'), tone: 'danger' });
      return;
    }
    closeSheet();
    const res = r.tx;
    // the same moment as any other save into a goal
    const goalMoment = res
      ? () =>
          celebrate({
            amount: res.tx.amount,
            kind: 'deposit',
            goal: res.goal,
            beforePct: res.beforePct,
            afterPct: res.afterPct,
            milestone: res.goal.target > 0 ? res.milestone : undefined,
            completed: res.completed,
            message: txFeedback(res, getState()),
          })
      : undefined;
    if (r.settled) {
      const extra = res ? t('debt.cheerGoal', { amount: cash(res.tx.amount), goal: res.goal.name }) : undefined;
      // a repayment that also reached a goal milestone or finished the goal gets that moment too, after the cheer
      const then = res && (res.completed || (res.goal.target > 0 && res.milestone)) ? goalMoment : undefined;
      setCheer(owed ? { title: t('debt.cheerOwed'), sub: t('debt.cheerOwedSub', { name: d.person }), extra, then } : { title: t('debt.cheerOwe'), sub: t('debt.cheerOweSub', { name: d.person }), extra, then });
      return;
    }
    if (goalMoment) {
      setTimeout(goalMoment, 180);
      return;
    }
    toast({ text: t('debt.paid'), sub: t('debt.left', { amount: cash(debtLeft(r.debt)) }), icon: 'check' });
  };

  return (
    <Sheet open onClose={closeSheet} title={t('debt.record')}>
      <div className="flex flex-col gap-5 pb-3">
        <p className="-mt-2 truncate text-[14px] text-muted-foreground">{t(owed ? 'debt.payFrom' : 'debt.payTo', { name: d.person, left: t('debt.left', { amount: cash(left) }) })}</p>
        <Field label={t('debt.amount')} hint={tooMuch ? <span className="text-destructive">{t('debt.payTooMuch', { amount: cash(left) })}</span> : undefined}>
          <MoneyInput value={amount} onChange={setAmount} placeholder="0" label={t('debt.amount')} masked={amountMasked && hidden} onUnmask={() => setAmountMasked(false)} />
        </Field>
        <div className="-mt-2 flex flex-wrap gap-2">
          <button onClick={() => fill(left)} className="press chip-sm chip-honey">
            {hidden ? t('debt.payFullHidden') : t('debt.payFull', { amount: money(left) })}
          </button>
          {left >= 2 && (
            <button onClick={() => fill(Math.round(left * 50) / 100)} className="press chip-sm">
              {t('debt.payHalf')}
            </button>
          )}
        </div>
        <Field label={t('debt.payDate')} hint={beforeStart ? <span className="text-destructive">{t('debt.payBeforeStart', { date: fmtDate(d.startedOn, true) })}</span> : undefined}>
          <DateInput value={date} onChange={(v) => setDate(v || today)} min={d.startedOn} max={today} label={t('debt.payDate')} />
        </Field>

        {owed && (
          <div className="inset-panel p-4">
            {goals.length || toGoal ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold">{t('debt.toGoalToggle')}</p>
                    <p className="text-[12px] text-muted-foreground">{t('debt.toGoalHint')}</p>
                  </div>
                  <Toggle on={toGoal} onChange={setToGoal} label={t('debt.toGoalToggle')} />
                </div>
                {toGoal &&
                  (goals.length ? (
                    <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1.5">
                      {goals.map((g) => (
                        <button key={g.id} onClick={() => (tap(), setGoalId(g.id))} aria-pressed={goalId === g.id} className="press chip-sm">
                          <EmojiIcon emoji={g.emoji} size={15} />
                          <EmojiText text={g.name} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-[13px] text-muted-foreground">{t('debt.toGoalNone')}</p>
                  ))}
              </>
            ) : (
              <p className="text-[13px] text-muted-foreground">{t('debt.toGoalNone')}</p>
            )}
          </div>
        )}

        <Button size="lg" block disabled={!valid} onClick={save}>
          {amt > 0 && !tooMuch ? t('debt.paySave', { amount: cash(amt) }) : t('debt.record')}
        </Button>
      </div>
    </Sheet>
  );
}

function DebtRemindSheet() {
  const { sheet } = useUI();
  const s = useApp();
  const d = sheet?.name === 'debtRemind' ? s.debts.find((x) => x.id === sheet.id) : undefined;
  return d ? <DebtRemindBody key={d.id} d={d} /> : null;
}

function DebtRemindBody({ d }: { d: Debt }) {
  const { hidden } = useCash();
  const [tone, setTone] = useState<RemindTone>('gentle');
  const [text, setText] = useState(() => reminderText(d, 'gentle'));
  // with balances hidden, the message (which has an amount) shows only after a tap
  const [reveal, setReveal] = useState(false);

  const share = async () => {
    const msg = text.trim();
    if (!msg) return;
    const res = await shareText(t('debt.remindTitle'), msg);
    if (res === 'copied') toast({ text: t('debt.remindCopied'), sub: t('debt.remindCopiedSub'), icon: 'check' });
    // a share sheet the user closed also reads as "failed": only say so when there was no share sheet
    else if (res === 'failed' && !navigator.share) toast({ text: t('debt.remindFailed'), sub: t('debt.remindFailedSub'), tone: 'danger' });
    if (res !== 'failed') closeSheet();
  };

  return (
    <Sheet open onClose={closeSheet} title={t('debt.remindTitle')}>
      <div className="flex flex-col gap-4 pb-3">
        <Segmented<RemindTone>
          className="bg-muted"
          value={tone}
          onChange={(v) => {
            setTone(v);
            setText(reminderText(d, v));
          }}
          options={[
            { value: 'gentle', label: t('debt.tone.gentle') },
            { value: 'direct', label: t('debt.tone.direct') },
          ]}
        />
        {hidden && !reveal ? (
          <div className="flex min-h-[150px] flex-col items-center justify-center gap-3 rounded-[14px] border border-border bg-background px-4 py-5 text-center">
            <Icon name="eyeOff" size={20} className="text-muted-foreground" />
            <p className="text-[14px] text-muted-foreground">{t('debt.remindHidden')}</p>
            <Button size="sm" variant="outline" icon="eye" onClick={() => setReveal(true)}>
              {t('debt.remindShow')}
            </Button>
          </div>
        ) : (
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} className="field resize-none text-[15px] leading-[22px]" aria-label={t('debt.remindTitle')} />
        )}
        <p className="-mt-1 px-1 text-[13px] leading-[18px] text-muted-foreground">{t('debt.remindHint')}</p>
        <Button size="lg" block icon="send" disabled={!text.trim()} onClick={() => void share()}>
          {t('debt.remindShare')}
        </Button>
      </div>
    </Sheet>
  );
}
