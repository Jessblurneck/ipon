import { useEffect, useMemo, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Button, Segmented, cx, tap } from '../components/ui';
import { Icon } from '../components/Icon';
import { activeGoals, goalStats, isBroken, isSealed, suggestedToday } from '../lib/calc';
import { addTx, getState, useApp } from '../lib/store';
import { celebrate, closeSheet, openSheet, useUI } from '../lib/ui';
import { currencySymbol, money } from '../lib/format';
import { parseLog } from '../lib/coach';
import { txFeedback } from '../lib/feedback';
import { fmtDate, fromKey, dayKey } from '../lib/dates';
import { t } from '../lib/i18n';
import type { TxType } from '../lib/types';
import { EmojiIcon, EmojiText } from '../components/EmojiIcon';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];

export function QuickSaveSheet() {
  const { sheet } = useUI();
  const open = sheet?.name === 'save';
  const s = useApp();
  // a broken alkansya takes no new drops (its page still offers "Take out")
  const goals = useMemo(() => activeGoals(s).filter((g) => !isBroken(g)), [s]);

  const [kind, setKind] = useState<TxType>('deposit');
  const [goalId, setGoalId] = useState<string>('');
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'pad' | 'type'>('pad');
  const [typed, setTyped] = useState('');
  const [bump, setBump] = useState(0);
  const [showNote, setShowNote] = useState(false);
  const [pick, setPick] = useState(false);

  useEffect(() => {
    if (sheet?.name !== 'save') return;
    setKind(sheet.kind ?? 'deposit');
    const firstOpen = goals.find((g) => !goalStats(g, s.txs).done) ?? goals[0];
    setGoalId(sheet.goalId ?? firstOpen?.id ?? '');
    setAmt(sheet.amount ? String(Math.round(sheet.amount * 100) / 100) : '');
    setNote('');
    setTyped('');
    setMode('pad');
    setShowNote(false);
    setPick(false);
  }, [sheet]); // eslint-disable-line react-hooks/exhaustive-deps

  const goal = s.goals.find((g) => g.id === goalId);
  const st = goal ? goalStats(goal, s.txs) : null;
  const parsed = mode === 'type' && typed.trim() ? parseLog(typed, goals, true) : null;

  const amount = mode === 'type' ? parsed?.amount ?? 0 : parseFloat(amt || '0');
  const effKind: TxType = mode === 'type' ? parsed?.kind ?? 'deposit' : kind;
  const effGoal = mode === 'type' ? parsed?.goal ?? goal : goal;
  const effStats = effGoal ? goalStats(effGoal, s.txs) : null;
  // a sealed alkansya can only be broken, never withdrawn from
  const sealedOut = effKind === 'withdraw' && !!effGoal && isSealed(effGoal);
  // a broken alkansya has been opened: it takes no new drops (only "Take out")
  const brokenIn = effKind === 'deposit' && !!effGoal && isBroken(effGoal);
  const overdraw = effKind === 'withdraw' && effStats && !sealedOut ? amount > effStats.saved + 0.001 : false;
  const backdate = sheet?.name === 'save' && sheet.date && sheet.date !== dayKey() ? sheet.date : undefined;
  const hasPlan = st && goal && goal.target > 0 && goal.kind !== 'fund';
  // what is still left of today's target for the chosen goal (a quick-amount chip sets it exactly)
  const target = hasPlan && kind === 'deposit' && !st.done ? Math.max(0, Math.round((suggestedToday(st) - st.savedToday) * 100) / 100) : 0;

  const press = (k: string) => {
    tap();
    setBump((b) => b + 1);
    setAmt((a) => {
      if (k === 'del') return a.slice(0, -1);
      if (k === '.') return a.includes('.') ? a : (a || '0') + '.';
      if (a.includes('.') && a.split('.')[1].length >= 2) return a;
      if (a.replace('.', '').length >= 9) return a;
      if (a === '0') return k;
      return a + k;
    });
  };

  const save = () => {
    if (!effGoal || amount <= 0 || overdraw || sealedOut || brokenIn) return;
    let date: string | undefined;
    if (backdate) {
      const d = fromKey(backdate);
      d.setHours(12, 0, 0, 0);
      date = d.toISOString();
    }
    const r = addTx({ goalId: effGoal.id, amount, type: effKind, note: note || undefined, date });
    // not saved (storage full: the app says so): the sheet stays open with the amount still typed
    if (!r) return;
    closeSheet();
    setTimeout(() => {
      celebrate({
        amount: r.tx.amount,
        kind: r.tx.type,
        goal: r.goal,
        beforePct: r.beforePct,
        afterPct: r.afterPct,
        milestone: r.goal.target > 0 ? r.milestone : undefined,
        completed: r.completed,
        message: txFeedback(r, getState()),
      });
    }, 180);
  };

  if (!goals.length && open) {
    return (
      <Sheet open={open} onClose={closeSheet} title={t('save.title')}>
        <div className="pt-4 pb-8 text-center">
          <span className="mx-auto chip h-12 w-12 text-foreground">
            <Icon name="target" size={28} />
          </span>
          <p className="mt-3 font-semibold">{t('save.needGoal')}</p>
          <p className="mt-1 text-[14px] text-muted-foreground">{t('save.needGoalSub')}</p>
          <div className="mt-5 flex justify-center gap-2">
            <Button icon="plus" onClick={() => openSheet({ name: 'goal' })}>
              {t('goal.new')}
            </Button>
            <Button variant="outline" icon="wallet" onClick={() => openSheet({ name: 'fund' })}>
              {t('fund.new')}
            </Button>
          </div>
        </div>
      </Sheet>
    );
  }

  const [ip, dp] = amt.split('.');
  const display = amt ? Number(ip || '0').toLocaleString('en-US') + (dp !== undefined ? `.${dp}` : '') : '0';
  const hint = sealedOut ? (
    <span className="text-destructive">{t('alk.withdrawBlocked')}</span>
  ) : brokenIn ? (
    <span className="text-destructive">{t('alk.brokenNoDrops')}</span>
  ) : st && goal && kind === 'deposit' && st.sealed ? (
    t('alk.dropHint', { n: st.drops + 1 })
  ) : overdraw ? (
    <span className="text-destructive">{t('save.available', { amount: money(effStats!.saved) })}</span>
  ) : backdate ? (
    t('save.backdate', { date: fmtDate(backdate) })
  ) : hasPlan && kind === 'deposit' && !st.done ? (
    suggestedToday(st) - st.savedToday > 0.004 ? (
      <>
        {t('save.leftToday')} <b className="font-semibold text-foreground">{money(suggestedToday(st) - st.savedToday)}</b>
      </>
    ) : (
      t('save.todayDone')
    )
  ) : st && kind === 'withdraw' ? (
    t('save.balance', { amount: money(st.saved) })
  ) : (
    ''
  );

  // the note is secondary: tucked behind a small "Add note" link until used
  const noteField = (showNote || note) && (
    <input autoFocus={showNote && !note} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('save.notePh')} className="field mt-1" maxLength={60} aria-label={t('save.notePh')} />
  );
  const noteLink = (
    <button
      onClick={() => {
        tap();
        setShowNote(!showNote);
      }}
      aria-expanded={showNote || !!note}
      className="press -my-3 flex h-11 items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground"
    >
      <Icon name="edit" size={14} /> {t('save.addNote')}
    </button>
  );

  return (
    <Sheet
      open={open}
      onClose={closeSheet}
      title={mode === 'pad' ? t('save.title') : t('save.typeTitle')}
      actions={
        <button
          onClick={() => {
            tap();
            setMode(mode === 'pad' ? 'type' : 'pad');
          }}
          aria-label={t(mode === 'pad' ? 'save.type' : 'save.keypad')}
          title={t(mode === 'pad' ? 'save.type' : 'save.keypad')}
          className="press icon-btn"
        >
          <Icon name={mode === 'pad' ? 'type' : 'keypad'} size={18} />
        </button>
      }
    >
      {mode === 'pad' ? (
        <>
          <Segmented
            className="bg-muted"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'deposit', label: t('save.in') },
              { value: 'withdraw', label: t('save.out') },
            ]}
          />

          {/* the amount, 64/500; "₱0" in a faint grey until a key is pressed */}
          <div className="mt-6 flex flex-col items-center gap-2 text-center">
            <p key={bump} className={cx('num text-[64px] leading-[64px] font-medium tracking-[-0.04em]', kind === 'withdraw' && amt ? 'text-destructive' : !amt && 'text-[#C7C7CC] dark:text-[#48484C]')}>
              {currencySymbol()}
              {display}
            </p>
            <p className="min-h-[18px] text-[13px] leading-[18px] text-muted-foreground">{hint}</p>
          </div>

          {/* where it goes: one small chip (tap to change), and the note link */}
          <div className="mt-3 flex items-center justify-center gap-2">
            <button
              onClick={() => {
                tap();
                setPick(!pick);
              }}
              aria-expanded={pick}
              aria-label={`${t(kind === 'deposit' ? 'save.to' : 'save.from')}: ${goal?.name ?? ''}`}
              className="press chip-sm min-w-0 bg-muted"
            >
              {goal && <EmojiIcon emoji={goal.emoji} size={15} />}
              <span className="max-w-[180px] truncate">
                <EmojiText text={goal?.name ?? t('save.pick')} />
              </span>
              <Icon name={pick ? 'up' : 'down'} size={14} stroke={2.4} className="text-muted-foreground" />
            </button>
            {noteLink}
          </div>
          {pick && (
            <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
              {goals.map((g) => (
                <button
                  key={g.id}
                  onClick={() => {
                    tap();
                    setGoalId(g.id);
                    setPick(false);
                  }}
                  aria-pressed={goalId === g.id}
                  className="press chip-sm"
                >
                  <EmojiIcon emoji={g.emoji} size={15} />
                  <EmojiText text={g.name} />
                </button>
              ))}
            </div>
          )}
          {noteField}

          {/* quick amounts: today's target (honey outline) and four top-ups */}
          <div className={cx('mt-4 grid gap-2', target ? 'grid-cols-5' : 'grid-cols-4')}>
            {target ? (
              <button
                onClick={() => {
                  tap();
                  setBump((b) => b + 1);
                  setAmt(String(target));
                }}
                aria-label={t('save.todayChip', { amount: money(target) })}
                className="press chip-sm chip-honey px-0"
              >
                {money(target, { compact: true })}
              </button>
            ) : null}
            {[20, 50, 100, 500].map((v) => (
              <button
                key={v}
                onClick={() => {
                  tap();
                  setBump((b) => b + 1);
                  setAmt(String((parseFloat(amt || '0') || 0) + v));
                }}
                className="press chip-sm px-0"
              >
                +{currencySymbol()}
                {v}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {KEYS.map((k) => (
              <button key={k} onClick={() => press(k)} aria-label={k === 'del' ? t('common.delete') : k} className="key">
                {k === 'del' ? <Icon name="backspace" size={24} /> : k}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div>
          <textarea autoFocus rows={2} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t('save.typePh', { goal: goals[0]?.name.toLowerCase() ?? 'laptop' })} className="field resize-none text-[18px] font-medium" />
          <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
            {[
              t('chip.log', { amount: 100, goal: goals[0]?.name ?? '' }),
              goals[1] ? `+250 ${goals[1].name}` : '+1k',
              t('chip.logOut', { amount: 200, goal: goals[0]?.name ?? '' }),
            ].map((ex) => (
              <button key={ex} onClick={() => setTyped(ex)} className="press pill font-medium text-muted-foreground hover:bg-muted">
                {ex}
              </button>
            ))}
          </div>
          <div className="mt-4 min-h-[86px] rounded-[16px] border border-dashed border-input p-4">
            {parsed ? (
              <div className="flex items-center gap-3">
                <div className="chip h-10 w-10 text-xl">{parsed.goal ? <EmojiIcon emoji={parsed.goal.emoji} size={20} /> : '?'}</div>
                <div className="min-w-0 flex-1">
                  <p className={cx('num font-display text-[22px]', parsed.kind === 'withdraw' ? 'text-destructive' : 'text-foreground')}>
                    {parsed.kind === 'deposit' ? '+' : '−'}
                    {money(parsed.amount)}
                  </p>
                  <p className="truncate text-[13px] text-muted-foreground">
                    {t(parsed.kind === 'deposit' ? 'save.to' : 'save.from')} {parsed.goal ? <b className="text-foreground">{parsed.goal.name}</b> : <span className="text-destructive">{t('save.pick')}</span>}
                  </p>
                </div>
                <Icon name="checkCircle" className="text-foreground" />
              </div>
            ) : (
              <p className="text-[14px] text-muted-foreground">{t('save.typeHint')}</p>
            )}
          </div>
          {parsed && !parsed.goal && (
            <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
              {goals.map((g) => (
                <button key={g.id} onClick={() => setTyped(`${typed} ${g.name}`)} className="press pill hover:bg-muted">
                  <EmojiText text={`${g.emoji} ${g.name}`} />
                </button>
              ))}
            </div>
          )}
          <div className="mt-3 flex justify-end">{noteLink}</div>
          {noteField}
        </div>
      )}

      <Button size="lg" block variant={effKind === 'withdraw' ? 'danger' : 'primary'} disabled={!effGoal || amount <= 0 || overdraw || sealedOut || brokenIn} onClick={save} className="mt-4 mb-2 h-14 text-[17px]">
        {t(effKind === 'withdraw' ? 'common.withdraw' : 'common.save')} {amount > 0 ? money(amount) : ''}
      </Button>
      {open && !getState().txs.length && <p className="pb-2 text-center text-[12px] text-muted-foreground">{t('save.firstBadge')}</p>}
    </Sheet>
  );
}
