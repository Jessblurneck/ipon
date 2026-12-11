import { en } from './locales/en';
import { fil } from './locales/fil';

/**
 * Tiny offline i18n. English is the source of truth; every other locale must
 * provide the same keys (enforced by the `Record<Key, string>` type on each file).
 * Values use {name} placeholders. Plurals use `<base>_one` / `<base>_other` keys.
 */
export type Lang = 'en' | 'fil';
export type Key = keyof typeof en;

export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: 'en', label: 'English', short: 'EN' },
  { id: 'fil', label: 'Filipino', short: 'FIL' },
];

const DICTS: Record<Lang, Record<Key, string>> = { en, fil };

let lang: Lang = 'en';

export const getLang = () => lang;

export function setLang(l: Lang | undefined) {
  lang = l && l in DICTS ? l : 'en';
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

type Vars = Record<string, string | number>;

const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`)) : s);

export function t(key: Key, vars?: Vars): string {
  return fill(DICTS[lang][key] ?? en[key], vars);
}

type PluralBase = { [K in Key]: K extends `${infer B}_one` ? B : never }[Key];

/** Plural-aware lookup: tn('dur.days', 3) → "3 days". `{n}` is always available. */
export function tn(base: PluralBase, n: number, vars?: Vars): string {
  const key = `${base}_${n === 1 ? 'one' : 'other'}` as Key;
  return t(key, { n, ...vars });
}
