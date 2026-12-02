'use client';

import {
  formatProjectCategory,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPriority,
  type TaskStatus,
} from '@workloop/shared';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  LayoutGrid,
  Link2,
  List,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { ESCAPE_PRIORITY, useEscapeLayer, useKeyboard } from '@/components/keyboard-provider';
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

type ProjectTaskStatusFilter = '' | 'open' | TaskStatus;
type ProjectTaskQuickFilter = '' | 'overdue' | 'needs_revision';
type ProjectTaskSort = 'default' | 'due_asc' | 'priority_desc' | 'created_desc';

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = params?.id ?? '';
  const { t, dateLocale } = useLocale();
  const { singleKeyEnabled } = useKeyboard();

  const {
    projects,
    tasks,
    tags,
    shareLinks,
    openTask,
    openNewTask,
    openEditProject,
    updateProject,
    deleteProject,
    updateTaskStatus,
    createShareLink,
    revokeShareLink,
  } = useWorkspace();

  const project = projects.find((p) => p.id === projectId) ?? null;

  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectTaskStatusFilter>('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | ''>('');
  const [tagFilter, setTagFilter] = useState('');
  const [quickFilter, setQuickFilter] = useState<ProjectTaskQuickFilter>('');
  const [sortBy, setSortBy] = useState<ProjectTaskSort>('default');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Share Project drawer/panel state
  const [shareOpen, setShareOpen] = useState(false);
  const [shareLabel, setShareLabel] = useState('');
  const [sharePin, setSharePin] = useState('');
  const [shareCanCreate, setShareCanCreate] = useState(true);
  const [shareExpiryDays, setShareExpiryDays] = useState('30');
  const [revealedShareUrl, setRevealedShareUrl] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  useEscapeLayer(
    'project-share-panel',
    shareOpen,
    ESCAPE_PRIORITY.PAGE_PANEL,
    () => setShareOpen(false),
  );

  const projectTasks = useMemo(
    () => tasks.filter((task) => task.projectId === projectId),
    [tasks, projectId],
  );

  const projectShareLinks = useMemo(
    () => shareLinks.filter((l) => l.scope === 'project' && l.projectId === projectId),
    [shareLinks, projectId],
  );

  const hasActiveFilters =
    search !== '' ||
    statusFilter !== '' ||
    priorityFilter !== '' ||
    tagFilter !== '' ||
    quickFilter !== '' ||
    sortBy !== 'default';

  function resetFilters() {
    setSearch('');
    setStatusFilter('');
    setPriorityFilter('');
    setTagFilter('');
    setQuickFilter('');
    setSortBy('default');
  }

  const filteredTasks = useMemo(() => {
    const now = Date.now();
    const q = search.trim().toLowerCase();
    const matches = projectTasks.filter((task) => {
      if (statusFilter === 'open' && task.status === 'done') return false;
      if (statusFilter !== '' && statusFilter !== 'open' && task.status !== statusFilter) {
        return false;
      }
      if (quickFilter === 'overdue') {
        if (task.status === 'done' || task.dueAt === null || new Date(task.dueAt).getTime() >= now) {
          return false;
        }
      }
      if (quickFilter === 'needs_revision') {
        if (
          task.status === 'done' ||
          (task.status !== 'revision_needed' && (task.openRevisionItemsCount ?? 0) === 0)
        ) {
          return false;
        }
      }
      if (priorityFilter && task.priority !== priorityFilter) return false;
      if (tagFilter && !task.tags.some((tag) => tag.id === tagFilter)) return false;
      if (q) {
        const hay = `${task.title} ${task.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'default') return matches;

    return [...matches].sort((a, b) => {
      if (sortBy === 'due_asc') {
        if (a.dueAt === null && b.dueAt === null) return 0;
        if (a.dueAt === null) return 1;
        if (b.dueAt === null) return -1;
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      }
      if (sortBy === 'priority_desc') {
        return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      }
      if (sortBy === 'created_desc') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return 0;
    });
  }, [projectTasks, statusFilter, quickFilter, priorityFilter, tagFilter, search, sortBy]);

  if (!project) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-8 text-center">
        <p className="text-sm font-semibold text-[var(--wl-text)]">{t.projects.notFoundTitle}</p>
        <p className="mt-1 text-xs text-[var(--wl-muted)]">{t.projects.notFoundSubtitle}</p>
        <Link
          href="/projects"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
        >
          <ArrowLeft className="size-3.5" />
          {t.projects.backToProjects}
        </Link>
      </div>
    );
  }

  const nowMs = Date.now();
  const openTasks = projectTasks.filter((task) => task.status !== 'done');
  const overdueCount = openTasks.filter(
    (task) => task.dueAt !== null && new Date(task.dueAt).getTime() < nowMs,
  ).length;
  const revisionCount = openTasks.filter(
    (task) => task.status === 'revision_needed' || (task.openRevisionItemsCount ?? 0) > 0,
  ).length;
  const doneCount = projectTasks.filter((task) => task.status === 'done').length;

  async function handleToggleArchive() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      await updateProject(project.id, { isArchived: !project.isArchived });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.projects.errUpdate);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!project) return;
    const confirmed = window.confirm(t.projects.confirmDelete(project.name));
    if (!confirmed) return;

    setBusy(true);
    setError(null);
    try {
      await deleteProject(project.id);
      router.push('/projects');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.projects.errDelete);
      setBusy(false);
    }
  }

  async function handleCreateShare(e: FormEvent) {
    e.preventDefault();
    if (!project) return;
    setError(null);
    setRevealedShareUrl(null);
    try {
      const res = await createShareLink({
        scope: 'project',
        projectId: project.id,
        label: shareLabel.trim() || null,
        pin: sharePin.trim() || null,
        canCreateRequest: shareCanCreate,
        canSubmitRevision: false,
        expiresInDays: shareExpiryDays === 'never' ? null : Number(shareExpiryDays),
      });
      if (res) {
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        setRevealedShareUrl(`${origin}${res.sharePath}`);
      }
      setShareLabel('');
      setSharePin('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.errCreateShareLink);
    }
  }

  async function copyShareUrl() {
    if (!revealedShareUrl) return;
    await navigator.clipboard.writeText(revealedShareUrl);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <Link
          href="/projects"
          className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
        >
          <ArrowLeft className="size-3.5" />
          {t.common.projects}
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className="size-3.5 shrink-0 rounded-full"
              style={{ backgroundColor: project.color }}
              aria-hidden="true"
            />
            <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
              {project.name}
            </h1>
            <span className="rounded-md bg-[var(--wl-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--wl-muted)]">
              {formatProjectCategory(project.category)}
            </span>
            {project.isArchived && (
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                {t.common.archived}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openNewTask({ projectId: project.id })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700"
            >
              <Plus className="size-3.5" />
              {t.projects.addTask}
            </button>
            <button
              type="button"
              onClick={() => setShareOpen((prev) => !prev)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition',
                shareOpen
                  ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                  : 'border-[var(--wl-border)] bg-[var(--wl-surface)] text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]',
              )}
            >
              <Share2 className="size-3.5" />
              {t.projects.shareProject}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => openEditProject(project)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <Pencil className="size-3.5" />
              {t.common.edit}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleArchive()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              {project.isArchived ? (
                <>
                  <ArchiveRestore className="size-3.5" />
                  {t.common.unarchive}
                </>
              ) : (
                <>
                  <Archive className="size-3.5" />
                  {t.common.archive}
                </>
              )}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDelete()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--wl-muted)] hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
            >
              <Trash2 className="size-3.5" />
              {t.common.delete}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {shareOpen && (
        <section className="space-y-4 rounded-xl border border-indigo-500/30 bg-[var(--wl-surface)] p-4">
          <div className="flex items-center gap-2">
            <Link2 className="size-4 text-indigo-500" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                {t.projects.shareSectionTitle(project.name)}
              </h2>
              <p className="text-xs text-[var(--wl-muted)]">{t.projects.shareSectionSubtitle}</p>
            </div>
          </div>

          <form
            onSubmit={handleCreateShare}
            className="space-y-3 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-3.5"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={shareLabel}
                onChange={(e) => setShareLabel(e.target.value)}
                placeholder={t.settings.shareLabelPlaceholder}
                className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                inputMode="numeric"
                value={sharePin}
                onChange={(e) => setSharePin(e.target.value)}
                placeholder={t.settings.sharePinPlaceholder}
                className="mono-num rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              />
              <select
                value={shareExpiryDays}
                onChange={(e) => setShareExpiryDays(e.target.value)}
                className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
              >
                <option value="7">{t.common.expires7Days}</option>
                <option value="30">{t.common.expires30Days}</option>
                <option value="90">{t.common.expires90Days}</option>
                <option value="never">{t.common.noExpiration}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-[var(--wl-muted)]">
                <input
                  type="checkbox"
                  checked={shareCanCreate}
                  onChange={(e) => setShareCanCreate(e.target.checked)}
                  className="size-3.5 accent-indigo-600"
                />
                {t.projects.allowTaskRequests}
              </label>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                {t.projects.createShareLink}
              </button>
            </div>
          </form>

          {revealedShareUrl && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3.5">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {t.projects.copyShareWarningShort}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <code className="mono-num flex-1 overflow-x-auto rounded border border-emerald-500/30 bg-[var(--wl-surface)] px-3 py-1.5 text-xs text-[var(--wl-text)]">
                  {revealedShareUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void copyShareUrl()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)]"
                >
                  {copiedShare ? (
                    <Check className="size-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  {copiedShare ? t.common.copied : t.common.copy}
                </button>
              </div>
            </div>
          )}

          {projectShareLinks.length > 0 && (
            <div className="space-y-1.5">
              {projectShareLinks.map((link) => (
                <div
                  key={link.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[var(--wl-text)]">
                      {link.label || t.projects.projectShareLinkFallback}
                    </span>
                    {link.hasPin && (
                      <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-600 dark:text-indigo-300">
                        {t.common.pinProtected}
                      </span>
                    )}
                    {link.revokedAt && (
                      <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-600 dark:text-red-400">
                        {t.common.revoked}
                      </span>
                    )}
                  </div>
                  {!link.revokedAt && (
                    <button
                      type="button"
                      onClick={() => void revokeShareLink(link.id)}
                      className="rounded border border-red-500/30 px-2 py-0.5 text-[11px] font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                    >
                      {t.common.revoke}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Project Stat Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          title={t.projects.filterByStatTooltip}
          aria-pressed={statusFilter === 'open' && quickFilter === ''}
          onClick={() => {
            if (statusFilter === 'open' && quickFilter === '') {
              setStatusFilter('');
            } else {
              setStatusFilter('open');
              setQuickFilter('');
            }
          }}
          className={cn(
            'rounded-xl border bg-[var(--wl-surface)] p-4 text-left transition hover:border-indigo-500/40',
            statusFilter === 'open' && quickFilter === ''
              ? 'border-indigo-500 ring-1 ring-indigo-500/30'
              : 'border-[var(--wl-border)]',
          )}
        >
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
            {t.projects.statOpen}
          </p>
          <p className="mono-num mt-1 text-2xl font-semibold text-[var(--wl-text)]">
            {openTasks.length}
          </p>
        </button>
        <button
          type="button"
          title={t.projects.filterByStatTooltip}
          aria-pressed={quickFilter === 'overdue'}
          onClick={() => {
            if (quickFilter === 'overdue') {
              setQuickFilter('');
            } else {
              setQuickFilter('overdue');
              setStatusFilter('');
            }
          }}
          className={cn(
            'rounded-xl border bg-[var(--wl-surface)] p-4 text-left transition hover:border-indigo-500/40',
            quickFilter === 'overdue'
              ? 'border-indigo-500 ring-1 ring-indigo-500/30'
              : 'border-[var(--wl-border)]',
          )}
        >
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
            {t.projects.statOverdue}
          </p>
          <p className="mono-num mt-1 text-2xl font-semibold text-red-600 dark:text-red-400">
            {overdueCount}
          </p>
        </button>
        <button
          type="button"
          title={t.projects.filterByStatTooltip}
          aria-pressed={quickFilter === 'needs_revision'}
          onClick={() => {
            if (quickFilter === 'needs_revision') {
              setQuickFilter('');
            } else {
              setQuickFilter('needs_revision');
              setStatusFilter('');
            }
          }}
          className={cn(
            'rounded-xl border bg-[var(--wl-surface)] p-4 text-left transition hover:border-indigo-500/40',
            quickFilter === 'needs_revision'
              ? 'border-indigo-500 ring-1 ring-indigo-500/30'
              : 'border-[var(--wl-border)]',
          )}
        >
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
            {t.projects.statNeedsRevision}
          </p>
          <p className="mono-num mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-400">
            {revisionCount}
          </p>
        </button>
        <button
          type="button"
          title={t.projects.filterByStatTooltip}
          aria-pressed={statusFilter === 'done' && quickFilter === ''}
          onClick={() => {
            if (statusFilter === 'done' && quickFilter === '') {
              setStatusFilter('');
            } else {
              setStatusFilter('done');
              setQuickFilter('');
            }
          }}
          className={cn(
            'rounded-xl border bg-[var(--wl-surface)] p-4 text-left transition hover:border-indigo-500/40',
            statusFilter === 'done' && quickFilter === ''
              ? 'border-indigo-500 ring-1 ring-indigo-500/30'
              : 'border-[var(--wl-border)]',
          )}
        >
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
            {t.projects.statDone}
          </p>
          <p className="mono-num mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {doneCount}
          </p>
        </button>
      </div>

      {/* Filters & View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-[var(--wl-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.projects.filterTasksPlaceholder}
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
            aria-label={t.projects.allStatuses}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as ProjectTaskStatusFilter);
              setQuickFilter('');
            }}
            className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none"
          >
            <option value="">{t.projects.allStatuses}</option>
            <option value="open">{t.projects.statusOpenOnly}</option>
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t.status[status]}
              </option>
            ))}
          </select>

          <select
            aria-label={t.common.allPriorities}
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

          <select
            aria-label={t.common.allTags}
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
            aria-label={t.projects.sortLabel}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ProjectTaskSort)}
            className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none"
          >
            <option value="default">{t.projects.sortDefault}</option>
            <option value="due_asc">{t.projects.sortDueAsc}</option>
            <option value="priority_desc">{t.projects.sortPriorityDesc}</option>
            <option value="created_desc">{t.projects.sortCreatedDesc}</option>
          </select>

          {quickFilter !== '' && (
            <button
              type="button"
              onClick={() => setQuickFilter('')}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-300"
            >
              {quickFilter === 'overdue' ? t.projects.statOverdue : t.projects.statNeedsRevision}
              <X className="size-3" />
            </button>
          )}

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

        <div className="inline-flex rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-0.5">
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
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition',
              viewMode === 'board'
                ? 'bg-[var(--wl-elevated)] text-[var(--wl-text)]'
                : 'text-[var(--wl-muted)]',
            )}
          >
            <LayoutGrid className="size-3.5" />
            {t.common.board}
          </button>
        </div>
      </div>

      {projectTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--wl-border)] bg-[var(--wl-surface)] p-10 text-center">
          <p className="text-sm font-medium text-[var(--wl-text)]">
            {t.projects.emptyTasksTitle(project.name)}
          </p>
          <p className="mt-1 text-xs text-[var(--wl-muted)]">{t.projects.emptyTasksSubtitle}</p>
          <button
            type="button"
            onClick={() => openNewTask({ projectId: project.id })}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="size-3.5" />
            {t.projects.addTaskToProject(project.name)}
          </button>
        </div>
      ) : viewMode === 'list' ? (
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
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-[var(--wl-muted)]">
                    <p>{t.projects.noTasksMatch}</p>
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
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task) => {
                  const due = formatDueShort(task.dueAt, dateLocale);
                  const createdShort = formatDateShort(task.createdAt, dateLocale);
                  const createdFull = formatDateTimeFull(task.createdAt, dateLocale);
                  return (
                    <tr key={task.id} className="hover:bg-[var(--wl-bg)]">
                      <td className="px-4 py-2.5 font-medium text-[var(--wl-text)]">
                        <button
                          type="button"
                          onClick={() => openTask(task.id)}
                          className="inline-flex items-center gap-2 text-left hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          <span>{task.title}</span>
                          {task.currentRoundNumber > 0 && (
                            <span className="mono-num rounded border border-[var(--wl-border)] px-1 text-[10px] text-[var(--wl-muted)]">
                              v{task.currentRoundNumber}
                            </span>
                          )}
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
                        <div className="inline-flex items-center gap-1.5">
                          <select
                            aria-label={t.board.moveStatusAria}
                            value={task.status}
                            onChange={(e) =>
                              void updateTaskStatus(task.id, e.target.value as TaskStatus)
                            }
                            className="rounded border border-[var(--wl-border)] bg-[var(--wl-bg)] px-1.5 py-1 text-[11px] text-[var(--wl-muted)] outline-none"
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
                              onClick={() => void updateTaskStatus(task.id, 'done')}
                              className="inline-flex items-center gap-1 rounded border border-[var(--wl-border)] px-2 py-1 text-[11px] text-[var(--wl-muted)] hover:border-emerald-500/40 hover:text-emerald-600"
                            >
                              <CheckCircle2 className="size-3" />
                              {t.common.done}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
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
                                void updateTaskStatus(task.id, e.target.value as TaskStatus)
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
                                onClick={() => void updateTaskStatus(task.id, 'done')}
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
      )}
    </div>
  );
}
