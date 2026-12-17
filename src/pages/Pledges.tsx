import { useMemo, useRef, useState } from 'react';
import { QuickForm, type QuickAction } from '../components/QuickActions';
import { budgetTotals, ExportButton, pace, Pager, usePaged } from '../components/shared';
import {
  AmountInput, Avatar, Bar, Button, Card, Chips, Empty, Field, FormSheet, Icon, IconButton, Kicker, Legend, PageHead, Pill,
  SearchBox, Segmented, Sheet, Stat, useConfirm,
} from '../components/ui';
import { api } from '../lib/api';
import {
  buildPledgeRows, dayDate, dayMonth, displayPhone, eatDay, grouped, groupDigits, maskPhone, money, parseAmount, pct, shortDate, shortMoney,
  STATUS_PILL, todayISO, type PledgeRow, type PledgeStatus,
} from '../lib/format';
import type { Lang } from '../lib/i18n';
import { useStore } from '../lib/store';
import { METHODS, SIDES, type Contributor, type Method, type OperatorState, type Payment, type PublicState, type Side } from '../lib/types';
import { balanceMessage, openWhatsApp } from '../lib/whatsapp';

export function Pledges() {
  const { op } = useStore();
  return op ? <OperatorPledges op={op} /> : <ViewerPledges />;
}

const narrow = () => window.matchMedia('(max-width: 899px)').matches;

/** One decimal for small shares ("4.7%"), whole numbers otherwise. */
function share(part: number, whole: number): string {
  if (whole <= 0) return '0%';
  const v = (part / whole) * 100;
  return `${v > 0 && v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)}%`;
}

// ---------------------------------------------------------------- totals (everyone)

function PledgeTotals({ s }: { s: PublicState }) {
  const { t, lang } = useStore();
  const x = s.totals;
  const { planned } = budgetTotals(s);
  const p = pace(s);
  const due = p ? t('pledges.due_by', { date: dayDate(p.date, lang) }) : '';
  return (
    <Card className="card-raised totals" aria-label={t('pledges.totals')}>
      <div className="on-wide-block">
        <div className="stats">
          <Stat label={t('pool.pledged')} value={money(x.pledged)} note={planned ? t('pledges.of_budget', { n: share(x.pledged, planned) }) : undefined} />
          <Stat label={t('pool.received')} value={money(x.received)} note={t('pledges.of_pledged', { n: share(x.received, x.pledged) })} />
          <Stat label={t('pool.to_collect')} value={money(x.outstanding)} tone={x.outstanding > 0 ? 'danger' : undefined} note={due} />
          <Stat label={t('pledges.pace')} value={p && x.outstanding > 0 ? shortMoney(p.perWeek) : '--'}
            unit={p && x.outstanding > 0 ? t('pledges.per_week') : undefined}
            note={p ? t('pledges.next_days', { n: p.days }) : t('home.pace_none')} />
        </div>
      </div>
      <div className="on-narrow-block narrow-total">
        <Stat label={t('pool.to_collect')} value={money(x.outstanding)} tone={x.outstanding > 0 ? 'danger' : undefined}
          note={p && x.outstanding > 0 ? t('pledges.by_pace', { date: dayMonth(p.date, lang), amount: shortMoney(p.perWeek) }) : undefined} />
      </div>
      <div className="stack-sm">
        <Bar value={pct(x.received, x.pledged)} color="var(--received)" size={12} min={10} />
        <span className="on-wide-block">
          <Legend items={[
            { color: 'var(--received)', label: t('pool.received') },
            { color: 'var(--track)', label: t('pool.to_collect'), border: true },
          ]} />
        </span>
      </div>
      <dl className="kv kv-2 on-narrow-grid">
        <div><dt>{t('pool.pledged')}</dt><dd className="num">{money(x.pledged)}</dd></div>
        <div><dt>{t('pool.received')} · {share(x.received, x.pledged)}</dt><dd className="num">{money(x.received)}</dd></div>
      </dl>
    </Card>
  );
}

// ---------------------------------------------------------------- viewers: totals only

