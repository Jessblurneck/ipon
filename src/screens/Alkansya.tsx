import { useMemo } from 'react';
import { breakAlkansya, useApp } from '../lib/store';
import { daysToOpen, goalStats, isReady, sealProgress } from '../lib/calc';
import { fmtDate, humanDays } from '../lib/dates';
import { t, tn } from '../lib/i18n';
import { confirmDialog, openSheet, showReveal } from '../lib/ui';
import type { Goal } from '../lib/types';
import { Bar, Button, IconButton, PageHeader, tap } from '../components/ui';
import { Icon } from '../components/Icon';
import { EmojiText } from '../components/EmojiIcon';
import { AlkansyaJar } from '../components/Alkansya';
import { Hachi } from '../components/Hachi';
import { RecentList } from './Goals';

/** Opens the alkansya and plays the reveal. */
function openNow(goal: Goal) {
  const r = breakAlkansya(goal.id);
  if (r) showReveal(r);
}

/**
 * "Break now", before the opening day: two confirmations, because breaking early should feel
 * heavy. On or after the opening day it opens at once.
 */
export async function breakFlow(goal: Goal) {
  if (!goal.seal) return;
  if (isReady(goal)) return openNow(goal);
  const ok = await confirmDialog({
    title: t('alk.break1Title', { date: fmtDate(goal.seal.opensOn, true) }),
    message: t('alk.break1Body', { time: humanDays(daysToOpen(goal)) }),
    confirm: t('alk.break1Ok'),
    danger: true,
  });
  if (!ok) return;
  // the second ask looks different (a warning mark, its own words) and its button only wakes up after
  // a moment, so a fast double tap on the first one cannot break the jar
  const sure = await confirmDialog({ title: t('alk.break2Title'), message: t('alk.break2Body'), confirm: t('alk.break2Ok'), danger: true, icon: 'alertCircle', armAfter: 700 });
  if (sure) openNow(goal);
}

/**
 * A sealed alkansya's page. The jar, "Sealed" and the number of drops where an amount would be,
 * the time to its opening day (time only), the house rules, and the drops themselves (each one
 * "Sealed", no amount). The bar at the bottom adds a drop or breaks it; there is no "Take out".
 * On its opening day the jar opens with one tap.
 */
export function AlkansyaDetail({ goal }: { goal: Goal }) {
  const s = useApp();
  const st = goalStats(goal, s.txs);
  const history = useMemo(() => s.txs.filter((x) => x.goalId === goal.id).sort((a, b) => b.date.localeCompare(a.date)), [s.txs, goal.id]);
  const ready = isReady(goal);
  const days = daysToOpen(goal);
  const opensOn = goal.seal?.opensOn ?? '';

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader title={t('alk.title')} muted right={<IconButton icon="edit" label={t('alk.edit')} onClick={() => openSheet({ name: 'goal', id: goal.id })} />} />
      <div className="flex flex-1 flex-col gap-6 px-5 pt-1 pb-6">
        {/* ── the jar, its name, "Sealed" and the drops, and the time to its opening day ── */}
        <section className="card flex flex-col items-center px-5 pt-5 pb-5 text-center">
          {ready ? (
            <button onClick={() => (tap('medium'), openNow(goal))} className="press rounded-[24px]" aria-label={t('alk.open')}>
              <AlkansyaJar size={156} />
            </button>
          ) : (
            <AlkansyaJar size={156} />
          )}
          <h1 className="mt-1 text-[24px] leading-[30px]">
            <EmojiText text={goal.name} />
          </h1>
          <p className="font-display mt-2 inline-flex items-center gap-2 text-[30px] leading-9">
            <Icon name="lock" size={22} stroke={2.4} />
            {t('alk.sealed')}
          </p>
          <p className="mt-0.5 text-[15px] font-medium text-muted-foreground">{tn('alk.drops', st.drops)}</p>
          <Bar pct={sealProgress(goal)} height={8} className="mt-4" label={ready ? t('alk.ready') : tn('alk.opensIn', days)} />
          <div className="mt-1.5 flex w-full justify-between gap-3 text-[13px] text-muted-foreground">
            <span>{t('alk.sealedOn', { date: fmtDate(goal.createdAt) })}</span>
            <span className={ready ? 'font-semibold text-foreground' : undefined}>{ready ? t('alk.ready') : t('alk.opens', { date: fmtDate(opensOn, true) })}</span>
          </div>
        </section>

        {ready ? (
          <section className="card flex items-center gap-3 p-4">
            <Hachi mood="star" size={64} animate />
            <div className="min-w-0 text-left">
              <h2 className="section-title">{t('alk.readyTitle')}</h2>
              <p className="mt-0.5 text-[14px] leading-5 text-muted-foreground">{t('alk.readyBody')}</p>
            </div>
          </section>
        ) : (
          <div className="flex items-start gap-2.5 rounded-[12px] bg-muted px-3 py-2.5 text-[13px] leading-[18px] font-medium text-foreground">
            <Icon name="lock" size={18} className="mt-px shrink-0" />
            <span>
              <b className="font-bold">{tn('alk.opensIn', days)}.</b> {t('alk.secret')}
            </span>
          </div>
        )}

        <RecentList txs={history} />
      </div>

      <div className="sticky bottom-0 z-10 grid grid-cols-2 gap-2.5 border-t border-border bg-background px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))]">
        {ready ? (
          <>
            <Button size="lg" variant="outline" onClick={() => (tap('medium'), openSheet({ name: 'save', goalId: goal.id }))}>
              {t('save.title')}
            </Button>
            <Button size="lg" onClick={() => (tap('medium'), openNow(goal))}>
              {t('alk.open')}
            </Button>
          </>
        ) : (
          <>
            <Button size="lg" variant="outline" onClick={() => void breakFlow(goal)}>
              {t('alk.breakNow')}
            </Button>
            <Button size="lg" onClick={() => (tap('medium'), openSheet({ name: 'save', goalId: goal.id }))}>
              {t('save.title')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
