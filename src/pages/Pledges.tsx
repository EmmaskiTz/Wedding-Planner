import { useMemo, useRef, useState } from 'react';
import { ExportButton, Pager, PoolPanel, usePaged } from '../components/shared';
import {
  AmountInput, Bar, Button, Card, Chips, Empty, Field, FormSheet, Icon, IconButton, Kicker, Pill, Segmented, Sheet, useConfirm,
} from '../components/ui';
import { api } from '../lib/api';
import {
  buildPledgeRows, displayPhone, groupDigits, money, parseAmount, pct, shortDate, STATUS_PILL, todayISO,
  type PledgeRow, type PledgeStatus,
} from '../lib/format';
import { useStore } from '../lib/store';
import { METHODS, SIDES, type Contributor, type Method, type OperatorState, type Payment, type Side } from '../lib/types';
import { balanceMessage, openWhatsApp } from '../lib/whatsapp';

export function Pledges() {
  const { op } = useStore();
  return op ? <OperatorPledges op={op} /> : <ViewerPledges />;
}

// ---------------------------------------------------------------- viewers: totals only

function ViewerPledges() {
  const { data, t } = useStore();
  if (!data) return null;
  const x = data.totals;
  return (
    <div className="page two-col">
      <Card>
        <Kicker>{t('pledges.viewer_counts')}</Kicker>
        <div className="count-grid">
          <Count label={t('pledges.contributors')} n={x.contributors} />
          <Count label={t('pstatus.paid')} n={x.paid_full} />
          <Count label={t('pstatus.partly')} n={x.partly} />
          <Count label={t('pstatus.not_paid')} n={x.not_paid} />
          {x.no_pledge > 0 && <Count label={t('pstatus.no_pledge')} n={x.no_pledge} />}
        </div>
        <div className="stack-sm">
          <div className="row-between"><span>{t('pool.received')}</span><strong>{money(x.received)} / {money(x.pledged)}</strong></div>
          <Bar value={pct(x.received, x.pledged)} color="var(--bar-received)" thick />
        </div>
        <p className="muted small">{t('access.viewer_note')}</p>
      </Card>
      <PoolPanel s={data} />
    </div>
  );
}

function Count({ label, n }: { label: string; n: number }) {
  return <div className="count"><span className="count-n">{n}</span><span className="count-l">{label}</span></div>;
}

// ---------------------------------------------------------------- operators

type StatusFilter = 'all' | 'not_paid' | 'partly' | 'paid' | 'overpaid' | 'no_pledge';
type SortKey = 'balance' | 'pledged' | 'received' | 'name' | 'recent';

function OperatorPledges({ op }: { op: OperatorState }) {
  const { t } = useStore();
  const [view, setView] = useState<'contributors' | 'payments'>('contributors');
  const rows = useMemo(() => buildPledgeRows(op.contributors, op.payments), [op.contributors, op.payments]);
  const [detail, setDetail] = useState<string | null>(null);
  const [editContributor, setEditContributor] = useState<Contributor | 'new' | null>(null);
  const [editPayment, setEditPayment] = useState<{ payment?: Payment; contributorId?: string } | null>(null);
  const x = op.totals;
  const detailRow = rows.find((r) => r.id === detail) ?? null;

  return (
    <div className="page">
      <Card className="pledge-summary">
        <div className="summary-3">
          <div><span className="lbl">{t('pool.pledged')}</span><strong>{money(x.pledged)}</strong></div>
          <div><span className="lbl">{t('pool.received')}</span><strong>{money(x.received)}</strong></div>
          <div><span className="lbl">{t('pool.to_collect')}</span><strong>{money(x.outstanding)}</strong></div>
        </div>
        <Bar value={pct(x.received, x.pledged)} color="var(--bar-received)" thick />
        <span className="muted small">
          {t('pledges.count_summary', { n: x.contributors, paid: x.paid_full, partly: x.partly, none: x.not_paid })}
        </span>
        <div className="actions">
          <Button icon="plus" onClick={() => setEditContributor('new')}>{t('pledges.add_contributor')}</Button>
          <Button icon="plus" variant="gold" onClick={() => setEditPayment({})}>{t('pledges.add_payment')}</Button>
          <ExportButton kind="pledges" label={t('xl.pledges')} />
        </div>
      </Card>

      <Segmented label={t('heading.pledges')} value={view} onChange={setView} options={[
        { value: 'contributors', label: t('pledges.contributors') },
        { value: 'payments', label: t('pledges.payments') },
      ]} />

      {view === 'contributors'
        ? <ContributorList rows={rows} onOpen={(id) => setDetail(id)} />
        : <PaymentList op={op} rows={rows} onOpen={(p) => setEditPayment({ payment: p })} />}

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
    </div>
  );
}

