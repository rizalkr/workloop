'use client';

import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskDto,
  type TaskPriority,
  type TaskStatus,
} from '@workloop/shared';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  GripVertical,
  LayoutGrid,
  List,
  Search,
  X,
} from 'lucide-react';
import { useMemo, useState, type DragEvent, type KeyboardEvent } from 'react';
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
import {
  computeDropPosition,
  getAdjacentStatus,
  sortColumnTasks,
} from '@/lib/kanban-order';

interface DropTarget {
  status: TaskStatus;
  index: number;
}

export default function BoardPage() {
  const { tasks, projects, tags, openTask, updateTaskStatus } = useWorkspace();
  const { t, dateLocale } = useLocale();
  const { singleKeyEnabled } = useKeyboard();

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | ''>('');
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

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

  const fullColumns = useMemo(() => {
    const map = {} as Record<TaskStatus, TaskDto[]>;
    for (const status of TASK_STATUSES) {
      map[status] = sortColumnTasks(tasks.filter((task) => task.status === status));
    }
    return map;
  }, [tasks]);

  const filteredColumns = useMemo(() => {
    const map = {} as Record<TaskStatus, TaskDto[]>;
    for (const status of TASK_STATUSES) {
      map[status] = sortColumnTasks(filteredTasks.filter((task) => task.status === status));
    }
    return map;
  }, [filteredTasks]);

  function resolveFullTargetIndex(
    targetStatus: TaskStatus,
    draggedTaskId: string,
    targetFilteredIndex: number,
  ): number {
    const fullSiblings = fullColumns[targetStatus].filter((item) => item.id !== draggedTaskId);
    const visibleSiblings = filteredColumns[targetStatus].filter((item) => item.id !== draggedTaskId);

    if (visibleSiblings.length === 0) {
      return fullSiblings.length;
    }

    const clampedVisible = Math.max(0, Math.min(targetFilteredIndex, visibleSiblings.length));
    if (clampedVisible >= visibleSiblings.length) {
      const lastVisible = visibleSiblings[visibleSiblings.length - 1];
      const idxInFull = fullSiblings.findIndex((item) => item.id === lastVisible.id);
      return idxInFull >= 0 ? idxInFull + 1 : fullSiblings.length;
    }

    const anchor = visibleSiblings[clampedVisible];
    const idxInFull = fullSiblings.findIndex((item) => item.id === anchor.id);
    return idxInFull >= 0 ? idxInFull : clampedVisible;
  }

  function restoreHandleFocus(taskId: string) {
    if (typeof window === 'undefined') return;
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(`[data-drag-handle="${taskId}"]`)?.focus();
    });
  }

  async function handleQuickStatusChange(taskId: string, nextStatus: TaskStatus) {
    setMoveError(null);
    try {
      await updateTaskStatus(taskId, nextStatus);
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : t.board.errMoveTask);
    }
  }

  async function handleMoveTask(
    taskId: string,
    targetStatus: TaskStatus,
    targetFilteredIndex: number,
    options?: { restoreFocus?: boolean },
  ) {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;

    const visibleInTarget = filteredColumns[targetStatus];
    if (task.status === targetStatus) {
      const currentFilteredIndex = visibleInTarget.findIndex((item) => item.id === taskId);
      const normalizedTarget =
        currentFilteredIndex >= 0 && targetFilteredIndex > currentFilteredIndex
          ? targetFilteredIndex - 1
          : targetFilteredIndex;
      if (currentFilteredIndex === normalizedTarget) {
        return;
      }
      const fullTargetIndex = resolveFullTargetIndex(targetStatus, taskId, normalizedTarget);
      const { position, rebalanced } = computeDropPosition(
        fullColumns[targetStatus],
        taskId,
        fullTargetIndex,
      );
      setMoveError(null);
      try {
        await updateTaskStatus(taskId, targetStatus, { position, rebalance: rebalanced });
        setAnnouncement(
          t.board.movedAnnouncement(task.title, t.status[targetStatus], normalizedTarget + 1),
        );
        if (options?.restoreFocus) {
          restoreHandleFocus(taskId);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : t.board.errMoveTask;
        setMoveError(message);
        setAnnouncement(message);
      }
      return;
    }

    const fullTargetIndex = resolveFullTargetIndex(targetStatus, taskId, targetFilteredIndex);
    const { position, rebalanced } = computeDropPosition(
      fullColumns[targetStatus],
      taskId,
      fullTargetIndex,
    );
    const clampedAnnouncementPos = Math.max(
      1,
      Math.min(targetFilteredIndex + 1, visibleInTarget.length + 1),
    );
    setMoveError(null);
    try {
      await updateTaskStatus(taskId, targetStatus, { position, rebalance: rebalanced });
      setAnnouncement(
        t.board.movedAnnouncement(task.title, t.status[targetStatus], clampedAnnouncementPos),
      );
      if (options?.restoreFocus) {
        restoreHandleFocus(taskId);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : t.board.errMoveTask;
      setMoveError(message);
      setAnnouncement(message);
    }
  }

  async function handleCardStepMove(
    task: TaskDto,
    colTasks: TaskDto[],
    colIndex: number,
    direction: 'up' | 'down',
    restoreFocus = false,
  ) {
    const nextIndex = direction === 'up' ? colIndex - 1 : colIndex + 1;
    if (nextIndex < 0 || nextIndex >= colTasks.length) return;
    const rawTarget = direction === 'up' ? nextIndex : colIndex + 2;
    await handleMoveTask(task.id, task.status, rawTarget, { restoreFocus });
  }

  function handleHandleKeyDown(
    e: KeyboardEvent<HTMLButtonElement>,
    task: TaskDto,
    colTasks: TaskDto[],
    colIndex: number,
  ) {
    if (!e.altKey) return;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      void handleCardStepMove(task, colTasks, colIndex, 'up', true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      void handleCardStepMove(task, colTasks, colIndex, 'down', true);
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const targetStatus = getAdjacentStatus(
        task.status,
        e.key === 'ArrowLeft' ? 'prev' : 'next',
      );
      if (!targetStatus) return;
      const targetLen = filteredColumns[targetStatus].length;
      void handleMoveTask(task.id, targetStatus, targetLen, { restoreFocus: true });
    }
  }

  function clearDragState() {
    setDraggingTaskId(null);
    setDropTarget(null);
  }

  function handleCardDragStart(e: DragEvent<HTMLDivElement>, taskId: string) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', taskId);
    setDraggingTaskId(taskId);
    setMoveError(null);
  }

  function handleCardDragOver(
    e: DragEvent<HTMLDivElement>,
    status: TaskStatus,
    index: number,
  ) {
    if (!draggingTaskId) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    const rect = e.currentTarget.getBoundingClientRect();
    const insertAfter = e.clientY - rect.top > rect.height / 2;
    const targetIndex = insertAfter ? index + 1 : index;
    if (dropTarget?.status !== status || dropTarget.index !== targetIndex) {
      setDropTarget({ status, index: targetIndex });
    }
  }

  function handleColumnDragOver(
    e: DragEvent<HTMLDivElement>,
    status: TaskStatus,
    colLength: number,
  ) {
    if (!draggingTaskId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    if (colLength === 0) {
      if (dropTarget?.status !== status || dropTarget.index !== 0) {
        setDropTarget({ status, index: 0 });
      }
      return;
    }

    const cardEls = e.currentTarget.querySelectorAll<HTMLElement>('[data-board-card="true"]');
    const lastCard = cardEls[cardEls.length - 1];
    const isBelowLastCard = lastCard ? e.clientY > lastCard.getBoundingClientRect().bottom : true;

    if (dropTarget?.status !== status || isBelowLastCard) {
      const nextIndex = isBelowLastCard ? colLength : (dropTarget?.index ?? colLength);
      if (dropTarget?.status !== status || dropTarget.index !== nextIndex) {
        setDropTarget({ status, index: nextIndex });
      }
    }
  }

  function handleColumnDragLeave(e: DragEvent<HTMLDivElement>, status: TaskStatus) {
    if (!draggingTaskId) return;
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDropTarget((prev) => (prev?.status === status ? null : prev));
    }
  }

  function handleDropAt(e: DragEvent<HTMLDivElement>, status: TaskStatus, fallbackIndex: number) {
    e.preventDefault();
    e.stopPropagation();
    const taskId = draggingTaskId || e.dataTransfer.getData('text/plain');
    const resolvedIndex =
      dropTarget && dropTarget.status === status ? dropTarget.index : fallbackIndex;
    clearDragState();
    if (!taskId) return;
    void handleMoveTask(taskId, status, resolvedIndex);
  }

  return (
    <div className="space-y-4">
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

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

      {moveError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400"
        >
          <span>{moveError}</span>
          <button
            type="button"
            onClick={() => setMoveError(null)}
            aria-label={t.common.close}
            className="rounded p-0.5 hover:bg-red-500/15"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {viewMode === 'kanban' ? (
        <div className="space-y-2">
          <p className="text-[11px] text-[var(--wl-muted)]">{t.board.dragCardHint}</p>
          <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-4 sm:snap-none">
            {TASK_STATUSES.map((status) => {
              const colTasks = filteredColumns[status];
              const isColumnTargeted = Boolean(draggingTaskId && dropTarget?.status === status);
              return (
                <div
                  key={status}
                  onDragOver={(e) => handleColumnDragOver(e, status, colTasks.length)}
                  onDragLeave={(e) => handleColumnDragLeave(e, status)}
                  onDrop={(e) => handleDropAt(e, status, colTasks.length)}
                  className={cn(
                    'flex w-[84vw] max-w-[300px] shrink-0 snap-start flex-col rounded-xl border bg-[var(--wl-surface)] p-3 transition-colors sm:w-72',
                    isColumnTargeted
                      ? 'border-indigo-500/60 bg-indigo-500/[0.04]'
                      : 'border-[var(--wl-border)]',
                  )}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--wl-text)]">
                      {t.status[status]}
                    </span>
                    <span className="mono-num rounded bg-[var(--wl-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--wl-muted)]">
                      {colTasks.length}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col gap-2">
                    {colTasks.length === 0 ? (
                      <div
                        className={cn(
                          'flex min-h-[76px] items-center justify-center rounded-lg border border-dashed px-3 py-4 text-center text-[11px] text-[var(--wl-muted)]',
                          isColumnTargeted
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                            : 'border-[var(--wl-border)]',
                        )}
                      >
                        {isColumnTargeted ? t.board.dropHere : t.board.emptyColumn}
                      </div>
                    ) : (
                      colTasks.map((task, colIndex) => {
                        const due = formatDueShort(task.dueAt, dateLocale);
                        const createdShort = formatDateShort(task.createdAt, dateLocale);
                        const createdFull = formatDateTimeFull(task.createdAt, dateLocale);
                        const completedShort = formatDateShort(task.completedAt, dateLocale);
                        const completedFull = formatDateTimeFull(task.completedAt, dateLocale);
                        const isDragging = draggingTaskId === task.id;
                        const prevTaskId = colIndex > 0 ? colTasks[colIndex - 1]?.id : null;
                        const showDropBefore =
                          Boolean(draggingTaskId) &&
                          draggingTaskId !== task.id &&
                          prevTaskId !== draggingTaskId &&
                          dropTarget?.status === status &&
                          dropTarget.index === colIndex;
                        const showDropAfter =
                          Boolean(draggingTaskId) &&
                          draggingTaskId !== task.id &&
                          dropTarget?.status === status &&
                          dropTarget.index === colIndex + 1 &&
                          colIndex === colTasks.length - 1;

                        return (
                          <div key={task.id} className="space-y-1.5">
                            {showDropBefore && (
                              <div
                                aria-hidden="true"
                                className="h-0.5 rounded-full bg-indigo-500"
                              />
                            )}
                            <div
                              data-board-card="true"
                              draggable
                              onDragStart={(e) => handleCardDragStart(e, task.id)}
                              onDragOver={(e) => handleCardDragOver(e, status, colIndex)}
                              onDrop={(e) => handleDropAt(e, status, colIndex)}
                              onDragEnd={clearDragState}
                              className={cn(
                                'rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-3 transition hover:border-indigo-500/40',
                                isDragging && 'border-indigo-500/50 opacity-50',
                              )}
                            >
                              <div className="flex items-start gap-1.5">
                                <button
                                  type="button"
                                  data-drag-handle={task.id}
                                  aria-label={t.board.dragHandleAria(task.title)}
                                  title={t.board.dragHandleAria(task.title)}
                                  onKeyDown={(e) =>
                                    handleHandleKeyDown(e, task, colTasks, colIndex)
                                  }
                                  className="mt-0.5 shrink-0 cursor-grab rounded p-0.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)] active:cursor-grabbing"
                                >
                                  <GripVertical className="size-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openTask(task.id)}
                                  className="min-w-0 flex-1 text-left"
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
                              </div>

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

                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    disabled={colIndex === 0}
                                    onClick={() =>
                                      void handleCardStepMove(task, colTasks, colIndex, 'up')
                                    }
                                    aria-label={t.board.moveUpAria(task.title)}
                                    title={t.board.moveUpAria(task.title)}
                                    className="rounded p-1 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)] disabled:opacity-30 disabled:hover:bg-transparent"
                                  >
                                    <ArrowUp className="size-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={colIndex === colTasks.length - 1}
                                    onClick={() =>
                                      void handleCardStepMove(task, colTasks, colIndex, 'down')
                                    }
                                    aria-label={t.board.moveDownAria(task.title)}
                                    title={t.board.moveDownAria(task.title)}
                                    className="rounded p-1 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)] disabled:opacity-30 disabled:hover:bg-transparent"
                                  >
                                    <ArrowDown className="size-3" />
                                  </button>
                                  <select
                                    aria-label={t.board.moveStatusAria}
                                    value={task.status}
                                    onChange={(e) =>
                                      void handleQuickStatusChange(
                                        task.id,
                                        e.target.value as TaskStatus,
                                      )
                                    }
                                    className="ml-0.5 rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1 py-0.5 text-[10px] text-[var(--wl-muted)] outline-none"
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
                                      onClick={() => void handleQuickStatusChange(task.id, 'done')}
                                      title={t.common.markAsDone}
                                      className="rounded p-1 text-[var(--wl-muted)] hover:bg-emerald-500/15 hover:text-emerald-600 dark:hover:text-emerald-400"
                                    >
                                      <CheckCircle2 className="size-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                            {showDropAfter && (
                              <div
                                aria-hidden="true"
                                className="h-0.5 rounded-full bg-indigo-500"
                              />
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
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
                          onClick={() => void handleQuickStatusChange(task.id, 'done')}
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
