import { useState } from 'react';
import { Bar, Button, Card, Empty, Field, FormSheet, Icon, IconButton, useConfirm } from '../components/ui';
import { api } from '../lib/api';
import { pct } from '../lib/format';
import { useStore } from '../lib/store';
import type { Task } from '../lib/types';

export function Checklist() {
  const { data, op, t, run } = useStore();
  const [editing, setEditing] = useState<Task | 'new' | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  // Show a tick at once; the server copy replaces it on the next refresh.
  const [pending, setPending] = useState<Record<string, boolean>>({});
  if (!data) return null;

  const tasks = data.tasks.map((x) => (x.id in pending ? { ...x, done: pending[x.id] } : x));
  const done = tasks.filter((x) => x.done).length;
  // Phases come from the tasks, in checklist order. `key` is the stored name ('' for none).
  const phases: { key: string; name: string; items: Task[] }[] = [];
  for (const task of tasks) {
    const key = task.phase;
    let ph = phases.find((p) => p.key === key);
    if (!ph) phases.push((ph = { key, name: key || t('tasks.other'), items: [] }));
    ph.items.push(task);
  }

  const toggle = async (task: Task) => {
    setPending((p) => ({ ...p, [task.id]: !task.done }));
    await run((tok) => api.save(tok, 'task', { id: task.id, done: !task.done }));
    setPending((p) => {
      const next = { ...p };
      delete next[task.id];
      return next;
    });
  };

  return (
    <div className="page">
      <div className="progress-head">
        <span>{t('tasks.progress', { done, total: tasks.length, pct: pct(done, tasks.length) })}</span>
        <Bar value={pct(done, tasks.length)} color="var(--gold)" />
      </div>
      {op && <Button icon="plus" variant="gold" onClick={() => setEditing('new')}>{t('tasks.add')}</Button>}
      {tasks.length === 0 && <Empty>{t('tasks.empty')}</Empty>}
      <div className="phase-grid">
        {phases.map((ph) => (
          <Card key={ph.key} className="phase">
            <div className="phase-head">
              <h2 className="phase-title">{ph.name}</h2>
              {op && <IconButton icon="edit" label={`${t('tasks.rename_phase')}: ${ph.name}`} onClick={() => setRenaming(ph.key)} />}
            </div>
            <ul className="task-list">
              {ph.items.map((task) => (
                <li key={task.id} className={task.done ? 'task done' : 'task'}>
                  {op ? (
                    <button type="button" className="task-toggle" aria-pressed={task.done} onClick={() => toggle(task)}>
                      <span className="tick">{task.done && <Icon name="check" size={13} />}</span>
                      <span className="task-label">{task.label}</span>
                    </button>
                  ) : (
                    <div className="task-toggle">
                      <span className="tick" role="img" aria-label={task.done ? 'done' : 'open'}>{task.done && <Icon name="check" size={13} />}</span>
                      <span className="task-label">{task.label}</span>
                    </div>
                  )}
                  {op && <IconButton icon="edit" label={t('tasks.edit')} onClick={() => setEditing(task)} />}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      {editing && (
        <TaskForm task={editing === 'new' ? null : editing} phases={phases.map((p) => p.key)}
          onClose={() => setEditing(null)} />
      )}
      {renaming !== null && <PhaseRename from={renaming} onClose={() => setRenaming(null)} />}
    </div>
  );
}

const NEW_PHASE = '__new_phase__';

function TaskForm({ task, phases, onClose }: { task: Task | null; phases: string[]; onClose: () => void }) {
  const { t, run } = useStore();
  const [label, setLabel] = useState(task?.label ?? '');
  // A new task starts in the last phase; with no phases yet, it starts with a new one.
  const [phase, setPhase] = useState(task ? task.phase : phases[phases.length - 1] ?? NEW_PHASE);
  const [newPhase, setNewPhase] = useState('');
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
        { id: task?.id, label, phase: adding ? newPhase.trim() : phase }), 'common.saved')).ok}>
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
