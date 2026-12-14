import { useState } from 'react';
import { TaskRow, useTaskToggle } from '../components/tasks';
import { Bar, Button, Card, Chips, Empty, Fab, Field, FormSheet, Icon, IconButton, PageHead, useConfirm } from '../components/ui';
import { api } from '../lib/api';
import { daysUntil, pct } from '../lib/format';
import { useStore } from '../lib/store';
import type { Task } from '../lib/types';

type Show = 'all' | 'open' | 'done';

export function Checklist() {
  const { data, op, t } = useStore();
  const [editing, setEditing] = useState<Task | { phase: string } | 'new' | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [show, setShow] = useState<Show>('all');
  const [openDone, setOpenDone] = useState<Set<string>>(new Set());
  // Show a tick at once; the server copy replaces it on the next refresh.
  const { tasks, toggle } = useTaskToggle(data?.tasks ?? []);
  if (!data) return null;

  const done = tasks.filter((x) => x.done).length;
  const left = tasks.length - done;
  // Phases come from the tasks, in checklist order. `key` is the stored name ('' for none).
  const phases: { key: string; name: string; items: Task[] }[] = [];
  for (const task of tasks) {
    const key = task.phase;
    let ph = phases.find((p) => p.key === key);
    if (!ph) phases.push((ph = { key, name: key || t('tasks.other'), items: [] }));
    ph.items.push(task);
  }
  const s = data.settings;
  const dl = daysUntil(s.deadline_date);
  const wd = daysUntil(s.wedding_date);
  const when = dl !== null && dl >= 0 ? t('tasks.days_to_deadline', { n: dl })
    : wd !== null && wd >= 0 ? t('tasks.days_to_wedding', { n: wd }) : '';

  return (
    <div className="page">
      <PageHead eyebrow={t('eyebrow.checklist')} title={t('heading.checklist')}>
        {op && <Button variant="gold" caps icon="plus" onClick={() => setEditing('new')}>{t('tasks.add')}</Button>}
      </PageHead>

      <Card className="card-raised progress" aria-label={t('tasks.progress_label')}>
        <div className="progress-main">
          <div className="progress-line">
            <span className="progress-n num">{t('tasks.n_of_done', { done, total: tasks.length })}</span>
            <span className="head-note on-wide-inline">{[t('tasks.left', { n: left }), when].filter(Boolean).join(' · ')}</span>
            <span className="head-note num on-narrow-inline">{pct(done, tasks.length)}%</span>
          </div>
          <Bar value={pct(done, tasks.length)} color="var(--gold-bar)" size={10} />
          <span className="head-note on-narrow-block">{[t('tasks.left', { n: left }), when].filter(Boolean).join(' · ')}</span>
        </div>
        <Chips<Show> label={t('heading.checklist')} value={show} onChange={setShow} fill options={[
          { value: 'all', label: t('common.all'), count: tasks.length },
          { value: 'open', label: t('tasks.open'), count: left },
          { value: 'done', label: t('common.done'), count: done },
        ]} />
      </Card>

      {tasks.length === 0 && <Empty>{t('tasks.empty')}</Empty>}
      <div className="phase-grid">
        {phases.map((ph, i) => {
          const phDone = ph.items.filter((x) => x.done).length;
          const shown = ph.items.filter((x) => show === 'all' || (show === 'open' ? !x.done : x.done));
          if (shown.length === 0 && show !== 'all') return null;
          // On phones, finished tasks in a group fold away under "Show n done tasks" while "All" is chosen.
          const fold = show === 'all' && !openDone.has(ph.key);
          return (
            <Card key={ph.key} className="phase" aria-labelledby={`ph-${i}`}>
              <div className="card-head">
                <h2 id={`ph-${i}`} className="kicker">{i + 1} · {ph.name}</h2>
                <span className="phase-tools">
                  <span className="head-note num">{t('tasks.a_of_b', { a: phDone, b: ph.items.length })}</span>
                  {op && <IconButton icon="edit" plain label={`${t('tasks.rename_phase')}: ${ph.name}`} onClick={() => setRenaming(ph.key)} />}
                </span>
              </div>
              <Bar value={pct(phDone, ph.items.length)} color="var(--gold-bar)" size={5} />
              <ul className={`task-list ${fold ? 'fold-done' : ''}`}>
                {shown.map((task) => (
                  <TaskRow key={task.id} task={task} onToggle={op ? toggle : undefined} onEdit={op ? setEditing : undefined} />
                ))}
              </ul>
              {show === 'all' && phDone > 0 && (
                <button type="button" className="fold-btn on-narrow-flex" aria-expanded={!fold}
                  onClick={() => setOpenDone((cur) => {
                    const next = new Set(cur);
                    if (next.has(ph.key)) next.delete(ph.key); else next.add(ph.key);
                    return next;
                  })}>
                  {fold ? t('tasks.show_done', { n: phDone }) : t('tasks.hide_done')}
                  <Icon name="chevron-down" />
                </button>
              )}
              {op && (
                <button type="button" className="add-task" onClick={() => setEditing({ phase: ph.key })}>
                  <Icon name="plus" stroke={2} />{t('tasks.add_here')}
                </button>
              )}
            </Card>
          );
        })}
      </div>
      {editing && (
        <TaskForm task={editing !== 'new' && 'id' in editing ? editing : null}
          initialPhase={editing !== 'new' && !('id' in editing) ? editing.phase : undefined}
          phases={phases.map((p) => p.key)} onClose={() => setEditing(null)} />
      )}
      {renaming !== null && <PhaseRename from={renaming} onClose={() => setRenaming(null)} />}
      {op && <Fab label={t('tasks.add')} onClick={() => setEditing('new')} />}
    </div>
  );
}

