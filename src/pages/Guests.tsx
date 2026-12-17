import { useId, useRef, useState } from 'react';
import { guestPeople, Pager, usePaged } from '../components/shared';
import {
  Avatar, Button, Card, Chips, Empty, Fab, Field, FormSheet, IconButton, Legend, PageHead, Pill, SearchBox, Stat, useConfirm, type Tone,
} from '../components/ui';
import { api } from '../lib/api';
import { maskPhone } from '../lib/format';
import { useStore } from '../lib/store';
import { SIDES, type Guest, type Rsvp, type Side } from '../lib/types';

const NEXT: Record<Rsvp, Rsvp> = { pending: 'confirmed', confirmed: 'declined', declined: 'pending' };
const TONE: Record<Rsvp, Tone> = { pending: 'amber', confirmed: 'green', declined: 'grey' };
const SIDE_COLOR: Record<Side, string> = { groom: 'var(--received)', bride: 'var(--gold-bar)', both: 'var(--pledged)' };
const DEFAULT_GROUPS = ['Family', 'Friends', 'Church', 'Work', 'Committee', 'Neighbours'];

type Filter = 'all' | Side | Rsvp | 'no_card';

const size = (g: Guest) => g.party_size ?? 1;
const sumPeople = (list: Guest[]) => list.reduce((a, g) => a + size(g), 0);

