import { useEffect, useRef, useState } from 'react';
import { useUI, celebrate as setCelebrate, type ConfirmReq } from '../lib/ui';
import { Button, cx } from './ui';
import { money } from '../lib/format';
import { playSound } from '../lib/fx';
import { haptic } from '../lib/native';
import { getState } from '../lib/store';
import { dropCount, isFund, isSealed, streakInfo } from '../lib/calc';
import { t, tn } from '../lib/i18n';
import { Hachi } from './Hachi';
import { AlkansyaJar } from './Alkansya';
import { Icon } from './Icon';
import { EmojiIcon, EmojiText } from './EmojiIcon';

/** Toasts: white rounded cards with a hairline border on a soft shadow. */
export function Toasts() {
  const { toasts } = useUI();
  // a blocked action or failed check shows a danger toast: give it the soft "can't do that" knock once
  const heard = useRef(new Set<string>());
  useEffect(() => {
    const fresh = toasts.filter((x) => x.tone === 'danger' && !heard.current.has(x.id));
    fresh.forEach((x) => heard.current.add(x.id));
    if (fresh.length) playSound('error', getState().settings.sound);
  }, [toasts]);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[80] flex flex-col items-center gap-2 px-4 pt-safe">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cx(
            'pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-[20px] border border-border bg-popover px-4 py-3 text-popover-foreground shadow-lg',
            t.tone === 'danger' && 'shadow-[inset_0_0_0_1px_var(--destructive)]',
          )}
        >
          {t.icon ? <Icon name={t.icon} size={20} className="shrink-0" /> : t.emoji && <EmojiIcon emoji={t.emoji} size={20} className="shrink-0" />}
          <div className="min-w-0">
            <p className={cx('text-[14px] leading-[18px] font-semibold', t.tone === 'danger' && 'text-destructive')}>
              <EmojiText text={t.text} />
            </p>
            {t.sub && (
              <p className="mt-0.5 text-[13px] leading-[18px] text-muted-foreground">
                <EmojiText text={t.sub} />
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Confirm dialog: a white rounded card with two pill buttons. */
export function ConfirmDialog() {
  const { confirm } = useUI();
  if (!confirm) return null;
  // keyed by the request: a second dialog right after a first is a fresh element (its buttons are
  // never the first dialog's buttons reused under the finger)
  return <ConfirmCard key={confirm.id} confirm={confirm} />;
}

function ConfirmCard({ confirm }: { confirm: ConfirmReq }) {
  const [armed, setArmed] = useState(!confirm.armAfter);
  useEffect(() => {
    if (!confirm.armAfter) return;
    const id = setTimeout(() => setArmed(true), confirm.armAfter);
    return () => clearTimeout(id);
  }, [confirm.armAfter]);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center px-6">
      <div className="absolute inset-0 bg-black/45" onClick={() => confirm.resolve(false)} />
      <div className="relative w-full max-w-xs rounded-[24px] border border-border bg-card p-6 shadow-lg">
        {confirm.icon && (
          <span className={cx('mb-3 grid h-11 w-11 place-items-center rounded-full', confirm.danger ? 'bg-destructive/10 text-destructive' : 'bg-muted text-foreground')} aria-hidden="true">
            <Icon name={confirm.icon} size={22} stroke={2.2} />
          </span>
        )}
        <h3 className="text-[17px] leading-6">{confirm.title}</h3>
        {confirm.message && <p className="mt-1.5 text-[14px] leading-5 text-muted-foreground">{confirm.message}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => confirm.resolve(false)}>
            {t('common.cancel')}
          </Button>
          <Button variant={confirm.danger ? 'danger' : 'primary'} disabled={!armed} onClick={() => armed && confirm.resolve(true)}>
            {confirm.confirm ?? t('common.ok')}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * After a save: a full-screen honey moment. A hexagon with a check, "₱150 saved", the goal and the
 * streak in one line, Hachi celebrating, and "Tap anywhere to close". A withdrawal gets the same
 * layout on the plain ground with Hachi sad. Closes on any tap or by itself after a few seconds.
 */
export function CelebrationOverlay() {
  const { celebrate } = useUI();

  useEffect(() => {
    if (!celebrate) return;
    const s = getState().settings;
    const big = celebrate.completed || !!celebrate.milestone;
    if (celebrate.kind === 'deposit') {
      playSound('saved', s.sound);
      // a milestone or finished goal adds the marimba rise as the save chimes fade
      if (big) playSound('milestone', s.sound, 0.4);
    } else playSound('withdraw', s.sound);
    void haptic(big ? 'success' : 'medium', s.haptics);
    const t2 = setTimeout(() => setCelebrate(null), big ? 4200 : 3000);
    return () => clearTimeout(t2);
  }, [celebrate]);

  if (!celebrate) return null;
  const c = celebrate;
  const dep = c.kind === 'deposit';
  const big = !!(c.completed || c.milestone);
  const streak = streakInfo(getState().txs).current;
  // a drop into a sealed alkansya: "Dropped in!" and the drop number, never the amount
  const sealed = dep && isSealed(c.goal);
  const drops = sealed ? dropCount(c.goal.id, getState().txs) : 0;
  // one quiet line: the milestone (when there is one) or the goal, then the streak
  const lead = sealed ? t('alk.droppedSub', { name: c.goal.name, n: drops }) : big ? (c.completed ? t(isFund(c.goal) ? 'cel.targetReached' : 'cel.goalComplete') : t('cel.milestone', { n: c.milestone ?? 0 })) : c.goal.name;
  const line = dep && streak > 0 ? `${lead} · ${tn('home.streak', streak)}` : lead;
  const headline = sealed ? t('alk.dropped') : t(dep ? 'cel.saved' : 'cel.withdrawn', { amount: money(c.amount) });

  return (
    <div
      className={cx('pt-safe pb-safe fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden px-6', 'bg-background text-foreground')}
      onClick={() => setCelebrate(null)}
      role="dialog"
      aria-live="polite"
      aria-label={`${headline}. ${line}`}
    >
      <div className="flex w-full max-w-xs flex-col items-center text-center">
        {sealed ? (
          <AlkansyaJar size={96} className="-my-2" />
        ) : (
          <span className="relative grid h-[82px] w-[72px] place-items-center" aria-hidden="true">
            <svg width="72" height="82" viewBox="0 0 44 50" className="absolute inset-0">
              <polygon points="22,2 41,13 41,37 22,48 3,37 3,13" fill={dep ? 'var(--honey)' : 'var(--destructive)'} stroke={dep ? 'var(--honey)' : 'var(--destructive)'} strokeWidth="3" strokeLinejoin="round" />
            </svg>
            <Icon name={dep ? 'check' : 'minus'} size={34} stroke={2.4} className={cx('relative', dep ? 'text-[#111113]' : 'text-white')} />
          </span>
        )}
        <p className="num font-display mt-6 text-[34px] leading-[40px]">{headline}</p>
        <p className="mt-2 text-[15px] leading-5 font-medium opacity-70">
          <EmojiText text={line} />
        </p>
        <Hachi mood={dep ? (big ? 'star' : 'cheer') : 'sad'} size={140} animate className="mt-8" />
      </div>
      <p className="absolute inset-x-0 bottom-[max(32px,calc(env(safe-area-inset-bottom)+20px))] text-center text-[13px] leading-[18px] opacity-70">{t('cel.tap')}</p>
    </div>
  );
}
