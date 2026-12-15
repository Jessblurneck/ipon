import { useEffect, useMemo, useState } from 'react';
import { EMERGENCY_COLOR, GOAL_COLORS, addGoal, deleteGoal, updateGoal, updateSettings, useApp } from '../lib/store';
import { flowSeries, goalStats, monthFlow, roundUp } from '../lib/calc';
import { monthShort } from '../lib/dates';
import { currencySymbol, money, parseAmount, pctLabel } from '../lib/format';
import { t, type Key } from '../lib/i18n';
import { back, closeSheet, confirmDialog, getUI, openSheet, push, toast, useUI } from '../lib/ui';
import { Bar, Button, Field, IconButton, PageHeader, Toggle, cx, tap } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { Icon } from '../components/Icon';
import { FlowBars } from '../components/Charts';
import { KeptIn, PocketBar, RecentList } from './Goals';
import { WalletCard, cardData } from '../components/WalletCard';
import { PlacePicker } from '../components/Place';
import type { Goal } from '../lib/types';
import { EmojiIcon, EmojiText } from '../components/EmojiIcon';

export type FundPresetId = 'emergency' | 'savings' | 'clothes' | 'food' | 'bills' | 'travel' | 'health' | 'gifts';

export const FUND_PRESETS: { id: FundPresetId; name: Key; emoji: string; color: string; kind: Goal['kind'] }[] = [
  { id: 'emergency', name: 'tpl.emergency', emoji: '🛟', color: EMERGENCY_COLOR, kind: 'emergency' },
  { id: 'savings', name: 'fundTpl.savings', emoji: '💰', color: '#6C47FF', kind: 'fund' },
  { id: 'clothes', name: 'fundTpl.clothes', emoji: '👕', color: '#8B5CF6', kind: 'fund' },
  { id: 'food', name: 'fundTpl.food', emoji: '🍱', color: '#F97316', kind: 'fund' },
  { id: 'bills', name: 'fundTpl.bills', emoji: '🧾', color: '#0EA5E9', kind: 'fund' },
  { id: 'travel', name: 'fundTpl.travel', emoji: '🧳', color: '#EC4899', kind: 'fund' },
  { id: 'health', name: 'fundTpl.health', emoji: '🩺', color: '#F43F5E', kind: 'fund' },
  { id: 'gifts', name: 'fundTpl.gifts', emoji: '🎁', color: '#12B76A', kind: 'fund' },
];

const FUND_EMOJIS = ['💰', '🛟', '👕', '👟', '🍱', '🛒', '🧾', '💡', '🏠', '🚌', '⛽', '🧳', '🩺', '💊', '🎁', '🎓', '📚', '👶', '🐶', '🎮', '💻', '📱', '☕', '💇'];
const MONTH_CHOICES = [3, 6, 9, 12];

function MoneyInput({ value, onChange, placeholder, big }: { value: string; onChange: (v: string) => void; placeholder?: string; big?: boolean }) {
  return (
    <div className="relative">
      <span className="absolute top-1/2 left-3.5 -translate-y-1/2 font-semibold text-muted-foreground">{currencySymbol()}</span>
      <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,k]/gi, ''))} placeholder={placeholder} className={cx('field num pl-8 font-semibold', big ? 'text-[20px]' : 'text-[16px]')} />
    </div>
  );
}

