'use client';

import type { TaskDto } from '@workloop/shared';
import { ArchiveRestore, ArrowRight, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useLocale } from '@/components/locale-provider';
import {
  formatDateShort,
  formatDateTimeFull,
  StatusBadge,
  TagPill,
} from '@/components/task-badges';
import { useWorkspace } from '@/components/workspace-context';

export default function ArchivePage() {
  const { archivedTasks, openTask, restoreTask } = useWorkspace();
  const { t, dateLocale } = useLocale();
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [restoredTitle, setRestoredTitle] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  async function handleRestore(task: TaskDto) {
    setRestoringId(task.id);
    setRestoredTitle(null);
    setRestoreError(null);
    try {
      await restoreTask(task.id, 'backlog');
      setRestoredTitle(task.title);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : t.archive.errRestore);
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
          {t.archive.title}
        </h1>
        <p className="text-xs text-[var(--wl-muted)]">{t.archive.subtitle}</p>
      </div>

      {restoredTitle && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          <span>{t.archive.restoredNotice(restoredTitle)}</span>
          <Link
            href="/board"
            className="inline-flex items-center gap-1 font-medium underline underline-offset-2 hover:opacity-80"
          >
            {t.archive.viewOnBoard}
            <ArrowRight className="size-3" />
          </Link>
        </div>
      )}

      {restoreError && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
          {restoreError}
        </p>
      )}

      {archivedTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--wl-border)] bg-[var(--wl-surface)] px-6 py-12 text-center">
          <ArchiveRestore className="mb-2 size-6 text-[var(--wl-muted)]" />
          <p className="text-sm font-medium text-[var(--wl-text)]">{t.archive.emptyTitle}</p>
          <p className="mt-1 text-xs text-[var(--wl-muted)]">{t.archive.emptySubtitle}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {archivedTasks.map((task) => {
            const isRestoring = restoringId === task.id;
            return (
              <div
                key={task.id}
                className="flex flex-col gap-3 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] px-4 py-3 transition hover:border-indigo-500/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <button
                  type="button"
                  onClick={() => openTask(task.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-sm font-medium text-[var(--wl-text)] hover:text-indigo-600 dark:hover:text-indigo-400">
                    {task.title}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <StatusBadge status={task.status} />
                    {task.projectName && (
                      <span className="text-xs text-[var(--wl-muted)]">{task.projectName}</span>
                    )}
                    {task.tags.map((tag) => (
                      <TagPill key={tag.id} tag={tag} />
                    ))}
                  </div>
                </button>

                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 sm:justify-end">
                  <div className="mono-num flex flex-col items-start gap-0.5 text-[11px] text-[var(--wl-muted)] sm:items-end">
                    <span title={formatDateTimeFull(task.completedAt, dateLocale) ?? undefined}>
                      {t.common.completed}: {formatDateShort(task.completedAt, dateLocale) ?? '—'}
                    </span>
                    <span title={formatDateTimeFull(task.createdAt, dateLocale) ?? undefined}>
                      {t.common.created}: {formatDateShort(task.createdAt, dateLocale) ?? '—'}
                    </span>
                    {task.archivedAt && formatDateShort(task.archivedAt, dateLocale) && (
                      <span title={formatDateTimeFull(task.archivedAt, dateLocale) ?? undefined}>
                        {t.common.archivedAt}: {formatDateShort(task.archivedAt, dateLocale)}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => void handleRestore(task)}
                    aria-label={t.archive.restoreAria(task.title)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--wl-text)] transition hover:border-indigo-500/40 hover:text-indigo-600 disabled:opacity-50 dark:hover:text-indigo-300"
                  >
                    <RotateCcw className="size-3.5" />
                    {isRestoring ? t.archive.restoring : t.archive.restore}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
