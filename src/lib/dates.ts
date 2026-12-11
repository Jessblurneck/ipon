import { getLang, t, tn } from './i18n';

export const DAY = 86_400_000;

const MONTHS: Record<'en' | 'fil', string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  fil: ['Enero', 'Pebrero', 'Marso', 'Abril', 'Mayo', 'Hunyo', 'Hulyo', 'Agosto', 'Setyembre', 'Oktubre', 'Nobyembre', 'Disyembre'],
};
const MONTHS_SHORT: Record<'en' | 'fil', string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  fil: ['Ene', 'Peb', 'Mar', 'Abr', 'May', 'Hun', 'Hul', 'Ago', 'Set', 'Okt', 'Nob', 'Dis'],
};
const WEEKDAYS: Record<'en' | 'fil', string[]> = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  fil: ['Lin', 'Lun', 'Mar', 'Miy', 'Huw', 'Biy', 'Sab'],
};
const WEEKDAYS_FULL: Record<'en' | 'fil', string[]> = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  fil: ['Linggo', 'Lunes', 'Martes', 'Miyerkules', 'Huwebes', 'Biyernes', 'Sabado'],
};
const WEEKDAY_INITIALS: Record<'en' | 'fil', string[]> = {
  en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  fil: ['L', 'L', 'M', 'M', 'H', 'B', 'S'],
};

export const monthName = (i: number) => MONTHS[getLang()][i];
export const monthShort = (i: number) => MONTHS_SHORT[getLang()][i];
export const weekdayShort = (i: number) => WEEKDAYS[getLang()][i];
/** "Thursday, November 5" */
export const fmtLongDate = (d: Date) => `${WEEKDAYS_FULL[getLang()][d.getDay()]}, ${monthName(d.getMonth())} ${d.getDate()}`;
export const weekdayInitials = () => WEEKDAY_INITIALS[getLang()];

const pad = (n: number) => String(n).padStart(2, '0');

/** Local-date key, e.g. 2026-11-04 */
export function dayKey(d: Date | string | number = new Date()): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

export function fromKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function startOfDay(d: Date | string | number = new Date()): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function addMonths(d: Date, n: number): Date {
  const x = new Date(d);
  const day = x.getDate();
  x.setDate(1);
  x.setMonth(x.getMonth() + n);
  const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
  x.setDate(Math.min(day, last));
  return x;
}

/** whole days from b to a (a - b) */
export function diffDays(a: Date, b: Date): number {
  return Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / DAY);
}

export function fmtDate(d: Date | string, withYear?: boolean): string {
  const x = typeof d === 'string' && d.length === 10 ? fromKey(d) : new Date(d);
  const showYear = withYear ?? x.getFullYear() !== new Date().getFullYear();
  return `${monthShort(x.getMonth())} ${x.getDate()}${showYear ? `, ${x.getFullYear()}` : ''}`;
}

export function fmtMonth(d: Date, withYear = true): string {
  return withYear ? `${monthName(d.getMonth())} ${d.getFullYear()}` : monthName(d.getMonth());
}

export function relDay(d: Date | string): string {
  const x = new Date(d);
  const diff = diffDays(new Date(), x);
  if (diff === 0) return t('date.today');
  if (diff === 1) return t('date.yesterday');
  if (diff > 1 && diff < 7) return weekdayShort(x.getDay());
  return fmtDate(x);
}

export function fmtTime(d: Date | string): string {
  const x = new Date(d);
  const h = x.getHours();
  return `${h % 12 || 12}:${pad(x.getMinutes())} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** "HH:MM" → "8:00 PM" */
export function fmtClock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function humanDays(n: number): string {
  if (n <= 0) return t('dur.today');
  if (n < 14) return tn('dur.days', n);
  if (n < 60) return tn('dur.weeks', Math.round(n / 7));
  if (n < 730) return tn('dur.months', Math.round(n / 30.44));
  return tn('dur.years', Number((n / 365).toFixed(1)));
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 12) return t('greet.morning');
  if (h < 18) return t('greet.afternoon');
  return t('greet.evening');
}
