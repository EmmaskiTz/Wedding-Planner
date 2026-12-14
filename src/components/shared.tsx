import { useEffect, useState, type RefObject } from 'react';
import { api } from '../lib/api';
import { promptInstall, snoozeInstall, useInstall, type InstallMode } from '../lib/install';
import { daysUntil, eatDay, eatLocalToISO, eventDateTime, isoToEatLocal, money, pct, signedMoney } from '../lib/format';
import { useStore } from '../lib/store';
import type { Category, GuestCounts, Notice, PublicState } from '../lib/types';
import { noticeMessage, openWhatsApp } from '../lib/whatsapp';
import { Bar, Button, Card, Field, FormSheet, Icon, IconButton, Kicker, MoreLink, useConfirm, type ButtonVariant } from './ui';

export function budgetTotals(s: PublicState) {
  const planned = s.categories.reduce((a, c) => a + c.planned, 0);
  const spent = s.categories.reduce((a, c) => a + c.spent, 0);
  return { planned, spent };
}

/** Categories with spending but nothing planned. */
export function unbudgeted(categories: Category[]): Category[] {
  return categories.filter((c) => c.planned <= 0 && c.spent > 0);
}

/** Whether to flag spending with no budget line (a Settings switch, on unless turned off). */
export function warnUnbudgeted(s: PublicState): boolean {
  return s.settings.warn_unbudgeted !== false;
}

/**
 * Guest numbers in people (party sizes added up), falling back to invitations
 * for data cached before party sizes existed.
 */
export function guestPeople(g: GuestCounts) {
  return {
    invitations: g.total,
    people: g.people ?? g.total,
    confirmed: g.people_confirmed ?? g.confirmed,
    pending: g.people_pending ?? g.pending,
    declined: g.people_declined ?? g.declined,
    cardsSent: g.cards_sent ?? 0,
  };
}

/**
 * What must come in each week to collect every pledge by the deadline (or the
 * wedding day when there is no deadline ahead). Null when there is no date ahead.
 */
export function pace(s: PublicState): { perWeek: number; days: number; date: string } | null {
  const dl = daysUntil(s.settings.deadline_date);
  const wd = daysUntil(s.settings.wedding_date);
  const date = dl !== null && dl > 0 ? s.settings.deadline_date! : wd !== null && wd > 0 ? s.settings.wedding_date! : null;
  if (!date) return null;
  const days = daysUntil(date)!;
  return { perWeek: s.totals.outstanding / Math.max(1, days / 7), days, date };
}

/** Budget vs pledged vs received vs spent: the money picture in one card. */
export function PoolPanel({ s }: { s: PublicState }) {
  const { t } = useStore();
  const { planned, spent } = budgetTotals(s);
  const { pledged, received, outstanding } = s.totals;
  const max = Math.max(planned, pledged, received, spent, 1);
  const gap = planned - pledged;
  const cash = received - spent;
  const rows = [
    { label: t('pool.planned'), value: planned, color: 'var(--budget-bar)' },
    { label: t('pool.pledged'), value: pledged, color: 'var(--pledged)', share: planned ? t('pool.pct_of_budget', { n: pct(pledged, planned) }) : '' },
    { label: t('pool.received'), value: received, color: 'var(--received)', share: planned ? `${pct(received, planned)}%` : '' },
    { label: t('pool.spent'), value: spent, color: 'var(--gold-bar)', share: planned ? `${pct(spent, planned)}%` : '' },
  ];
  return (
    <Card className="pool card-raised">
      <div className="card-head">
        <Kicker>{t('pool.title')}</Kicker>
        <MoreLink href="#/budget">{t('pool.open_budget')}</MoreLink>
      </div>
      <div className="pool-bars">
        {rows.map((r) => (
          <div key={r.label} className="pool-row">
            <div className="pool-line">
              <span>{r.label}{r.share && <span className="pool-share"> · {r.share}</span>}</span>
              <strong className="num">{money(r.value)}</strong>
            </div>
            <Bar value={(r.value / max) * 100} color={r.color} />
          </div>
        ))}
      </div>
      <dl className="kv">
        <div>
          <dt>{gap > 0 ? t('pool.shortfall') : t('pool.surplus')}</dt>
          <dd className={`num ${gap > 0 ? 'neg' : ''}`}>{money(Math.abs(gap))}</dd>
        </div>
        <div><dt>{t('pool.to_collect')}</dt><dd className="num">{money(outstanding)}</dd></div>
        <div>
          <dt>{t('pool.cash_on_hand')}</dt>
          <dd className={`num ${cash < 0 ? 'neg' : ''}`}>{signedMoney(cash)}</dd>
        </div>
      </dl>
    </Card>
  );
}

