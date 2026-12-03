import { useState } from 'react';
import { Button, Card, Chips, Empty, Field, Icon, IconButton, Kicker, useConfirm } from '../components/ui';
import { api } from '../lib/api';
import { useStore } from '../lib/store';
import { SIDES, type Guest, type Rsvp, type Side } from '../lib/types';

const NEXT: Record<Rsvp, Rsvp> = { pending: 'confirmed', confirmed: 'declined', declined: 'pending' };
const TONE: Record<Rsvp, string> = { pending: 'pill-gold', confirmed: 'pill-blue', declined: 'pill-red' };

export function Guests() {
  const { data, op, t, run } = useStore();
  const [name, setName] = useState('');
  const [side, setSide] = useState<Side>('groom');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Rsvp | 'all'>('all');
  const [confirmNode, ask] = useConfirm();
  if (!data) return null;
  const c = data.guest_counts;

  const counts = (
    <Card className="guest-counts">
      <Kicker>{t('guests.invited')}</Kicker>
      <div className="count-grid">
        <div className="count"><span className="count-n">{c.total}</span><span className="count-l">{t('guests.invited')}</span></div>
        <div className="count"><span className="count-n">{c.confirmed}</span><span className="count-l">{t('rsvp.confirmed')}</span></div>
        <div className="count"><span className="count-n">{c.pending}</span><span className="count-l">{t('rsvp.pending')}</span></div>
        <div className="count"><span className="count-n">{c.declined}</span><span className="count-l">{t('rsvp.declined')}</span></div>
      </div>
      {!op && <p className="muted small">{t('guests.viewer_note')}</p>}
    </Card>
  );
  if (!op) return <div className="page">{counts}</div>;

  const list = op.guests
    .filter((g) => filter === 'all' || g.status === filter)
    .filter((g) => !q.trim() || g.name.toLowerCase().includes(q.trim().toLowerCase()));

  const cycle = (g: Guest) => run((tok) => api.save(tok, 'guest', { id: g.id, status: NEXT[g.status] }));

  return (
    <div className="page">
      {counts}
      <Card as="form" className="guest-add" onSubmit={async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim() || busy) return;
        setBusy(true);
        const r = await run((tok) => api.save(tok, 'guest', { name, side }));
        setBusy(false);
        if (r.ok) setName('');
      }}>
        <Field label={t('common.name')}>{(id) =>
          <input id={id} value={name} required maxLength={120} placeholder={t('guests.name_ph')} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label={t('common.side')}>{(id) =>
          <select id={id} value={side} onChange={(e) => setSide(e.target.value as Side)}>
            {SIDES.map((s) => <option key={s} value={s}>{t(`side.${s}`)}</option>)}
          </select>}
        </Field>
        <Button type="submit" icon="plus" disabled={busy}>{t('guests.add')}</Button>
      </Card>

      <div className="toolbar">
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder={t('common.search')} aria-label={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      <Chips label={t('nav.guests')} value={filter} onChange={setFilter} options={[
        { value: 'all', label: t('common.all'), count: c.total },
        { value: 'confirmed', label: t('rsvp.confirmed'), count: c.confirmed },
        { value: 'pending', label: t('rsvp.pending'), count: c.pending },
        { value: 'declined', label: t('rsvp.declined'), count: c.declined },
      ]} />

      {op.guests.length === 0 && <Empty>{t('guests.empty')}</Empty>}
      <ul className="guest-grid">
        {list.map((g) => (
          <li key={g.id} className="guest card">
            <div className="guest-name">
              <span className="row-title">{g.name}</span>
              <span className="row-sub">{t(`side.${g.side}`)}</span>
            </div>
            <button type="button" className={`pill pill-btn ${TONE[g.status]}`} onClick={() => cycle(g)}
              aria-label={t('guests.change_rsvp', { name: g.name, status: t(`rsvp.${g.status}`) })}>
              {t(`rsvp.${g.status}`)}
            </button>
            <IconButton icon="trash" label={t('common.delete')} onClick={async () => {
              if (await ask(t('guests.delete_confirm', { name: g.name }))) {
                await run((tok) => api.remove(tok, 'guest', g.id), 'common.deleted');
              }
            }} />
          </li>
        ))}
      </ul>
      {confirmNode}
    </div>
  );
}
