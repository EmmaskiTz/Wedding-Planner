import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExportButton, InstallSteps } from '../components/shared';
import {
  Avatar, Button, Card, Empty, Field, FormSheet, Icon, IconButton, PageHead, Pill, Segmented, Switch,
} from '../components/ui';
import { api, AppError } from '../lib/api';
import { promptInstall, useInstall } from '../lib/install';
import { buildPledgeRows, clockTime, displayPhone, money } from '../lib/format';
import { errorKey, type Lang, type TKey } from '../lib/i18n';
import { setPrefs, usePrefs } from '../lib/prefs';
import { useStore } from '../lib/store';
import { shrinkSeal, useMonogram } from '../lib/monogram';
import { CURRENCIES, type ActivityEntry, type Category, type Currency, type OperatorInfo, type OperatorState, type Role } from '../lib/types';
import { defaultTemplate, fillTemplate, openWhatsApp, summaryMessage, TEMPLATE_TAGS } from '../lib/whatsapp';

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
        {op && isAdmin && <BudgetRulesCard op={op} />}
        {op && isAdmin && <ReminderCard op={op} />}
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
  const [cur, setCur] = useState<Currency>(s.currency ?? 'TZS');
  const [busy, setBusy] = useState(false);
  const dirty = couple !== s.couple_names || date !== (s.wedding_date ?? '') || deadline !== (s.deadline_date ?? '') || venue !== s.venue
    || bride !== Boolean(s.bride_side) || cur !== (s.currency ?? 'TZS');
  return (
    <Card as="form" id={EVENT_FORM} className="card-raised form" aria-labelledby="s-wed" onSubmit={async (e: React.FormEvent) => {
      e.preventDefault();
      if (!dirty || busy) return;
      setBusy(true);
      await run((tok) => api.saveSettings(tok, {
        family_title: s.family_title, couple_names: couple, wedding_date: date, deadline_date: deadline, venue, bride_side: bride, currency: cur,
      }), 'common.saved');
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
      <div className="form-row">
        <Field label={t('settings.venue')}>{(id) =>
          <input id={id} value={venue} maxLength={120} placeholder={t('settings.venue_ph')} onChange={(e) => setVenue(e.target.value)} />}
        </Field>
        <Field label={t('settings.currency')} hint={t('settings.currency_hint')}>{(id) =>
          <select id={id} value={cur} onChange={(e) => setCur(e.target.value as Currency)}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{t(`currency.${c}`)}</option>)}
          </select>}
        </Field>
      </div>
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
  const { t, lang, setLang, isAdmin, run, toast, data } = useStore();
  const prefs = usePrefs();
  const seal = useMonogram();
  const custom = (data?.settings.monogram_v ?? 0) > 0;
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const image = await shrinkSeal(f);
      await run((tok) => api.setMonogram(tok, image), 'settings.seal_saved');
    } catch {
      toast(t('settings.seal_bad'), 'error');
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  };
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
        <img className="seal-sample" src={seal} alt={custom ? t('settings.seal_custom_alt') : t('settings.seal_alt')} />
        <span className="switch-text">
          <span className="switch-title">{t('settings.seal')}</span>
          <span>{t('settings.seal_hint')}</span>
        </span>
        {isAdmin && (
          <span className="seal-btns">
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void pick(e.target.files?.[0])} />
            <Button small variant="light" disabled={busy} onClick={() => file.current?.click()}>
              {busy ? t('common.saving') : t('settings.seal_change')}
            </Button>
            {custom && (
              <Button small variant="ghost" disabled={busy}
                onClick={() => void run((tok) => api.setMonogram(tok, ''), 'settings.seal_reset_done')}>{t('settings.seal_reset')}</Button>
            )}
          </span>
        )}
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

/**
 * Lines planned as a share of the others (Zawadi, Contingency), and the
 * warning for spending with no budget line. Each change saves at once.
 */
