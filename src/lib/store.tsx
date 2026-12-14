import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, AppError, supabase } from './api';
import { errorKey, translate, type Lang, type TKey } from './i18n';
import { clockTime, setCurrency } from './format';
import type { OperatorState, PublicState } from './types';

const K_TOKEN = 'wp.token';
const K_LANG = 'wp.lang';
const K_PUB = 'wp.cache.public';
const K_OP = 'wp.cache.operator';

interface Cached<T> { data: T; at: number }

function readCache<T>(key: string): Cached<T> | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Cached<T>) : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify({ data, at: Date.now() }));
  } catch {
    /* storage full or blocked: the app still works online */
  }
}

export type RunResult<R> = { ok: true; value: R } | { ok: false };

export interface Toast { id: number; text: string; kind: 'ok' | 'error' }

type T = (key: TKey, vars?: Record<string, string | number>) => string;

interface StoreValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: T;
  /** Public view of the data. Always present once loaded (from operator data when unlocked). */
  data: PublicState | null;
  /** Full data, only while this phone is unlocked. */
  op: OperatorState | null;
  isAdmin: boolean;
  online: boolean;
  lastUpdated: number | null;
  loadError: string | null;
  refresh: () => Promise<void>;
  unlock: (phone: string, pin: string) => Promise<string | null>;
  lock: () => Promise<void>;
  /** Run a change with the device token. Shows errors itself and reports whether it worked. */
  run: <R>(fn: (token: string) => Promise<R>, okKey?: TKey) => Promise<RunResult<R>>;
  toast: (text: string, kind?: 'ok' | 'error') => void;
  toasts: Toast[];
}

const Ctx = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem(K_LANG) === 'en' ? 'en' : 'sw'));
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(K_TOKEN));
  const [pub, setPub] = useState<PublicState | null>(() => readCache<PublicState>(K_PUB)?.data ?? null);
  const [op, setOp] = useState<OperatorState | null>(() =>
    localStorage.getItem(K_TOKEN) ? readCache<OperatorState>(K_OP)?.data ?? null : null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(() =>
    (localStorage.getItem(K_TOKEN) ? readCache(K_OP)?.at : readCache(K_PUB)?.at) ?? null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  // Every amount and label carries the currency from Settings. Set it before
  // anything renders, and give t a new identity when it changes.
  const cur = (op ?? pub)?.settings.currency;
  setCurrency(cur);
  const t = useCallback<T>((key, vars) => translate(lang, key, vars), [lang, cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(K_LANG, l);
    setLangState(l);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const toast = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), kind === 'error' ? 6000 : 2800);
  }, []);

  const dropAccess = useCallback(() => {
    localStorage.removeItem(K_TOKEN);
    localStorage.removeItem(K_OP);
    setToken(null);
    setOp(null);
  }, []);

  const refresh = useCallback(async () => {
    const tok = tokenRef.current;
    try {
      if (tok) {
        const s = await api.operatorState(tok);
        setOp(s);
        setPub(s);
        writeCache(K_OP, s);
      } else {
        const s = await api.publicState();
        setPub(s);
        writeCache(K_PUB, s);
      }
      setLastUpdated(Date.now());
      setOnline(true);
      setLoadError(null);
    } catch (e) {
      const code = e instanceof AppError ? e.code : 'unknown';
      if (code === 'not_authorized') {
        dropAccess();
        toast(translate(lang, 'access.expired'), 'error');
        return;
      }
      if (code === 'offline') setOnline(false);
      else setLoadError(code);
    }
  }, [dropAccess, toast, lang]);

  // First load, and again whenever access changes.
  useEffect(() => {
    void refresh();
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live updates: the server bumps one counter row on every change.
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => {
    if (!supabase) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel('revisions')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'revisions' }, () => {
        clearTimeout(timer);
        timer = setTimeout(() => void refreshRef.current(), 250);
      })
      .subscribe();
    const onVisible = () => { if (document.visibilityState === 'visible') void refreshRef.current(); };
    const onOnline = () => { setOnline(true); void refreshRef.current(); };
    const onOffline = () => setOnline(false);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const poll = setInterval(() => { if (document.visibilityState === 'visible') void refreshRef.current(); }, 60000);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      void supabase!.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const unlock = useCallback(async (phone: string, pin: string): Promise<string | null> => {
    try {
      const res = await api.unlock(phone, pin);
      if (res.token) {
        localStorage.setItem(K_TOKEN, res.token);
        setToken(res.token);
        toast(translate(lang, 'access.welcome', { name: res.operator?.name ?? '' }));
        return null;
      }
      if (res.error === 'locked' && res.until) {
        return translate(lang, 'access.locked', { time: clockTime(res.until, lang) });
      }
      if (typeof res.left === 'number') return translate(lang, 'access.bad_left', { n: res.left });
      return translate(lang, 'access.bad');
    } catch (e) {
      return translate(lang, errorKey(e instanceof AppError ? e.code : 'unknown'));
    }
  }, [lang, toast]);

  const lock = useCallback(async () => {
    const tok = tokenRef.current;
    dropAccess();
    toast(translate(lang, 'access.locked_done'));
    if (tok) {
      try { await api.lock(tok); } catch { /* the token is gone from this phone either way */ }
    }
  }, [dropAccess, lang, toast]);

  const run = useCallback(async <R,>(fn: (token: string) => Promise<R>, okKey?: TKey): Promise<RunResult<R>> => {
    const tok = tokenRef.current;
    if (!tok) {
      toast(translate(lang, 'err.not_authorized'), 'error');
      return { ok: false };
    }
    try {
      const value = await fn(tok);
      if (okKey) toast(translate(lang, okKey));
      void refresh();
      return { ok: true, value };
    } catch (e) {
      const code = e instanceof AppError ? e.code : 'unknown';
      if (code === 'not_authorized') {
        dropAccess();
        toast(translate(lang, 'access.expired'), 'error');
      } else {
        if (code === 'offline') setOnline(false);
        toast(translate(lang, errorKey(code)), 'error');
      }
      return { ok: false };
    }
  }, [dropAccess, lang, refresh, toast]);

  const value = useMemo<StoreValue>(() => ({
    lang, setLang, t,
    data: op ?? pub,
    op,
    isAdmin: op?.me.role === 'admin',
    online, lastUpdated, loadError,
    refresh, unlock, lock, run, toast, toasts,
  }), [lang, setLang, t, op, pub, online, lastUpdated, loadError, refresh, unlock, lock, run, toast, toasts]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore outside StoreProvider');
  return v;
}
