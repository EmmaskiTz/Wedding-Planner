import { useId, useState } from 'react';
import { api } from '../lib/api';
import { dayMonth } from '../lib/format';
import { useStore } from '../lib/store';
import type { Task } from '../lib/types';
import { DaysBadge } from './shared';
import { IconButton, Pill } from './ui';

/**
 * The checklist with any tick just tapped already applied, and the tap
 * handler. The server copy replaces the tick on the next refresh.
 */
export function useTaskToggle(source: Task[]) {
  const { run } = useStore();
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const tasks = source.map((x) => (x.id in pending ? { ...x, done: pending[x.id] } : x));
  const toggle = async (task: Task) => {
    setPending((p) => ({ ...p, [task.id]: !task.done }));
    await run((tok) => api.save(tok, 'task', { id: task.id, done: !task.done }));
    setPending((p) => {
      const next = { ...p };
      delete next[task.id];
      return next;
    });
  };
  return { tasks, toggle };
}

/** Open tasks first by due date (undated last), keeping checklist order otherwise. */
export function byDue(a: Task, b: Task): number {
  if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
  if (a.due_date) return -1;
  if (b.due_date) return 1;
  return 0;
}

/** Most recently completed first. */
export function byDoneAt(a: Task, b: Task): number {
  return (b.done_at ?? '').localeCompare(a.done_at ?? '');
}

/**
 * One checklist line: a tick operators can tap, the label, and under it the
 * days to its due date or the day it was done. Viewers see the tick greyed.
 */
export function TaskRow({ task, onToggle, onEdit, phase }: {
  task: Task; onToggle?: (task: Task) => void; onEdit?: (task: Task) => void; phase?: string;
}) {
  const { t, lang } = useStore();
  const id = useId();
  const sub = task.done
    ? task.done_at ? <span className="task-sub">{t('tasks.done_on', { date: dayMonth(task.done_at, lang) })}</span> : null
    : task.due_date ? <DaysBadge date={task.due_date} /> : null;
  return (
    <li className={`task ${task.done ? 'done' : ''} ${phase ? 'task-row' : ''}`}>
      <input id={id} type="checkbox" className="cb" checked={task.done} disabled={!onToggle}
        onChange={() => onToggle?.(task)} />
      <div className="task-text">
        <label htmlFor={id} className="task-label">{task.label}</label>
        {sub && !phase && <span className="task-meta">{sub}</span>}
      </div>
      {phase && <Pill tone="tan">{phase}</Pill>}
      {onEdit && <IconButton icon="edit" label={t('tasks.edit')} plain className="task-edit" onClick={() => onEdit(task)} />}
    </li>
  );
}
