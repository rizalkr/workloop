'use client';

import { formatProjectCategory, type TaskDto } from '@workloop/shared';
import { AlertCircle, CheckCircle2, Clock, GitPullRequestDraft, Plus } from 'lucide-react';
import Link from 'next/link';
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

function isTodayLocal(iso: string | null): boolean {
  if (!iso) return false;
  const date = new Date(iso);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function BentoTaskRow({ task }: { task: TaskDto }) {
  const { openTask, updateTaskStatus } = useWorkspace();
  const { t, dateLocale } = useLocale();
  const due = formatDueShort(task.dueAt, dateLocale);
  const createdShort = formatDateShort(task.createdAt, dateLocale);
  const createdFull = formatDateTimeFull(task.createdAt, dateLocale);

  return (
    <div className="group flex items-start justify-between gap-3 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2.5 transition hover:border-indigo-500/40">
      <button
        type="button"
        onClick={() => openTask(task.id)}
        className="min-w-0 flex-1 text-left"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-xs font-medium text-[var(--wl-text)] group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
            {task.title}
          </span>
          {task.currentRoundNumber > 0 && (
            <span className="mono-num rounded border border-[var(--wl-border)] px-1.5 py-0.2 text-[10px] text-[var(--wl-muted)]">
              v{task.currentRoundNumber}
            </span>
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <StatusBadge status={task.status} />
          <PriorityText priority={task.priority} />
          {due && (
            <span
              title={due.fullLabel}
              className={cn(
                'mono-num text-[11px]',
                due.isOverdue && task.status !== 'done'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-[var(--wl-muted)]',
              )}
            >
              {t.common.due} {due.label}
            </span>
          )}
          {createdShort && (
            <span
              title={createdFull ?? undefined}
              className="mono-num text-[11px] text-[var(--wl-muted)]"
            >
              {t.common.created} {createdShort}
            </span>
          )}
          {task.tags.slice(0, 3).map((tag) => (
            <TagPill key={tag.id} tag={tag} />
          ))}
        </div>
      </button>

      {task.status !== 'done' && (
        <button
          type="button"
          onClick={() => updateTaskStatus(task.id, 'done')}
          title={t.common.markAsDone}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2 py-1 text-[11px] font-medium text-[var(--wl-muted)] transition hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300"
        >
          <CheckCircle2 className="size-3.5" />
          {t.common.done}
        </button>
      )}
    </div>
  );
}

export default function TodayPage() {
  const { tasks, projects, openNewTask, openNewProject } = useWorkspace();
  const { t } = useLocale();
  const activeProjects = projects.filter((p) => !p.isArchived);
  const nowMs = Date.now();

  const openTasks = tasks.filter((task) => task.status !== 'done');
  const overdueTasks = openTasks.filter(
    (task) => task.dueAt !== null && new Date(task.dueAt).getTime() < nowMs,
  );
  const dueTodayTasks = openTasks.filter((task) => {
    if (!task.dueAt) return false;
    return isTodayLocal(task.dueAt) && new Date(task.dueAt).getTime() >= nowMs;
  });
  const needsRevisionTasks = openTasks.filter(
    (task) => task.status === 'revision_needed' || (task.openRevisionItemsCount ?? 0) > 0,
  );
  const doneCount = tasks.filter((task) => task.status === 'done').length;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
            {t.today.title}
          </h1>
          <p className="text-xs text-[var(--wl-muted)]">{t.today.subtitle}</p>
        </div>
      </div>

      {/* Bento Metric Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
            {t.today.metricOverdue}
          </p>
          <p className="mono-num mt-1 text-2xl font-semibold text-red-600 dark:text-red-400">
            {overdueTasks.length}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
            {t.today.metricDueToday}
          </p>
          <p className="mono-num mt-1 text-2xl font-semibold text-indigo-600 dark:text-indigo-400">
            {dueTodayTasks.length}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
            {t.today.metricNeedsRevision}
          </p>
          <p className="mono-num mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-400">
            {needsRevisionTasks.length}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
            {t.today.metricActiveDone}
          </p>
          <p className="mono-num mt-1 text-2xl font-semibold text-[var(--wl-text)]">
            {openTasks.length} <span className="text-sm text-[var(--wl-muted)]">/ {doneCount}</span>
          </p>
        </div>
      </div>

      {/* Light Bento Action Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--wl-text)]">
              <AlertCircle className="size-4 text-red-500" />
              {t.today.metricOverdue}
            </h2>
            <span className="mono-num text-xs text-[var(--wl-muted)]">{overdueTasks.length}</span>
          </div>
          <div className="space-y-2">
            {overdueTasks.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--wl-border)] p-4 text-xs text-[var(--wl-muted)]">
                {t.today.emptyOverdue}
              </p>
            ) : (
              overdueTasks.map((task) => <BentoTaskRow key={task.id} task={task} />)
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--wl-text)]">
              <Clock className="size-4 text-indigo-500" />
              {t.today.sectionDueToday}
            </h2>
            <span className="mono-num text-xs text-[var(--wl-muted)]">{dueTodayTasks.length}</span>
          </div>
          <div className="space-y-2">
            {dueTodayTasks.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--wl-border)] p-4 text-xs text-[var(--wl-muted)]">
                <p>{t.today.emptyDueToday}</p>
                <button
                  type="button"
                  onClick={() => openNewTask()}
                  className="mt-2 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {t.today.addTaskToday}
                </button>
              </div>
            ) : (
              dueTodayTasks.map((task) => <BentoTaskRow key={task.id} task={task} />)
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4 lg:col-span-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--wl-text)]">
              <GitPullRequestDraft className="size-4 text-amber-500" />
              {t.today.sectionRevisions}
            </h2>
            <span className="mono-num text-xs text-[var(--wl-muted)]">
              {needsRevisionTasks.length}
            </span>
          </div>
          <div className="space-y-2">
            {needsRevisionTasks.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--wl-border)] p-4 text-xs text-[var(--wl-muted)]">
                {t.today.emptyRevisions}
              </p>
            ) : (
              needsRevisionTasks.map((task) => <BentoTaskRow key={task.id} task={task} />)
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--wl-text)]">{t.common.projects}</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openNewProject}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                <Plus className="size-3" />
                {t.common.new}
              </button>
              <Link
                href="/projects"
                className="text-[11px] font-medium text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
              >
                {t.today.viewAll}
              </Link>
            </div>
          </div>

          <div className="space-y-2">
            {activeProjects.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--wl-border)] p-4 text-xs text-[var(--wl-muted)]">
                <p>{t.today.emptyProjects}</p>
                <button
                  type="button"
                  onClick={openNewProject}
                  className="mt-2 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {t.today.createProject}
                </button>
              </div>
            ) : (
              activeProjects.map((project) => {
                const count = openTasks.filter((task) => task.projectId === project.id).length;
                return (
                  <Link
                    key={project.id}
                    href={`/projects/${project.id}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs transition hover:border-indigo-500/40"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-[var(--wl-text)]">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: project.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium">{project.name}</span>
                      <span className="shrink-0 text-[10px] text-[var(--wl-muted)]">
                        {formatProjectCategory(project.category)}
                      </span>
                    </span>
                    <span className="mono-num shrink-0 text-[11px] text-[var(--wl-muted)]">
                      {count}
                    </span>
                  </Link>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
