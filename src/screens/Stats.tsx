import { useMemo, useState } from 'react';
import { useApp } from '../lib/store';
import { addDays, fmtDate, monthShort, startOfDay, weekdayShort } from '../lib/dates';
import { money } from '../lib/format';
import { t } from '../lib/i18n';
import { toast } from '../lib/ui';
import { shareText } from '../lib/native';
import { IconButton, PageHeader, Ring, Segmented, cx, tap } from '../components/ui';
import { PlaceBadge, placeById } from '../components/Place';
import type { Goal } from '../lib/types';
import { EmojiIcon, EmojiText } from '../components/EmojiIcon';
import { goalStats, goalsOnly, sealedGoals } from '../lib/calc';
import { SealedNote } from '../components/GoalBits';

type Period = 'week' | 'month' | 'year';
type Flow = 'deposit' | 'withdraw';
type Bucket = { label: string; from: Date; to: Date; value: number };

/** Saved (deposits) or withdrawn, real activity only, per day / month / year, oldest first. */
function buckets(txs: { amount: number; type: string; date: string; initial?: boolean }[], period: Period, type: Flow = 'deposit', now = new Date()): Bucket[] {
  const spans: { label: string; from: Date; to: Date }[] = [];
  if (period === 'week') {
    for (let i = 6; i >= 0; i--) {
      const from = addDays(startOfDay(now), -i);
      spans.push({ label: weekdayShort(from.getDay()), from, to: addDays(from, 1) });
    }
  } else if (period === 'month') {
    for (let i = 5; i >= 0; i--) {
      const from = new Date(now.getFullYear(), now.getMonth() - i, 1);
      spans.push({ label: monthShort(from.getMonth()), from, to: new Date(from.getFullYear(), from.getMonth() + 1, 1) });
    }
  } else {
    for (let i = 3; i >= 0; i--) {
      const from = new Date(now.getFullYear() - i, 0, 1);
      spans.push({ label: String(from.getFullYear()), from, to: new Date(from.getFullYear() + 1, 0, 1) });
    }
  }
  return spans.map((sp) => ({
    ...sp,
    value: txs.filter((x) => !x.initial && x.type === type && new Date(x.date) >= sp.from && new Date(x.date) < sp.to).reduce((a, x) => a + x.amount, 0),
  }));
}

/** Smooth path through the points as a monotone cubic (Fritsch–Carlson): it never overshoots a
 * point, so the curve stays between the lowest and highest values and flat runs stay flat. */
