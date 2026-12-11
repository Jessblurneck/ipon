let symbol = '₱';
export const setCurrency = (s: string) => {
  symbol = s || '₱';
};
export const currencySymbol = () => symbol;

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function money(n: number, o: { cents?: boolean; sign?: boolean; compact?: boolean } = {}): string {
  const v = Math.abs(round2(n));
  const neg = n < -0.004;
  let body: string;
  if (o.compact && v >= 10_000) {
    const [d, u] = v >= 1e6 ? [1e6, 'M'] : [1e3, 'k'];
    const x = v / d;
    body = (x >= 100 ? x.toFixed(0) : x.toFixed(1).replace(/\.0$/, '')) + u;
  } else {
    const showCents = o.cents ?? !Number.isInteger(v);
    body = (showCents ? nf2 : nf0).format(v);
  }
  const sign = neg ? '−' : o.sign ? '+' : '';
  return `${sign}${symbol}${body}`;
}

export function pctLabel(p: number): string {
  if (p >= 100) return '100%';
  if (p > 0 && p < 1) return '<1%';
  return `${Math.floor(p)}%`;
}

/** "1,500" | "1.5k" | "₱300" | "300php" -> number */
export function parseAmount(raw: string): number | null {
  const s = raw.toLowerCase().replace(/php|pesos?|[₱$€£¥₹,\s]/g, '');
  const m = s.match(/^(\d+(?:\.\d+)?)(k|m)?$/);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (m[2] === 'k') n *= 1e3;
  if (m[2] === 'm') n *= 1e6;
  return round2(n);
}

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
