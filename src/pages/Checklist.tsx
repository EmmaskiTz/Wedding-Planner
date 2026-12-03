import { useState } from 'react';
import { Bar, Button, Card, Empty, Field, FormSheet, Icon, IconButton, useConfirm } from '../components/ui';
import { api } from '../lib/api';
import { pct } from '../lib/format';
import { useStore } from '../lib/store';
import type { Task } from '../lib/types';

export function Checklist() {
  const { data, op, t, run } = useStore();
  const [editing, setEditing] = useState<Task | 'new' | null>(null);
  // Show a tick at once; the server copy replaces it on the next refresh.
  const [pending, setPending] = useState<Record<string, boolean>>({});
  if (!data) return null;

  const tasks = data.tasks.map((x) => (x.id in pending ? { ...x, done: pending[x.id] } : x));
  const done = tasks.filter((x) => x.done).length;
  const phases: { name: string; items: Task[] }[] = [];
  for (const task of tasks) {
    const name = task.phase || t('tasks.other');
    let ph = phases.find((p) => p.name === name);
    if (!ph) phases.push((ph = { name, items: [] }));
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
          <Card key={ph.name} className="phase">
            <h2 className="phase-title">{ph.name}</h2>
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
        <TaskForm task={editing === 'new' ? null : editing} phases={[...new Set(data.tasks.map((x) => x.phase).filter(Boolean))]}
          onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function TaskForm({ task, phases, onClose }: { task: Task | null; phases: string[]; onClose: () => void }) {
  const { t, run } = useStore();
  const [label, setLabel] = useState(task?.label ?? '');
  const [phase, setPhase] = useState(task?.phase ?? phases[phases.length - 1] ?? '');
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
      onSubmit={async () => (await run((tok) => api.save(tok, 'task', { id: task?.id, label, phase }), 'common.saved')).ok}>
      <Field label={t('tasks.label')}>{(id) =>
        <input id={id} value={label} required maxLength={160} autoFocus onChange={(e) => setLabel(e.target.value)} />}
      </Field>
      <Field label={t('tasks.phase')}>{(id) =>
        <>
          <input id={id} value={phase} maxLength={60} list={`${id}-list`} placeholder={t('tasks.phase_ph')}
            onChange={(e) => setPhase(e.target.value)} />
          <datalist id={`${id}-list`}>{phases.map((p) => <option key={p} value={p} />)}</datalist>
        </>}
      </Field>
      {confirmNode}
    </FormSheet>
  );
}
