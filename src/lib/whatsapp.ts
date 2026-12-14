import { translate, type Lang } from './i18n';
import { daysUntil, eventDateTime, grouped, longDate, money, pct, type PledgeRow } from './format';
import type { Notice, PublicState } from './types';

/** Opens WhatsApp with the text ready to send, to a number if given. */
export function openWhatsApp(text: string, phone?: string) {
  const to = phone && /^\d{9,15}$/.test(phone) ? phone : '';
  window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

const appLink = () => window.location.origin;

export function noticeMessage(n: Notice, s: PublicState, lang: Lang): string {
  const lines = [`*${n.title}*`];
  if (n.starts_at) lines.push(`🗓 ${eventDateTime(n.starts_at, lang)}`);
  if (n.place) lines.push(`📍 ${n.place}`);
  if (n.body) lines.push('', n.body);
  lines.push('', s.settings.couple_names, appLink());
  return lines.join('\n');
}

export function summaryMessage(s: PublicState, lang: Lang): string {
  const t = (k: Parameters<typeof translate>[1], v?: Record<string, string | number>) => translate(lang, k, v);
  const planned = s.categories.reduce((a, c) => a + c.planned, 0);
  const spent = s.categories.reduce((a, c) => a + c.spent, 0);
  const days = daysUntil(s.settings.wedding_date);
  const tasksDone = s.tasks.filter((x) => x.done).length;
  const lines = [
    `*${s.settings.couple_names}*`,
    `${t('wa.summary_title')}`,
  ];
  if (days !== null && days >= 0) lines.push(t('wa.days', { n: days }));
  const dl = daysUntil(s.settings.deadline_date);
  if (s.settings.deadline_date && dl !== null && dl >= 0) {
    lines.push(t('wa.deadline', { date: longDate(s.settings.deadline_date, lang), n: dl }));
  }
  lines.push(
    '',
    `${t('pool.planned')}: ${money(planned)}`,
    `${t('pool.pledged')}: ${money(s.totals.pledged)} (${pct(s.totals.pledged, planned)}%)`,
    `${t('pool.received')}: ${money(s.totals.received)} (${pct(s.totals.received, planned)}%)`,
    `${t('pool.to_collect')}: ${money(s.totals.outstanding)}`,
    `${t('pool.spent')}: ${money(spent)}`,
    '',
    `${t('home.tasks_done')}: ${tasksDone} / ${s.tasks.length}`,
    `${t('home.guests_confirmed')}: ${s.guest_counts.people_confirmed ?? s.guest_counts.confirmed} / ${s.guest_counts.people ?? s.guest_counts.total}`,
  );
  const next = s.notices.find((n) => !n.done && n.starts_at && Date.parse(n.starts_at) >= Date.now());
  if (next) {
    lines.push('', `${t('home.next_up')}: *${next.title}*`, `🗓 ${eventDateTime(next.starts_at!, lang)}`);
    if (next.place) lines.push(`📍 ${next.place}`);
  }
  lines.push('', appLink());
  return lines.join('\n');
}

/** The words a reminder message can carry, filled in for each contributor. */
export const TEMPLATE_TAGS = ['jina', 'ahadi', 'amelipa', 'salio', 'harusi'] as const;
export type TemplateTag = (typeof TEMPLATE_TAGS)[number];

/** The message used while Settings has none of its own. */
export function defaultTemplate(lang: Lang): string {
  return translate(lang, 'wa.balance_tpl');
}

/**
 * {jina} is the first name (as you would greet someone), the amounts are
 * plain numbers (the message names the currency), {harusi} the couple.
 */
export function fillTemplate(tpl: string, row: Pick<PledgeRow, 'name' | 'pledged' | 'received' | 'balance'>, couple: string): string {
  const first = row.name.trim().split(/\s+/)[0] || row.name;
  const values: Record<TemplateTag, string> = {
    jina: first, ahadi: grouped(row.pledged), amelipa: grouped(row.received), salio: grouped(row.balance), harusi: couple,
  };
  return tpl.replace(/\{(jina|ahadi|amelipa|salio|harusi)\}/g, (_, k: TemplateTag) => values[k]);
}

export function balanceMessage(row: PledgeRow, s: PublicState & { reminder_template?: string }, lang: Lang): string {
  if (row.pledged > 0 && row.balance > 0) {
    return fillTemplate(s.reminder_template?.trim() || defaultTemplate(lang), row, s.settings.couple_names);
  }
  return translate(lang, 'wa.thanks', { name: row.name, couple: s.settings.couple_names, received: money(row.received) });
}
