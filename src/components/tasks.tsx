import { useId, useState } from 'react';
import { api } from '../lib/api';
import { dayMonth, money } from '../lib/format';
import { useStore } from '../lib/store';
import type { Category, Task } from '../lib/types';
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

/** "Catering · TZS 12,250,000 planned", or what is left once spending starts. */
export function lineText(c: Category, t: ReturnType<typeof useStore>['t']): string {
  const left = c.planned - c.spent;
  const what = c.spent > 0
    ? left >= 0 ? t('tasks.line_left', { amount: money(left) }) : t('tasks.line_over', { amount: money(-left) })
    : c.planned > 0 ? t('tasks.line_planned', { amount: money(c.planned) }) : t('tasks.line_none');
  return `${c.name} · ${what}`;
}

/**
 * One checklist line: a tick operators can tap, the label, and under it the
 * days to its due date or the day it was done. Viewers see the tick greyed.
 */
export function TaskRow({ task, onToggle, onEdit, phase }: {
  task: Task; onToggle?: (task: Task) => void; onEdit?: (task: Task) => void; phase?: string;
}) {
  const { t, lang, data } = useStore();
  const id = useId();
  const cat = !task.done && task.category_id ? data?.categories.find((c) => c.id === task.category_id) : undefined;
  const sub = task.done
    ? task.done_at ? <span className="task-sub">{t('tasks.done_on', { date: dayMonth(task.done_at, lang) })}</span> : null
    : task.due_date ? <DaysBadge date={task.due_date} /> : null;
  return (
    <li className={`task ${task.done ? 'done' : ''} ${phase ? 'task-row' : ''}`}>
      <input id={id} type="checkbox" className="cb" checked={task.done} disabled={!onToggle}
        onChange={() => onToggle?.(task)} />
      <div className="task-text">
        <label htmlFor={id} className="task-label">{task.label}</label>
        {!phase && (sub || cat) && (
          <span className="task-meta">
            {cat && <span className="task-sub task-line">{lineText(cat, t)}</span>}
            {sub}
          </span>
        )}
      </div>
      {phase && <Pill tone="tan">{phase}</Pill>}
      {onEdit && <IconButton icon="edit" label={t('tasks.edit')} plain className="task-edit" onClick={() => onEdit(task)} />}
    </li>
  );
}
