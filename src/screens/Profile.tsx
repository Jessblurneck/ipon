import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useApp, updateSettings, setName, setAvatar, exportBackup, importBackup, resetAll, loadDemo } from '../lib/store';
import { BADGES, levelOf } from '../lib/achievements';
import { streakInfo, totals } from '../lib/calc';
import { money } from '../lib/format';
import { fmtClock, fmtDate } from '../lib/dates';
import { LANGS, t, tn } from '../lib/i18n';
import { cancelReminder, isNative, saveFile, scheduleReminder } from '../lib/native';
import { confirmDialog, push, setTab, toast } from '../lib/ui';
import { Avatar, Bar, PageHeader, Segmented, Toggle, cx, tap } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';

const CURRENCIES = ['₱', '$', '€', '£', '¥', '₹', 'Rp', 'RM', '₩', '฿'];

function Row({ icon, label, sub, right, onClick, danger }: { icon: IconName; label: string; sub?: string; right?: ReactNode; onClick?: () => void; danger?: boolean }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={
        onClick
          ? () => {
              tap();
              onClick();
            }
          : undefined
      }
      className={cx('flex min-h-[56px] w-full items-center gap-3 py-2.5 text-left', onClick && 'press')}
    >
      <span className="chip h-10 w-10 text-foreground">
        <Icon name={icon} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx('block text-[15px] font-semibold', danger && 'text-destructive')}>{label}</span>
        {sub && <span className="block truncate text-[13px] text-muted-foreground">{sub}</span>}
      </span>
      {right ?? (onClick && <Icon name="right" size={16} className="text-muted-foreground" />)}
    </Tag>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="eyebrow mb-2 px-1">{title}</h2>
      <div className="card divide-y divide-border px-4">{children}</div>
    </section>
  );
}