/**
 * Downloads an Excel file for operators. The spreadsheet code is large, so it
 * loads on the first tap (and is cached for offline use after that).
 */
export function ExportButton({ kind, label, variant = 'light', small, caps, block, className }: {
  kind: 'full' | 'pledges'; label: string; variant?: ButtonVariant; small?: boolean; caps?: boolean; block?: boolean; className?: string;
}) {
  const { op, lang, t, toast } = useStore();
  const [busy, setBusy] = useState(false);
  if (!op) return null;
  return (
    <Button icon="download" variant={variant} small={small} caps={caps} block={block} className={className}
      disabled={busy} aria-busy={busy} onClick={async () => {
        setBusy(true);
        try {
          const { downloadWorkbook } = await import('../lib/excel');
          await downloadWorkbook(op, lang, kind);
          toast(t('xl.done'));
        } catch (e) {
          console.error(e);
          toast(t('xl.failed'), 'error');
        } finally {
          setBusy(false);
        }
      }}>{busy ? t('xl.preparing') : label}</Button>
  );
}

// ---------------------------------------------------------------- install

/** The steps for this phone, with the iPhone Share icon drawn inline. */
export function InstallSteps({ mode }: { mode: InstallMode }) {
  const { t } = useStore();
  if (mode === 'ios') {
    const [before, after] = t('install.ios').split('{share}');
    return <span>{before}<span className="share-glyph"><Icon name="ios-share" size={15} /></span>{after}</span>;
  }
  if (mode === 'manual') return <span>{t('install.manual')}</span>;
  if (mode === 'inapp') return <span>{t('install.inapp')}</span>;
  return <span>{t('install.body')}</span>;
}

/**
 * A banner above the bottom tabs that invites people to add the app to their
 * home screen. It shows on phones only, never once installed, and "Not now"
 * hides it for two weeks.
 */
