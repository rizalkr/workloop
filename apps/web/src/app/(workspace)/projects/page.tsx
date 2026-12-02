'use client';

import { formatProjectCategory } from '@workloop/shared';
import { Archive, ArchiveRestore, FolderKanban, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useKeyboard } from '@/components/keyboard-provider';
import { useLocale } from '@/components/locale-provider';
import { useWorkspace } from '@/components/workspace-context';
import { cn } from '@/lib/cn';

type ArchiveFilter = 'active' | 'archived' | 'all';
type ProjectConditionFilter = '' | 'has_open' | 'has_revisions' | 'has_overdue' | 'completed';
type ProjectSort = 'default' | 'name_asc' | 'open_desc' | 'revisions_desc' | 'progress_desc' | 'progress_asc';

interface ProjectStats {
  openCount: number;
  doneCount: number;
  revisionCount: number;
  overdueCount: number;
  totalCount: number;
  progressPct: number;
}

export default function ProjectsPage() {
  const { projects, tasks, openNewProject, openEditProject, updateProject, deleteProject } =
    useWorkspace();
  const { t } = useLocale();
  const { singleKeyEnabled } = useKeyboard();

  const [filter, setFilter] = useState<ArchiveFilter>('active');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [conditionFilter, setConditionFilter] = useState<ProjectConditionFilter>('');
  const [sortBy, setSortBy] = useState<ProjectSort>('default');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeCount = useMemo(() => projects.filter((p) => !p.isArchived).length, [projects]);
  const archivedCount = useMemo(() => projects.filter((p) => p.isArchived).length, [projects]);

  const projectStatsMap = useMemo(() => {
    const nowMs = Date.now();
    const map = new Map<string, ProjectStats>();
    for (const project of projects) {
      map.set(project.id, {
        openCount: 0,
        doneCount: 0,
        revisionCount: 0,
        overdueCount: 0,
        totalCount: 0,
        progressPct: 0,
      });
    }
    for (const task of tasks) {
      if (!task.projectId) continue;
      const stats = map.get(task.projectId);
      if (!stats) continue;
      stats.totalCount += 1;
      if (task.status === 'done') {
        stats.doneCount += 1;
      } else {
        stats.openCount += 1;
        if (task.status === 'revision_needed' || (task.openRevisionItemsCount ?? 0) > 0) {
          stats.revisionCount += 1;
        }
        if (task.dueAt !== null && new Date(task.dueAt).getTime() < nowMs) {
          stats.overdueCount += 1;
        }
      }
    }
    for (const stats of map.values()) {
      stats.progressPct =
        stats.totalCount > 0 ? Math.round((stats.doneCount / stats.totalCount) * 100) : 0;
    }
    return map;
  }, [projects, tasks]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const project of projects) {
      set.add(formatProjectCategory(project.category));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const hasActiveFilters =
    search !== '' || categoryFilter !== '' || conditionFilter !== '' || sortBy !== 'default';

  function resetFilters() {
    setSearch('');
    setCategoryFilter('');
    setConditionFilter('');
    setSortBy('default');
  }

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matches = projects.filter((project) => {
      if (filter === 'active' && project.isArchived) return false;
      if (filter === 'archived' && !project.isArchived) return false;

      const formattedCategory = formatProjectCategory(project.category);
      if (categoryFilter && formattedCategory !== categoryFilter) return false;

      const stats = projectStatsMap.get(project.id);
      if (conditionFilter) {
        if (!stats) return false;
        if (conditionFilter === 'has_open' && stats.openCount === 0) return false;
        if (conditionFilter === 'has_revisions' && stats.revisionCount === 0) return false;
        if (conditionFilter === 'has_overdue' && stats.overdueCount === 0) return false;
        if (conditionFilter === 'completed' && (stats.totalCount === 0 || stats.openCount > 0)) {
          return false;
        }
      }

      if (q) {
        const hay = `${project.name} ${formattedCategory}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'default') return matches;

    return [...matches].sort((a, b) => {
      const sa = projectStatsMap.get(a.id);
      const sb = projectStatsMap.get(b.id);
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'open_desc') {
        const diff = (sb?.openCount ?? 0) - (sa?.openCount ?? 0);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      if (sortBy === 'revisions_desc') {
        const diff = (sb?.revisionCount ?? 0) - (sa?.revisionCount ?? 0);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      if (sortBy === 'progress_desc') {
        const diff = (sb?.progressPct ?? 0) - (sa?.progressPct ?? 0);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      if (sortBy === 'progress_asc') {
        const diff = (sa?.progressPct ?? 0) - (sb?.progressPct ?? 0);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      return 0;
    });
  }, [projects, filter, categoryFilter, conditionFilter, search, sortBy, projectStatsMap]);

  async function handleToggleArchive(projectId: string, currentlyArchived: boolean) {
    setBusyId(projectId);
    setError(null);
    try {
      await updateProject(projectId, { isArchived: !currentlyArchived });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.projects.errUpdate);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(projectId: string, name: string) {
    const confirmed = window.confirm(t.projects.confirmDelete(name));
    if (!confirmed) return;

    setBusyId(projectId);
    setError(null);
    try {
      await deleteProject(projectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.projects.errDelete);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
            {t.projects.title}
          </h1>
          <p className="text-xs text-[var(--wl-muted)]">{t.projects.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={openNewProject}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-700"
        >
          <Plus className="size-3.5" />
          {t.projects.newProject}
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-3">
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
            {t.projects.activeTab(activeCount)}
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
            {t.projects.archivedTab(archivedCount)}
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={cn(
              'rounded-md px-3 py-1 text-xs font-medium transition',
              filter === 'all'
                ? 'bg-[var(--wl-elevated)] text-[var(--wl-text)]'
                : 'text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
            )}
          >
            {t.projects.allTab(projects.length)}
          </button>
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-[var(--wl-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.projects.filterPlaceholder}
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
            aria-label={t.projects.allCategories}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none"
          >
            <option value="">{t.projects.allCategories}</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label={t.projects.allConditions}
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value as ProjectConditionFilter)}
            className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none"
          >
            <option value="">{t.projects.allConditions}</option>
            <option value="has_open">{t.projects.conditionHasOpen}</option>
            <option value="has_revisions">{t.projects.conditionHasRevisions}</option>
            <option value="has_overdue">{t.projects.conditionHasOverdue}</option>
            <option value="completed">{t.projects.conditionCompleted}</option>
          </select>

          <select
            aria-label={t.projects.sortLabel}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ProjectSort)}
            className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none"
          >
            <option value="default">{t.projects.sortDefault}</option>
            <option value="name_asc">{t.projects.sortNameAsc}</option>
            <option value="open_desc">{t.projects.sortOpenDesc}</option>
            <option value="revisions_desc">{t.projects.sortRevisionsDesc}</option>
            <option value="progress_desc">{t.projects.sortProgressDesc}</option>
            <option value="progress_asc">{t.projects.sortProgressAsc}</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <X className="size-3.5" />
              {t.common.clear}
            </button>
          )}
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--wl-border)] bg-[var(--wl-surface)] p-10 text-center">
          <FolderKanban className="mx-auto size-8 text-[var(--wl-muted)] opacity-60" />
          <p className="mt-3 text-sm font-medium text-[var(--wl-text)]">{t.projects.emptyTitle}</p>
          <p className="mt-1 text-xs text-[var(--wl-muted)]">{t.projects.emptySubtitle}</p>
          <button
            type="button"
            onClick={openNewProject}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="size-3.5" />
            {t.projects.newProject}
          </button>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--wl-border)] bg-[var(--wl-surface)] p-8 text-center text-xs text-[var(--wl-muted)]">
          <p>{t.projects.noMatchingFilter}</p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 inline-flex items-center gap-1 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]"
            >
              <X className="size-3.5" />
              {t.common.clear}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((project) => {
            const stats = projectStatsMap.get(project.id);
            const openCount = stats?.openCount ?? 0;
            const doneCount = stats?.doneCount ?? 0;
            const revisionCount = stats?.revisionCount ?? 0;
            const progressPct = stats?.progressPct ?? 0;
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
                            {t.common.archived}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-2.5 text-center">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-[var(--wl-muted)]">
                        {t.projects.statOpen}
                      </p>
                      <p className="mono-num text-sm font-semibold text-[var(--wl-text)]">
                        {openCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-[var(--wl-muted)]">
                        {t.projects.statRevisions}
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
                      <p className="text-[10px] uppercase tracking-wide text-[var(--wl-muted)]">
                        {t.projects.statDone}
                      </p>
                      <p className="mono-num text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                        {doneCount}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-[10px] text-[var(--wl-muted)]">
                      <span>{t.projects.completion}</span>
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
                    {t.common.open}
                  </Link>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditProject(project)}
                      aria-label={`${t.common.edit} ${project.name}`}
                      title={t.projects.editTooltip}
                      className="rounded-md border border-[var(--wl-border)] p-1.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)] disabled:opacity-50"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleArchive(project.id, project.isArchived)}
                      aria-label={
                        project.isArchived
                          ? `${t.common.unarchive} ${project.name}`
                          : `${t.common.archive} ${project.name}`
                      }
                      title={
                        project.isArchived ? t.projects.unarchiveTooltip : t.projects.archiveTooltip
                      }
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
                      aria-label={`${t.common.delete} ${project.name}`}
                      title={t.projects.deleteTooltip}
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
