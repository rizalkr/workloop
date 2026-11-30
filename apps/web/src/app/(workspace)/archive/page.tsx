'use client';

import { ArchiveRestore } from 'lucide-react';
import { useLocale } from '@/components/locale-provider';
import { StatusBadge, TagPill } from '@/components/task-badges';
import { useWorkspace } from '@/components/workspace-context';

export default function ArchivePage() {
  const { archivedTasks, openTask } = useWorkspace();
  const { t } = useLocale();

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
          {t.archive.title}
        </h1>
        <p className="text-xs text-[var(--wl-muted)]">{t.archive.subtitle}</p>
      </div>

      {archivedTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--wl-border)] bg-[var(--wl-surface)] px-6 py-12 text-center">
          <ArchiveRestore className="mb-2 size-6 text-[var(--wl-muted)]" />
          <p className="text-sm font-medium text-[var(--wl-text)]">{t.archive.emptyTitle}</p>
          <p className="mt-1 text-xs text-[var(--wl-muted)]">{t.archive.emptySubtitle}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {archivedTasks.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => openTask(task.id)}
              className="flex w-full items-center justify-between gap-4 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] px-4 py-3 text-left transition hover:border-indigo-500/40"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[var(--wl-text)]">{task.title}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <StatusBadge status={task.status} />
                  {task.projectName && (
                    <span className="text-xs text-[var(--wl-muted)]">{task.projectName}</span>
                  )}
                  {task.tags.map((tag) => (
                    <TagPill key={tag.id} tag={tag} />
                  ))}
                </div>
              </div>
              <span className="mono-num shrink-0 text-xs text-[var(--wl-muted)]">
                {task.completedAt ? task.completedAt.slice(0, 10) : '—'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