export function InstallBanner() {
  const { t } = useStore();
  const { mode, showBanner } = useInstall();
  useEffect(() => {
    document.body.classList.toggle('install-open', showBanner);
    return () => document.body.classList.remove('install-open');
  }, [showBanner]);
  if (!showBanner) return null;
  return (
    <aside className="install-banner" role="dialog" aria-labelledby="install-title">
      <span className="install-icon" aria-hidden="true"><Icon name="phone" size={22} /></span>
      <div className="install-text">
        <strong id="install-title">{t('install.title')}</strong>
        <InstallSteps mode={mode} />
      </div>
      <div className="install-actions">
        {mode === 'prompt' && (
          <Button variant="gold" small onClick={() => void promptInstall()}>{t('install.button')}</Button>
        )}
        <Button variant="ghost" small onClick={snoozeInstall}>{t('install.later')}</Button>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------- paging

export const PAGE_SIZE = 10;

export interface Paged<T> {
  items: T[];
  page: number;
  pages: number;
  total: number;
  setPage: (n: number) => void;
}

/**
 * Splits a list into pages of ten. It goes back to page 1 whenever `resetKey`
 * changes (a new search, filter or sort), and turning a page brings the top
 * of the list back into view.
 */
export function usePaged<T>(all: T[], resetKey: string, top?: RefObject<HTMLElement | null>): Paged<T> {
  const [at, setAt] = useState({ key: resetKey, page: 1 });
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const page = Math.min(at.key === resetKey ? at.page : 1, pages);
  return {
    items: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    page,
    pages,
    total: all.length,
    setPage: (n) => {
      setAt({ key: resetKey, page: Math.max(1, Math.min(n, pages)) });
      const el = top?.current;
      if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  };
}

/** "Amounts in TZS" on the left, Previous, the page and Next on the right. */
export function Pager<T>({ page, pages, total, setPage, note }: Paged<T> & { note?: string }) {
  const { t } = useStore();
  if (pages <= 1 && !note) return null;
  return (
    <nav className="pager" aria-label={t('pager.label')}>
      <span className="pager-note">{note}</span>
      {pages > 1 && (
        <span className="pager-ctl">
          <Button variant="light" small disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('pager.prev')}</Button>
          <span className="pager-info num" aria-live="polite" title={t('pager.range', {
            from: (page - 1) * PAGE_SIZE + 1, to: Math.min(page * PAGE_SIZE, total), n: total,
          })}>{t('pager.page', { page, pages })}</span>
          <Button variant="light" small disabled={page >= pages} onClick={() => setPage(page + 1)}>{t('pager.next')}</Button>
        </span>
      )}
    </nav>
  );
}

// ---------------------------------------------------------------- days counter

/** "In 5 days", "Tomorrow", "Today" or "2 days overdue" for a date. */
export function daysText(t: ReturnType<typeof useStore>['t'], d: number): string {
  return d > 1 ? t('due.in', { n: d }) : d === 1 ? t('due.tomorrow') : d === 0 ? t('due.today')
    : d === -1 ? t('due.overdue_one') : t('due.overdue', { n: -d });
}

/**
 * "5 days left", "Tomorrow", "Today" or "2 days overdue" for a pending item's
 * date (YYYY-MM-DD, Tanzanian calendar). Nothing when there is no date.
 */
export function DaysBadge({ date, onDark }: { date: string | null | undefined; onDark?: boolean }) {
  const { t } = useStore();
  const d = daysUntil(date ?? null);
  if (d === null) return null;
  const text = d > 1 ? t('due.left', { n: d }) : d === 1 ? t('due.tomorrow') : d === 0 ? t('due.today')
    : d === -1 ? t('due.overdue_one') : t('due.overdue', { n: -d });
  const tone = d < 0 ? 'late' : d <= 3 ? 'soon' : 'later';
  return <span className={`days-badge days-${tone} ${onDark ? 'on-dark' : ''}`}>{text}</span>;
}

// ---------------------------------------------------------------- notices

/**
 * Up Next is the soonest pending notice that is today or later; failing that,
 * the first pending one (overdue or undated). Done notices go to their own list.
 */
export function pickFeatured(notices: Notice[]): { featured: Notice | null; rest: Notice[]; done: Notice[] } {
  const open = notices.filter((n) => !n.done);
  const upcoming = open
    .filter((n) => n.starts_at && (daysUntil(eatDay(n.starts_at)) ?? -1) >= 0)
    .sort((a, b) => Date.parse(a.starts_at!) - Date.parse(b.starts_at!));
  const featured = upcoming[0] ?? open[0] ?? null;
  const done = notices.filter((n) => n.done)
    .sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''));
  return { featured, rest: open.filter((n) => n !== featured), done };
}

function noticeMeta(n: Notice, lang: 'sw' | 'en') {
  return [n.starts_at && eventDateTime(n.starts_at, lang, 'short'), n.place].filter(Boolean).join(' · ');
}

/** The featured notice, large, inside the navy Next up card. */
export function FeaturedNotice({ n, onEdit }: { n: Notice; onEdit?: () => void }) {
  const { t, lang, data, op, run } = useStore();
  const [busy, setBusy] = useState(false);
  const meta = noticeMeta(n, lang);
  return (
    <article className="notice-featured">
      <div className="notice-title-row">
        <h3>{n.title}</h3>
        {n.starts_at && <DaysBadge date={eatDay(n.starts_at)} onDark />}
      </div>
      {meta && (
        <p className="notice-meta">
          {n.starts_at && <Icon name="calendar" size={15} />}
          <span>{meta}</span>
        </p>
      )}
      {n.body && <p className="notice-body">{n.body}</p>}
      <div className="notice-actions">
        {op && (
          <Button variant="outline" small icon="check" disabled={busy} onClick={async () => {
            setBusy(true);
            await run((tok) => api.save(tok, 'notice', { id: n.id, done: true }), 'notice.marked_done');
            setBusy(false);
          }}>{t('notice.mark_done')}</Button>
        )}
        <span className="grow" />
        <IconButton icon="whatsapp" label={t('common.share')} plain onClick={() => data && openWhatsApp(noticeMessage(n, data, lang))} />
        {onEdit && <IconButton icon="edit" label={t('notice.edit')} plain onClick={onEdit} />}
      </div>
    </article>
  );
}

