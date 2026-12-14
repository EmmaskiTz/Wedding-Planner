import { useSyncExternalStore } from 'react';

/**
 * Look preferences kept on this phone only: the animated background (petals,
 * bokeh, fireflies) and a lighter version of it for phones.
 */
export interface Prefs {
  animate: boolean;
  lite: boolean;
}

const KEY = 'wp.prefs';
const DEFAULTS: Prefs = { animate: true, lite: true };

function read(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Prefs>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

let current = read();
const listeners = new Set<() => void>();

export function setPrefs(patch: Partial<Prefs>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* storage blocked: the choice lasts until the page reloads */
  }
  listeners.forEach((l) => l());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => current,
  );
}
