import { useRef, useState } from 'react';
import { Pager, usePaged } from '../components/shared';
import {
  Avatar, Button, Card, Chips, Empty, Fab, Field, FormSheet, IconButton, Legend, PageHead, Pill, SearchBox, Stat, useConfirm, type Tone,
} from '../components/ui';
import { api } from '../lib/api';
import { useStore } from '../lib/store';
import { SIDES, type Guest, type Rsvp, type Side } from '../lib/types';

const NEXT: Record<Rsvp, Rsvp> = { pending: 'confirmed', confirmed: 'declined', declined: 'pending' };
const TONE: Record<Rsvp, Tone> = { pending: 'amber', confirmed: 'green', declined: 'grey' };
const SIDE_COLOR: Record<Side, string> = { groom: 'var(--received)', bride: 'var(--gold-bar)', both: 'var(--pledged)' };

type Filter = 'all' | Side | Rsvp;

export function Guests() {
  const { data, op, t, run } = useStore();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Guest | 'new' | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const guests = op?.guests ?? [];
  const needle = q.trim().toLowerCase();
  const list = guests
    .filter((g) => filter === 'all' || g.side === filter || g.status === filter)
    .filter((g) => !needle || g.name.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name));
  const paged = usePaged(list, `${q}|${filter}`, top);
  if (!data) return null;
  const c = data.guest_counts;
  const bySide = (s: Side) => guests.filter((g) => g.side === s).length;
  const cycle = (g: Guest) => run((tok) => api.save(tok, 'guest', { id: g.id, status: NEXT[g.status] }));

  return (
    <div className="page">
      <PageHead eyebrow={t('eyebrow.guests')} title={t('heading.guests')}>
        {op && <Button variant="gold" caps icon="plus" onClick={() => setEditing('new')}>{t('guests.add')}</Button>}
      </PageHead>

      <Card className="card-raised totals" aria-label={t('guests.totals')}>
        <div className="stats stats-2-narrow">
          <Stat label={t('guests.on_list')} value={c.total} unit={t('guests.people')} />
          <Stat label={t('rsvp.confirmed')} tone="good" value={c.confirmed} unit={t('guests.people')}
            note={t('guests.not_coming_n', { n: c.declined })} />
          <Stat label={t('guests.waiting')} tone="amber" value={c.pending} unit={t('guests.people')}
            note={c.pending > 0 ? t('guests.follow_up') : undefined} />
          <Stat label={t('rsvp.declined')} value={c.declined} unit={t('guests.people')} />
        </div>
        {op && guests.length > 0 && (
          <div className="sides">
            <div className="stackbar stackbar-12" aria-hidden="true">
              {SIDES.filter((s) => bySide(s) > 0).map((s) => (
                <div key={s} style={{ width: `${(bySide(s) / guests.length) * 100}%`, background: SIDE_COLOR[s] }} />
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
            <span className="head-note on-wide-inline">{t('guests.tap_reply')}</span>
          </div>
          <div className="filters" ref={top}>
            <SearchBox value={q} onChange={setQ} placeholder={t('guests.search_ph')} label={t('common.search')} />
            <Chips<Filter> label={t('nav.guests')} value={filter} onChange={setFilter} options={([
              { value: 'all', label: t('common.all') },
              { value: 'groom', label: t('side.groom_side') },
              { value: 'bride', label: t('side.bride_side') },
              { value: 'both', label: t('side.both'), count: bySide('both') },
              { value: 'pending', label: t('guests.waiting'), count: c.pending },
              { value: 'confirmed', label: t('rsvp.confirmed'), count: c.confirmed },
              { value: 'declined', label: t('rsvp.declined'), count: c.declined },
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
                      <th scope="col">{t('guests.reply')}</th>
                      <th scope="col" className="r"><span className="sr">{t('common.actions')}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.items.map((g) => (
                      <tr key={g.id}>
                        <th scope="row"><span className="cell-title">{g.name}</span></th>
                        <td>{t(`side.${g.side}_side`)}</td>
                        <td>
                          <button type="button" className="pill-btn" onClick={() => cycle(g)}
                            aria-label={t('guests.change_rsvp', { name: g.name, status: t(`rsvp.${g.status}`) })}>
                            <Pill tone={TONE[g.status]}>{t(`rsvp.${g.status}`)}</Pill>
                          </button>
                        </td>
                        <td className="r">
                          <IconButton icon="edit" label={`${t('common.edit')}: ${g.name}`} onClick={() => setEditing(g)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">{t('guests.n_guests', { n: list.length })}</th>
                      <td />
                      <td className="muted">{t('guests.n_coming', { n: list.filter((g) => g.status === 'confirmed').length })}</td>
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
                      <span className="row-sub">{t(`side.${g.side}_side`)}</span>
                    </button>
                    <button type="button" className="pill-btn" onClick={() => cycle(g)}
                      aria-label={t('guests.change_rsvp', { name: g.name, status: t(`rsvp.${g.status}`) })}>
                      <Pill tone={TONE[g.status]} small>{t(`rsvp.${g.status}`)}</Pill>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Pager {...paged} />
        </Card>
      )}

      {editing && <GuestForm guest={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {op && <Fab label={t('guests.add')} onClick={() => setEditing('new')} />}
    </div>
  );
}

function GuestForm({ guest, onClose }: { guest: Guest | null; onClose: () => void }) {
  const { t, run } = useStore();
  const [name, setName] = useState(guest?.name ?? '');
  const [side, setSide] = useState<Side>(guest?.side ?? 'groom');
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
      onSubmit={async () => (await run((tok) => api.save(tok, 'guest', { id: guest?.id, name, side, status }), 'common.saved')).ok}>
      <Field label={t('common.name')}>{(id) =>
        <input id={id} value={name} required maxLength={120} placeholder={t('guests.name_ph')} autoFocus
          onChange={(e) => setName(e.target.value)} />}
      </Field>
      <div className="form-row">
        <Field label={t('common.side')}>{(id) =>
          <select id={id} value={side} onChange={(e) => setSide(e.target.value as Side)}>
            {SIDES.map((s) => <option key={s} value={s}>{t(`side.${s}_side`)}</option>)}
          </select>}
        </Field>
        <Field label={t('guests.reply')}>{(id) =>
          <select id={id} value={status} onChange={(e) => setStatus(e.target.value as Rsvp)}>
            {(['pending', 'confirmed', 'declined'] as Rsvp[]).map((r) => <option key={r} value={r}>{t(`rsvp.${r}`)}</option>)}
          </select>}
        </Field>
      </div>
      {confirmNode}
    </FormSheet>
  );
}
