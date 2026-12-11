import { useSyncExternalStore } from 'react';

/**
 * "Hide balances": one shared, persisted switch. Home's wallet pocket and the Wallet tab read and
 * flip the same value, so hiding on one screen hides on the other, and it survives a restart.
 */
const KEY = 'ipon:pocketHidden';

const read = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

let hidden = read();
const ls = new Set<() => void>();
const sub = (l: () => void) => {
  ls.add(l);
  return () => ls.delete(l);
};
const get = () => hidden;

export function setBalancesHidden(v: boolean) {
  if (v === hidden) return;
  hidden = v;
  try {
    localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    /* private mode: keep it in memory only */
  }
  ls.forEach((l) => l());
}

export const useBalancesHidden = () => useSyncExternalStore(sub, get, get);