// ───────────────────────── Fund detail ─────────────────────────
export function FundDetail({ id }: { id: string }) {
  const s = useApp();
  const fund = s.goals.find((g) => g.id === id);
  const history = useMemo(() => s.txs.filter((x) => x.goalId === id).sort((a, b) => b.date.localeCompare(a.date)), [s.txs, id]);
  const flows = useMemo(() => flowSeries(s.txs.filter((x) => !x.initial), id, 6), [s.txs, id]);
  if (!fund) return <PageHeader title={t('savings.funds')} />;

  const st = goalStats(fund, s.txs);
  const month = monthFlow(s.txs.filter((x) => !x.initial), id, new Date());
  const targeted = fund.target > 0;
  const ef = fund.kind === 'emergency';
  const expenses = s.settings.monthlyExpenses;
  const covered = ef && expenses > 0 ? st.saved / expenses : 0;
  const goalMonths = s.settings.emergencyMonths || 6;

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader title={t('wallet.fundCard')} muted right={<IconButton icon="edit" label={t('fund.edit')} onClick={() => openSheet({ name: 'fund', id: fund.id })} />} />
      <div className="flex flex-1 flex-col gap-6 px-5 pt-1 pb-6">
        {/* ── name and balance ── */}
        <section className="flex flex-col gap-1.5">
          <h1 className="text-[26px] leading-8">
            <EmojiText text={fund.name} />
          </h1>
          <p className="text-[13px] text-muted-foreground">{ef ? t('fund.efSub') : targeted ? t('fund.targetOf', { target: money(fund.target) }) : t('fund.noTarget')}</p>
          <KeptIn goal={fund} />
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="money-xl">{money(st.saved)}</span>
            {targeted && <span className="num text-[15px] text-muted-foreground">{t('common.of', { amount: money(fund.target) })}</span>}
          </div>
          {targeted && (
            <>
              <Bar pct={st.pct} height={8} className="mt-2.5" label={t('wallet.saved', { pct: pctLabel(st.pct) })} />
              <div className="mt-1 flex justify-between gap-3 text-[13px] text-muted-foreground">
                <span className="num">{t('wallet.saved', { pct: pctLabel(st.pct) })}</span>
                {st.remaining > 0 && <span className="num">{t('wallet.toGo', { amount: money(st.remaining) })}</span>}
              </div>
            </>
          )}
        </section>

        {/* ── this month: in, out, net ── */}
        <section className="card flex flex-col gap-3.5 px-5 py-[18px]">
          <h2 className="section-title">{t('common.thisMonth')}</h2>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ['fund.in', month.inflow, ''],
                ['fund.out', month.outflow, month.outflow > 0 ? 'text-destructive' : ''],
                ['fund.net', month.net, month.net < 0 ? 'text-destructive' : ''],
              ] as [Key, number, string][]
            ).map(([k, v, c]) => (
              <div key={k} className="flex min-w-0 flex-col gap-0.5">
                <span className={cx('num font-display truncate text-[20px] leading-[26px]', c)}>{k === 'fund.net' ? money(v, { sign: v > 0, compact: Math.abs(v) >= 100000 }) : money(v, { compact: v >= 100000 })}</span>
                <span className="text-[12px] text-muted-foreground">{t(k)}</span>
              </div>
            ))}
          </div>
        </section>

        {ef && (
          <section className="card p-4">
            <div className="flex items-center gap-2">
              <Icon name="shield" size={18} />
              <h2 className="section-title">{t('ef.coverage')}</h2>
            </div>
            {expenses > 0 ? (
              <>
                <p className="mt-2 text-[14px] text-muted-foreground">{t('ef.covers', { n: covered.toFixed(1), goal: goalMonths })}</p>
                <div className="mt-3 flex gap-1.5">
                  {Array.from({ length: goalMonths }, (_, i) => {
                    const fill = Math.max(0, Math.min(1, covered - i));
                    return (
                      <div key={i} className="h-7 flex-1 overflow-hidden rounded-[8px] bg-track">
                        <div className="h-full bg-honey" style={{ width: `${fill * 100}%` }} />
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-[12px] text-muted-foreground">{t('ef.block', { amount: money(expenses) })}</p>
              </>
            ) : (
              <button onClick={() => openSheet({ name: 'fund', id: fund.id })} className="press mt-3 min-h-11 w-full rounded-[14px] border border-dashed border-input p-3 text-left text-[14px] font-medium text-foreground hover:bg-muted">
                {t('ef.setExpenses')}
              </button>
            )}
          </section>
        )}

        <RecentList txs={history} />

        <section className="card p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">{t('fund.sixMonths')}</h2>
            <div className="flex items-center gap-3 text-[12px] font-medium text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-success" /> {t('fund.in')}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-destructive" /> {t('fund.out')}
              </span>
            </div>
          </div>
          <div className="mt-3">
            <FlowBars data={flows.map((f, i) => ({ label: monthShort(f.month.getMonth()), inflow: f.inflow, outflow: f.outflow, current: i === flows.length - 1 }))} />
          </div>
        </section>

        <Button
          variant="ghost"
          block
          icon="archive"
          className="text-muted-foreground"
          onClick={async () => {
            const ok = await confirmDialog({ title: t('goal.archiveTitle', { name: fund.name }), message: t('fund.archiveBody'), confirm: t('common.archive') });
            if (ok) {
              back();
              setTimeout(() => updateGoal(fund.id, { archived: true }), 250);
              toast({ text: t('fund.archived') });
            }
          }}
        >
          {t('fund.archive')}
        </Button>
      </div>

      <PocketBar goal={fund} saved={st.saved} />
    </div>
  );
}

// ───────────────────────── Fund editor ─────────────────────────
export function FundEditorSheet() {
  const { sheet } = useUI();
  const s = useApp();
  const open = sheet?.name === 'fund';
  const editing = sheet?.name === 'fund' && sheet.id ? s.goals.find((g) => g.id === sheet.id) : undefined;
  const hasEf = s.goals.some((g) => g.kind === 'emergency' && !g.archived && g.id !== editing?.id);

  const [kind, setKind] = useState<Goal['kind']>('fund');
  const [where, setWhere] = useState<string | undefined>();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('💰');
  const [color, setColor] = useState(GOAL_COLORS[0]);
  const [withTarget, setWithTarget] = useState(false);
  const [target, setTarget] = useState('');
  const [initial, setInitial] = useState('');
  const [expenses, setExpenses] = useState('');
  const [months, setMonths] = useState(6);
  const [showEmoji, setShowEmoji] = useState(false);

  const applyPreset = (id: FundPresetId) => {
    const p = FUND_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setKind(p.kind);
    setName(t(p.name));
    setEmoji(p.emoji);
    setColor(p.color);
  };

  useEffect(() => {
    if (sheet?.name !== 'fund') return;
    setShowEmoji(false);
    setInitial('');
    setExpenses(s.settings.monthlyExpenses ? String(s.settings.monthlyExpenses) : '');
    setMonths(s.settings.emergencyMonths || 6);
    if (editing) {
      setKind(editing.kind);
      setName(editing.name);
      setWhere(editing.where);
      setEmoji(editing.emoji);
      setColor(editing.color);
      setWithTarget(editing.target > 0);
      setTarget(editing.target > 0 ? String(editing.target) : '');
      return;
    }
    setKind('fund');
    setWhere(undefined);
    setName('');
    setEmoji('💰');
    setColor(GOAL_COLORS[s.goals.length % GOAL_COLORS.length]);
    setWithTarget(false);
    setTarget('');
    if (sheet.preset) applyPreset(sheet.preset as FundPresetId);
  }, [sheet]); // eslint-disable-line react-hooks/exhaustive-deps

  const ef = kind === 'emergency';
  const exp = parseAmount(expenses) ?? 0;
  const tgt = ef ? roundUp(exp * months) : withTarget ? parseAmount(target) ?? 0 : 0;
  const init = parseAmount(initial) ?? 0;
  const valid = name.trim().length > 0 && (ef ? exp > 0 : !withTarget || tgt > 0);

  const save = () => {
    if (!valid) return;
    if (ef) updateSettings({ monthlyExpenses: exp, emergencyMonths: months });
    if (editing) {
      updateGoal(editing.id, { name: name.trim(), emoji, color, target: tgt, where });
      toast({ text: t('fund.updated') });
      closeSheet();
      return;
    }
    const g = addGoal({ name, emoji, color, target: tgt, kind, priority: ef ? 1 : 2, initial: init, where });
    if (!g) return; // storage full: the app has said so, and the sheet keeps what was typed
    closeSheet();
    toast({ text: t('fund.created', { name: `${g.emoji} ${g.name}` }) });
    setTimeout(() => push({ name: 'fund', id: g.id }), 250);
  };

  const remove = async () => {
    if (!editing) return;
    const ok = await confirmDialog({ title: t('fund.deleteTitle', { name: editing.name }), message: t('fund.deleteBody'), confirm: t('common.delete'), danger: true });
    if (!ok) return;
    closeSheet();
    if (getUI().stack.at(-1)?.name === 'fund') back();
    // "deleted" only once it is stored (a full storage says so itself)
    setTimeout(() => deleteGoal(editing.id) && toast({ text: t('fund.deleted') }), 260);
  };

  return (
    <Sheet open={open} onClose={closeSheet} title={t(editing ? 'fund.edit' : 'fund.new')}>
      <div className="flex flex-col gap-5 pb-3">
        <WalletCard
          className="mx-auto w-full max-w-[340px]"
          data={{ name: name.trim() || t('fund.namePh'), emoji, color, saved: editing ? goalStats(editing, s.txs).saved : init, target: tgt, pct: tgt > 0 ? Math.min(100, ((editing ? goalStats(editing, s.txs).saved : init) / tgt) * 100) : 0, kind, where }}
        />
        <PlacePicker value={where} onChange={setWhere} />
        {!editing && !name && (
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {FUND_PRESETS.filter((p) => p.kind !== 'emergency' || !hasEf).map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  tap();
                  applyPreset(p.id);
                }}
                className="press pill hover:bg-muted"
              >
                <EmojiText text={`${p.emoji} ${t(p.name)}`} />
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              tap();
              setShowEmoji(!showEmoji);
            }}
            className="press chip h-[52px] w-[52px] text-foreground"
            aria-label={t('goal.chooseIcon')}
          >
            <EmojiIcon emoji={emoji} size={26} />
          </button>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('fund.namePh')} className="field text-[17px] font-bold" maxLength={32} />
        </div>

        {showEmoji && (
          <div className="grid grid-cols-8 gap-1 inset-panel p-1.5">
            {FUND_EMOJIS.map((e) => (
              <button
                key={e}
                onClick={() => {
                  tap();
                  setEmoji(e);
                  setShowEmoji(false);
                }}
                className={cx('press grid aspect-square place-items-center rounded-md text-foreground', e === emoji && 'bg-accent')}
              >
                <EmojiIcon emoji={e} size={20} />
              </button>
            ))}
          </div>
        )}

        {/* the colour swatches were removed with the uniform icon style: icons and tiles are neutral
            everywhere, and the pocket keeps whatever colour it already has (it still tints a
            placeless pocket card in the Home wallet) */}

        {ef ? (
          <div className="space-y-4">
            <Field label={t('ef.expenses')} hint={t('ef.expensesHint')}>
              <MoneyInput value={expenses} onChange={setExpenses} placeholder="18,000" big />
            </Field>
            <Field label={t('ef.months')}>
              <div className="grid grid-cols-4 gap-2">
                {MONTH_CHOICES.map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      tap();
                      setMonths(m);
                    }}
                    className={cx('press pill px-2', months === m && 'pill-on')}
                  >
                    {t('unit.mo', { n: m })}
                  </button>
                ))}
              </div>
            </Field>
            <div className="inset-panel p-4">
              <p className="text-[13px] font-medium text-muted-foreground">
                {t('ef.target')}
              </p>
              <p className="num font-display text-[28px]">{money(tgt)}</p>
              <p className="text-[13px] text-muted-foreground">{t('ef.why')}</p>
            </div>
          </div>
        ) : (
          <div className="inset-panel p-4">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium">{t('fund.setTarget')}</p>
                <p className="text-[12px] text-muted-foreground">{t('fund.setTargetHint')}</p>
              </div>
              <Toggle on={withTarget} onChange={setWithTarget} label={t('fund.setTarget')} />
            </div>
            {withTarget && (
              <div className="mt-3">
                <MoneyInput value={target} onChange={setTarget} placeholder="5,000" />
              </div>
            )}
          </div>
        )}

        {!editing && (
          <Field label={t('goal.alreadySaved')}>
            <MoneyInput value={initial} onChange={setInitial} placeholder="0" />
          </Field>
        )}

        <Button size="lg" block disabled={!valid} onClick={save}>
          {t(editing ? 'common.saveChanges' : 'fund.create')}
        </Button>
        {editing && (
          <Button variant="danger" block icon="trash" onClick={remove}>
            {t('fund.delete')}
          </Button>
        )}
      </div>
    </Sheet>
  );
}