function smooth(pts: [number, number][]) {
  const n = pts.length;
  if (n < 2) return '';
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0];
    m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i];
  }
  const tan: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) {
    tan[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  }
  tan[n - 1] = m[n - 2];
  let d = `M${pts[0][0]},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const h = dx[i] / 3;
    d += ` C${(x0 + h).toFixed(1)},${(y0 + tan[i] * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - tan[i + 1] * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

const W = 360;
const H = 180;
const TOP = 40; // room for the value bubble
const BASE = 14; // space under the lowest point

/**
 * Statistics: a Saved / Withdrawn switch, the period's total, Week / Month / Year tabs, an area
 * chart (a thin ink line over a very soft neutral fill, red for money taken out; the selected
 * period's column faintly washed, its point marked in honey and its label a black pill), the goals
 * summary card, and the pockets that moved the most.
 */
export function Stats() {
  const s = useApp();
  const [flow, setFlow] = useState<Flow>('deposit');
  const [period, setPeriod] = useState<Period>('month');
  const data = useMemo(() => buckets(s.txs, period, flow), [s.txs, period, flow]);
  const [sel, setSel] = useState<number | null>(null);
  const idx = sel == null || sel >= data.length ? data.length - 1 : sel;
  const total = data.reduce((a, b) => a + b.value, 0);
  const max = Math.max(1, ...data.map((b) => b.value));
  const step = W / data.length;
  const pts = data.map((b, i) => [step * i + step / 2, TOP + (H - TOP - BASE) * (1 - b.value / max)] as [number, number]);
  // the line runs edge to edge: a flat lead-in and lead-out beyond the first and last points
  const ext: [number, number][] = [[0, pts[0][1]], ...pts, [W, pts[pts.length - 1][1]]];
  const line = smooth(ext);
  const area = `${line} L${W},${H + 4} L0,${H + 4} Z`;
  const [px, py] = pts[idx];
  const range = `${data[0].label} – ${data[data.length - 1].label}`;
  const out = flow === 'withdraw';
  // the chart's colours: a thin line over a very soft fill; ink for money saved, red for money
  // taken out. Honey marks only the selected point.
  const hue = out ? 'var(--destructive)' : 'var(--foreground)';
  const lineHue = hue;
  const dot = out ? 'var(--destructive)' : 'var(--honey)';

  // pockets that moved the most in the whole window, with their latest entry date
  const top = useMemo(() => {
    const from = data[0].from;
    const per: Record<string, { amount: number; last: string }> = {};
    for (const x of s.txs) {
      // a sealed alkansya's drops have no amount to rank by: they stay out of this list
      if (x.initial || x.sealed || x.type !== flow || new Date(x.date) < from) continue;
      const cur = per[x.goalId] ?? { amount: 0, last: x.date };
      cur.amount += x.amount;
      if (x.date > cur.last) cur.last = x.date;
      per[x.goalId] = cur;
    }
    return Object.entries(per)
      .map(([id, v]) => ({ g: s.goals.find((g) => g.id === id), ...v }))
      .filter((x): x is { g: Goal; amount: number; last: string } => !!x.g)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [s.txs, s.goals, data, flow]);

  // open goals: saved of target (each capped at its own target), for the dark summary card
  const goalSum = useMemo(() => {
    const open = goalsOnly(s)
      .map((g) => ({ g, st: goalStats(g, s.txs) }))
      .filter((x) => !x.st.done);
    const target = open.reduce((a, x) => a + x.g.target, 0);
    const saved = open.reduce((a, x) => a + Math.min(x.g.target, x.st.saved), 0);
    return { saved, target, n: open.length, pct: target > 0 ? (saved / target) * 100 : 0 };
  }, [s]);

  const share = async () => {
    const res = await shareText(t('stats.title'), t('stats.shareText', { amount: money(total), range }));
    if (res === 'copied') toast({ text: t('stats.copied') });
  };

  return (
    <div className="pb-16">
      <PageHeader title={t('stats.title')} right={<IconButton icon="upload" label={t('stats.share')} onClick={share} />} />
      <div className="flex flex-col gap-6 px-5 pt-2">
        <Segmented<Flow>
          value={flow}
          onChange={(v) => {
            setFlow(v);
            setSel(null);
          }}
          options={[
            { value: 'deposit', label: t('home.saved') },
            { value: 'withdraw', label: t('home.withdrawn') },
          ]}
        />

        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-[14px] font-semibold text-muted-foreground">{out ? t('home.withdrawn') : t('stats.saved')}</p>
          <p className="money-xl">{money(total)}</p>
          <p className="text-[13px] font-medium text-muted-foreground">{range}</p>
          {!out && <SealedNote n={sealedGoals(s).length} kind="notCounted" className="mt-1 text-muted-foreground" />}
        </div>

        {/* period tabs: plain words, the active one in bold ink */}
        <div role="tablist" className="-my-2 grid grid-cols-3">
          {(['week', 'month', 'year'] as Period[]).map((p) => (
            <button
              key={p}
              onClick={() => {
                tap();
                setPeriod(p);
                setSel(null);
              }}
              role="tab"
              aria-selected={period === p}
              className={cx('press h-11 text-[15px] transition-colors', period === p ? 'font-extrabold text-foreground' : 'font-medium text-muted-foreground hover:text-foreground')}
            >
              {t(`stats.${p}`)}
            </button>
          ))}
        </div>

        <div className="-mx-5">
          <svg viewBox={`0 0 ${W} ${H + 4}`} className="block w-full overflow-visible" role="img" aria-label={`${data[idx].label}: ${money(data[idx].value)}`}>
            <defs>
              <linearGradient id="stats-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={hue} stopOpacity={out ? 0.16 : 0.09} />
                <stop offset="0.55" stopColor={hue} stopOpacity={out ? 0.06 : 0.03} />
                <stop offset="1" stopColor={hue} stopOpacity="0" />
              </linearGradient>
              {/* the selected period's column, a faint wash of the same hue */}
              <linearGradient id="stats-col" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={hue} stopOpacity="0" />
                <stop offset="1" stopColor={hue} stopOpacity="0.06" />
              </linearGradient>
            </defs>
            <rect x={step * idx + 4} y={TOP - 8} width={step - 8} height={H + 12 - TOP} rx="14" fill="url(#stats-col)" />
            <path d={area} fill="url(#stats-fill)" />
            <line x1={px} x2={px} y1={py + 8} y2={H + 4} stroke={lineHue} strokeOpacity="0.45" strokeWidth="1" />
            <path d={line} fill="none" stroke={lineHue} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={px} cy={py} r="11" fill={dot} fillOpacity="0.3" />
            <circle cx={px} cy={py} r="6" fill={dot} stroke="var(--card)" strokeWidth="2.5" className={out ? undefined : 'glow-mark'} />
            <g transform={`translate(${Math.min(W - 48, Math.max(48, px))} ${Math.max(14, py - 28)})`}>
              <rect x="-40" y="-14" width="80" height="26" rx="13" fill="var(--card)" stroke="var(--input)" />
              <text y="4" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--foreground)">
                {money(data[idx].value, { compact: true })}
              </text>
            </g>
            {data.map((b, i) => (
              <rect
                key={b.label + i}
                x={step * i}
                y="0"
                width={step}
                height={H}
                fill="transparent"
                className="cursor-pointer"
                onClick={() => {
                  tap();
                  setSel(i);
                }}
              />
            ))}
          </svg>
          <div className="mt-2 flex px-1">
            {data.map((b, i) => (
              <button
                key={b.label + i}
                onClick={() => {
                  tap();
                  setSel(i);
                }}
                aria-pressed={i === idx}
                className="grid h-11 min-w-0 flex-1 place-items-center"
              >
                <span className={cx('inline-flex h-8 items-center justify-center rounded-full px-3 text-[13px] transition-colors', i === idx ? 'bg-primary font-bold text-primary-foreground' : 'font-medium text-muted-foreground')}>{b.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* open goals: the one dark card, a donut with the share saved */}
        {goalSum.n > 0 && (
          <section className="card glow-hero flex items-center justify-between gap-4 px-6 py-5">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-muted-foreground">{t('home.progress')}</p>
              <p className="num font-display mt-1 truncate text-[24px] leading-7">{money(goalSum.saved)}</p>
              <p className="num mt-0.5 truncate text-[13px] font-medium text-muted-foreground">{t('common.of', { amount: money(goalSum.target) })}</p>
            </div>
            <Ring pct={goalSum.pct} size={76} stroke={9} color="var(--honey)" track="var(--track)">
              <span className="num font-display text-[16px]">{Math.round(goalSum.pct)}%</span>
            </Ring>
          </section>
        )}

        <section className="flex flex-col gap-1">
          <h2 className="section-title">{t('stats.top')}</h2>
          {top.length ? (
            <div className="list-card mt-2">
              {top.map(({ g, amount, last }) => {
                const place = placeById(g.where);
                return (
                  <div key={g.id} className="flex min-h-[68px] items-center gap-3.5 px-4 py-2.5">
                    <span className="chip h-10 w-10 text-foreground">
                      {place ? <PlaceBadge place={place} size={40} /> : <EmojiIcon emoji={g.emoji} size={20} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold">
                        <EmojiText text={g.name} />
                      </span>
                      <span className="mt-0.5 block text-[13px] font-medium text-muted-foreground">{fmtDate(last, true)}</span>
                    </span>
                    <span className={cx('num font-display shrink-0 text-[15px]', out ? 'text-destructive' : 'text-success')}>
                      {out ? '−' : '+'}
                      {money(amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="card mt-1.5 p-6 text-center text-[15px] text-muted-foreground">{t('stats.none')}</p>
          )}
        </section>
      </div>
    </div>
  );
}