function ViewerPledges() {
  const { data, t } = useStore();
  if (!data) return null;
  const x = data.totals;
  return (
    <div className="page">
      <PageHead eyebrow={t('eyebrow.pledges')} title={t('heading.pledges')} />
      <PledgeTotals s={data} />
      <Card>
        <Kicker>{t('pledges.viewer_counts')}</Kicker>
        <div className="stats stats-small">
          <Stat label={t('pledges.contributors')} value={x.contributors} />
          <Stat label={t('pstatus.paid')} value={x.paid_full} />
          <Stat label={t('pstatus.partly')} value={x.partly} />
          <Stat label={t('pstatus.not_paid')} value={x.not_paid} />
          {x.no_pledge > 0 && <Stat label={t('pstatus.no_pledge')} value={x.no_pledge} />}
        </div>
        <p className="muted small">{t('access.viewer_note')}</p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- operators

type StatusFilter = 'all' | 'not_paid' | 'partly' | 'paid' | 'overpaid' | 'no_pledge';
type SortKey = 'balance' | 'pledged' | 'received' | 'name' | 'recent' | 'last_paid' | 'reminded';

/**
 * Open the WhatsApp message for a contributor. A reminder about a balance also
 * stamps them as reminded today, so the committee sees who was chased when.
 */
function useRemind(op: OperatorState) {
  const { lang, run } = useStore();
  return (r: PledgeRow) => {
    openWhatsApp(balanceMessage(r, op, lang), r.phone);
    if (r.balance > 0) void run((tok) => api.markReminded(tok, r.id));
  };
}

/** "Never reminded" or "Reminded 11 Dec". */
function remindedText(r: PledgeRow, t: ReturnType<typeof useStore>['t'], lang: Lang): string {
  return r.last_reminded_at ? t('pledges.reminded_on', { date: dayMonth(eatDay(r.last_reminded_at), lang) }) : t('pledges.never_reminded');
}

function lastPaid(r: PledgeRow): string {
  return r.payments.reduce((a, p) => (p.paid_on > a ? p.paid_on : a), '');
}

function OperatorPledges({ op }: { op: OperatorState }) {
  const { t } = useStore();
  const rows = useMemo(() => buildPledgeRows(op.contributors, op.payments), [op.contributors, op.payments]);
  const [view, setView] = useState<'contributors' | 'payments'>('contributors');
  const [detail, setDetail] = useState<string | null>(null);
  const [editContributor, setEditContributor] = useState<Contributor | 'new' | null>(null);
  const [editPayment, setEditPayment] = useState<{ payment?: Payment; contributorId?: string } | null>(null);
  const [quick, setQuick] = useState<QuickAction | null>(null);
  const [queue, setQueue] = useState(false);
  const chaseRef = useRef<HTMLElement>(null);
  const allRef = useRef<HTMLElement>(null);
  const detailRow = rows.find((r) => r.id === detail) ?? null;
  const owing = rows.filter((r) => r.balance > 0).sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));

  return (
    <div className="page">
      <PageHead eyebrow={t('eyebrow.pledges')} title={t('heading.pledges')}>
        <Button variant="gold" caps icon="wallet" onClick={() => setQuick('payment')}>{t('pledges.add_payment')}</Button>
        <Button variant="outline" caps icon="pledges" onClick={() => setEditContributor('new')}>{t('quick.new_pledge')}</Button>
        {owing.length > 0 && <Button variant="outline" caps icon="whatsapp" onClick={() => setQueue(true)}>{t('pledges.remind_all')}</Button>}
      </PageHead>

      <PledgeTotals s={op} />

      <div className="jump on-narrow-flex" role="group" aria-label={t('heading.pledges')}>
        <button type="button" className="on" onClick={() => chaseRef.current?.scrollIntoView({ behavior: 'smooth' })}>{t('pledges.to_chase')}</button>
        <button type="button" onClick={() => allRef.current?.scrollIntoView({ behavior: 'smooth' })}>{t('pledges.all_contributors')}</button>
      </div>

      {owing.length > 0 && (
        <Chase rows={owing} op={op} sectionRef={chaseRef}
          onOpen={(id) => setDetail(id)} onPay={(id) => setEditPayment({ contributorId: id })}
          onSeeAll={() => { setView('contributors'); allRef.current?.scrollIntoView({ behavior: 'smooth' }); }} />
      )}

      <Card className="all-card" aria-labelledby="h-all" ref={allRef}>
        <div className="card-head">
          <Segmented label={t('heading.pledges')} value={view} onChange={setView} options={[
            { value: 'contributors', label: t('pledges.all_contributors') },
            { value: 'payments', label: t('pledges.payments') },
          ]} />
          <ExportButton kind="pledges" label={t('xl.pledges')} small />
        </div>
        <h2 id="h-all" className="sr">{view === 'contributors' ? t('pledges.all_contributors') : t('pledges.payments')}</h2>
        {view === 'contributors'
          ? <ContributorList rows={rows} onOpen={(id) => setDetail(id)} onPay={(id) => setEditPayment({ contributorId: id })} op={op} />
          : <PaymentList op={op} rows={rows} onOpen={(p) => setEditPayment({ payment: p })} />}
      </Card>

      {detailRow && (
        <ContributorDetail row={detailRow} op={op} onClose={() => setDetail(null)}
          onEdit={() => setEditContributor(detailRow)}
          onPay={() => setEditPayment({ contributorId: detailRow.id })}
          onEditPayment={(p) => setEditPayment({ payment: p })} />
      )}
      {editContributor && (
        <ContributorForm contributor={editContributor === 'new' ? null : editContributor} groups={groupsOf(op.contributors)}
          onClose={() => setEditContributor(null)}
          onCreated={(id) => setDetail(id)} />
      )}
      {editPayment && (
        <PaymentForm op={op} payment={editPayment.payment ?? null} contributorId={editPayment.contributorId}
          onClose={() => setEditPayment(null)} />
      )}
      {quick && <QuickForm op={op} action={quick} onClose={() => setQuick(null)} />}
      {queue && <RemindQueue rows={owing} op={op} onClose={() => setQueue(false)} />}
    </div>
  );
}

