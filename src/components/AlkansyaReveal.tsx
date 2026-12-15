import { useEffect, useState } from 'react';
import { showReveal, useUI, type Reveal } from '../lib/ui';
import { getState } from '../lib/store';
import { money } from '../lib/format';
import { humanDays } from '../lib/dates';
import { playSound } from '../lib/fx';
import { haptic } from '../lib/native';
import { t, tn } from '../lib/i18n';
import { AlkansyaJar } from './Alkansya';
import { Hachi } from './Hachi';
import { Button, cx } from './ui';

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The beats of the reveal, in ms: the jar shakes and cracks, splits, then the total counts up. */
const SPLIT_AT = 1000;
const COUNT_AT = 1450;
const COUNT_MS = 1300;

type Phase = 'cracking' | 'split' | 'counting' | 'done';

/**
 * The alkansya reveal, once, right after it is broken open: the clay jar shakes and cracks, the two
 * halves fall apart and the coins spill out, then the hidden total counts up from zero and Hachi
 * celebrates. The app's own sounds and haptics follow the beats. Under prefers-reduced-motion it
 * opens straight on the end: the broken jar at rest, the total and Hachi.
 */
export function AlkansyaReveal() {
  const { reveal } = useUI();
  if (!reveal) return null;
  // a fresh run per reveal
  return <RevealRun key={`${reveal.goalId}-${reveal.total}`} r={reveal} />;
}

function RevealRun({ r }: { r: Reveal }) {
  const still = reducedMotion();
  const [phase, setPhase] = useState<Phase>(still ? 'done' : 'cracking');
  const [shown, setShown] = useState(still ? r.total : 0);

  useEffect(() => {
    const s = getState().settings;
    if (still) {
      playSound('milestone', s.sound);
      void haptic('success', s.haptics);
      return;
    }
    const timers: number[] = [];
    let raf = 0;
    void haptic('medium', s.haptics);
    playSound('tap', s.sound);
    timers.push(window.setTimeout(() => void haptic('light', s.haptics), 300));
    timers.push(window.setTimeout(() => void haptic('medium', s.haptics), 620));
    timers.push(
      window.setTimeout(() => {
        setPhase('split');
        playSound('saved', s.sound);
        void haptic('success', s.haptics);
      }, SPLIT_AT),
    );
    timers.push(
      window.setTimeout(() => {
        setPhase('counting');
        const t0 = performance.now();
        const step = (now: number) => {
          const p = Math.min(1, (now - t0) / COUNT_MS);
          setShown(r.total * (1 - Math.pow(1 - p, 3)));
          if (p < 1) raf = requestAnimationFrame(step);
          else {
            setPhase('done');
            playSound('milestone', s.sound);
            void haptic('success', s.haptics);
          }
        };
        raf = requestAnimationFrame(step);
      }, COUNT_AT),
    );
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      cancelAnimationFrame(raf);
    };
  }, [r, still]);

  const open = phase !== 'cracking';
  const counting = phase === 'counting' || phase === 'done';
  const done = phase === 'done';
  const close = () => showReveal(null);

  return (
    <div className="pt-safe pb-safe fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden bg-background px-6 text-foreground" role="dialog" aria-modal="true" aria-label={t('alk.revealEyebrow', { name: r.name })}>
      <div className="flex w-full max-w-xs flex-col items-center text-center">
        <p className={cx('min-h-5 text-[15px] leading-5 font-semibold text-muted-foreground', open ? 'alk-rise' : 'opacity-0')}>{t('alk.revealEyebrow', { name: r.name })}</p>
        <AlkansyaJar size={188} state={open ? 'broken' : 'cracking'} animate={open && !still} className="mt-3" label={open ? undefined : t('alk.breaking')} />
        {/* the total: counted up from zero; screen readers get the final figure once it lands */}
        <p className={cx('money-xl mt-2 min-h-12', counting ? 'alk-rise' : 'opacity-0')} aria-live="polite">
          <span aria-hidden={!done}>{money(shown)}</span>
        </p>
        <div className={cx('mt-2 flex min-h-[44px] flex-col gap-0.5', done ? 'alk-rise' : 'invisible')}>
          <p className="text-[15px] leading-5 font-semibold">{tn('alk.revealBody', r.drops, { days: humanDays(r.days) })}</p>
          <p className="text-[13px] leading-[18px] text-muted-foreground">{t(r.early ? 'alk.revealEarly' : 'alk.revealOnTime')}</p>
        </div>
        <div className={cx('mt-4 h-[104px]', done ? 'alk-rise' : 'invisible')}>
          <Hachi mood={done ? (r.early ? 'cheer' : 'star') : 'wave'} size={104} animate={done} />
        </div>
      </div>
      <div className={cx('absolute inset-x-6 bottom-[max(28px,calc(env(safe-area-inset-bottom)+16px))] mx-auto max-w-xs', done ? 'alk-rise' : 'invisible')}>
        <Button size="lg" block onClick={close}>
          {t('alk.revealDone')}
        </Button>
      </div>
    </div>
  );
}