/** Reads an image file, crops the centre square and returns it as a 256x256 JPEG data URL. */
async function squarePhoto(file: File, size = 256): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('not an image');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('unreadable image'));
      el.src = url;
    });
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const side = Math.min(w, h);
    if (!side) throw new Error('empty image');
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.fillStyle = '#fff'; // JPEG has no transparency
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function Profile() {
  const s = useApp();
  const lv = useMemo(() => levelOf(s), [s]);
  const st = useMemo(() => streakInfo(s.txs), [s.txs]);
  const tot = useMemo(() => totals(s), [s]);
  const [name, setNameLocal] = useState(s.name);
  const fileRef = useRef<HTMLInputElement>(null);
  const unlocked = Object.keys(s.badges).length;

  const exportCsv = () => {
    const pocket = (id: string) => s.goals.find((g) => g.id === id)?.name ?? '';
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [[t('csv.date'), t('csv.time'), t('csv.pocket'), t('csv.type'), t('csv.amount'), t('csv.note')]];
    for (const tx of [...s.txs].sort((a, b) => a.date.localeCompare(b.date))) {
      const d = new Date(tx.date);
      rows.push([d.toLocaleDateString('en-CA'), d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), pocket(tx.goalId), t(tx.type === 'deposit' ? 'csv.in' : 'csv.out'), tx.sealed ? t('alk.sealed') : String(tx.amount), tx.initial ? t('tx.starting') : tx.note ?? '']);
    }
    void saveFile(`ipon-history-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((r) => r.map(esc).join(',')).join('\n'), 'text/csv');
    toast({ text: t('settings.exported'), sub: t('settings.exportedSub', { n: s.txs.length }) });
  };

  const reminder = async (on: boolean) => {
    updateSettings({ reminder: { ...s.settings.reminder, enabled: on } });
    if (!on) return void cancelReminder();
    const r = await scheduleReminder(s.settings.reminder.time, s.name);
    if (r === 'denied') {
      updateSettings({ reminder: { ...s.settings.reminder, enabled: false } });
      toast({ text: t('settings.notifBlocked'), sub: t('settings.notifBlockedSub'), tone: 'danger' });
    } else toast({ text: t('settings.reminderSet', { time: fmtClock(s.settings.reminder.time) }), sub: r === 'web' ? t('settings.reminderWeb') : undefined });
  };

  // Profile photo: centre-crop to a square and shrink to a 256px JPEG so it stays small in storage.
  const photoRef = useRef<HTMLInputElement>(null);
  const onPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setAvatar(await squarePhoto(file));
    } catch {
      toast({ text: t('profile.photoError'), sub: t('profile.photoErrorSub'), tone: 'danger' });
    }
  };

  return (
    <div className="pb-16">
      <PageHeader title={t('settings.title')} />
      <div className="flex flex-col gap-6 px-5">
        <section className="card p-5">
          <div className="flex items-center gap-4">
            {/* the avatar is the photo picker: tap to add or change the profile photo */}
            <button
              onClick={() => (tap(), photoRef.current?.click())}
              className="press relative shrink-0 rounded-full"
              aria-label={t(s.avatar ? 'profile.changePhoto' : 'profile.addPhoto')}
            >
              <Avatar src={s.avatar} name={s.name || t('settings.saver')} size={56} />
              <span className="absolute -right-1 -bottom-1 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-card">
                <Icon name="camera" size={13} stroke={2.4} />
              </span>
            </button>
            <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={onPhoto} tabIndex={-1} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-display truncate text-[20px] leading-6">{s.name || t('settings.saver')}</p>
              <p className="mt-0.5 text-[13px] text-muted-foreground">{t('settings.level', { n: lv.level, title: lv.title })}</p>
              {s.avatar && (
                <button onClick={() => (tap(), setAvatar())} className="press -my-2.5 -ml-2 h-11 rounded-full px-2 text-[13px] font-semibold text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                  {t('profile.removePhoto')}
                </button>
              )}
            </div>

          </div>
          <div className="mt-5">
            <div className="mb-2 flex justify-between gap-3 text-[12px] font-medium text-muted-foreground">
              <span className="num">{`${lv.xp} XP`}</span>
              <span>{t('settings.toNext', { xp: lv.need - lv.into, n: lv.level + 1 })}</span>
            </div>
            <Bar pct={lv.pct} />
          </div>
          <div className="mt-4 grid grid-cols-3 divide-x divide-border border-t border-border pt-4">
            {[
              [t('settings.totalSaved'), money(tot.total, { compact: true })],
              [t('settings.bestStreak'), `${st.best}`],
              [t('settings.goalsDone'), String(s.goals.filter((g) => g.completedAt).length)],
            ].map(([l, v], i) => (
              <div key={l} className="flex min-w-0 flex-col gap-0.5 px-3 first:pl-0 last:pr-0">
                <p className="num font-display flex items-center gap-1 text-[17px]">
                  {v}
                  {/* the total leaves sealed alkansyas out: a lock says so (and the words, for screen readers) */}
                  {i === 0 && tot.sealedCount > 0 && (
                    <span title={tn('alk.plusSealed', tot.sealedCount)} className="inline-flex text-muted-foreground">
                      <Icon name="lock" size={13} stroke={2.4} />
                      <span className="sr-only">{tn('alk.plusSealed', tot.sealedCount)}</span>
                    </span>
                  )}
                </p>
                <p className="text-[12px] leading-4 text-muted-foreground">{l}</p>
              </div>
            ))}
          </div>
        </section>

        <Group title={t('settings.shortcuts')}>
          <Row icon="chart" label={t('stats.title')} onClick={() => push({ name: 'stats' })} />
          <Row icon="flag" label={t('chal.title')} onClick={() => push({ name: 'challenges' })} />
          <Row icon="calc" label={t('calc.title')} onClick={() => push({ name: 'calculator' })} />
          <Row icon="file" label={t('history.title')} onClick={() => push({ name: 'history' })} />
        </Group>

        <div className="card p-4">
          <div className="flex items-center justify-between">
            <h2 className="section-title">{t('settings.badges')}</h2>
            <p className="text-[13px] font-medium text-muted-foreground">{`${unlocked}/${BADGES.length}`}</p>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {BADGES.map((b) => {
              const got = !!s.badges[b.id];
              return (
                <button
                  key={b.id}
                  onClick={() => {
                    tap();
                    toast({ text: b.title, sub: got ? t('settings.badgeOn', { date: fmtDate(s.badges[b.id]), desc: b.desc() }) : b.desc(), icon: b.icon, tone: got ? 'badge' : 'default' });
                  }}
                  className={cx('press relative grid aspect-square place-items-center rounded-[16px] text-[24px]', got ? 'bg-honey-tint text-honey-ink' : 'bg-muted text-muted-foreground')}
                  aria-label={b.title}
                >
                  <Icon name={b.icon} size={22} />
                  {!got && <Icon name="lock" size={12} className="absolute right-1.5 bottom-1.5 text-muted-foreground" />}
                </button>
              );
            })}
          </div>
        </div>

        <Group title={t('settings.profile')}>
          <div className="py-3">
            <p className="mb-1.5 text-[13px] font-medium text-muted-foreground">{t('settings.name')}</p>
            <input value={name} onChange={(e) => setNameLocal(e.target.value)} onBlur={() => name.trim() && setName(name)} className="field py-2.5" maxLength={24} />
          </div>
        </Group>

        <Group title={t('settings.preferences')}>
          <div className="py-3">
            <p className="mb-2 flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
              <Icon name="globe" size={15} /> {t('settings.language')}
            </p>
            <Segmented value={s.settings.language} onChange={(v) => updateSettings({ language: v })} options={LANGS.map((l) => ({ value: l.id, label: l.label }))} />
          </div>
          <div className="py-3">
            <p className="mb-2 text-[13px] font-medium text-muted-foreground">{t('settings.appearance')}</p>
            <Segmented
              value={s.settings.theme}
              onChange={(v) => updateSettings({ theme: v })}
              options={[
                { value: 'system', label: t('settings.auto') },
                {
                  value: 'light',
                  label: (
                    <span className="flex items-center justify-center gap-1.5">
                      <Icon name="sun" size={15} /> {t('settings.light')}
                    </span>
                  ),
                },
                {
                  value: 'dark',
                  label: (
                    <span className="flex items-center justify-center gap-1.5">
                      <Icon name="moon" size={15} /> {t('settings.dark')}
                    </span>
                  ),
                },
              ]}
            />
          </div>
          <div className="py-3">
            <p className="mb-2 text-[13px] font-medium text-muted-foreground">{t('settings.currency')}</p>
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
              {CURRENCIES.map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    tap();
                    updateSettings({ currency: c });
                  }}
                  className={cx('press pill min-w-11 px-3', s.settings.currency === c && 'pill-on')}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <Row
            icon="bell"
            label={t('settings.reminder')}
            sub={s.settings.reminder.enabled ? t('settings.reminderAt', { time: fmtClock(s.settings.reminder.time) }) : t('settings.reminderOff')}
            right={<Toggle on={s.settings.reminder.enabled} onChange={reminder} label={t('settings.reminder')} />}
          />
          {s.settings.reminder.enabled && (
            <div className="flex items-center gap-3 py-3 pl-12">
              <span className="flex-1 text-[13px] text-muted-foreground">{t('settings.reminderTime')}</span>
              <input
                type="time"
                value={s.settings.reminder.time}
                onChange={(e) => {
                  const time = e.target.value || '20:00';
                  updateSettings({ reminder: { enabled: true, time } });
                  void scheduleReminder(time, s.name);
                }}
                className="h-11 rounded-[14px] border border-border bg-background px-3 text-[15px] font-medium"
              />
            </div>
          )}
          <Row icon="volume" label={t('settings.sounds')} sub={t('settings.soundsSub')} right={<Toggle on={s.settings.sound} onChange={(v) => updateSettings({ sound: v })} label={t('settings.sounds')} />} />
          <Row icon="vibrate" label={t('settings.haptics')} sub={t('settings.hapticsSub')} right={<Toggle on={s.settings.haptics} onChange={(v) => updateSettings({ haptics: v })} label={t('settings.haptics')} />} />
        </Group>

        <Group title={t('settings.data')}>
          <Row icon="file" label={t('settings.export')} sub={t('settings.exportSub')} onClick={exportCsv} />
          <Row
            icon="download"
            label={t('settings.backup')}
            sub={t('settings.backupSub')}
            onClick={() => {
              void saveFile(`ipon-backup-${new Date().toISOString().slice(0, 10)}.json`, exportBackup(), 'application/json');
              toast({ text: t('settings.backedUp') });
            }}
          />
          <Row icon="upload" label={t('settings.restore')} sub={t('settings.restoreSub')} onClick={() => fileRef.current?.click()} />
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (!(await confirmDialog({ title: t('settings.restoreTitle'), message: t('settings.restoreBody'), confirm: t('settings.restoreBtn'), danger: true }))) return;
              const res = importBackup(await f.text());
              toast(res === 'ok' ? { text: t('settings.restored') } : res === 'full' ? { text: t('settings.restoreFull'), sub: t('settings.restoreFullSub'), tone: 'danger' } : { text: t('settings.badFile'), tone: 'danger' });
            }}
          />
          <Row
            icon="sparkles"
            label={t('settings.demo')}
            sub={t('settings.demoSub')}
            onClick={async () => {
              if (await confirmDialog({ title: t('settings.demoTitle'), message: t('settings.demoBody'), confirm: t('settings.demoBtn'), danger: true })) {
                loadDemo(s.name || 'Juan');
                setTab('home');
                toast({ text: t('settings.demoLoaded') });
              }
            }}
          />
          <Row
            icon="trash"
            danger
            label={t('settings.reset')}
            onClick={async () => {
              if (await confirmDialog({ title: t('settings.resetTitle'), message: t('settings.resetBody'), confirm: t('settings.resetBtn'), danger: true })) {
                resetAll();
                setTab('home');
              }
            }}
          />
        </Group>

        <div className="flex items-start gap-3 rounded-[16px] bg-muted p-4 text-[13px] leading-[18px] text-muted-foreground">
          <Icon name="lock" size={18} className="mt-0.5 shrink-0" />
          <p>
            <b className="text-foreground">{t('settings.privateTitle')}</b> {t(isNative() ? 'settings.privateBodyPhone' : 'settings.privateBody')}
          </p>
        </div>
        <p className="pb-4 text-center text-[12px] text-muted-foreground">{t('settings.version', { v: '1.1' })}</p>
      </div>
    </div>
  );
}
