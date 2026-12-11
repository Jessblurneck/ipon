import { useEffect, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Button, Field, Segmented, cx, tap } from '../components/ui';
import { Icon } from '../components/Icon';
import { EMERGENCY_COLOR, GOAL_COLORS, addGoal, deleteGoal, updateGoal, useApp } from '../lib/store';
import { closeSheet, confirmDialog, push, toast, useUI, back, getUI } from '../lib/ui';
import { planFor, goalSaved } from '../lib/calc';
import { WalletCard } from '../components/WalletCard';
import { PlacePicker } from '../components/Place';
import { addMonths, dayKey, diffDays, fmtDate, fromKey } from '../lib/dates';
import { currencySymbol, money, parseAmount } from '../lib/format';
import { t, type Key } from '../lib/i18n';
import type { Goal, Priority } from '../lib/types';
import { EmojiIcon, EmojiText } from '../components/EmojiIcon';

const EMOJIS = ['💻', '📱', '✈️', '🏠', '🎓', '🚗', '🛟', '💍', '🎮', '📷', '🏍️', '🩺', '👶', '🎁', '🏖️', '🛋️', '🎸', '🐶', '💼', '🧳', '🎂', '⛪', '🌱', '💰'];
const SPANS: { label: Key; n?: number; months: number | null }[] = [
  { label: 'unit.mo', n: 3, months: 3 },
  { label: 'unit.mo', n: 6, months: 6 },
  { label: 'unit.yr', n: 1, months: 12 },
  { label: 'unit.yr', n: 2, months: 24 },
  { label: 'common.none', months: null },
];

/** Starter goals. `name` is a translation key so templates follow the app language. */
export const TEMPLATES: { id: string; name: Key; emoji: string; target: number; months: number | null; color: string; kind: Goal['kind'] }[] = [
  { id: 'emergency', name: 'tpl.emergency', emoji: '🛟', target: 60000, months: 12, color: EMERGENCY_COLOR, kind: 'emergency' },
  { id: 'phone', name: 'tpl.phone', emoji: '📱', target: 35000, months: 6, color: '#F97316', kind: 'goal' },
  { id: 'laptop', name: 'tpl.laptop', emoji: '💻', target: 60000, months: 6, color: '#0EA5E9', kind: 'goal' },
  { id: 'travel', name: 'tpl.travel', emoji: '✈️', target: 50000, months: 12, color: '#EC4899', kind: 'goal' },
  { id: 'house', name: 'tpl.house', emoji: '🏠', target: 250000, months: 24, color: '#8B5CF6', kind: 'goal' },
  { id: 'education', name: 'tpl.education', emoji: '🎓', target: 80000, months: 12, color: '#6C47FF', kind: 'goal' },
];

