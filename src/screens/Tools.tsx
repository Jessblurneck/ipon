import { useState } from 'react';
import { planFor } from '../lib/calc';
import { addDays, dayKey, fmtDate, humanDays } from '../lib/dates';
import { currencySymbol, money, parseAmount } from '../lib/format';
import { t, type Key } from '../lib/i18n';
import { openSheet } from '../lib/ui';
import { Button, Field, PageHeader, Pill, Segmented, cx } from '../components/ui';

function MoneyInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative">
      <span className="absolute top-1/2 left-3.5 -translate-y-1/2 font-semibold text-muted-foreground">{currencySymbol()}</span>
      <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,k]/gi, ''))} placeholder={placeholder} className="field num pl-8 text-[16px] font-semibold" />
    </div>
  );
}

const UNITS: { value: 'days' | 'weeks' | 'months'; label: Key; days: number; max: number }[] = [
  { value: 'days', label: 'calc.days', days: 1, max: 365 },
  { value: 'weeks', label: 'calc.weeks', days: 7, max: 104 },
  { value: 'months', label: 'calc.months', days: 30, max: 60 },
];

export function Calculator() {
  const [mode, setMode] = useState<'date' | 'amount'>('date');
  const [target, setTarget] = useState('60000');
  const [saved, setSaved] = useState('18000');
  const [span, setSpan] = useState(6);
  const [unit, setUnit] = useState<'days' | 'weeks' | 'months'>('months');
  const [contrib, setContrib] = useState('250');
  const [freq, setFreq] = useState<'day' | 'week' | 'month'>('day');

  const u = UNITS.find((x) => x.value === unit)!;
  const tgt = parseAmount(target) ?? 0;
  const sv = parseAmount(saved) ?? 0;
  const remaining = Math.max(0, tgt - sv);
  const days = span * u.days;
  const plan = planFor(remaining, days);
  const c = parseAmount(contrib) ?? 0;
  const perDay = freq === 'day' ? c : freq === 'week' ? c / 7 : c / 30;
  const etaDays = perDay > 0 ? Math.ceil(remaining / perDay) : null;
  const shown = Math.min(span, u.max);

  return (
    <div className="pb-16">
      <PageHeader title={t('calc.title')} />
      <div className="flex flex-col gap-4 px-5">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'date', label: t('calc.byDate') },
            { value: 'amount', label: t('calc.byAmount') },
          ]}
        />
        <div className="card space-y-4 p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('goal.target')}>
              <MoneyInput value={target} onChange={setTarget} />
            </Field>
            <Field label={t('goal.alreadySaved')}>
              <MoneyInput value={saved} onChange={setSaved} />
            </Field>
          </div>
          {mode === 'date' ? (
            <div>
              <div className="flex items-center justify-between px-1">
                <span className="eyebrow">{t('calc.time')}</span>
                <span className="num text-[15px] font-semibold">{`${shown} ${t(u.label).toLowerCase()}`}</span>
              </div>
              <input type="range" min={1} max={u.max} value={shown} onChange={(e) => setSpan(Number(e.target.value))} style={{ ['--fill' as string]: `${((shown - 1) / (u.max - 1)) * 100}%` }} aria-label={t('calc.time')} />
              <Segmented
                className="mt-2"
                value={unit}
                onChange={(v) => {
                  setUnit(v);
                  setSpan((x) => Math.min(x, UNITS.find((y) => y.value === v)!.max));
                }}
                options={UNITS.map((x) => ({ value: x.value, label: t(x.label) }))}
              />
            </div>
          ) : (
            <div className="grid grid-cols-[1fr_auto] items-end gap-2">
              <Field label={t('calc.iCanSave')}>
                <MoneyInput value={contrib} onChange={setContrib} />
              </Field>
              <Segmented
                className="w-[170px]"
                value={freq}
                onChange={setFreq}
                options={[
                  { value: 'day', label: t('unit.slashDay') },
                  { value: 'week', label: t('unit.slashWeek') },
                  { value: 'month', label: t('unit.slashMonth') },
                ]}
              />
            </div>
          )}
        </div>

        <div className="card p-5">
          <div>
            {mode === 'date' ? (
              <>
                <p className="text-[13px] font-medium text-muted-foreground">{t('calc.everyDay')}</p>
                <p key={plan.daily} className="money-xl mt-1">
                  {money(plan.daily)}
                </p>
                <div className="mt-4 grid grid-cols-2 divide-x divide-border border-t border-border pt-3">
                  <div className="pr-3">
                    <p className="text-[12px] text-muted-foreground">{t('plan.weekly')}</p>
                    <p className="num text-[17px] font-bold tracking-tight">{money(plan.weekly)}</p>
                  </div>
                  <div className="pl-4">
                    <p className="text-[12px] text-muted-foreground">{t('plan.monthly')}</p>
                    <p className="num text-[17px] font-bold tracking-tight">{money(plan.monthly)}</p>
                  </div>
                </div>
                <p className="mt-3 text-[13px] text-muted-foreground">{t('calc.remainingBy', { left: money(remaining), date: fmtDate(addDays(new Date(), days), true) })}</p>
              </>
            ) : (
              <>
                <p className="text-[13px] font-medium text-muted-foreground">{t('calc.reachOn')}</p>
                <p className="mt-1 text-[30px] leading-9 font-bold tracking-[-0.03em]">{etaDays != null ? fmtDate(addDays(new Date(), etaDays), true) : '—'}</p>
                <p className="mt-1 text-[13px] text-muted-foreground">{etaDays != null ? t('calc.fromToday', { time: humanDays(etaDays), left: money(remaining) }) : t('calc.enterAmount')}</p>
                {etaDays != null && perDay > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[50, 100, 200].map((extra) => {
                      const d2 = Math.ceil(remaining / (perDay + extra));
                      return (
                        <Pill key={extra} tone="glass">
                          {t('calc.sooner', { extra: money(extra), time: humanDays(etaDays - d2) })}
                        </Pill>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        <p className="px-1 text-[12px] text-muted-foreground">{t('calc.note')}</p>
        <Button
          block
          size="lg"
          icon="target"
          disabled={tgt <= 0}
          onClick={() =>
            openSheet({
              name: 'goal',
              preset: { target: tgt, initial: sv, deadline: dayKey(addDays(new Date(), mode === 'date' ? days : etaDays ?? 180)) },
            })
          }
        >
          {t('calc.toGoal')}
        </Button>
      </div>
    </div>
  );
}