function BudgetRulesCard({ op }: { op: OperatorState }) {
  const { t, run } = useStore();
  const rules = op.categories.filter((c) => c.rule_pct);
  const free = op.categories.filter((c) => !c.rule_pct);
  const base = free.reduce((a, c) => a + c.planned, 0);
  const [addId, setAddId] = useState('');
  const [addPct, setAddPct] = useState('10');
  const warn = op.settings.warn_unbudgeted !== false;

  const setRule = (c: Category, pct: number | null) => run((tok) => api.save(tok, 'category', pct === null
    // Back to a fixed amount: keep what the rule gave, so the total does not jump.
    ? { id: c.id, rule_pct: null, planned: c.planned }
    : { id: c.id, rule_pct: pct }), 'common.saved');

  return (
    <Card className="card-raised" aria-labelledby="s-rules">
      <h2 id="s-rules" className="sec-title">{t('settings.rules')}</h2>
      {rules.length === 0 && <p className="muted">{t('settings.rules_none')}</p>}
      {rules.map((c) => <RuleRow key={c.id} category={c} onSave={(v) => setRule(c, v)} />)}
      {free.length > 0 && (
        <form className="rule-add" onSubmit={async (e) => {
          e.preventDefault();
          const line = free.find((c) => c.id === addId);
          const n = Number(addPct.replace(',', '.'));
          if (!line || !(n > 0 && n <= 50)) return;
          const r = await setRule(line, n);
          if (r.ok) setAddId('');
        }}>
          <label className="sr" htmlFor="rule-line">{t('budget.category')}</label>
          <select id="rule-line" value={addId} onChange={(e) => setAddId(e.target.value)}>
            <option value="">{t('settings.rule_pick')}</option>
            {free.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span className="pct-box">
            <label className="sr" htmlFor="rule-pct">{t('budget.share_pct')}</label>
            <input id="rule-pct" type="number" inputMode="decimal" min={0.5} max={50} step={0.5} value={addPct}
              onChange={(e) => setAddPct(e.target.value)} />
            <span aria-hidden="true">%</span>
          </span>
          <Button type="submit" small variant="light" icon="plus" disabled={!addId}>{t('settings.rule_add')}</Button>
        </form>
      )}
      <p className="hint">{t('settings.rules_hint', { base: money(base) })}</p>
      <div className="switch-row">
        <span className="switch-text">
          <label htmlFor="st-warn">{t('settings.warn')}</label>
          <span>{t('settings.warn_hint')}</span>
        </span>
        <Switch id="st-warn" checked={warn} onChange={(v) => void run((tok) => api.saveSettings(tok, { warn_unbudgeted: v }), 'common.saved')} />
      </div>
    </Card>
  );
}

function RuleRow({ category, onSave }: { category: Category; onSave: (pct: number | null) => void }) {
  const { t } = useStore();
  const shown = String(Number((category.rule_pct ?? 0).toFixed(2)));
  const [v, setV] = useState(shown);
  useEffect(() => setV(shown), [shown]);
  const commit = () => {
    const n = Number(v.replace(',', '.'));
    if (v === shown) return;
    if (n > 0 && n <= 50) onSave(n);
    else setV(shown);
  };
  return (
    <div className="rule-row">
      <span className="switch-text">
        <span className="switch-title">{category.name}</span>
        <span className="num">{t('settings.rule_gives', { amount: money(category.planned) })}</span>
      </span>
      <span className="pct-box">
        <input type="number" inputMode="decimal" min={0.5} max={50} step={0.5} value={v} aria-label={`${category.name}: ${t('budget.share_pct')}`}
          onChange={(e) => setV(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
        <span aria-hidden="true">%</span>
      </span>
      <IconButton icon="close" plain label={t('settings.rule_remove', { name: category.name })} onClick={() => onSave(null)} />
    </div>
  );
}

/** The WhatsApp message sent to remind a contributor, with the words that fill in for each person. */
function ReminderCard({ op }: { op: OperatorState }) {
  const { t, run, lang } = useStore();
  const saved = (op.reminder_template ?? '').trim();
  const standard = defaultTemplate(lang);
  const [text, setText] = useState(saved || standard);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const sample = useMemo(() => {
    const owing = buildPledgeRows(op.contributors, op.payments).filter((r) => r.balance > 0).sort((a, b) => b.balance - a.balance);
    return owing[0] ?? { name: 'Joseph Mrema', pledged: 2000000, received: 0, balance: 2000000 };
  }, [op.contributors, op.payments]);
  const dirty = text.trim() !== (saved || standard).trim();

  const insert = (tag: string) => {
    const el = box.current;
    const token = `{${tag}}`;
    if (!el) { setText((cur) => cur + token); return; }
    const a = el.selectionStart ?? text.length;
    const b = el.selectionEnd ?? text.length;
    const next = text.slice(0, a) + token + text.slice(b);
    setText(next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + token.length, a + token.length); });
  };

  return (
    <Card as="form" className="card-raised form" aria-labelledby="s-msg" onSubmit={async (e: React.FormEvent) => {
      e.preventDefault();
      if (!dirty || busy) return;
      setBusy(true);
      // The standard message is stored as empty, so it follows the language and currency.
      const value = text.trim() === standard.trim() ? '' : text.trim();
      await run((tok) => api.saveSettings(tok, { reminder_template: value }), 'common.saved');
      setBusy(false);
    }}>
      <div className="card-head">
        <h2 id="s-msg" className="sec-title">{t('settings.reminder')}</h2>
      </div>
      <p className="muted small">{t('settings.reminder_hint')}</p>
      <label className="sr" htmlFor="st-msg">{t('settings.reminder')}</label>
      <textarea id="st-msg" ref={box} rows={7} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="tag-row">
        <span className="lbl">{t('settings.insert')}</span>
        {TEMPLATE_TAGS.map((tag) => (
          <button key={tag} type="button" className="tag-chip" onClick={() => insert(tag)}>
            <code>{`{${tag}}`}</code> {t(`tpl.${tag}`)}
          </button>
        ))}
      </div>
      <div className="bubble bubble-light">{fillTemplate(text, sample, op.settings.couple_names)}</div>
      <div className="actions">
        {text.trim() !== standard.trim() && (
          <Button variant="ghost" onClick={() => setText(standard)}>{t('settings.reminder_standard')}</Button>
        )}
        <button type="submit" className="btn btn-primary" disabled={!dirty || busy}>{busy ? t('common.saving') : t('common.save')}</button>
      </div>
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
