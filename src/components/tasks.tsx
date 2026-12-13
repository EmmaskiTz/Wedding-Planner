import { useState } from 'react';
import { api } from '../lib/api';
import { shortDate } from '../lib/format';
import { useStore } from '../lib/store';
import type { Task } from '../lib/types';
import { DaysBadge } from './shared';
import { Icon, IconButton } from './ui';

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
 * One checklist line: a tick operators can tap, the label, and for an open
 * task the days to its due date (or the day it was done, when asked).
 */
export function TaskRow({ task, onToggle, onEdit, showDoneDate }: {
  task: Task; onToggle?: (task: Task) => void; onEdit?: (task: Task) => void; showDoneDate?: boolean;
}) {
  const { t, lang } = useStore();
  const body = (
    <>
      <span className="tick" role={onToggle ? undefined : 'img'} aria-label={onToggle ? undefined : task.done ? 'done' : 'open'}>
        {task.done && <Icon name="check" size={13} />}
      </span>
      <span className="task-text">
        <span className="task-label">{task.label}</span>
        {!task.done && task.due_date && <DaysBadge date={task.due_date} />}
        {task.done && showDoneDate && task.done_at && (
          <span className="task-sub">{t('tasks.done_on', { date: shortDate(task.done_at, lang) })}</span>
        )}
      </span>
    </>
  );
  return (
    <li className={task.done ? 'task done' : 'task'}>
      {onToggle ? (
        <button type="button" className="task-toggle" aria-pressed={task.done} onClick={() => onToggle(task)}>{body}</button>
      ) : (
        <div className="task-toggle">{body}</div>
      )}
      {onEdit && <IconButton icon="edit" label={t('tasks.edit')} onClick={() => onEdit(task)} />}
    </li>
  );
}