const NEW_PHASE = '__new_phase__';

function TaskForm({ task, phases, initialPhase, onClose }: {
  task: Task | null; phases: string[]; initialPhase?: string; onClose: () => void;
}) {
  const { t, run, data } = useStore();
  const [label, setLabel] = useState(task?.label ?? '');
  // A new task starts in the last phase; with no phases yet, it starts with a new one.
  const [phase, setPhase] = useState(task ? task.phase : initialPhase ?? phases[phases.length - 1] ?? NEW_PHASE);
  const [newPhase, setNewPhase] = useState('');
  const [due, setDue] = useState(task?.due_date ?? '');
  const categories = data?.categories ?? [];
  const [cat, setCat] = useState(task?.category_id && categories.some((c) => c.id === task.category_id) ? task.category_id : '');
  const [note, setNote] = useState(task?.note ?? '');
  const options = task && !phases.includes(task.phase) ? [...phases, task.phase] : phases;
  const adding = phase === NEW_PHASE;
  const [confirmNode, ask] = useConfirm();
  return (
    <FormSheet title={task ? t('tasks.edit') : t('tasks.add')} onClose={onClose}
      extra={task && (
        <Button variant="danger" icon="trash" onClick={async () => {
          if (!(await ask(t('tasks.delete_confirm')))) return;
          const r = await run((tok) => api.remove(tok, 'task', task.id), 'common.deleted');
          if (r.ok) onClose();
        }}>{t('common.delete')}</Button>
      )}
      onSubmit={async () => (await run((tok) => api.save(tok, 'task',
        { id: task?.id, label, phase: adding ? newPhase.trim() : phase, due_date: due, category_id: cat, note }), 'common.saved')).ok}>
      <Field label={t('tasks.label')}>{(id) =>
        <input id={id} value={label} required maxLength={160} autoFocus onChange={(e) => setLabel(e.target.value)} />}
      </Field>
      <Field label={t('tasks.phase')}>{(id) =>
        <select id={id} value={phase} onChange={(e) => setPhase(e.target.value)}>
          {options.map((p) => <option key={p} value={p}>{p || t('tasks.other')}</option>)}
          <option value={NEW_PHASE}>{t('tasks.new_phase')}</option>
        </select>}
      </Field>
      {adding && (
        <Field label={t('tasks.new_phase_name')}>{(id) =>
          <input id={id} value={newPhase} required maxLength={60} placeholder={t('tasks.phase_ph')}
            autoFocus={phases.length > 0} onChange={(e) => setNewPhase(e.target.value)} />}
        </Field>
      )}
      <Field label={`${t('tasks.due')} (${t('common.optional')})`} hint={t('tasks.due_hint')}>{(id) =>
        <input id={id} type="date" value={due} onChange={(e) => setDue(e.target.value)} />}
      </Field>
      <Field label={`${t('tasks.budget_line')} (${t('common.optional')})`} hint={t('tasks.budget_line_hint')}>{(id) =>
        <select id={id} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">{t('tasks.no_line')}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>}
      </Field>
      <Field label={`${t('tasks.note')} (${t('common.optional')})`} hint={t('tasks.note_hint')}>{(id) =>
        <input id={id} value={note} maxLength={160} placeholder={t('tasks.note_ph')} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {confirmNode}
    </FormSheet>
  );
}

function PhaseRename({ from, onClose }: { from: string; onClose: () => void }) {
  const { t, run } = useStore();
  const [name, setName] = useState(from);
  return (
    <FormSheet title={t('tasks.rename_phase')} onClose={onClose}
      onSubmit={async () => {
        if (name.trim() === from) return true;
        return (await run((tok) => api.renamePhase(tok, from, name), 'common.saved')).ok;
      }}>
      <Field label={t('tasks.phase_name')}>{(id) =>
        <input id={id} value={name} required maxLength={60} autoFocus placeholder={t('tasks.phase_ph')}
          onChange={(e) => setName(e.target.value)} />}
      </Field>
      <p className="hint">{t('tasks.rename_hint')}</p>
    </FormSheet>
  );
}
