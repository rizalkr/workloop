'use client';

import { formatProjectCategory } from '@workloop/shared';
import { Archive, ArchiveRestore, FolderKanban, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useWorkspace } from '@/components/workspace-context';
import { cn } from '@/lib/cn';

export default function ProjectsPage() {
  const { projects, tasks, openNewProject, openEditProject, updateProject, deleteProject } =
    useWorkspace();

  const [filter, setFilter] = useState<'active' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeCount = useMemo(() => projects.filter((p) => !p.isArchived).length, [projects]);
  const archivedCount = useMemo(() => projects.filter((p) => p.isArchived).length, [projects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((project) => {
      if (filter === 'active' && project.isArchived) return false;
      if (filter === 'archived' && !project.isArchived) return false;
      if (q) {
        const hay = `${project.name} ${formatProjectCategory(project.category)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, filter, search]);

  async function handleToggleArchive(projectId: string, currentlyArchived: boolean) {
    setBusyId(projectId);
    setError(null);
    try {
      await updateProject(projectId, { isArchived: !currentlyArchived });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update project');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(projectId: string, name: string) {
    const confirmed = window.confirm(
      `Delete project "${name}"? Its tasks will stay in your workspace as unassigned, and any share links for this project will be removed.`,
    );
    if (!confirmed) return;

    setBusyId(projectId);
    setError(null);
    try {
      await deleteProject(projectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">Projects</h1>
          <p className="text-xs text-[var(--wl-muted)]">
            Organize tasks, recurring schedules, and shareable links by project.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewProject}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-700"
        >
          <Plus className="size-3.5" />
          New Project
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-3">
        <div className="inline-flex rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-0.5">
          <button
            type="button"
            onClick={() => setFilter('active')}
            className={cn(
              'rounded-md px-3 py-1 text-xs font-medium transition',
              filter === 'active'
                ? 'bg-[var(--wl-elevated)] text-[var(--wl-text)]'
                : 'text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
            )}
          >
            Active ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('archived')}
            className={cn(
              'rounded-md px-3 py-1 text-xs font-medium transition',
              filter === 'archived'
                ? 'bg-[var(--wl-elevated)] text-[var(--wl-text)]'
                : 'text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
            )}
          >
            Archived ({archivedCount})
          </button>
        </div>

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-[var(--wl-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter projects..."
            className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] py-1.5 pr-3 pl-8 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--wl-border)] bg-[var(--wl-surface)] p-10 text-center">
          <FolderKanban className="mx-auto size-8 text-[var(--wl-muted)] opacity-60" />
          <p className="mt-3 text-sm font-medium text-[var(--wl-text)]">No projects yet</p>
          <p className="mt-1 text-xs text-[var(--wl-muted)]">
            Create your first project to group tasks, revisions, and client share links.
          </p>
          <button
            type="button"
            onClick={openNewProject}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="size-3.5" />
            New Project
          </button>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--wl-border)] bg-[var(--wl-surface)] p-8 text-center text-xs text-[var(--wl-muted)]">
          No projects match the current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((project) => {
            const projectTasks = tasks.filter((t) => t.projectId === project.id);
            const openCount = projectTasks.filter((t) => t.status !== 'done').length;
            const doneCount = projectTasks.filter((t) => t.status === 'done').length;
            const revisionCount = projectTasks.filter(
              (t) =>
                t.status !== 'done' &&
                (t.status === 'revision_needed' || (t.openRevisionItemsCount ?? 0) > 0),
            ).length;
            const totalCount = projectTasks.length;
            const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
            const isBusy = busyId === project.id;

            return (
              <div
                key={project.id}
                className="flex flex-col justify-between rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4 transition hover:border-indigo-500/40"
              >
                <div>
                  <Link href={`/projects/${project.id}`} className="group block">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="size-3 shrink-0 rounded-full"
                          style={{ backgroundColor: project.color }}
                          aria-hidden="true"
                        />
                        <h2 className="truncate text-sm font-semibold text-[var(--wl-text)] group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                          {project.name}
                        </h2>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="rounded bg-[var(--wl-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--wl-muted)]">
                          {formatProjectCategory(project.category)}
                        </span>
                        {project.isArchived && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                            Archived
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-2.5 text-center">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-[var(--wl-muted)]">Open</p>
                      <p className="mono-num text-sm font-semibold text-[var(--wl-text)]">
                        {openCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-[var(--wl-muted)]">
                        Revisions
                      </p>
                      <p
                        className={cn(
                          'mono-num text-sm font-semibold',
                          revisionCount > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-[var(--wl-text)]',
                        )}
                      >
                        {revisionCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-[var(--wl-muted)]">Done</p>
                      <p className="mono-num text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                        {doneCount}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-[10px] text-[var(--wl-muted)]">
                      <span>Completion</span>
                      <span className="mono-num">{progressPct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wl-elevated)]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${progressPct}%`, backgroundColor: project.color }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--wl-border)] pt-3">
                  <Link
                    href={`/projects/${project.id}`}
                    className="rounded-md bg-indigo-600/10 px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-600/20 dark:text-indigo-300"
                  >
                    Open
                  </Link>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditProject(project)}
                      aria-label={`Edit ${project.name}`}
                      title="Edit project"
                      className="rounded-md border border-[var(--wl-border)] p-1.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)] disabled:opacity-50"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleArchive(project.id, project.isArchived)}
                      aria-label={project.isArchived ? `Unarchive ${project.name}` : `Archive ${project.name}`}
                      title={project.isArchived ? 'Unarchive project' : 'Archive project'}
                      className="rounded-md border border-[var(--wl-border)] p-1.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)] disabled:opacity-50"
                    >
                      {project.isArchived ? (
                        <ArchiveRestore className="size-3.5" />
                      ) : (
                        <Archive className="size-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(project.id, project.name)}
                      aria-label={`Delete ${project.name}`}
                      title="Delete project"
                      className="rounded-md border border-[var(--wl-border)] p-1.5 text-[var(--wl-muted)] hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 disabled:opacity-50 dark:hover:text-red-400"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
