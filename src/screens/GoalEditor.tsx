import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Sheet } from '../components/Sheet';
import { Button, Field, Segmented, cx, tap } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { EMERGENCY_COLOR, GOAL_COLORS, addGoal, deleteGoal, setGoalPhoto, updateGoal, useApp } from '../lib/store';
import { closeSheet, confirmDialog, push, toast, useUI, back, getUI } from '../lib/ui';
import { planFor, goalSaved, isBroken } from '../lib/calc';
import { goalPhoto } from '../lib/photo';
import { WalletCard } from '../components/WalletCard';
import { PlacePicker } from '../components/Place';
import { GoalPhoto } from '../components/GoalBits';
import { AlkansyaJar } from '../components/Alkansya';
import { addDays, addMonths, dayKey, diffDays, fmtDate, fromKey } from '../lib/dates';
import { currencySymbol, money, parseAmount } from '../lib/format';
import { t, type Key } from '../lib/i18n';
import type { Goal, Priority } from '../lib/types';
import { EmojiIcon, EmojiText } from '../components/EmojiIcon';

type Mode = 'goal' | 'alkansya';

/** The next Christmas Eve that is at least a day away: the alkansya's classic opening day. */
function nextChristmas(now = new Date()) {
  const tomorrow = dayKey(addDays(now, 1));
  const thisYear = `${now.getFullYear()}-12-24`;
  return thisYear >= tomorrow ? thisYear : `${now.getFullYear() + 1}-12-24`;
}
const ALK_SPANS: { label: Key; n?: number; key: () => string }[] = [
  { label: 'alk.christmas', key: () => nextChristmas() },
  { label: 'unit.mo', n: 3, key: () => dayKey(addMonths(new Date(), 3)) },
  { label: 'unit.mo', n: 6, key: () => dayKey(addMonths(new Date(), 6)) },
  { label: 'unit.yr', n: 1, key: () => dayKey(addMonths(new Date(), 12)) },
];
const ALK_RULES: [IconName, Key][] = [
  ['target', 'alk.rule1'],
  ['eyeOff', 'alk.rule2'],
  ['lock', 'alk.rule3'],
];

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
  // alkansya mode: a sealed coin bank with an opening day instead of a target
  const [mode, setMode] = useState<Mode>('goal');
  const [opensOn, setOpensOn] = useState('');
  // the goal's optional photo (normal goals only), already shrunk to a small JPEG data URL
  const [photo, setPhoto] = useState<string | undefined>();
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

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
    setMode(g.seal ? 'alkansya' : 'goal');
    setOpensOn(g.seal?.opensOn ?? nextChristmas());
    setPhoto(g.photo);
    setPhotoBusy(false);
  }, [sheet]); // eslint-disable-line react-hooks/exhaustive-deps

  const alk = mode === 'alkansya';
  const broken = !!editing && isBroken(editing);
  const tgt = parseAmount(target) ?? 0;
  const init = parseAmount(initial) ?? 0;
  const previewSaved = editing ? goalSaved(editing.id, s.txs) : init;
  const saved = editing ? goalSaved(editing.id, s.txs) : init;
  const days = deadline ? diffDays(fromKey(deadline), new Date()) : null;
  const plan = tgt > 0 && days != null && days > 0 ? planFor(Math.max(0, tgt - saved), days) : null;
  // the opening day is at least tomorrow; once sealed it can only move later, never earlier
  const minOpen = editing?.seal && !broken ? editing.seal.opensOn : dayKey(addDays(new Date(), 1));
  const valid = alk ? broken || (!!opensOn && opensOn >= minOpen) : name.trim().length > 0 && tgt > 0 && (!deadline || (days ?? 0) > 0);

  const onPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    try {
      setPhoto(await goalPhoto(file));
    } catch {
      toast({ text: t('photo.error'), sub: t('photo.errorSub'), tone: 'danger' });
    } finally {
      setPhotoBusy(false);
    }
  };
  /** Stores the photo with the goal; storage full leaves everything else as it was and says so. */
  const keepPhoto = (id: string, before?: string) => {
    // photos are for goals only: a goal turned into a fund by a template keeps none
    const pic = kind === 'goal' ? photo : undefined;
    if (alk || pic === before) return;
    if (!setGoalPhoto(id, pic)) toast({ text: t('photo.full'), sub: t('photo.fullSub'), tone: 'danger' });
  };

  const save = () => {
    // a photo still being shrunk would be lost: save waits for it
    if (!valid || photoBusy) return;
    if (editing && alk) {
      updateGoal(editing.id, broken || !editing.seal ? { name: name.trim() || editing.name } : { name: name.trim() || editing.name, seal: { ...editing.seal, opensOn } });
      toast({ text: t('goal.updated') });
      closeSheet();
    } else if (editing) {
      updateGoal(editing.id, { name: name.trim(), emoji, color, target: tgt, deadline: deadline || undefined, priority, where });
      keepPhoto(editing.id, editing.photo);
      toast({ text: t('goal.updated') });
      closeSheet();
    } else if (alk) {
      // an alkansya is kept in a real coin bank, so its place is "Alkansya"; its icon is the jar
      const g = addGoal({ name, emoji: '💰', color: '#C2410C', target: 0, priority: 2, where: 'piggy', seal: { opensOn } });
      if (!g) return; // storage full: the app has said so, and the sheet keeps what was typed
      closeSheet();
      toast({ text: t('alk.created', { name: g.name, date: fmtDate(opensOn, true) }), icon: 'lock' });
      setTimeout(() => push({ name: 'goal', id: g.id }), 250);
    } else {
      const g = addGoal({ name, emoji, color, target: tgt, deadline: deadline || undefined, priority, initial: init, kind, where });
      if (!g) return; // storage full: the app has said so, and the sheet keeps what was typed
      keepPhoto(g.id);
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
    // "deleted" only once it is stored (a full storage says so itself)
    setTimeout(() => deleteGoal(editing.id) && toast({ text: t('goal.deleted') }), 260);
  };

  const spanActive = (m: number | null) => (m == null ? !deadline : deadline === dayKey(addMonths(new Date(), m)));

  return (
    <Sheet open={open} onClose={closeSheet} title={t(editing ? (alk ? 'alk.edit' : 'goal.edit') : 'goal.new')}>
      <div className="flex flex-col gap-5 pb-3">
        {/* a new goal can be a normal goal or an alkansya; an existing one keeps its type */}
        {!editing && (
          <Segmented<Mode>
            value={mode}
            onChange={setMode}
            options={[
              { value: 'goal', label: t('alk.typeGoal') },
              { value: 'alkansya', label: t('alk.typeAlkansya') },
            ]}
          />
        )}

        {alk && (
          <>
            {/* the jar and the three house rules */}
            <section className="card flex flex-col gap-3 p-4">
              <div className="flex items-center gap-3.5">
                <AlkansyaJar size={84} state={broken ? 'broken' : 'sealed'} className="-my-2 -ml-1" />
                <div className="min-w-0">
                  <p className="font-display truncate text-[17px] leading-[22px]">
                    <EmojiText text={name.trim() || t('alk.defaultName')} />
                  </p>
                  <p className="mt-0.5 text-[13px] leading-[18px] text-muted-foreground">{t('alk.intro')}</p>
                </div>
              </div>
              {!broken && (
                <ul className="flex flex-col gap-2 border-t border-border pt-3">
                  {ALK_RULES.map(([icon, key]) => (
                    <li key={key} className="flex items-center gap-2.5 text-[14px] leading-5 font-medium">
                      <Icon name={icon} size={16} className="shrink-0" />
                      {t(key)}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('alk.namePh')} className="field text-[17px] font-bold" maxLength={32} aria-label={t('goal.namePh')} />

            {!broken && (
              <Field label={t('alk.opensOn')} hint={editing ? t('alk.laterOnly') : undefined}>
                <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
                  {ALK_SPANS.filter((sp) => sp.key() >= minOpen).map((sp) => (
                    <button
                      key={`${sp.label}${sp.n ?? ''}`}
                      type="button"
                      onClick={() => {
                        tap();
                        setOpensOn(sp.key());
                      }}
                      className={cx('press pill px-3.5', opensOn === sp.key() ? 'pill-on' : 'hover:bg-muted')}
                    >
                      {t(sp.label, { n: sp.n ?? 0 })}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex h-12 items-center gap-2 rounded-[14px] border border-border bg-background px-3">
                  <Icon name="calendar" size={16} className="text-foreground" />
                  <input type="date" value={opensOn} min={minOpen} onChange={(e) => setOpensOn(e.target.value)} className="h-10 min-w-0 flex-1 bg-transparent text-[14px] font-semibold outline-none" aria-label={t('alk.opensOn')} />
                </div>
              </Field>
            )}

            <Button size="lg" block disabled={!valid} onClick={save}>
              {t(editing ? 'common.saveChanges' : 'alk.create')}
            </Button>
            {editing && (
              <Button variant="danger" block icon="trash" onClick={remove}>
                {t('goal.delete')}
              </Button>
            )}
          </>
        )}

        {!alk && (
          <>
        <WalletCard
          className="mx-auto w-full max-w-[340px]"
          data={{ name: name.trim() || t('goal.namePh'), emoji, color, saved: previewSaved, target: tgt, pct: tgt > 0 ? Math.min(100, (previewSaved / tgt) * 100) : 0, deadline: deadline || undefined, kind, where, photo: kind === 'goal' ? photo : undefined }}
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

        {kind === 'goal' && (
          // the optional photo: it starts blurred and sharpens as the goal fills (clear at 100%)
          <Field label={t('photo.label')} hint={t('photo.hint')}>
            <div className="flex items-center gap-3">
              {photo && <GoalPhoto src={photo} pct={editing ? Math.min(100, tgt > 0 ? (saved / tgt) * 100 : 0) : 0} blur={8} className="h-[52px] w-[52px] shrink-0 rounded-[14px]" alt={t('photo.alt', { name: name.trim() || t('goal.namePh') })} />}
              <Button variant="outline" icon={photo ? 'refresh' : 'camera'} disabled={photoBusy} onClick={() => photoRef.current?.click()} className="min-w-0 flex-1">
                {t(photo ? 'photo.change' : 'photo.add')}
              </Button>
              {photo && (
                <Button
                  variant="ghost"
                  icon="trash"
                  onClick={() => {
                    tap();
                    setPhoto(undefined);
                  }}
                  className="shrink-0"
                >
                  {t('photo.remove')}
                </Button>
              )}
            </div>
            <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={onPhoto} />
          </Field>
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
                    <p className="num font-display text-[17px]">{money(v)}</p>
                    <p className="text-[12px] text-muted-foreground">{t(l)}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">{t(tgt > 0 ? (deadline ? 'goal.planPickDate' : 'goal.planNoDate') : 'goal.planEnterTarget')}</p>
          )}
        </div>

        <Button size="lg" block disabled={!valid || photoBusy} onClick={save}>
          {t(editing ? 'common.saveChanges' : 'goal.create')}
        </Button>
        {editing && (
          <Button variant="danger" block icon="trash" onClick={remove}>
            {t('goal.delete')}
          </Button>
        )}
          </>
        )}
      </div>
    </Sheet>
  );
}
