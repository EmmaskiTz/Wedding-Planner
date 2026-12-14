import { useCallback, useEffect, useState } from 'react';
import { ExportButton, InstallSteps } from '../components/shared';
import {
  Avatar, Button, Card, Empty, Field, FormSheet, Icon, IconButton, PageHead, Pill, Segmented, Switch,
} from '../components/ui';
import { api, AppError } from '../lib/api';
import { promptInstall, useInstall } from '../lib/install';
import { clockTime, displayPhone, money } from '../lib/format';
import { errorKey, type Lang, type TKey } from '../lib/i18n';
import { setPrefs, usePrefs } from '../lib/prefs';
import { useStore } from '../lib/store';
import type { ActivityEntry, OperatorInfo, OperatorState, Role } from '../lib/types';
import { openWhatsApp, summaryMessage } from '../lib/whatsapp';

const EVENT_FORM = 'event-form';

export function Settings({ onUnlock }: { onUnlock: () => void }) {
  const { op, t, isAdmin } = useStore();
  return (
    <div className="page">
      <PageHead eyebrow={t('eyebrow.settings')} title={t('heading.settings')}>
        {isAdmin && (
          <button type="submit" form={EVENT_FORM} className="btn btn-gold btn-caps">
            <Icon name="check" />{t('settings.save_changes')}
          </button>
        )}
      </PageHead>
      <div className="grid2 grid2-start">
        {!op && <UnlockCard onUnlock={onUnlock} />}
        {op && isAdmin && <EventForm op={op} />}
        <LookCard />
        {op && <AccessCard op={op} />}
        {op && <ReportsCard />}
        <InstallCard />
        {op && isAdmin && <Activity />}
      </div>
    </div>
  );
}

function UnlockCard({ onUnlock }: { onUnlock: () => void }) {
  const { t } = useStore();
  return (
    <Card className="card-raised" aria-labelledby="s-unlock">
      <h2 id="s-unlock" className="sec-title">{t('access.title')}</h2>
      <p className="muted">{t('settings.unlock_body')}</p>
      <div className="actions">
        <Button variant="primary" icon="unlock" onClick={onUnlock}>{t('access.unlock')}</Button>
      </div>
    </Card>
  );
}

