import { useEffect, useState, type RefObject } from 'react';
import { api } from '../lib/api';
import { promptInstall, snoozeInstall, useInstall, type InstallMode } from '../lib/install';
import { daysUntil, eatDay, eatLocalToISO, eventDateTime, isoToEatLocal, money, pct, signedMoney } from '../lib/format';
import { useStore } from '../lib/store';
import type { Notice, PublicState } from '../lib/types';
import { noticeMessage, openWhatsApp } from '../lib/whatsapp';
import { Bar, Button, Card, Field, FormSheet, Icon, IconButton, Kicker, useConfirm } from './ui';

export function budgetTotals(s: PublicState) {
  const planned = s.categories.reduce((a, c) => a + c.planned, 0);
  const spent = s.categories.reduce((a, c) => a + c.spent, 0);
  return { planned, spent };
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
    { label: t('pool.planned'), value: planned, color: 'var(--bar-planned)' },
    { label: t('pool.pledged'), value: pledged, color: 'var(--bar-pledged)' },
    { label: t('pool.received'), value: received, color: 'var(--bar-received)' },
    { label: t('pool.spent'), value: spent, color: 'var(--bar-spent)' },
  ];
  return (
    <Card className="pool">
      <Kicker>{t('pool.title')}</Kicker>
      <div className="pool-bars">
        {rows.map((r) => (
          <div key={r.label} className="pool-row">
            <div className="row-between">
              <span>{r.label}</span>
              <strong>{money(r.value)}</strong>
            </div>
            <Bar value={(r.value / max) * 100} color={r.color} thick />
          </div>
        ))}
      </div>
      <dl className="kv-grid">
        <div><dt>{t('pool.pledges_cover')}</dt><dd>{planned ? `${pct(pledged, planned)}%` : '--'}</dd></div>
        <div><dt>{t('pool.cash_covers')}</dt><dd>{planned ? `${pct(received, planned)}%` : '--'}</dd></div>
        <div><dt>{t('pool.to_collect')}</dt><dd>{money(outstanding)}</dd></div>
        <div>
          <dt>{gap > 0 ? t('pool.shortfall') : t('pool.surplus')}</dt>
          <dd className={gap > 0 ? 'neg' : 'pos'}>{money(Math.abs(gap))}</dd>
        </div>
        <div className="span-all">
          <dt>{t('pool.cash_on_hand')}</dt>
          <dd className={cash < 0 ? 'neg' : ''}>{signedMoney(cash)}</dd>
        </div>
      </dl>
    </Card>
  );
}

/**
 * Downloads an Excel file for operators. The spreadsheet code is large, so it
 * loads on the first tap (and is cached for offline use after that).
 */
export function ExportButton({ kind, label, variant = 'light', small }: {
  kind: 'full' | 'pledges'; label: string; variant?: 'primary' | 'light' | 'gold' | 'ghost'; small?: boolean;
}) {
  const { op, lang, t, toast } = useStore();
  const [busy, setBusy] = useState(false);
  if (!op) return null;
  return (
    <Button icon="download" variant={variant} small={small} disabled={busy} aria-busy={busy} onClick={async () => {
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

// ---------------------------------------------------------------- notices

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

/** Previous and Next under a paged list, with which ones are showing. Hidden when it all fits on one page. */
export function Pager<T>({ page, pages, total, setPage }: Paged<T>) {
  const { t } = useStore();
  if (pages <= 1) return null;
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  return (
    <nav className="pager" aria-label={t('pager.label')}>
      <Button variant="light" small disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ {t('pager.prev')}</Button>
      <span className="pager-info" aria-live="polite">
        {t('pager.range', { from, to, n: total })}
        <span className="pager-page">{t('pager.page', { page, pages })}</span>
      </span>
      <Button variant="light" small disabled={page >= pages} onClick={() => setPage(page + 1)}>{t('pager.next')} ›</Button>
    </nav>
  );
}

// ---------------------------------------------------------------- days counter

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

export function NoticeCard({ n, featured, onEdit }: { n: Notice; featured?: boolean; onEdit?: () => void }) {
  const { t, lang, data, op, run } = useStore();
  const [busy, setBusy] = useState(false);
  const toggleDone = async () => {
    setBusy(true);
    await run((tok) => api.save(tok, 'notice', { id: n.id, done: !n.done }), n.done ? 'notice.marked_open' : 'notice.marked_done');
    setBusy(false);
  };
  return (
    <article className={`${featured ? 'notice notice-featured' : 'notice card'} ${n.done ? 'notice-done' : ''}`}>
      <div className="notice-top">
        {featured ? <Kicker>{t('home.next_up')}</Kicker> : n.pinned && !n.done ? <span className="pinned"><Icon name="star" size={13} /> {t('home.pinned')}</span> : <span />}
        <div className="notice-actions">
          {!n.done && <IconButton icon="whatsapp" label={t('common.share')} onClick={() => data && openWhatsApp(noticeMessage(n, data, lang))} />}
          {onEdit && <IconButton icon="edit" label={t('notice.edit')} onClick={onEdit} />}
        </div>
      </div>
      <h3>{n.title}</h3>
      {(n.starts_at || n.place) && (
        <div className="notice-meta">
          {n.starts_at && <span><Icon name="calendar" size={16} />{eventDateTime(n.starts_at, lang)}</span>}
          {n.place && <span><Icon name="pin" size={16} />{n.place}</span>}
          {n.starts_at && !n.done && <DaysBadge date={eatDay(n.starts_at)} onDark={featured} />}
        </div>
      )}
      {n.body && <p className="notice-body">{n.body}</p>}
      {op && (
        <button type="button" className={`notice-done-btn ${n.done ? 'is-done' : ''}`} aria-pressed={Boolean(n.done)}
          disabled={busy} onClick={toggleDone}>
          <span className="tick">{n.done && <Icon name="check" size={13} />}</span>
          {n.done ? t('notice.mark_open') : t('notice.mark_done')}
        </button>
      )}
    </article>
  );
}

/** Notices marked done, folded away under the pending ones. */
export function DoneNotices({ list, onEdit }: { list: Notice[]; onEdit?: (n: Notice) => void }) {
  const { t } = useStore();
  if (list.length === 0) return null;
  return (
    <details className="done-fold">
      <summary><Icon name="chevron" size={16} />{t('notice.done_list', { n: list.length })}</summary>
      <div className="stack">
        {list.map((n) => <NoticeCard key={n.id} n={n} onEdit={onEdit ? () => onEdit(n) : undefined} />)}
      </div>
    </details>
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