export function Guests() {
  const { data, op, t, run } = useStore();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Guest | 'new' | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const guests = op?.guests ?? [];
  const needle = q.trim().toLowerCase();
  const digits = needle.replace(/\D/g, '');
  const list = guests
    .filter((g) => filter === 'all' || g.side === filter || g.status === filter || (filter === 'no_card' && !g.card_sent))
    .filter((g) => !needle || g.name.toLowerCase().includes(needle) || (g.group_name ?? '').toLowerCase().includes(needle)
      || (digits.length >= 3 && (g.phone ?? '').includes(digits.replace(/^0/, ''))))
    .sort((a, b) => a.name.localeCompare(b.name));
  const paged = usePaged(list, `${q}|${filter}`, top);
  if (!data) return null;
  const c = guestPeople(data.guest_counts);
  const bySide = (s: Side) => sumPeople(guests.filter((g) => g.side === s));
  const noCard = guests.filter((g) => !g.card_sent).length;
  const cycle = (g: Guest) => run((tok) => api.save(tok, 'guest', { id: g.id, status: NEXT[g.status] }));
  const toggleCard = (g: Guest) => run((tok) => api.save(tok, 'guest', { id: g.id, card_sent: !g.card_sent }));
  const groups = [...new Set([...DEFAULT_GROUPS, ...guests.map((g) => g.group_name ?? '').filter(Boolean)])].sort((a, b) => a.localeCompare(b));

  const cardPill = (g: Guest, small?: boolean) => (
    <button type="button" className="pill-btn" onClick={() => toggleCard(g)}
      aria-label={t('guests.toggle_card', { name: g.name, status: g.card_sent ? t('guests.card_sent') : t('guests.card_not_sent') })}>
      <Pill tone={g.card_sent ? 'blue' : 'tan'} small={small}>{g.card_sent ? t('guests.card_sent') : t('guests.card_not_sent')}</Pill>
    </button>
  );
  const replyPill = (g: Guest, small?: boolean) => (
    <button type="button" className="pill-btn" onClick={() => cycle(g)}
      aria-label={t('guests.change_rsvp', { name: g.name, status: t(`rsvp.${g.status}`) })}>
      <Pill tone={TONE[g.status]} small={small}>{t(`rsvp.${g.status}`)}</Pill>
    </button>
  );

  return (
    <div className="page">
      <PageHead eyebrow={t('eyebrow.guests')} title={t('heading.guests')}>
        {op && <Button variant="gold" caps icon="plus" onClick={() => setEditing('new')}>{t('guests.add')}</Button>}
      </PageHead>

      <Card className="card-raised totals" aria-label={t('guests.totals')}>
        <div className="stats stats-2-narrow">
          <Stat label={t('guests.on_list')} value={c.people} unit={t('guests.people')}
            note={t('guests.n_invitations', { n: c.invitations })} />
          <Stat label={t('guests.cards_sent')} value={c.cardsSent} unit={t('guests.of_n', { n: c.invitations })}
            note={c.invitations - c.cardsSent > 0 ? t('guests.to_send', { n: c.invitations - c.cardsSent }) : undefined} />
          <Stat label={t('rsvp.confirmed')} tone="good" value={c.confirmed} unit={t('guests.people')}
            note={t('guests.not_coming_n', { n: c.declined })} />
          <Stat label={t('guests.waiting')} tone="amber" value={c.pending} unit={t('guests.people')}
            note={c.pending > 0 ? t('guests.follow_up') : undefined} />
        </div>
        {op && guests.length > 0 && (
          <div className="sides">
            <div className="stackbar stackbar-12" aria-hidden="true">
              {SIDES.filter((s) => bySide(s) > 0).map((s) => (
                <div key={s} style={{ width: `${(bySide(s) / Math.max(sumPeople(guests), 1)) * 100}%`, background: SIDE_COLOR[s] }} />
              ))}
            </div>
            <Legend items={SIDES.filter((s) => s !== 'both' || bySide('both') > 0).map((s) => ({
              color: SIDE_COLOR[s], label: t('guests.side_n', { side: t(`side.${s}_side`), n: bySide(s) }),
            }))} />
          </div>
        )}
        {!op && <p className="muted small">{t('guests.viewer_note')}</p>}
      </Card>

      {op && (
        <Card aria-labelledby="h-list">
          <div className="card-head">
            <h2 id="h-list" className="sec-title">{t('guests.list')}</h2>
            <span className="head-note on-wide-inline">{t('guests.party_note')}</span>
          </div>
          <div className="filters" ref={top}>
            <SearchBox value={q} onChange={setQ} placeholder={t('guests.search_ph')} label={t('common.search')} />
            <Chips<Filter> label={t('nav.guests')} value={filter} onChange={setFilter} options={([
              { value: 'all', label: t('common.all') },
              { value: 'groom', label: t('side.groom_side') },
              { value: 'bride', label: t('side.bride_side') },
              { value: 'both', label: t('side.both'), count: guests.filter((g) => g.side === 'both').length },
              { value: 'no_card', label: t('guests.card_not_sent'), count: noCard },
              { value: 'pending', label: t('guests.waiting'), count: data.guest_counts.pending },
              { value: 'confirmed', label: t('rsvp.confirmed'), count: data.guest_counts.confirmed },
              { value: 'declined', label: t('rsvp.declined'), count: data.guest_counts.declined },
            ] as { value: Filter; label: string; count?: number }[]).filter((o) => o.value !== 'both' || (o.count ?? 0) > 0 || filter === 'both')} />
          </div>

          {guests.length === 0 && <Empty>{t('guests.empty')}</Empty>}
          {guests.length > 0 && list.length === 0 && <Empty>{t('pledges.no_match')}</Empty>}
          {list.length > 0 && (
            <>
              <div className="tscroll on-wide-block">
                <table className="t t-guests">
                  <thead>
                    <tr>
                      <th scope="col">{t('guests.guest')}</th>
                      <th scope="col">{t('common.side')}</th>
                      <th scope="col">{t('guests.group')}</th>
                      <th scope="col" className="r">{t('guests.people_col')}</th>
                      <th scope="col">{t('guests.card')}</th>
                      <th scope="col">{t('guests.reply')}</th>
                      <th scope="col" className="r"><span className="sr">{t('common.actions')}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.items.map((g) => (
                      <tr key={g.id}>
                        <th scope="row">
                          <span className="cell-stack">
                            <span className="cell-title">{g.name}</span>
                            {g.phone && <span className="cell-sub num">{maskPhone(g.phone)}</span>}
                          </span>
                        </th>
                        <td>{t(`side.${g.side}_side`)}</td>
                        <td>{g.group_name ? <Pill tone="tan">{g.group_name}</Pill> : <span className="muted">--</span>}</td>
                        <td className="r num">{size(g)}</td>
                        <td>{cardPill(g)}</td>
                        <td>{replyPill(g)}</td>
                        <td className="r">
                          <IconButton icon="edit" label={`${t('common.edit')}: ${g.name}`} onClick={() => setEditing(g)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">{t('guests.n_invitations', { n: list.length })}</th>
                      <td />
                      <td />
                      <td className="r num strong">{sumPeople(list)}</td>
                      <td className="muted">{t('guests.n_sent', { n: list.filter((g) => g.card_sent).length })}</td>
                      <td className="muted">{t('guests.n_coming', { n: sumPeople(list.filter((g) => g.status === 'confirmed')) })}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>

              <ul className="guest-rows on-narrow-block">
                {paged.items.map((g) => (
                  <li key={g.id}>
                    <Avatar name={g.name} tone={g.side === 'bride' ? 'tan' : 'blue'} size={38} />
                    <button type="button" className="guest-main" onClick={() => setEditing(g)}>
                      <span className="row-title">{g.name}</span>
                      <span className="row-sub">
                        {[t(`side.${g.side}_side`), g.group_name, t('guests.n_people', { n: size(g) })].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                    <span className="guest-pills">
                      {replyPill(g, true)}
                      {cardPill(g, true)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Pager {...paged} />
        </Card>
      )}

      {editing && <GuestForm guest={editing === 'new' ? null : editing} groups={groups} onClose={() => setEditing(null)} />}
      {op && <Fab label={t('guests.add')} onClick={() => setEditing('new')} />}
    </div>
  );
}

function GuestForm({ guest, groups, onClose }: { guest: Guest | null; groups: string[]; onClose: () => void }) {
  const { t, run } = useStore();
  const listId = useId();
  const [name, setName] = useState(guest?.name ?? '');
  const [phone, setPhone] = useState(guest?.phone ? '+' + guest.phone : '');
  const [side, setSide] = useState<Side>(guest?.side ?? 'groom');
  const [group, setGroup] = useState(guest?.group_name ?? '');
  const [party, setParty] = useState(String(guest?.party_size ?? 1));
  const [card, setCard] = useState(Boolean(guest?.card_sent));
  const [status, setStatus] = useState<Rsvp>(guest?.status ?? 'pending');
  const [confirmNode, ask] = useConfirm();
  return (
    <FormSheet title={guest ? t('guests.edit') : t('guests.add')} onClose={onClose}
      extra={guest && (
        <Button variant="danger" icon="trash" onClick={async () => {
          if (!(await ask(t('guests.delete_confirm', { name: guest.name })))) return;
          const r = await run((tok) => api.remove(tok, 'guest', guest.id), 'common.deleted');
          if (r.ok) onClose();
        }}>{t('common.delete')}</Button>
      )}
      onSubmit={async () => (await run((tok) => api.save(tok, 'guest', {
        id: guest?.id, name, phone, side, group_name: group, party_size: Number(party) || 1, card_sent: card, status,
      }), 'common.saved')).ok}>
      <Field label={t('common.name')}>{(id) =>
        <input id={id} value={name} required maxLength={120} placeholder={t('guests.name_ph')} autoFocus
          onChange={(e) => setName(e.target.value)} />}
      </Field>
      <div className="form-row">
        <Field label={`${t('common.phone')} (${t('common.optional')})`}>{(id) =>
          <input id={id} type="tel" inputMode="tel" value={phone} placeholder="07XX XXX XXX" onChange={(e) => setPhone(e.target.value)} />}
        </Field>
        <Field label={t('guests.party_size')} hint={t('guests.party_hint')}>{(id) =>
          <input id={id} type="number" inputMode="numeric" min={1} max={50} required value={party}
            onChange={(e) => setParty(e.target.value.replace(/\D/g, '').slice(0, 2))} />}
        </Field>
      </div>
      <div className="form-row">
        <Field label={t('common.side')}>{(id) =>
          <select id={id} value={side} onChange={(e) => setSide(e.target.value as Side)}>
            {SIDES.map((s) => <option key={s} value={s}>{t(`side.${s}_side`)}</option>)}
          </select>}
        </Field>
        <Field label={`${t('guests.group')} (${t('common.optional')})`}>{(id) =>
          <>
            <input id={id} value={group} maxLength={60} list={listId} placeholder={t('guests.group_ph')} onChange={(e) => setGroup(e.target.value)} />
            <datalist id={listId}>{groups.map((g) => <option key={g} value={g} />)}</datalist>
          </>}
        </Field>
      </div>
      <div className="form-row">
        <Field label={t('guests.reply')}>{(id) =>
          <select id={id} value={status} onChange={(e) => setStatus(e.target.value as Rsvp)}>
            {(['pending', 'confirmed', 'declined'] as Rsvp[]).map((r) => <option key={r} value={r}>{t(`rsvp.${r}`)}</option>)}
          </select>}
        </Field>
        <label className="check check-field">
          <input type="checkbox" checked={card} onChange={(e) => setCard(e.target.checked)} />
          {t('guests.card_sent_q')}
        </label>
      </div>
      {confirmNode}
    </FormSheet>
  );
}