function EventForm({ op }: { op: OperatorState }) {
  const { t, run } = useStore();
  const s = op.settings;
  const [couple, setCouple] = useState(s.couple_names);
  const [date, setDate] = useState(s.wedding_date ?? '');
  const [deadline, setDeadline] = useState(s.deadline_date ?? '');
  const [venue, setVenue] = useState(s.venue);
  const [bride, setBride] = useState(Boolean(s.bride_side));
  const [busy, setBusy] = useState(false);
  const dirty = couple !== s.couple_names || date !== (s.wedding_date ?? '') || deadline !== (s.deadline_date ?? '') || venue !== s.venue
    || bride !== Boolean(s.bride_side);
  return (
    <Card as="form" id={EVENT_FORM} className="card-raised form" aria-labelledby="s-wed" onSubmit={async (e: React.FormEvent) => {
      e.preventDefault();
      if (!dirty || busy) return;
      setBusy(true);
      await run((tok) => api.saveSettings(tok, { family_title: s.family_title, couple_names: couple, wedding_date: date, deadline_date: deadline, venue, bride_side: bride }), 'common.saved');
      setBusy(false);
    }}>
      <h2 id="s-wed" className="sec-title">{t('settings.event')}</h2>
      <Field label={t('settings.couple_names')}>{(id) =>
        <input id={id} value={couple} required maxLength={80} onChange={(e) => setCouple(e.target.value)} />}
      </Field>
      <div className="form-row">
        <Field label={t('settings.wedding_date')}>{(id) =>
          <input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
        <Field label={t('settings.deadline_date')}>{(id) =>
          <input id={id} type="date" value={deadline} max={date || undefined} onChange={(e) => setDeadline(e.target.value)} />}
        </Field>
      </div>
      <p className="hint">{t('settings.deadline_hint')}</p>
      <Field label={t('settings.venue')}>{(id) =>
        <input id={id} value={venue} maxLength={120} placeholder={t('settings.venue_ph')} onChange={(e) => setVenue(e.target.value)} />}
      </Field>
      <div className="switch-row">
        <span className="switch-text">
          <label htmlFor="st-bride">{t('settings.bride_side')}</label>
          <span>{t('settings.bride_side_hint')}</span>
        </span>
        <Switch id="st-bride" checked={bride} onChange={setBride} />
      </div>
      <div className="actions on-narrow-flex">
        <button type="submit" className="btn btn-primary" disabled={!dirty || busy}>{busy ? t('common.saving') : t('common.save')}</button>
      </div>
    </Card>
  );
}

function LookCard() {
  const { t, lang, setLang } = useStore();
  const prefs = usePrefs();
  return (
    <Card className="card-raised" aria-labelledby="s-look">
      <h2 id="s-look" className="sec-title">{t('settings.look')}</h2>
      <div className="field">
        <span className="lbl" id="st-lang">{t('settings.language')}</span>
        <Segmented<Lang> label={t('settings.language')} value={lang} onChange={setLang}
          options={[{ value: 'sw', label: 'Kiswahili' }, { value: 'en', label: 'English' }]} />
      </div>
      <div className="switch-row">
        <span className="switch-text">
          <label htmlFor="st-anim">{t('settings.animate')}</label>
          <span>{t('settings.animate_hint')}</span>
        </span>
        <Switch id="st-anim" checked={prefs.animate} onChange={(v) => setPrefs({ animate: v })} />
      </div>
      <div className="switch-row">
        <span className="switch-text">
          <label htmlFor="st-lite">{t('settings.lite')}</label>
          <span>{t('settings.lite_hint')}</span>
        </span>
        <Switch id="st-lite" checked={prefs.lite} onChange={(v) => setPrefs({ lite: v })} />
      </div>
      <div className="switch-row">
        <img className="seal-sample" src="/img/seal-el.png" alt={t('settings.seal_alt')} />
        <span className="switch-text">
          <span className="switch-title">{t('settings.seal')}</span>
          <span>{t('settings.seal_hint')}</span>
        </span>
      </div>
    </Card>
  );
}

function AccessCard({ op }: { op: OperatorState }) {
  const { t, isAdmin } = useStore();
  const [editing, setEditing] = useState<OperatorInfo | 'new' | null>(null);
  const people = isAdmin ? op.operators : [{ id: op.me.id, name: op.me.name, phone: op.me.phone, role: op.me.role, active: true }];
  return (
    <Card className="card-raised" aria-labelledby="s-team">
      <div className="card-head">
        <h2 id="s-team" className="sec-title">{t('settings.access')}</h2>
        {isAdmin && <Button small icon="plus" onClick={() => setEditing('new')}>{t('settings.add_operator')}</Button>}
      </div>
      <ul className="people">
        {people.map((o) => (
          <li key={o.id}>
            <Avatar name={o.name} size={42} />
            <span className="people-text">
              <span className="strong">{o.name}</span>
              <span className="small muted">
                {[o.id === op.me.id && t('settings.you'), o.phone && displayPhone(o.phone)].filter(Boolean).join(' · ')}
              </span>
            </span>
            <span className="pill-row">
              <Pill tone={o.role === 'admin' ? 'tan' : 'blue'}>{t(o.role === 'admin' ? 'access.admin' : 'access.operator')}</Pill>
              {o.active === false && <Pill tone="red">{t('settings.inactive')}</Pill>}
              {o.locked && <Pill tone="amber">{t('settings.locked')}</Pill>}
            </span>
            {isAdmin && <IconButton icon="edit" plain label={t('settings.edit_operator')} onClick={() => setEditing(o)} />}
          </li>
        ))}
      </ul>
      <ul className="roles">
        <li><strong>{t('access.admin')}</strong> {t('settings.role_admin')}</li>
        <li><strong>{t('access.operator')}</strong> {t('settings.role_operator')}</li>
        <li><strong>{t('settings.viewer')}</strong> {t('settings.role_viewer')}</li>
      </ul>
      {editing && <OperatorForm operator={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function ReportsCard() {
  const { t, lock, data, lang } = useStore();
  return (
    <Card className="card-raised" aria-labelledby="s-data">
      <h2 id="s-data" className="sec-title">{t('settings.reports')}</h2>
      <ExportButton kind="full" label={t('xl.full')} className="list-btn" />
      <Button variant="light" icon="whatsapp" className="list-btn" onClick={() => data && openWhatsApp(summaryMessage(data, lang))}>
        {t('home.share_summary')}
      </Button>
      <Button variant="danger" icon="signout" className="list-btn" onClick={() => void lock()}>{t('settings.lock_phone')}</Button>
    </Card>
  );
}

/** Install help that fits this phone, with the real Install button where the browser offers one. */
function InstallCard() {
  const { t } = useStore();
  const { mode } = useInstall();
  return (
    <Card className="card-raised" aria-labelledby="s-install">
      <h2 id="s-install" className="sec-title">{t('settings.install')}</h2>
      {mode === 'installed' ? <p className="muted">{t('settings.installed')}</p> : (
        <>
          <p className="muted">{mode && mode !== 'prompt' ? <InstallSteps mode={mode} /> : t('settings.install_body')}</p>
          {mode === 'prompt' && (
            <div className="actions">
              <Button variant="gold" icon="phone" onClick={() => void promptInstall()}>{t('install.button')}</Button>
            </div>
          )}
        </>
      )}
      <p className="link-box">{window.location.origin}</p>
    </Card>
  );
}

function randomPin() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 10000).padStart(4, '0');
}

function OperatorForm({ operator, onClose }: { operator: OperatorInfo | null; onClose: () => void }) {
  const { t, run } = useStore();
  const [name, setName] = useState(operator?.name ?? '');
  const [phone, setPhone] = useState(operator?.phone ? '+' + operator.phone : '');
  const [role, setRole] = useState<Role>(operator?.role ?? 'operator');
  const [active, setActive] = useState(operator?.active ?? true);
  const [pin, setPin] = useState(operator ? '' : randomPin());
  return (
    <FormSheet title={operator ? t('settings.edit_operator') : t('settings.add_operator')} onClose={onClose}
      onSubmit={async () => (await run((tok) => api.saveOperator(tok, {
        id: operator?.id, name, phone, role, active, pin: pin || undefined,
      }), 'common.saved')).ok}>
      <Field label={t('common.name')}>{(id) =>
        <input id={id} value={name} required maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label={t('common.phone')}>{(id) =>
        <input id={id} type="tel" inputMode="tel" value={phone} required placeholder="07XX XXX XXX" onChange={(e) => setPhone(e.target.value)} />}
      </Field>
      <div className="form-row">
        <Field label={t('settings.role')}>{(id) =>
          <select id={id} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="operator">{t('access.operator')}</option>
            <option value="admin">{t('access.admin')}</option>
          </select>}
        </Field>
        <Field label={t('settings.new_pin')} hint={operator ? t('settings.pin_hint_edit') : t('settings.pin_hint_new')}>{(id) =>
          <div className="input-with-btn">
            <input id={id} inputMode="numeric" pattern="\d{4}" maxLength={4} required={!operator} value={pin} className="pin-input"
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} />
            <Button variant="light" small onClick={() => setPin(randomPin())}>{t('settings.random_pin')}</Button>
          </div>}
        </Field>
      </div>
      {operator && (
        <label className="check">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          {t('settings.active')}
        </label>
      )}
    </FormSheet>
  );
}

// ---------------------------------------------------------------- activity log

const RESTORABLE = new Set(['contributors', 'payments', 'budget_categories', 'expenses', 'notices', 'tasks', 'guests']);

function describe(e: ActivityEntry): string {
  const r = (e.after ?? e.before ?? {}) as Record<string, unknown>;
  const label = r.name ?? r.title ?? r.label ?? r.vendor ?? r.couple_names;
  const amount = typeof r.amount === 'number' ? money(r.amount) : '';
  return [label, amount].filter(Boolean).join(' · ');
}

function Activity() {
  const { t, lang, run, toast, data } = useStore();
  const [items, setItems] = useState<ActivityEntry[]>([]);
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (before?: number) => {
    const tok = localStorage.getItem('wp.token');
    if (!tok) return;
    setLoading(true);
    try {
      const page = await api.activity(tok, before);
      setItems((cur) => (before ? [...cur, ...page] : page));
      setMore(page.length === 60);
    } catch (err) {
      toast(t(errorKey(err instanceof AppError ? err.code : 'unknown')), 'error');
    } finally {
      setLoading(false);
    }
  }, [t, toast]);

  // Reload the first page whenever the data changes (someone saved something).
  useEffect(() => { void load(); }, [load, data?.revision]);

  return (
    <Card className="span-all" aria-labelledby="s-activity">
      <h2 id="s-activity" className="sec-title">{t('settings.activity')}</h2>
      {items.length === 0 && !loading && <Empty>{t('settings.activity_empty')}</Empty>}
      <ul className="mini-list">
        {items.map((e) => (
          <li key={e.id}>
            <div>
              <span>
                <strong>{e.operator_name ?? t('act.someone')}</strong>{' '}
                {t(`act.${e.action}`)}{' '}
                {entityKey(e.entity) ? t(entityKey(e.entity)!) : e.entity}
              </span>
              <span className="muted small">{[describe(e), clockTime(e.at, lang)].filter(Boolean).join(' · ')}</span>
            </div>
            {e.action === 'delete' && RESTORABLE.has(e.entity) && e.entity_id && (
              <Button small variant="light" icon="restore" onClick={async () => {
                const r = await run((tok) => api.restore(tok, e.entity, e.entity_id!), 'settings.restored');
                if (r.ok) void load();
              }}>{t('settings.restore')}</Button>
            )}
          </li>
        ))}
      </ul>
      {more && items.length > 0 && (
        <Button variant="light" disabled={loading} onClick={() => void load(items[items.length - 1].id)}>{t('common.more')}</Button>
      )}
    </Card>
  );
}

const ENTITY_KEYS: Record<string, TKey> = {
  contributors: 'ent.contributors', payments: 'ent.payments', budget_categories: 'ent.budget_categories',
  expenses: 'ent.expenses', notices: 'ent.notices', tasks: 'ent.tasks', guests: 'ent.guests',
  operators: 'ent.operators', event_settings: 'ent.event_settings',
};

function entityKey(entity: string): TKey | null {
  return ENTITY_KEYS[entity] ?? null;
}
