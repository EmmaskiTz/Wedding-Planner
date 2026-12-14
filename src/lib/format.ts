import type { Lang } from './i18n';
import type { Contributor, Payment } from './types';
import type { Tone } from '../components/ui';

export const TZ = 'Africa/Dar_es_Salaam';
const locale = (lang: Lang) => (lang === 'sw' ? 'sw-TZ' : 'en-GB');

let cur = 'TZS';

/** The currency label on every amount, from Settings. Amounts are never converted. */
export function currency(): string {
  return cur;
}

export function setCurrency(c: string | undefined) {
  cur = c === 'USD' ? 'USD' : 'TZS';
}

export function money(n: number): string {
  return cur + ' ' + Math.round(n).toLocaleString('en-US');
}

export function signedMoney(n: number): string {
  return (n < 0 ? '-' : '') + money(Math.abs(n));
}

export function grouped(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** Keep only digits, then group them for display in an amount field. */
export function groupDigits(raw: string): string {
  const d = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return d ? Number(d).toLocaleString('en-US') : '';
}

export function parseAmount(raw: string): number {
  const d = raw.replace(/\D/g, '');
  return d ? Number(d) : 0;
}

export function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** Today's date in Tanzania as YYYY-MM-DD. */
export function todayISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function daysUntil(dateISO: string | null): number | null {
  if (!dateISO) return null;
  const a = Date.parse(todayISO() + 'T00:00:00Z');
  const b = Date.parse(dateISO + 'T00:00:00Z');
  if (Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

/** The Tanzanian calendar day (YYYY-MM-DD) of an ISO instant. */
export function eatDay(iso: string): string {
  return isoToEatLocal(iso).slice(0, 10);
}

export function longDate(dateISO: string, lang: Lang): string {
  const d = new Date(dateISO + 'T12:00:00Z');
  return d.toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** "TZS 6.9M", "TZS 391K": for tiles where the full figure is too wide. */
export function shortMoney(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e6) return `${cur} ${sign}${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (a >= 1e4) return `${cur} ${sign}${Math.round(a / 1e3)}K`;
  return cur + ' ' + sign + grouped(a);
}

/** Dates read "Sat 6 Feb 2027" in the design, without the comma some browsers put after the weekday. */
const noComma = (s: string) => s.replace(/,/g, '');

/** "Sat 6 Feb 2027" (or without the year). */
export function dayDate(dateISO: string, lang: Lang, year = true): string {
  const d = new Date(dateISO.length === 10 ? dateISO + 'T12:00:00Z' : dateISO);
  return noComma(d.toLocaleDateString(locale(lang), {
    weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}),
    timeZone: dateISO.length === 10 ? 'UTC' : TZ,
  }));
}

/** "13 Dec". */
export function dayMonth(dateISO: string, lang: Lang): string {
  const d = new Date(dateISO.length === 10 ? dateISO + 'T12:00:00Z' : dateISO);
  return d.toLocaleDateString(locale(lang), { day: 'numeric', month: 'short', timeZone: dateISO.length === 10 ? 'UTC' : TZ });
}

/** Today in Tanzania, written out: "Monday 14 December 2026". */
export function todayLong(lang: Lang, year = true): string {
  const d = new Date(todayISO() + 'T12:00:00Z');
  return noComma(d.toLocaleDateString(locale(lang), {
    weekday: 'long', day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC',
  }));
}

/** A phone number with the middle hidden: "0754 ••• 218". */
export function maskPhone(p: string): string {
  if (/^255\d{9}$/.test(p)) return `0${p.slice(3, 6)} ••• ${p.slice(9)}`;
  return p ? `+${p.slice(0, 4)} ••• ${p.slice(-3)}` : '';
}

export function shortDate(dateISO: string, lang: Lang): string {
  const d = new Date(dateISO.length === 10 ? dateISO + 'T12:00:00Z' : dateISO);
  return d.toLocaleDateString(locale(lang), {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: dateISO.length === 10 ? 'UTC' : TZ,
  });
}

/** A notice time, always in Tanzanian time since that is where events happen. */
export function eventDateTime(iso: string, lang: Lang, weekday: 'long' | 'short' = 'long'): string {
  const d = new Date(iso);
  const date = noComma(d.toLocaleDateString(locale(lang), { weekday, day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }));
  const time = d.toLocaleTimeString(lang === 'sw' ? 'sw-TZ' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
  return `${date} · ${time}`;
}

export function clockTime(iso: string | number, lang: Lang): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString(locale(lang), { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString(locale(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** "2026-12-13T15:00" typed as Tanzanian time to an ISO instant (EAT is UTC+3 all year). */
export function eatLocalToISO(local: string): string | null {
  if (!local) return null;
  return new Date(local + ':00+03:00').toISOString();
}

export function isoToEatLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 3 * 3600000);
  return d.toISOString().slice(0, 16);
}

export function displayPhone(p: string): string {
  if (/^255\d{9}$/.test(p)) return `+255 ${p.slice(3, 6)} ${p.slice(6, 9)} ${p.slice(9)}`;
  return p ? '+' + p : '';
}

// ---------------------------------------------------------------- pledges

export type PledgeStatus = 'not_paid' | 'partly' | 'paid' | 'overpaid' | 'no_pledge' | 'empty';

export interface PledgeRow extends Contributor {
  received: number;
  balance: number;
  status: PledgeStatus;
  payments: Payment[];
}

export function pledgeStatus(pledged: number, received: number): PledgeStatus {
  if (pledged <= 0) return received > 0 ? 'no_pledge' : 'empty';
  if (received <= 0) return 'not_paid';
  if (received < pledged) return 'partly';
  if (received === pledged) return 'paid';
  return 'overpaid';
}

export function buildPledgeRows(contributors: Contributor[], payments: Payment[]): PledgeRow[] {
  const byContributor = new Map<string, Payment[]>();
  for (const p of payments) {
    const list = byContributor.get(p.contributor_id) ?? [];
    list.push(p);
    byContributor.set(p.contributor_id, list);
  }
  return contributors.map((c) => {
    const pays = byContributor.get(c.id) ?? [];
    const received = pays.reduce((s, p) => s + p.amount, 0);
    return {
      ...c,
      payments: pays,
      received,
      balance: Math.max(0, c.pledged - received),
      status: pledgeStatus(c.pledged, received),
    };
  });
}

export const STATUS_PILL: Record<PledgeStatus, Tone> = {
  paid: 'green',
  overpaid: 'green',
  partly: 'amber',
  not_paid: 'red',
  no_pledge: 'blue',
  empty: 'grey',
};
