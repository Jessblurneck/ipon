import { useId } from 'react';
import { money } from '../lib/format';
import { t } from '../lib/i18n';

/** 7-day bar chart: flat bars, today at full strength. */
export function WeekBars({ data, color = 'var(--foreground)' }: { data: { label: string; value: number; today?: boolean }[]; color?: string }) {
  const W = 320, H = 130, pad = 8, labelH = 22;
  const max = Math.max(1, ...data.map((d) => d.value));
  const bw = (W - pad * 2) / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t('chart.week')}>
      {[0.5, 1].map((f) => (
        <line key={f} x1={0} x2={W} y1={(H - labelH) * (1 - f) + 4} y2={(H - labelH) * (1 - f) + 4} stroke="var(--border)" />
      ))}
      {data.map((d, i) => {
        const h = d.value > 0 ? Math.max(6, ((H - labelH - 10) * d.value) / max) : 3;
        const x = pad + i * bw + bw * 0.22;
        const w = bw * 0.56;
        const y = H - labelH - h;
        return (
          <g key={i}>
            <rect x={x} y={y} width={w} height={h} rx={Math.min(4, w / 2)} fill={d.value > 0 ? color : 'var(--muted)'} opacity={d.today || d.value <= 0 ? 1 : 0.3}>
              <title>{money(d.value)}</title>
            </rect>
            <text x={x + w / 2} y={H - 5} textAnchor="middle" fontSize="12" fontWeight={d.today ? 600 : 400} fill={d.today ? 'var(--foreground)' : 'var(--muted-foreground)'}>
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Paired bars per month: money in (green) vs money out (red). */
export function FlowBars({ data }: { data: { label: string; inflow: number; outflow: number; current?: boolean }[] }) {
  const W = 320, H = 132, labelH = 22, top = 6;
  const max = Math.max(1, ...data.flatMap((d) => [d.inflow, d.outflow]));
  const slot = W / data.length;
  const bw = Math.min(14, slot * 0.26);
  const plot = H - labelH - top;
  const bar = (v: number) => (v > 0 ? Math.max(4, (plot * v) / max) : 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t('chart.flow')}>
      {[0.5, 1].map((f) => (
        <line key={f} x1={0} x2={W} y1={top + plot * (1 - f)} y2={top + plot * (1 - f)} stroke="var(--border)" />
      ))}
      {data.map((d, i) => {
        const cx = slot * i + slot / 2;
        const hi = bar(d.inflow), ho = bar(d.outflow);
        return (
          <g key={i}>
            <rect x={cx - bw - 1.5} y={top + plot - hi} width={bw} height={hi} rx={Math.min(3, bw / 2)} fill={d.inflow > 0 ? 'var(--success)' : 'var(--muted)'}>
              <title>{`+${money(d.inflow)}`}</title>
            </rect>
            <rect x={cx + 1.5} y={top + plot - ho} width={bw} height={ho} rx={Math.min(3, bw / 2)} fill={d.outflow > 0 ? 'var(--destructive)' : 'var(--muted)'}>
              <title>{`−${money(d.outflow)}`}</title>
            </rect>
            <text x={cx} y={H - 5} textAnchor="middle" fontSize="12" fontWeight={d.current ? 600 : 400} fill={d.current ? 'var(--foreground)' : 'var(--muted-foreground)'}>
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Smooth area chart (Catmull-Rom → Bézier): a very soft neutral fill under a thin ink line, with the latest point marked in honey. */
export function AreaChart({ values, color = 'var(--foreground)', line = 'var(--foreground)', height = 120 }: { values: number[]; color?: string; line?: string; height?: number }) {
  const id = useId().replace(/:/g, '');
  const W = 320, H = height;
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 8 - ((v - min) / span) * (H - 24)] as const);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" preserveAspectRatio="none" role="img" aria-label={t('chart.balance')}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: color, stopOpacity: 0.1 }} />
          <stop offset="0.6" style={{ stopColor: color, stopOpacity: 0.03 }} />
          <stop offset="1" style={{ stopColor: color, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d={`${d} L${W},${H} L0,${H} Z`} fill={`url(#g${id})`} />
      <path d={d} fill="none" style={{ stroke: line }} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r="5" fill="var(--honey)" className="glow-mark" style={{ stroke: 'var(--card)' }} strokeWidth="2.5" />
    </svg>
  );
}