export function GoalEditorSheet() {
  const { sheet } = useUI();
  const open = sheet?.name === 'goal';
  const s = useApp();
  const editing = sheet?.name === 'goal' && sheet.id ? s.goals.find((g) => g.id === sheet.id) : undefined;
  const hasEf = s.goals.some((g) => g.kind === 'emergency' && !g.archived);

  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🎯');
  const [color, setColor] = useState(GOAL_COLORS[1]);
  const [kind, setKind] = useState<Goal['kind']>('goal');
  const [where, setWhere] = useState<string | undefined>();
  const [target, setTarget] = useState('');
  const [initial, setInitial] = useState('');
  const [deadline, setDeadline] = useState<string>('');
  const [priority, setPriority] = useState<Priority>(2);
  const [showEmoji, setShowEmoji] = useState(false);

  useEffect(() => {
    if (sheet?.name !== 'goal') return;
    const g: Partial<Goal> & { initial?: number } = editing ?? sheet.preset ?? {};
    setName(g.name ?? '');
    setEmoji(g.emoji ?? '🎯');
    setColor(g.color ?? GOAL_COLORS[s.goals.length % GOAL_COLORS.length]);
    setKind(g.kind ?? 'goal');
    setWhere(g.where);
    setTarget(g.target ? String(g.target) : '');
    setInitial(g.initial ? String(g.initial) : '');
    setDeadline(g.deadline ?? (editing ? '' : dayKey(addMonths(new Date(), 6))));
    setPriority(g.priority ?? 2);
    setShowEmoji(false);
  }, [sheet]); // eslint-disable-line react-hooks/exhaustive-deps

  const tgt = parseAmount(target) ?? 0;
  const init = parseAmount(initial) ?? 0;
  const previewSaved = editing ? goalSaved(editing.id, s.txs) : init;
  const saved = editing ? goalSaved(editing.id, s.txs) : init;
  const days = deadline ? diffDays(fromKey(deadline), new Date()) : null;
  const plan = tgt > 0 && days != null && days > 0 ? planFor(Math.max(0, tgt - saved), days) : null;
  const valid = name.trim().length > 0 && tgt > 0 && (!deadline || (days ?? 0) > 0);

  const save = () => {
    if (!valid) return;
    if (editing) {
      updateGoal(editing.id, { name: name.trim(), emoji, color, target: tgt, deadline: deadline || undefined, priority, where });
      toast({ text: t('goal.updated') });
      closeSheet();
    } else {
      const g = addGoal({ name, emoji, color, target: tgt, deadline: deadline || undefined, priority, initial: init, kind, where });
      closeSheet();
      toast({ text: t('goal.created', { name: `${g.emoji} ${g.name}` }), sub: plan ? t('goal.createdPlan', { amount: money(plan.daily) }) : undefined });
      setTimeout(() => push(g.kind === 'goal' ? { name: 'goal', id: g.id } : { name: 'fund', id: g.id }), 250);
    }
  };

  const remove = async () => {
    if (!editing) return;
    const ok = await confirmDialog({ title: t('goal.deleteTitle', { name: editing.name }), message: t('goal.deleteBody'), confirm: t('common.delete'), danger: true });
    if (!ok) return;
    closeSheet();
    if (getUI().stack.at(-1)?.name === 'goal') back();
    setTimeout(() => deleteGoal(editing.id), 260);
    toast({ text: t('goal.deleted') });
  };

  const spanActive = (m: number | null) => (m == null ? !deadline : deadline === dayKey(addMonths(new Date(), m)));

  return (
    <Sheet open={open} onClose={closeSheet} title={t(editing ? 'goal.edit' : 'goal.new')}>
      <div className="flex flex-col gap-5 pb-3">
        <WalletCard
          className="mx-auto w-full max-w-[340px]"
          data={{ name: name.trim() || t('goal.namePh'), emoji, color, saved: previewSaved, target: tgt, pct: tgt > 0 ? Math.min(100, (previewSaved / tgt) * 100) : 0, deadline: deadline || undefined, kind, where }}
        />
        <PlacePicker value={where} onChange={setWhere} />
        {!editing && !name && (
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {TEMPLATES.filter((tp) => tp.kind !== 'emergency' || !hasEf).map((tp) => (
              <button
                key={tp.id}
                onClick={() => {
                  tap();
                  setName(t(tp.name));
                  setEmoji(tp.emoji);
                  setColor(tp.color);
                  setKind(tp.kind);
                  setTarget(String(tp.target));
                  setDeadline(tp.months ? dayKey(addMonths(new Date(), tp.months)) : '');
                }}
                className="press pill hover:bg-muted"
              >
                <EmojiText text={`${tp.emoji} ${t(tp.name)}`} />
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
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('goal.namePh')} className="field text-[17px] font-bold" maxLength={32} />
        </div>

        {showEmoji && (
          <div className="grid grid-cols-8 gap-1 inset-panel p-1.5">
            {EMOJIS.map((e) => (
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

        <div className={cx('grid gap-3', editing ? 'grid-cols-1' : 'grid-cols-2')}>
          <Field label={t('goal.target')}>
            <div className="relative">
              <span className="absolute top-1/2 left-3.5 -translate-y-1/2 font-semibold text-muted-foreground">{currencySymbol()}</span>
              <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.,k]/gi, ''))} placeholder="60,000" className="field num pl-8 text-[17px] font-bold" />
            </div>
          </Field>
          {!editing && (
            <Field label={t('goal.alreadySaved')}>
              <div className="relative">
                <span className="absolute top-1/2 left-3.5 -translate-y-1/2 font-semibold text-muted-foreground">{currencySymbol()}</span>
                <input inputMode="decimal" value={initial} onChange={(e) => setInitial(e.target.value.replace(/[^\d.,k]/gi, ''))} placeholder="0" className="field num pl-8 text-[17px] font-bold" />
              </div>
            </Field>
          )}
        </div>

        <Field label={t('goal.date')}>
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {SPANS.map((sp) => (
              <button
                key={`${sp.label}${sp.n ?? ''}`}
                onClick={() => {
                  tap();
                  setDeadline(sp.months ? dayKey(addMonths(new Date(), sp.months)) : '');
                }}
                className={cx('press pill px-3.5', spanActive(sp.months) ? 'pill-on' : 'hover:bg-muted')}
              >
                {t(sp.label, { n: sp.n ?? 0 })}
              </button>
            ))}
          </div>
          <div className="mt-2 flex h-12 items-center gap-2 rounded-[14px] border border-border bg-background px-3">
            <Icon name="calendar" size={16} className="text-foreground" />
            <input type="date" value={deadline} min={dayKey(new Date(Date.now() + 86400000))} onChange={(e) => setDeadline(e.target.value)} className="h-10 min-w-0 flex-1 bg-transparent text-[14px] font-semibold outline-none" aria-label={t('goal.date')} />
          </div>
        </Field>

        <Field label={t('goal.priority')}>
          <Segmented<string>
            value={String(priority)}
            onChange={(v) => setPriority(Number(v) as Priority)}
            options={[
              { value: '1', label: t('priority.high') },
              { value: '2', label: t('priority.medium') },
              { value: '3', label: t('priority.low') },
            ]}
          />
        </Field>

        <div className="inset-panel p-4">
          {plan ? (
            <div className="">
              <p className="text-[13px] font-medium text-muted-foreground">
                {t('goal.planBy', { date: fmtDate(deadline, true) })}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                {(
                  [
                    ['plan.daily', plan.daily],
                    ['plan.weekly', plan.weekly],
                    ['plan.monthly', plan.monthly],
                  ] as [Key, number][]
                ).map(([l, v]) => (
                  <div key={l}>
                    <p className="num text-[17px] font-bold tracking-tight">{money(v)}</p>
                    <p className="text-[12px] text-muted-foreground">{t(l)}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">{t(tgt > 0 ? (deadline ? 'goal.planPickDate' : 'goal.planNoDate') : 'goal.planEnterTarget')}</p>
          )}
        </div>

        <Button size="lg" block disabled={!valid} onClick={save}>
          {t(editing ? 'common.saveChanges' : 'goal.create')}
        </Button>
        {editing && (
          <Button variant="danger" block icon="trash" onClick={remove}>
            {t('goal.delete')}
          </Button>
        )}
      </div>
    </Sheet>
  );
}