/** The largest balances, each with a WhatsApp reminder, beside a preview of the message. */
function Chase({ rows, op, sectionRef, onOpen, onPay, onSeeAll }: {
  rows: PledgeRow[]; op: OperatorState; sectionRef: React.RefObject<HTMLElement | null>;
  onOpen: (id: string) => void; onPay: (id: string) => void; onSeeAll: () => void;
}) {
  const { t, lang, isAdmin } = useStore();
  const remind = useRemind(op);
  const top = rows.slice(0, 5);
  const [picked, setPicked] = useState<string | null>(null);
  const preview = top.find((r) => r.id === picked) ?? top[0]!;
  const sub = (r: PledgeRow) => [r.phone && maskPhone(r.phone), remindedText(r, t, lang)].filter(Boolean).join(' · ');
  return (
    <div className="chase-row">
      <section className="card chase" aria-labelledby="h-chase" ref={sectionRef}>
        <div className="card-head baseline">
          <h2 id="h-chase" className="sec-title">{t('pledges.chase')}</h2>
          <span className="head-note">{t('pledges.largest_first')}</span>
        </div>
        <ul className="chase-list">
          {top.map((r) => (
            <li key={r.id} className={`chase-item ${r.id === preview.id ? 'picked' : ''}`}>
              <Avatar name={r.name} />
              <button type="button" className="chase-who" onClick={() => (narrow() ? onOpen(r.id) : setPicked(r.id))}
                aria-label={narrow() ? r.name : t('pledges.preview_for', { name: r.name })}>
                <span className="chase-name">{r.name}</span>
                <span className="chase-line2 num on-narrow-inline">
                  <strong>{money(r.balance)}</strong> <span className={`tone-${STATUS_PILL[r.status]}`}>· {t(`pstatus.${r.status}`)}</span>
                </span>
                {sub(r) && <span className="chase-sub">{sub(r)}</span>}
              </button>
              <span className="chase-amt on-wide-flex">
                <span className="num strong">{money(r.balance)}</span>
                <span className="num small muted">{t('pledges.of_x_pledged', { n: grouped(r.pledged) })}</span>
              </span>
              <span className="on-wide-inline chase-pill"><Pill tone={STATUS_PILL[r.status]}>{t(`pstatus.${r.status}`)}</Pill></span>
              <span className="chase-btns">
                <Button small icon="whatsapp" className="on-wide-inline-flex"
                  onClick={() => { setPicked(r.id); remind(r); }}>{t('pledges.remind')}</Button>
                <IconButton icon="whatsapp" solid label={t('pledges.remind_on_wa', { name: r.name })} className="on-narrow-inline-flex big"
                  onClick={() => remind(r)} />
                <IconButton icon="wallet" label={t('pledges.pay_from', { name: r.name })} className="big-narrow" onClick={() => onPay(r.id)} />
              </span>
            </li>
          ))}
        </ul>
        <button type="button" className="more-link as-button on-wide-inline-flex" onClick={onSeeAll}>
          {t('pledges.see_every_unpaid')}<Icon name="chevron" size={14} stroke={2} />
        </button>
        <p className="foot-note on-narrow-block">{t('pledges.wa_note_short')}</p>
      </section>

      <aside className="card-navy preview on-wide-flex" aria-labelledby="h-preview">
        <Kicker id="h-preview">{t('pledges.preview')}</Kicker>
        <div className="preview-to">
          <Avatar name={preview.name} />
          <span className="preview-who">
            <span className="preview-name">{t('pledges.to', { name: preview.name })}</span>
            <span className="preview-sub">{preview.phone ? t('pledges.on_wa', { phone: maskPhone(preview.phone) }) : t('pledges.no_phone')}</span>
          </span>
        </div>
        <div className="bubble">{balanceMessage(preview, op, lang)}</div>
        <Button variant="gold" caps icon="whatsapp" onClick={() => remind(preview)}>
          {t('pledges.open_wa')}
        </Button>
        <p className="preview-note">{t('pledges.wa_note')}</p>
        {isAdmin && <a className="preview-link" href="#/settings">{t('pledges.edit_template')}</a>}
      </aside>
    </div>
  );
}

