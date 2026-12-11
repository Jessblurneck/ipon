import { useState } from 'react';
import { addGoal, completeOnboarding, loadDemo, updateSettings, useApp } from '../lib/store';
import { planFor } from '../lib/calc';
import { addMonths, dayKey } from '../lib/dates';
import { currencySymbol, money, parseAmount } from '../lib/format';
import { LANGS, t, tn, type Key } from '../lib/i18n';
import { scheduleReminder } from '../lib/native';
import { Button, cx, tap } from '../components/ui';
import { ReminderArt, SavingsArt } from '../components/Illustration';
import { Icon } from '../components/Icon';
import { TEMPLATES } from './GoalEditor';
import { EmojiIcon } from '../components/EmojiIcon';

const TIMES: { t: string; label: string; sub: Key }[] = [
  { t: '07:00', label: '7:00 AM', sub: 'onb.morning' },
  { t: '12:00', label: '12:00 PM', sub: 'onb.lunch' },
  { t: '20:00', label: '8:00 PM', sub: 'onb.evening' },
  { t: '22:00', label: '10:00 PM', sub: 'onb.bed' },
];

function LangSwitch() {
  const { settings } = useApp();
  return (
    <div className="flex gap-1 rounded-full bg-accent p-1" role="radiogroup" aria-label={t('settings.language')}>
      {LANGS.map((l) => (
        <button
          key={l.id}
          role="radio"
          aria-checked={settings.language === l.id}
          onClick={() => {
            tap();
            updateSettings({ language: l.id });
          }}
          className={cx('press h-10 rounded-full px-4 text-[13px] font-semibold transition-colors', settings.language === l.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}

export function Onboarding() {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [tpl, setTpl] = useState(2);
  const [goalName, setGoalName] = useState('');
  const [target, setTarget] = useState(String(TEMPLATES[2].target));
  const [months, setMonths] = useState(6);
  const [time, setTime] = useState<string | null>('20:00');

  const tgt = parseAmount(target) ?? 0;
  const plan = planFor(tgt, months * 30);
  const first = name.trim().split(' ')[0];
  const shownGoalName = goalName || t(TEMPLATES[tpl].name);

  const finish = async () => {
    const g = TEMPLATES[tpl] ?? TEMPLATES[2];
    completeOnboarding(name || t('settings.saver'));
    addGoal({ name: shownGoalName, emoji: g.emoji, color: g.color, target: tgt, deadline: dayKey(addMonths(new Date(), months)), kind: g.kind, priority: 1 });
    if (time) {
      updateSettings({ reminder: { enabled: true, time } });
      void scheduleReminder(time, name);
    }
  };

  const next = () => {
    tap('medium');
    setStep((x) => x + 1);
  };

  return (
    <div className="scroll flex flex-col">
      <div className="pt-safe flex min-h-full flex-col px-6 pb-8">
        {step === 0 ? (
          <div className="flex justify-end pt-2">
            <LangSwitch />
          </div>
        ) : (
          <div className="flex items-center gap-3 pt-2">
            <button onClick={() => setStep(step - 1)} className="press icon-btn" aria-label={t('common.back')}>
              <Icon name="left" size={18} />
            </button>
            <div className="flex flex-1 gap-1.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-honey" style={{ width: step >= i ? '100%' : '0%' }} />
                </div>
              ))}
            </div>
          </div>
        )}

        <div key={step} className="flex flex-1 flex-col">
          {step === 0 && (
            <>
              <div className="relative mt-6 flex flex-1 flex-col items-center justify-center">
                <SavingsArt size={240} />
              </div>
              <div className="text-center">
                <p className="text-[12px] font-medium tracking-[0.3em] text-muted-foreground">IPON</p>
                <h1 className="mt-2 text-[30px] leading-[1.12] font-bold tracking-[-0.035em]">
                  {t('onb.headline')} <span className="text-foreground">{t('onb.headlineAccent')}</span>
                </h1>
                <p className="mt-3 text-[15px] text-muted-foreground">{t('onb.body')}</p>
              </div>
              <div className="mt-8 space-y-2">
                <Button size="lg" block onClick={next}>
                  {t('onb.start')}
                </Button>
                <Button size="lg" block variant="ghost" onClick={() => loadDemo('Juan')}>
                  {t('onb.demo')}
                </Button>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="mt-10 flex items-end gap-3">
                <div className="mb-5 chip h-10 w-10 text-foreground">
                  <Icon name="user" size={18} />
                </div>
                <div className="mb-6 rounded-[20px] rounded-bl-[6px] border border-border bg-card px-4 py-3 text-[15px] leading-[22px]">{t('onb.hi')}</div>
              </div>
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && name.trim() && next()}
                placeholder={t('onb.namePh')}
                className="field mt-8 py-3.5 text-[20px] font-medium"
                maxLength={24}
              />
              <p className="mt-3 px-1 text-[13px] text-muted-foreground">{t('onb.nameHint')}</p>
              <div className="flex-1" />
              <Button size="lg" block disabled={!name.trim()} onClick={next} className="mt-8">
                {t('common.continue')}
              </Button>
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="mt-8 text-[24px] leading-tight font-bold tracking-[-0.03em]">{first ? t('onb.goalQName', { name: first }) : t('onb.goalQ')}</h2>
              <p className="mt-1.5 text-[14px] text-muted-foreground">{t('onb.goalSub')}</p>
              <div className="mt-5 grid grid-cols-3 gap-2">
                {TEMPLATES.map((g, i) => (
                  <button
                    key={g.id}
                    onClick={() => {
                      tap();
                      setTpl(i);
                      setGoalName('');
                      setTarget(String(g.target));
                      setMonths(g.months ?? 12);
                    }}
                    className={cx('press card flex flex-col items-center gap-1.5 px-1 py-3.5 transition-colors', tpl === i && 'border-foreground shadow-[inset_0_0_0_1px_var(--foreground)]')}
                  >
                    <EmojiIcon emoji={g.emoji} size={26} />
                    <span className="text-center text-[12px] leading-4 font-semibold">{t(g.name)}</span>
                  </button>
                ))}
              </div>
              <div className="mt-5 grid grid-cols-[1.3fr_1fr] gap-2">
                <input value={shownGoalName} onChange={(e) => setGoalName(e.target.value)} className="field font-semibold" placeholder={t('goal.namePh')} />
                <div className="relative">
                  <span className="absolute top-1/2 left-3.5 -translate-y-1/2 font-semibold text-muted-foreground">{currencySymbol()}</span>
                  <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.,k]/gi, ''))} className="field num pl-8 font-semibold" aria-label={t('goal.target')} />
                </div>
              </div>
              <div className="mt-4">
                <div className="flex justify-between px-1 text-[13px] font-medium">
                  <span className="text-muted-foreground">{t('onb.reachIn')}</span>
                  <span>{tn('dur.months', months)}</span>
                </div>
                <input type="range" min={1} max={36} value={months} onChange={(e) => setMonths(Number(e.target.value))} style={{ ['--fill' as string]: `${((months - 1) / 35) * 100}%` }} aria-label={t('onb.reachIn')} />
              </div>
              <div className="card mt-3 p-4">
                <p className="text-[13px] text-muted-foreground">{t('onb.thatsJust')}</p>
                <p key={plan.daily} className="num text-[28px] font-bold tracking-[-0.03em]">
                  {money(plan.daily)}
                  <span className="text-[15px] font-medium tracking-normal text-muted-foreground"> {t('onb.aDay')}</span>
                </p>
                <p className="text-[13px] text-muted-foreground">{t('onb.orWeekMonth', { week: money(plan.weekly), month: money(plan.monthly) })}</p>
              </div>
              <div className="flex-1" />
              <Button size="lg" block disabled={tgt <= 0 || !shownGoalName.trim()} onClick={next} className="mt-6">
                {t('onb.doable')}
              </Button>
            </>
          )}

          {step === 3 && (
            <>
              <div className="mt-10 flex justify-center">
                <ReminderArt />
              </div>
              <h2 className="mt-6 text-center text-[24px] leading-tight font-bold tracking-[-0.03em]">{t('onb.remindQ')}</h2>
              <p className="mt-1.5 text-center text-[14px] text-muted-foreground">{t('onb.remindSub')}</p>
              <div className="mt-6 grid grid-cols-2 gap-2">
                {TIMES.map((x) => (
                  <button
                    key={x.t}
                    onClick={() => {
                      tap();
                      setTime(x.t);
                    }}
                    className={cx('press card p-4 text-left transition-colors', time === x.t && 'border-foreground shadow-[inset_0_0_0_1px_var(--foreground)]')}
                  >
                    <p className="text-[16px] font-semibold">{x.label}</p>
                    <p className="text-[13px] text-muted-foreground">{t(x.sub)}</p>
                  </button>
                ))}
              </div>
              <button onClick={() => setTime(null)} className={cx('press mt-2 h-12 w-full rounded-full text-[15px] font-semibold', time === null ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent')}>
                {t('onb.noReminders')}
              </button>
              <div className="flex-1" />
              <Button size="lg" block onClick={finish} className="mt-6">
                {t('onb.finish')}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
