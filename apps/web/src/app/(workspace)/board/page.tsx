'use client';

import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPriority,
  type TaskStatus,
} from '@workloop/shared';
import { CheckCircle2, LayoutGrid, List, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useKeyboard } from '@/components/keyboard-provider';
import { useLocale } from '@/components/locale-provider';
import {
  formatDateShort,
  formatDateTimeFull,
  formatDueShort,
  PriorityText,
  StatusBadge,
  TagPill,
} from '@/components/task-badges';
import { useWorkspace } from '@/components/workspace-context';
import { cn } from '@/lib/cn';

export default function BoardPage() {
  const { tasks, projects, tags, openTask, updateTaskStatus } = useWorkspace();
  const { t, dateLocale } = useLocale();
  const { singleKeyEnabled } = useKeyboard();

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | ''>('');

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (projectFilter && task.projectId !== projectFilter) return false;
      if (priorityFilter && task.priority !== priorityFilter) return false;
      if (tagFilter && !task.tags.some((tag) => tag.id === tagFilter)) return false;
      if (q) {
        const hay = `${task.title} ${task.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, projectFilter, priorityFilter, tagFilter, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
            {t.board.title}
          </h1>
          <p className="text-xs text-[var(--wl-muted)]">{t.board.subtitle}</p>
        </div>

        <div className="inline-flex rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition',
              viewMode === 'kanban'
                ? 'bg-[var(--wl-elevated)] text-[var(--wl-text)]'
                : 'text-[var(--wl-muted)]',
            )}
          >
            <LayoutGrid className="size-3.5" />
            {t.common.kanban}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition',
              viewMode === 'list'
                ? 'bg-[var(--wl-elevated)] text-[var(--wl-text)]'
                : 'text-[var(--wl-muted)]',
            )}
          >
            <List className="size-3.5" />
            {t.common.list}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-[var(--wl-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.board.filterPlaceholder}
            className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] py-1.5 pr-8 pl-8 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
          />
          {singleKeyEnabled && search === '' && (
            <kbd
              aria-hidden="true"
              className="mono-num pointer-events-none absolute top-1.5 right-2 rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1 py-0.5 text-[10px] font-medium text-[var(--wl-muted)]"
            >
              /
            </kbd>
          )}
        </div>

        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none"
        >
          <option value="">{t.common.allProjects}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none"
        >
          <option value="">{t.common.allTags}</option>
          {tags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | '')}
          className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none"
        >
          <option value="">{t.common.allPriorities}</option>
          {TASK_PRIORITIES.map((prio) => (
            <option key={prio} value={prio}>
              {t.priority[prio]}
            </option>
          ))}
        </select>
      </div>

      {viewMode === 'kanban' ? (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {TASK_STATUSES.map((status) => {
            const colTasks = filteredTasks.filter((task) => task.status === status);
            return (
              <div
                key={status}
                className="flex w-72 shrink-0 flex-col rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-3"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--wl-text)]">
                    {t.status[status]}
                  </span>
                  <span className="mono-num rounded bg-[var(--wl-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--wl-muted)]">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.map((task) => {
                    const due = formatDueShort(task.dueAt, dateLocale);
                    const createdShort = formatDateShort(task.createdAt, dateLocale);
                    const createdFull = formatDateTimeFull(task.createdAt, dateLocale);
                    const completedShort = formatDateShort(task.completedAt, dateLocale);
                    const completedFull = formatDateTimeFull(task.completedAt, dateLocale);
                    return (
                      <div
                        key={task.id}
                        className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-3 transition hover:border-indigo-500/40"
                      >
                        <button
                          type="button"
                          onClick={() => openTask(task.id)}
                          className="w-full text-left"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-medium leading-snug text-[var(--wl-text)]">
                              {task.title}
                            </p>
                            {task.currentRoundNumber > 0 && (
                              <span className="mono-num shrink-0 rounded border border-[var(--wl-border)] px-1 text-[10px] text-[var(--wl-muted)]">
                                v{task.currentRoundNumber}
                              </span>
                            )}
                          </div>
                        </button>

                        {task.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {task.tags.slice(0, 3).map((tag) => (
                              <TagPill key={tag.id} tag={tag} />
                            ))}
                          </div>
                        )}

                        <div className="mono-num mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-[var(--wl-muted)]">
                          {createdShort && (
                            <span title={createdFull ?? undefined}>
                              {t.common.created} {createdShort}
                            </span>
                          )}
                          {due && (
                            <span
                              title={due.fullLabel}
                              className={cn(
                                due.isOverdue && task.status !== 'done'
                                  ? 'text-red-600 dark:text-red-400'
                                  : undefined,
                              )}
                            >
                              {t.common.due} {due.label}
                            </span>
                          )}
                          {task.status === 'done' && completedShort && (
                            <span
                              title={completedFull ?? undefined}
                              className="text-emerald-600 dark:text-emerald-400"
                            >
                              {t.common.completed} {completedShort}
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--wl-border)] pt-2">
                          <div className="flex items-center gap-2">
                            <PriorityText priority={task.priority} />
                          </div>

                          <div className="flex items-center gap-1">
                            <select
                              aria-label={t.board.moveStatusAria}
                              value={task.status}
                              onChange={(e) =>
                                updateTaskStatus(task.id, e.target.value as TaskStatus)
                              }
                              className="rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1 py-0.5 text-[10px] text-[var(--wl-muted)] outline-none"
                            >
                              {TASK_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {t.status[s]}
                                </option>
                              ))}
                            </select>
                            {task.status !== 'done' && (
                              <button
                                type="button"
                                onClick={() => updateTaskStatus(task.id, 'done')}
                                title={t.common.markAsDone}
                                className="rounded p-1 text-[var(--wl-muted)] hover:bg-emerald-500/15 hover:text-emerald-600 dark:hover:text-emerald-400"
                              >
                                <CheckCircle2 className="size-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--wl-border)] text-[11px] text-[var(--wl-muted)]">
                <th className="px-4 py-2.5 font-medium">{t.common.task}</th>
                <th className="px-3 py-2.5 font-medium">{t.common.status}</th>
                <th className="px-3 py-2.5 font-medium">{t.common.priority}</th>
                <th className="px-3 py-2.5 font-medium">{t.common.tags}</th>
                <th className="px-3 py-2.5 font-medium">{t.common.created}</th>
                <th className="px-3 py-2.5 font-medium">{t.common.due}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t.common.action}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--wl-border)]">
              {filteredTasks.map((task) => {
                const due = formatDueShort(task.dueAt, dateLocale);
                const createdShort = formatDateShort(task.createdAt, dateLocale);
                const createdFull = formatDateTimeFull(task.createdAt, dateLocale);
                return (
                  <tr key={task.id} className="hover:bg-[var(--wl-bg)]">
                    <td className="px-4 py-2.5 font-medium text-[var(--wl-text)]">
                      <button
                        type="button"
                        onClick={() => openTask(task.id)}
                        className="text-left hover:text-indigo-600 dark:hover:text-indigo-400"
                      >
                        {task.title}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={task.status} />
                    </td>
                    <td className="px-3 py-2.5">
                      <PriorityText priority={task.priority} />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {task.tags.map((tag) => (
                          <TagPill key={tag.id} tag={tag} />
                        ))}
                      </div>
                    </td>
                    <td
                      title={createdFull ?? undefined}
                      className="mono-num px-3 py-2.5 text-[11px] text-[var(--wl-muted)]"
                    >
                      {createdShort ?? '—'}
                    </td>
                    <td
                      title={due?.fullLabel}
                      className={cn(
                        'mono-num px-3 py-2.5 text-[11px]',
                        due?.isOverdue && task.status !== 'done'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-[var(--wl-muted)]',
                      )}
                    >
                      {due?.label ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {task.status !== 'done' && (
                        <button
                          type="button"
                          onClick={() => updateTaskStatus(task.id, 'done')}
                          className="inline-flex items-center gap-1 rounded border border-[var(--wl-border)] px-2 py-1 text-[11px] text-[var(--wl-muted)] hover:border-emerald-500/40 hover:text-emerald-600"
                        >
                          <CheckCircle2 className="size-3" />
                          {t.common.done}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