/** Every unpaid pledge in one list, reminded one at a time. */
function RemindQueue({ rows, op, onClose }: { rows: PledgeRow[]; op: OperatorState; onClose: () => void }) {
  const { t, lang } = useStore();
  const remind = useRemind(op);
  const [sent, setSent] = useState<Set<string>>(new Set());
  return (
    <Sheet title={t('pledges.remind_all')} onClose={onClose}>
      <p className="muted">{t('pledges.remind_all_intro', { n: rows.length })}</p>
      <ul className="queue">
        {rows.map((r) => (
          <li key={r.id}>
            <Avatar name={r.name} size={36} />
            <span className="queue-text">
              <span className="strong">{r.name}</span>
              <span className="small muted num">{[money(r.balance), r.phone ? maskPhone(r.phone) : t('pledges.no_phone'), remindedText(r, t, lang)].join(' · ')}</span>
            </span>
            {sent.has(r.id) && <Pill tone="green" small>{t('pledges.opened')}</Pill>}
            <IconButton icon="whatsapp" solid={!sent.has(r.id)} label={t('pledges.remind_on_wa', { name: r.name })} onClick={() => {
              remind(r);
              setSent((s) => new Set(s).add(r.id));
            }} />
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

const DEFAULT_GROUPS = ['Family', 'Friends', 'Church', 'Mosque', 'Work', 'Neighbours'];

export function groupsOf(contributors: Contributor[]): string[] {
  const set = new Set(DEFAULT_GROUPS);
  contributors.forEach((c) => c.group_name && set.add(c.group_name));
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** The people who collect pledges: the usual four first, then anyone else already used. */
const DEFAULT_FOLLOW_UP = ['Emma', 'Suzy', 'Samantha', 'Mama'];

export function followUpsOf(contributors: Contributor[]): string[] {
  const seen = new Set(DEFAULT_FOLLOW_UP.map((n) => n.toLowerCase()));
  const extra: string[] = [];
  for (const c of contributors) {
    for (const n of c.follow_up ?? []) {
      if (!seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); extra.push(n); }
    }
  }
  return [...DEFAULT_FOLLOW_UP, ...extra.sort((a, b) => a.localeCompare(b))];
}

const NOBODY = '__nobody__';

function matchFollowUp(r: Contributor, who: string): boolean {
  const list = r.follow_up ?? [];
  if (!who) return true;
  if (who === NOBODY) return list.length === 0;
  return list.some((n) => n.toLowerCase() === who.toLowerCase());
}

const followUpText = (r: Contributor) => (r.follow_up ?? []).join(' / ');

function ContributorList({ rows, onOpen, onPay, op }:
  { rows: PledgeRow[]; onOpen: (id: string) => void; onPay: (id: string) => void; op: OperatorState }) {
  const { t, lang } = useStore();
  const remind = useRemind(op);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortKey>('balance');
  const [who, setWho] = useState('');
  const people = useMemo(() => followUpsOf(rows), [rows]);

  const count = (s: StatusFilter) => rows.filter((r) => matchStatus(r.status, s)).length;
  const countFor = (w: string) => rows.filter((r) => matchFollowUp(r, w)).length;
  const needle = q.trim().toLowerCase();
  const digits = needle.replace(/\D/g, '');
  const list = rows
    .filter((r) => matchStatus(r.status, status))
    .filter((r) => matchFollowUp(r, who))
    .filter((r) => !needle || r.name.toLowerCase().includes(needle) || (digits.length >= 3 && r.phone.includes(digits.replace(/^0/, ''))))
    .sort((a, b) => {
      if (sort === 'balance') return b.balance - a.balance || a.name.localeCompare(b.name);
      if (sort === 'pledged') return b.pledged - a.pledged || a.name.localeCompare(b.name);
      if (sort === 'received') return b.received - a.received || a.name.localeCompare(b.name);
      if (sort === 'recent') return b.created_at.localeCompare(a.created_at);
      if (sort === 'last_paid') return lastPaid(b).localeCompare(lastPaid(a)) || a.name.localeCompare(b.name);
      // Who has waited longest for a reminder: unpaid balances first, never reminded before oldest.
      if (sort === 'reminded') return Number(b.balance > 0) - Number(a.balance > 0)
        || (a.last_reminded_at ?? '').localeCompare(b.last_reminded_at ?? '') || b.balance - a.balance;
      return a.name.localeCompare(b.name);
    });
  const top = useRef<HTMLDivElement>(null);
  const paged = usePaged(list, `${q}|${status}|${sort}|${who}`, top);
  const sum = (k: 'pledged' | 'received' | 'balance') => list.reduce((a, r) => a + r[k], 0);

  return (
    <>
      <div className="filters" ref={top}>
        <SearchBox value={q} onChange={setQ} placeholder={t('pledges.search_ph')} label={t('common.search')} />
        <Chips<StatusFilter> label={t('xl.status')} value={status} onChange={setStatus} options={([
          { value: 'all', label: t('common.all') },
          { value: 'not_paid', label: t('pstatus.not_paid'), count: count('not_paid') },
          { value: 'partly', label: t('pstatus.partly'), count: count('partly') },
          { value: 'paid', label: t('pstatus.paid'), count: count('paid') },
          { value: 'overpaid', label: t('pstatus.overpaid'), count: count('overpaid') },
          { value: 'no_pledge', label: t('pstatus.no_pledge'), count: count('no_pledge') },
        ] as { value: StatusFilter; label: string; count?: number }[])
          .filter((o) => ALWAYS_SHOWN.includes(o.value) || o.value === status || (o.count ?? 0) > 0)} />
        <label className="sort">
          <span>{t('pledges.follow_up')}</span>
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">{t('pledges.follow_up_anyone')}</option>
            {people.map((n) => {
              const c = countFor(n);
              return (c > 0 || n === who) && <option key={n} value={n}>{n} ({c})</option>;
            })}
            <option value={NOBODY}>{t('pledges.follow_up_none')} ({countFor(NOBODY)})</option>
          </select>
        </label>
        <label className="sort">
          <span>{t('pledges.sort')}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="balance">{t('pledges.sort_balance')}</option>
            <option value="pledged">{t('pledges.sort_pledged')}</option>
            <option value="received">{t('pledges.sort_received')}</option>
            <option value="name">{t('pledges.sort_name')}</option>
            <option value="last_paid">{t('pledges.sort_last_paid')}</option>
            <option value="reminded">{t('pledges.sort_reminded')}</option>
            <option value="recent">{t('pledges.sort_recent')}</option>
          </select>
        </label>
      </div>

      {rows.length === 0 && <Empty>{t('pledges.empty')}</Empty>}
      {rows.length > 0 && list.length === 0 && <Empty>{t('pledges.no_match')}</Empty>}

      {list.length > 0 && (
        <>
          <div className="tscroll on-wide-block">
            <table className="t t-pledges">
              <thead>
                <tr>
                  <th scope="col">{t('pledges.contributor')}</th>
                  <th scope="col" className="r">{t('pledges.pledged')}</th>
                  <th scope="col" className="r">{t('pledges.paid')}</th>
                  <th scope="col" className="r">{t('pledges.balance')}</th>
                  <th scope="col">{t('xl.status')}</th>
                  <th scope="col">{t('pledges.last_reminder')}</th>
                  <th scope="col" className="r"><span className="sr">{t('common.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {paged.items.map((r) => {
                  return (
                    <tr key={r.id}>
                      <th scope="row">
                        <button type="button" className="cell-btn" onClick={() => onOpen(r.id)}>
                          <span className="cell-title">{r.name}</span>
                          <span className="cell-sub">{[r.phone && maskPhone(r.phone), r.group_name, followUpText(r) && t('pledges.follow_up_by', { names: followUpText(r) })].filter(Boolean).join(' · ')}</span>
                        </button>
                      </th>
                      <td className="r num">{grouped(r.pledged)}</td>
                      <td className="r num">{grouped(r.received)}</td>
                      <td className="r num strong">{grouped(r.status === 'overpaid' ? r.received - r.pledged : r.balance)}</td>
                      <td><Pill tone={STATUS_PILL[r.status]}>{t(`pstatus.${r.status}`)}</Pill></td>
                      <td className="muted nowrap">
                        {r.balance <= 0 ? t('pledges.not_needed')
                          : r.last_reminded_at ? shortDate(eatDay(r.last_reminded_at), lang) : t('pledges.never_short')}
                      </td>
                      <td className="r">
                        <span className="row-btns">
                          {r.balance > 0 ? (
                            <>
                              <IconButton icon="whatsapp" label={t('pledges.remind_on_wa', { name: r.name })}
                                onClick={() => remind(r)} />
                              <IconButton icon="wallet" label={t('pledges.pay_from', { name: r.name })} onClick={() => onPay(r.id)} />
                            </>
                          ) : r.received > 0 ? (
                            <IconButton icon="whatsapp" label={t('pledges.thank', { name: r.name })}
                              onClick={() => remind(r)} />
                          ) : null}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">{status === 'all' && !needle && !who ? t('pledges.all_pledges') : t('pledges.shown_total', { n: list.length })}</th>
                  <td className="r num strong">{grouped(sum('pledged'))}</td>
                  <td className="r num strong">{grouped(sum('received'))}</td>
                  <td className={`r num strong ${sum('balance') > 0 ? 'neg' : ''}`}>{grouped(sum('balance'))}</td>
                  <td /><td /><td />
                </tr>
              </tfoot>
            </table>
          </div>

          <ul className="rows on-narrow-block">
            {paged.items.map((r) => (
              <li key={r.id}>
                <button type="button" className="row" onClick={() => onOpen(r.id)}>
                  <span className="row-text">
                    <span className="row-title">{r.name}</span>
                    <span className="row-sub num">{[t('pledges.paid_of', { paid: grouped(r.received), pledged: grouped(r.pledged) }), followUpText(r)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <Pill tone={STATUS_PILL[r.status]}>{t(`pstatus.${r.status}`)}</Pill>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Pager {...paged} note={list.length > 0 ? t('common.amounts_tzs') : undefined} />
    </>
  );
}

/** Filters that always show, even at zero. The rarer ones appear once they have someone. */
const ALWAYS_SHOWN: StatusFilter[] = ['all', 'not_paid', 'partly', 'paid'];

function matchStatus(s: PledgeStatus, f: StatusFilter): boolean {
  if (f === 'all') return true;
  if (f === 'not_paid') return s === 'not_paid' || s === 'empty';
  return s === f;
}

function PaymentList({ op, rows, onOpen }: { op: OperatorState; rows: PledgeRow[]; onOpen: (p: Payment) => void }) {
  const { t, lang } = useStore();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [method, setMethod] = useState<Method | ''>('');
  const [by, setBy] = useState('');
  const [q, setQ] = useState('');
  const names = useMemo(() => new Map(rows.map((r) => [r.id, r.name])), [rows]);
  const opNames = useMemo(() => new Map(op.operators.map((o) => [o.id, o.name])), [op.operators]);

  const list = op.payments.filter((p) =>
    (!from || p.paid_on >= from) && (!to || p.paid_on <= to) && (!method || p.method === method) &&
    (!by || p.recorded_by === by) &&
    (!q.trim() || (names.get(p.contributor_id) ?? '').toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.created_at.localeCompare(a.created_at));
  const total = list.reduce((a, p) => a + p.amount, 0);
  const filtered = Boolean(from || to || method || by || q);
  const top = useRef<HTMLDivElement>(null);
  const paged = usePaged(list, `${from}|${to}|${method}|${by}|${q}`, top);

  return (
    <>
      <div className="filter-grid" ref={top}>
        <div className="span-all">
          <SearchBox value={q} onChange={setQ} placeholder={t('pledges.search_name_ph')} label={t('common.search')} />
        </div>
        <Field label={t('common.from')}>{(id) => <input id={id} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label={t('common.to')}>{(id) => <input id={id} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
        <Field label={t('common.method')}>{(id) =>
          <select id={id} value={method} onChange={(e) => setMethod(e.target.value as Method | '')}>
            <option value="">{t('common.all')}</option>
            {METHODS.map((m) => <option key={m} value={m}>{t(`method.${m}`)}</option>)}
          </select>}
        </Field>
        <Field label={t('common.recorded_by')}>{(id) =>
          <select id={id} value={by} onChange={(e) => setBy(e.target.value)}>
            <option value="">{t('common.anyone')}</option>
            {op.operators.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>}
        </Field>
      </div>
      <div className="total-line">
        <strong className="num">{t('pledges.payments_total', { n: list.length, amount: money(total) })}</strong>
        {filtered && <Button variant="light" small onClick={() => { setFrom(''); setTo(''); setMethod(''); setBy(''); setQ(''); }}>{t('common.clear')}</Button>}
      </div>
      {op.payments.length === 0 && <Empty>{t('pledges.no_payments')}</Empty>}
      {op.payments.length > 0 && list.length === 0 && <Empty>{t('pledges.no_match')}</Empty>}
      {list.length > 0 && (
        <>
          <div className="tscroll on-wide-block">
            <table className="t">
              <thead>
                <tr>
                  <th scope="col">{t('common.date')}</th>
                  <th scope="col">{t('pledges.contributor')}</th>
                  <th scope="col">{t('common.method')}</th>
                  <th scope="col">{t('pledges.reference')}</th>
                  <th scope="col">{t('common.recorded_by')}</th>
                  <th scope="col" className="r">{t('common.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {paged.items.map((p) => (
                  <tr key={p.id}>
                    <td className="nowrap">{shortDate(p.paid_on, lang)}</td>
                    <th scope="row">
                      <button type="button" className="cell-btn" onClick={() => onOpen(p)}>
                        <span className="cell-title">{names.get(p.contributor_id) ?? '?'}</span>
                        {p.note && <span className="cell-sub">{p.note}</span>}
                      </button>
                    </th>
                    <td>{t(`method.${p.method}`)}</td>
                    <td className="muted">{p.reference}</td>
                    <td className="muted">{p.recorded_by ? opNames.get(p.recorded_by) ?? '?' : ''}</td>
                    <td className="r num strong">{grouped(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><th scope="row" colSpan={5}>{t('xl.total')}</th><td className="r num strong">{grouped(total)}</td></tr>
              </tfoot>
            </table>
          </div>
          <ul className="rows on-narrow-block">
            {paged.items.map((p) => (
              <li key={p.id}>
                <button type="button" className="row" onClick={() => onOpen(p)}>
                  <span className="row-text">
                    <span className="row-title">{names.get(p.contributor_id) ?? '?'}</span>
                    <span className="row-sub">
                      {[shortDate(p.paid_on, lang), t(`method.${p.method}`), p.reference,
                        p.recorded_by && t('common.by', { name: opNames.get(p.recorded_by) ?? '?' })].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="row-amt num">{grouped(p.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Pager {...paged} note={list.length > 0 ? t('common.amounts_tzs') : undefined} />
    </>
  );
}

// ---------------------------------------------------------------- sheets

function ContributorDetail({ row, op, onClose, onEdit, onPay, onEditPayment }: {
  row: PledgeRow; op: OperatorState; onClose: () => void; onEdit: () => void; onPay: () => void; onEditPayment: (p: Payment) => void;
}) {
  const { t, lang, run } = useStore();
  const remind = useRemind(op);
  const [confirmNode, ask] = useConfirm();
  const opNames = new Map(op.operators.map((o) => [o.id, o.name]));
  return (
    <Sheet title={row.name} onClose={onClose} footer={
      <>
        <Button variant="danger" icon="trash" onClick={async () => {
          if (!(await ask(t('pledges.delete_confirm', { name: row.name })))) return;
          const r = await run((tok) => api.remove(tok, 'contributor', row.id), 'common.deleted');
          if (r.ok) onClose();
        }}>{t('common.delete')}</Button>
        <span className="grow" />
        <Button variant="ghost" icon="edit" onClick={onEdit}>{t('common.edit')}</Button>
      </>
    }>
      <div className="stack">
        <div className="row-between">
          <Pill tone={STATUS_PILL[row.status]}>{t(`pstatus.${row.status}`)}</Pill>
          <span className="muted small">
            {[row.group_name, t(`side.${row.side}`), row.phone && displayPhone(row.phone)].filter(Boolean).join(' · ')}
          </span>
        </div>
        <div className="amounts amounts-lg">
          <div><span className="lbl">{t('pledges.pledged')}</span><span>{money(row.pledged)}</span></div>
          <div><span className="lbl">{t('pledges.received')}</span><span>{money(row.received)}</span></div>
          <div>
            <span className="lbl">{row.status === 'overpaid' ? t('pledges.extra') : t('pledges.balance')}</span>
            <span className="strong">{money(row.status === 'overpaid' ? row.received - row.pledged : row.balance)}</span>
          </div>
        </div>
        {row.pledged > 0 && <Bar value={pct(row.received, row.pledged)} color="var(--received)" size={10} />}
        {followUpText(row) && <p className="small"><strong>{t('pledges.follow_up_by', { names: followUpText(row) })}</strong></p>}
        {row.note && <p className="muted">{row.note}</p>}
        <div className="actions">
          <Button icon="plus" variant="gold" onClick={onPay}>{t('pledges.add_payment')}</Button>
          <Button icon="whatsapp" variant="light" onClick={() => remind(row)}>
            {t('pledges.share_balance')}
          </Button>
        </div>
        {row.balance > 0 && <p className="muted small">{remindedText(row, t, lang)}</p>}
        <Kicker>{t('pledges.payment_history')}</Kicker>
        {row.payments.length === 0 && <p className="muted">{t('pledges.no_payments')}</p>}
        <ul className="mini-list">
          {row.payments.map((p) => (
            <li key={p.id}>
              <div>
                <strong>{money(p.amount)}</strong>
                <span className="muted small">
                  {[shortDate(p.paid_on, lang), t(`method.${p.method}`), p.reference,
                    p.recorded_by && t('common.by', { name: opNames.get(p.recorded_by) ?? '?' })].filter(Boolean).join(' · ')}
                </span>
                {p.note && <span className="muted small">{p.note}</span>}
              </div>
              <IconButton icon="edit" label={t('pledges.edit_payment')} onClick={() => onEditPayment(p)} />
            </li>
          ))}
        </ul>
      </div>
      {confirmNode}
    </Sheet>
  );
}

export function ContributorForm({ contributor, groups, onClose, onCreated }: {
  contributor: Contributor | null; groups: string[]; onClose: () => void; onCreated: (id: string) => void;
}) {
  const { t, run, data, op } = useStore();
  const [name, setName] = useState(contributor?.name ?? '');
  const [followUp, setFollowUp] = useState<string[]>(contributor?.follow_up ?? []);
  const [phone, setPhone] = useState(contributor?.phone ? '+' + contributor.phone : '');
  const [side, setSide] = useState<Side>(contributor?.side ?? 'groom');
  // Contributions come from the groom's side. The bride's side shows only when an
  // admin allows it in Settings, or for someone already saved on that side.
  const sides = SIDES.filter((s) => s !== 'bride' || data?.settings.bride_side || contributor?.side === 'bride');
  const [group, setGroup] = useState(contributor?.group_name ?? '');
  const [pledged, setPledged] = useState(contributor ? groupDigits(String(contributor.pledged)) : '');
  const [note, setNote] = useState(contributor?.note ?? '');
  return (
    <FormSheet title={contributor ? t('pledges.edit_contributor') : t('pledges.add_contributor')} onClose={onClose}
      onSubmit={async () => {
        const r = await run((tok) => api.save<{ id: string }>(tok, 'contributor', {
          id: contributor?.id, name, phone, side, group_name: group, pledged: parseAmount(pledged), note, follow_up: followUp,
        }), 'common.saved');
        if (r.ok && !contributor) onCreated(r.value.id);
        return r.ok;
      }}>
      <Field label={t('common.name')}>{(id) =>
        <input id={id} value={name} required maxLength={120} placeholder={t('pledges.name_ph')} autoFocus
          onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label={t('pledges.pledge_amount')} hint={t('pledges.pledge_hint')}>{(id) =>
        <AmountInput id={id} value={pledged} onChange={setPledged} />}
      </Field>
      <div className="form-row">
        <Field label={t('common.side')}>{(id) =>
          <select id={id} value={side} onChange={(e) => setSide(e.target.value as Side)}>
            {sides.map((s) => <option key={s} value={s}>{t(`side.${s}`)}</option>)}
          </select>}
        </Field>
        <Field label={t('pledges.group')}>{(id) =>
          <>
            <input id={id} value={group} maxLength={60} list={`${id}-list`} placeholder={t('pledges.group_ph')}
              onChange={(e) => setGroup(e.target.value)} />
            <datalist id={`${id}-list`}>{groups.map((g) => <option key={g} value={g} />)}</datalist>
          </>}
        </Field>
      </div>
      <FollowUpPicker value={followUp} onChange={setFollowUp} names={followUpsOf(op?.contributors ?? [])} />
      <Field label={`${t('common.phone')} (${t('common.optional')})`} hint={t('pledges.phone_hint')}>{(id) =>
        <input id={id} type="tel" inputMode="tel" value={phone} placeholder="07XX XXX XXX" onChange={(e) => setPhone(e.target.value)} />}
      </Field>
      <Field label={`${t('common.note')} (${t('common.optional')})`}>{(id) =>
        <textarea id={id} value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)} />}
      </Field>
    </FormSheet>
  );
}

/** Pick one or more people to collect the pledge, or type another name. */
function FollowUpPicker({ value, onChange, names }: { value: string[]; onChange: (v: string[]) => void; names: string[] }) {
  const { t } = useStore();
  const [other, setOther] = useState('');
  const has = (n: string) => value.some((v) => v.toLowerCase() === n.toLowerCase());
  const all = [...names, ...value.filter((v) => !names.some((n) => n.toLowerCase() === v.toLowerCase()))];
  const toggle = (n: string) => onChange(has(n) ? value.filter((v) => v.toLowerCase() !== n.toLowerCase()) : [...value, n]);
  const add = () => {
    const n = other.trim().replace(/\s+/g, ' ');
    if (n && !has(n) && value.length < 4) onChange([...value, n]);
    setOther('');
  };
  return (
    <Field label={`${t('pledges.follow_up')} (${t('common.optional')})`} hint={t('pledges.follow_up_hint')}>{(id) =>
      <div className="stack-sm">
        <div className="chips" role="group" aria-label={t('pledges.follow_up')}>
          {all.map((n) => (
            <button key={n} type="button" role="checkbox" aria-checked={has(n)} className={`chip ${has(n) ? 'chip-on' : ''}`}
              disabled={!has(n) && value.length >= 4} onClick={() => toggle(n)}>{n}</button>
          ))}
        </div>
        <div className="row-between">
          <input id={id} value={other} maxLength={40} placeholder={t('pledges.follow_up_other')}
            onChange={(e) => setOther(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <Button variant="light" small onClick={add} disabled={!other.trim() || value.length >= 4}>{t('pledges.follow_up_add')}</Button>
        </div>
      </div>}
    </Field>
  );
}

const NEW = '__new__';

export function PaymentForm({ op, payment, contributorId, onClose }: {
  op: OperatorState; payment: Payment | null; contributorId?: string; onClose: () => void;
}) {
  const { t, run } = useStore();
  const [who, setWho] = useState(payment?.contributor_id ?? contributorId ?? '');
  const [newName, setNewName] = useState('');
  const [amount, setAmount] = useState(payment ? groupDigits(String(payment.amount)) : '');
  const [date, setDate] = useState(payment?.paid_on ?? todayISO());
  const [method, setMethod] = useState<Method>(payment?.method ?? 'mpesa');
  const [reference, setReference] = useState(payment?.reference ?? '');
  const [note, setNote] = useState(payment?.note ?? '');
  const [confirmNode, ask] = useConfirm();
  const sorted = [...op.contributors].sort((a, b) => a.name.localeCompare(b.name));
  const fixed = Boolean(contributorId && !payment);
  const fixedName = op.contributors.find((c) => c.id === who)?.name;

  return (
    <FormSheet title={payment ? t('pledges.edit_payment') : t('pledges.add_payment')} onClose={onClose}
      extra={payment && (
        <Button variant="danger" icon="trash" onClick={async () => {
          if (!(await ask(t('pledges.delete_payment_confirm', { amount: money(payment.amount) })))) return;
          const r = await run((tok) => api.remove(tok, 'payment', payment.id), 'common.deleted');
          if (r.ok) onClose();
        }}>{t('common.delete')}</Button>
      )}
      onSubmit={async () => {
        const r = await run(async (tok) => {
          let cid = who;
          if (who === NEW) {
            const c = await api.save<{ id: string }>(tok, 'contributor', { name: newName, pledged: 0, side: 'groom' });
            cid = c.id;
          }
          return api.save(tok, 'payment', {
            id: payment?.id, contributor_id: cid, amount: parseAmount(amount), paid_on: date, method, reference, note,
          });
        }, 'common.saved');
        return r.ok;
      }}>
      {fixed ? (
        <p className="sheet-subject">{fixedName}</p>
      ) : (
        <Field label={t('pledges.contributor')}>{(id) =>
          <select id={id} value={who} required onChange={(e) => setWho(e.target.value)}>
            <option value="" disabled>{t('pledges.choose_contributor')}</option>
            <option value={NEW}>+ {t('pledges.new_contributor_inline')}</option>
            {sorted.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>}
        </Field>
      )}
      {who === NEW && (
        <Field label={t('common.name')}>{(id) =>
          <input id={id} value={newName} required maxLength={120} placeholder={t('pledges.name_ph')} autoFocus
            onChange={(e) => setNewName(e.target.value)} />}
        </Field>
      )}
      <div className="form-row">
        <Field label={t('common.amount')}>{(id) =>
          <AmountInput id={id} value={amount} onChange={setAmount} required autoFocus={fixed} />}
        </Field>
        <Field label={t('common.date')}>{(id) =>
          <input id={id} type="date" value={date} required max={todayISO()} onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </div>
      <div className="form-row">
        <Field label={t('common.method')}>{(id) =>
          <select id={id} value={method} onChange={(e) => setMethod(e.target.value as Method)}>
            {METHODS.map((m) => <option key={m} value={m}>{t(`method.${m}`)}</option>)}
          </select>}
        </Field>
        <Field label={`${t('pledges.reference')} (${t('common.optional')})`}>{(id) =>
          <input id={id} value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} />}
        </Field>
      </div>
      <Field label={`${t('common.note')} (${t('common.optional')})`}>{(id) =>
        <input id={id} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {confirmNode}
    </FormSheet>
  );
}