/** A notice as one line under the featured one: open ones show the days, done ones a Done chip. */
export function NoticeLine({ n, onEdit }: { n: Notice; onEdit?: () => void }) {
  const { t, lang, op, run } = useStore();
  const [busy, setBusy] = useState(false);
  const meta = noticeMeta(n, lang);
  const body = (
    <>
      <span className={`notice-dot ${n.done ? 'is-done' : ''}`} aria-hidden="true">
        <Icon name={n.done ? 'check' : n.pinned ? 'star' : 'calendar'} size={16} stroke={n.done ? 2.2 : 1.8} />
      </span>
      <span className="notice-line-text">
        <span className="notice-line-title">{n.title}</span>
        {meta && <span className="notice-line-meta">{meta}</span>}
      </span>
    </>
  );
  return (
    <li className="notice-line">
      {onEdit
        ? <button type="button" className="notice-line-main" onClick={onEdit} aria-label={`${t('notice.edit')}: ${n.title}`}>{body}</button>
        : <div className="notice-line-main">{body}</div>}
      {n.done ? (
        op ? (
          <button type="button" className="done-chip" disabled={busy} title={t('notice.mark_open')} onClick={async () => {
            setBusy(true);
            await run((tok) => api.save(tok, 'notice', { id: n.id, done: false }), 'notice.marked_open');
            setBusy(false);
          }}>{t('common.done')}</button>
        ) : <span className="done-chip">{t('common.done')}</span>
      ) : n.starts_at ? <DaysBadge date={eatDay(n.starts_at)} onDark /> : null}
    </li>
  );
}

export function NoticeSheet({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  const { t, run } = useStore();
  const [title, setTitle] = useState(notice?.title ?? '');
  const [when, setWhen] = useState(isoToEatLocal(notice?.starts_at ?? null));
  const [place, setPlace] = useState(notice?.place ?? '');
  const [body, setBody] = useState(notice?.body ?? '');
  const [pinned, setPinned] = useState(notice?.pinned ?? false);
  const [confirmNode, ask] = useConfirm();

  return (
    <FormSheet title={notice ? t('notice.edit') : t('notice.new')} onClose={onClose}
      extra={notice && (
        <Button variant="danger" icon="trash" onClick={async () => {
          if (!(await ask(t('notice.delete_confirm')))) return;
          const r = await run((tok) => api.remove(tok, 'notice', notice.id), 'common.deleted');
          if (r.ok) onClose();
        }}>{t('common.delete')}</Button>
      )}
      onSubmit={async () => {
        const r = await run((tok) => api.save(tok, 'notice', {
          id: notice?.id, title, body, place, pinned, starts_at: eatLocalToISO(when),
        }), 'common.saved');
        return r.ok;
      }}>
      <Field label={t('notice.title')}>{(id) =>
        <input id={id} value={title} required maxLength={120} placeholder={t('notice.title_ph')} autoFocus
          onChange={(e) => setTitle(e.target.value)} />}
      </Field>
      <Field label={`${t('notice.when')} (${t('common.optional')})`} hint={t('notice.expiry_hint')}>{(id) =>
        <input id={id} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />}
      </Field>
      <Field label={`${t('notice.place')} (${t('common.optional')})`}>{(id) =>
        <input id={id} value={place} maxLength={120} onChange={(e) => setPlace(e.target.value)} />}
      </Field>
      <Field label={`${t('notice.body')} (${t('common.optional')})`} hint={`${body.length} / 280`}>{(id) =>
        <textarea id={id} value={body} maxLength={280} rows={3} onChange={(e) => setBody(e.target.value)} />}
      </Field>
      <label className="check">
        <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
        {t('notice.pinned')}
      </label>
      {confirmNode}
    </FormSheet>
  );
}

// ---------------------------------------------------------------- unlock

export function UnlockSheet({ onClose }: { onClose: () => void }) {
  const { t, unlock } = useStore();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <FormSheet title={t('access.title')} onClose={onClose} saveLabel={t('access.go')}
      onSubmit={async () => {
        setError(null);
        const err = await unlock(phone, pin);
        if (err) {
          setError(err);
          setPin('');
          return false;
        }
        return true;
      }}>
      <p className="muted">{t('access.intro')}</p>
      <Field label={t('common.phone')}>{(id) =>
        <input id={id} type="tel" inputMode="tel" autoComplete="tel" required placeholder="07XX XXX XXX" value={phone}
          autoFocus onChange={(e) => setPhone(e.target.value)} />}
      </Field>
      <Field label={t('access.pin')}>{(id) =>
        <input id={id} type="password" inputMode="numeric" autoComplete="current-password" pattern="\d{4}" maxLength={4}
          required value={pin} className="pin-input" onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} />}
      </Field>
      {error && <p className="form-error" role="alert">{error}</p>}
    </FormSheet>
  );
}