const DEFAULT_GROUPS = ['Familia', 'Marafiki', 'Kanisa', 'Msikiti', 'Kazini', 'Majirani'];

export function groupsOf(contributors: Contributor[]): string[] {
  const set = new Set(DEFAULT_GROUPS);
  contributors.forEach((c) => c.group_name && set.add(c.group_name));
  return [...set].sort((a, b) => a.localeCompare(b));
}

function ContributorList({ rows, onOpen }: { rows: PledgeRow[]; onOpen: (id: string) => void }) {
  const { t } = useStore();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortKey>('balance');

  const count = (s: StatusFilter) => rows.filter((r) => matchStatus(r.status, s)).length;
  const list = rows
    .filter((r) => matchStatus(r.status, status))
    .filter((r) => !q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => {
      if (sort === 'balance') return b.balance - a.balance || a.name.localeCompare(b.name);
      if (sort === 'pledged') return b.pledged - a.pledged || a.name.localeCompare(b.name);
      if (sort === 'received') return b.received - a.received || a.name.localeCompare(b.name);
      if (sort === 'recent') return b.created_at.localeCompare(a.created_at);
      return a.name.localeCompare(b.name);
    });
  const top = useRef<HTMLUListElement>(null);
  const paged = usePaged(list, `${q}|${status}|${sort}`, top);

  return (
    <section className="stack">
      <div className="toolbar">
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder={t('pledges.search_ph')} aria-label={t('common.search')} value={q}
            onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="select-inline">
          <span>{t('pledges.sort')}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="balance">{t('pledges.sort_balance')}</option>
            <option value="pledged">{t('pledges.sort_pledged')}</option>
            <option value="received">{t('pledges.sort_received')}</option>
            <option value="name">{t('pledges.sort_name')}</option>
            <option value="recent">{t('pledges.sort_recent')}</option>
          </select>
        </label>
      </div>
      <Chips<StatusFilter> label={t('common.all')} value={status} onChange={setStatus} options={([
        { value: 'all', label: t('common.all'), count: rows.length },
        { value: 'not_paid', label: t('pstatus.not_paid'), count: count('not_paid') },
        { value: 'partly', label: t('pstatus.partly'), count: count('partly') },
        { value: 'paid', label: t('pstatus.paid'), count: count('paid') },
        { value: 'overpaid', label: t('pstatus.overpaid'), count: count('overpaid') },
        { value: 'no_pledge', label: t('pstatus.no_pledge'), count: count('no_pledge') },
      ] as { value: StatusFilter; label: string; count: number }[])
        .filter((o) => ALWAYS_SHOWN.includes(o.value) || o.value === status || o.count > 0)} />

      {rows.length === 0 && <Empty>{t('pledges.empty')}</Empty>}
      {rows.length > 0 && list.length === 0 && <Empty>{t('pledges.no_match')}</Empty>}
      <ul className="row-list tight" ref={top}>
        {paged.items.map((r) => {
          const sub = [r.group_name, r.side === 'bride' && t('side.bride')].filter(Boolean).join(' · ');
          return (
            <li key={r.id}>
              <button type="button" className="row-card card tight" onClick={() => onOpen(r.id)}>
                <div className="row-between">
                  <span className="row-title">{r.name}{sub && <span className="row-sub"> · {sub}</span>}</span>
                  <Pill tone={STATUS_PILL[r.status]}>{t(`pstatus.${r.status}`)}</Pill>
                </div>
                <div className="amounts">
                  <div><span className="lbl">{t('pledges.pledged')}</span><span>{money(r.pledged)}</span></div>
                  <div><span className="lbl">{t('pledges.received')}</span><span>{money(r.received)}</span></div>
                  <div>
                    <span className="lbl">{r.status === 'overpaid' ? t('pledges.extra') : t('pledges.balance')}</span>
                    <span className={r.balance > 0 ? 'strong' : 'muted'}>
                      {money(r.status === 'overpaid' ? r.received - r.pledged : r.balance)}
                    </span>
                  </div>
                </div>
                {r.pledged > 0 && <Bar value={pct(r.received, r.pledged)} color="var(--bar-received)" />}
              </button>
            </li>
          );
        })}
      </ul>
      <Pager {...paged} />
    </section>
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
    (!q.trim() || (names.get(p.contributor_id) ?? '').toLowerCase().includes(q.trim().toLowerCase())));
  const total = list.reduce((a, p) => a + p.amount, 0);
  const filtered = Boolean(from || to || method || by || q);
  const top = useRef<HTMLUListElement>(null);
  const paged = usePaged(list, `${from}|${to}|${method}|${by}|${q}`, top);

  return (
    <section className="stack">
      <div className="filter-grid">
        <label className="search span-2">
          <Icon name="search" />
          <input type="search" placeholder={t('pledges.search_ph')} aria-label={t('common.search')} value={q}
            onChange={(e) => setQ(e.target.value)} />
        </label>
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
      <div className="row-between total-line">
        <strong>{t('pledges.payments_total', { n: list.length, amount: money(total) })}</strong>
        {filtered && <Button variant="light" small onClick={() => { setFrom(''); setTo(''); setMethod(''); setBy(''); setQ(''); }}>{t('common.clear')}</Button>}
      </div>
      {op.payments.length === 0 && <Empty>{t('pledges.no_payments')}</Empty>}
      {op.payments.length > 0 && list.length === 0 && <Empty>{t('pledges.no_match')}</Empty>}
      <ul className="row-list tight" ref={top}>
        {paged.items.map((p) => (
          <li key={p.id}>
            <button type="button" className="row-card card tight" onClick={() => onOpen(p)}>
              <div className="row-between">
                <span className="row-title">{names.get(p.contributor_id) ?? '?'}</span>
                <strong>{money(p.amount)}</strong>
              </div>
              <span className="row-sub">
                {[shortDate(p.paid_on, lang), t(`method.${p.method}`), p.reference,
                  p.recorded_by && t('common.by', { name: opNames.get(p.recorded_by) ?? '?' })].filter(Boolean).join(' · ')}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Pager {...paged} />
    </section>
  );
}

// ---------------------------------------------------------------- sheets

function ContributorDetail({ row, op, onClose, onEdit, onPay, onEditPayment }: {
  row: PledgeRow; op: OperatorState; onClose: () => void; onEdit: () => void; onPay: () => void; onEditPayment: (p: Payment) => void;
}) {
  const { t, lang, run } = useStore();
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
        {row.pledged > 0 && <Bar value={pct(row.received, row.pledged)} color="var(--bar-received)" thick />}
        {row.note && <p className="muted">{row.note}</p>}
        <div className="actions">
          <Button icon="plus" variant="gold" onClick={onPay}>{t('pledges.add_payment')}</Button>
          <Button icon="whatsapp" variant="light" onClick={() => openWhatsApp(balanceMessage(row, op, lang), row.phone)}>
            {t('pledges.share_balance')}
          </Button>
        </div>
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
  const { t, run, data } = useStore();
  const [name, setName] = useState(contributor?.name ?? '');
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
          id: contributor?.id, name, phone, side, group_name: group, pledged: parseAmount(pledged), note,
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
      <Field label={`${t('common.phone')} (${t('common.optional')})`} hint={t('pledges.phone_hint')}>{(id) =>
        <input id={id} type="tel" inputMode="tel" value={phone} placeholder="07XX XXX XXX" onChange={(e) => setPhone(e.target.value)} />}
      </Field>
      <Field label={`${t('common.note')} (${t('common.optional')})`}>{(id) =>
        <textarea id={id} value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)} />}
      </Field>
    </FormSheet>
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
