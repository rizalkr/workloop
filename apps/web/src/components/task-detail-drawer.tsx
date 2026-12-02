'use client';

import {
  TASK_STATUSES,
  type TaskDetailDto,
  type TaskStatus,
} from '@workloop/shared';
import {
  Check,
  CheckCircle2,
  Copy,
  GitCommitHorizontal,
  Link2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cn } from '@/lib/cn';
import { ESCAPE_PRIORITY, useEscapeLayer } from './keyboard-provider';
import { useLocale } from './locale-provider';
import {
  formatDateTimeFull,
  formatDueShort,
  PriorityText,
  StatusBadge,
  TagPill,
  toLocalDatetimeInput,
} from './task-badges';
import { TaskAttachmentsSection } from './task-detail/task-attachments-section';
import { TaskRemindersSection } from './task-detail/task-reminders-section';
import { TaskRevisionsSection } from './task-detail/task-revisions-section';
import { TaskSharePanel } from './task-detail/task-share-panel';
import { findActiveTaskShareLink } from './workspace/workspace-helpers';
import { useWorkspace } from './workspace-context';

export function TaskDetailDrawer() {
  const { t, dateLocale } = useLocale();
  const {
    tasks,
    archivedTasks,
    shareLinks,
    selectedTaskId,
    closeTask,
    getCachedTaskDetail,
    loadTaskDetail,
    updateTask,
    updateTaskStatus,
    restoreTask,
    openAiDrawer,
  } = useWorkspace();

  const [detail, setDetail] = useState<TaskDetailDto | null>(null);
  const [detailLoaded, setDetailLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showRoundForm, setShowRoundForm] = useState(false);
  const [showSharePanel, setShowSharePanel] = useState(false);
  const [copiedQuickLink, setCopiedQuickLink] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [dueLocal, setDueLocal] = useState('');
  const [savingDue, setSavingDue] = useState(false);
  const [restoringTask, setRestoringTask] = useState(false);
  const backdropMouseDownRef = useRef(false);
  const tasksRef = useRef(tasks);
  const archivedTasksRef = useRef(archivedTasks);

  useEffect(() => {
    tasksRef.current = tasks;
    archivedTasksRef.current = archivedTasks;
  }, [tasks, archivedTasks]);

  useEscapeLayer(
    'task-detail-round-form',
    Boolean(selectedTaskId && showRoundForm),
    ESCAPE_PRIORITY.DRAWER_SUBPANEL_LOW,
    () => setShowRoundForm(false),
  );
  useEscapeLayer(
    'task-detail-share-panel',
    Boolean(selectedTaskId && showSharePanel),
    ESCAPE_PRIORITY.DRAWER_SHARE_PANEL,
    () => setShowSharePanel(false),
  );
  useEscapeLayer(
    'task-detail-drawer',
    Boolean(selectedTaskId),
    ESCAPE_PRIORITY.TASK_DRAWER,
    closeTask,
  );

  useEffect(() => {
    setDueLocal(toLocalDatetimeInput(detail?.dueAt));
  }, [detail?.id, detail?.dueAt]);

  useEffect(() => {
    if (!selectedTaskId) {
      setDetail(null);
      setDetailLoaded(false);
      setLoading(false);
      setDueLocal('');
      return;
    }

    let cancelled = false;
    const cached = getCachedTaskDetail(selectedTaskId);
    if (cached) {
      setDetail(cached);
      setDetailLoaded(true);
      setLoading(false);
    } else {
      const baseTask =
        tasksRef.current.find((item) => item.id === selectedTaskId) ??
        archivedTasksRef.current.find((item) => item.id === selectedTaskId) ??
        null;
      setDetail(
        baseTask
          ? {
              ...baseTask,
              revisionRounds: [],
              attachments: [],
              reminders: [],
            }
          : null,
      );
      setDetailLoaded(false);
      setLoading(true);
    }

    setFeedbackMsg(null);
    setShowRoundForm(false);
    setShowSharePanel(false);
    setCopiedQuickLink(false);

    loadTaskDetail(selectedTaskId)
      .then((res) => {
        if (!cancelled) {
          setDetail(res);
          setDetailLoaded(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errLoadDetails);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // Keep error fallback independent of locale object identity and avoid refetching on task list updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTaskId, getCachedTaskDetail, loadTaskDetail]);

  if (!selectedTaskId) return null;

  const dueInfo = detail ? formatDueShort(detail.dueAt, dateLocale) : null;
  const activeShareLink = detail ? findActiveTaskShareLink(shareLinks, detail.id) : null;

  async function handleCopyQuickLink() {
    if (!activeShareLink?.sharePath) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    await navigator.clipboard.writeText(`${origin}${activeShareLink.sharePath}`);
    setCopiedQuickLink(true);
    setTimeout(() => setCopiedQuickLink(false), 2000);
  }

  async function handleStatusChange(nextStatus: TaskStatus) {
    if (!detail || restoringTask) return;
    const prevDetail = detail;
    const nowIso = new Date().toISOString();
    setFeedbackMsg(null);
    setDetail({
      ...prevDetail,
      status: nextStatus,
      completedAt:
        nextStatus !== 'done'
          ? null
          : prevDetail.status === 'done' && prevDetail.completedAt && !prevDetail.archivedAt
            ? prevDetail.completedAt
            : nowIso,
      archivedAt: nextStatus === 'done' ? prevDetail.archivedAt : null,
      updatedAt: nowIso,
    });
    try {
      await updateTaskStatus(prevDetail.id, nextStatus);
    } catch (err) {
      setDetail(prevDetail);
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errUpdateDecision);
    }
  }

  async function handleRestoreFromArchive() {
    if (!detail || restoringTask) return;
    const prevDetail = detail;
    setRestoringTask(true);
    setFeedbackMsg(null);
    try {
      await restoreTask(prevDetail.id, 'backlog');
      const nowIso = new Date().toISOString();
      setDetail((current) =>
        current && current.id === prevDetail.id
          ? {
              ...current,
              status: 'backlog',
              completedAt: null,
              archivedAt: null,
              updatedAt: nowIso,
            }
          : current,
      );
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t.archive.errRestore);
    } finally {
      setRestoringTask(false);
    }
  }

  async function handleSaveDueDate(e?: FormEvent) {
    e?.preventDefault();
    if (!detail) return;
    const prevDetail = detail;
    const prevDueLocal = dueLocal;
    const nextDueAt = dueLocal ? new Date(dueLocal).toISOString() : null;
    const nowIso = new Date().toISOString();
    setSavingDue(true);
    setFeedbackMsg(null);
    setDetail({
      ...prevDetail,
      dueAt: nextDueAt,
      updatedAt: nowIso,
    });
    try {
      const updated = await updateTask(prevDetail.id, { dueAt: nextDueAt });
      if (updated) setDetail(updated);
    } catch (err) {
      setDetail(prevDetail);
      setDueLocal(prevDueLocal);
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errUpdateDueDate);
    } finally {
      setSavingDue(false);
    }
  }

  async function handleClearDueDate() {
    if (!detail) return;
    if (!detail.dueAt) {
      setDueLocal('');
      return;
    }
    const prevDetail = detail;
    const prevDueLocal = dueLocal;
    const nowIso = new Date().toISOString();
    setSavingDue(true);
    setFeedbackMsg(null);
    setDetail({
      ...prevDetail,
      dueAt: null,
      updatedAt: nowIso,
    });
    setDueLocal('');
    try {
      const updated = await updateTask(prevDetail.id, { dueAt: null });
      if (updated) setDetail(updated);
    } catch (err) {
      setDetail(prevDetail);
      setDueLocal(prevDueLocal);
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errUpdateDueDate);
    } finally {
      setSavingDue(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={t.taskDetail.drawerAria}
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) {
          closeTask();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-[var(--wl-border)] bg-[var(--wl-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--wl-border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            {detail && <StatusBadge status={detail.status} />}
            {detail && detail.currentRoundNumber > 0 && (
              <span className="mono-num rounded border border-[var(--wl-border)] bg-[var(--wl-elevated)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--wl-text)]">
                v{detail.currentRoundNumber}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {detail && activeShareLink?.sharePath && (
              <button
                type="button"
                onClick={() => void handleCopyQuickLink()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                {copiedQuickLink ? (
                  <Check className="size-3.5 text-emerald-500" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                {copiedQuickLink ? t.common.copied : t.taskDetail.copyLink}
              </button>
            )}
            {detail && (
              <button
                type="button"
                onClick={() => setShowSharePanel((prev) => !prev)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                  showSharePanel
                    ? 'border-indigo-500/60 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                    : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]',
                )}
              >
                <Link2 className="size-3.5" />
                {t.taskDetail.share}
                {activeShareLink && (
                  <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                )}
              </button>
            )}
            {detail && detail.status !== 'done' && (
              <button
                type="button"
                onClick={() => handleStatusChange('done')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-700"
              >
                <CheckCircle2 className="size-3.5" />
                {t.common.markAsDone}
              </button>
            )}
            <button
              type="button"
              onClick={closeTask}
              aria-label={t.taskDetail.closeDrawerAria}
              title={`${t.taskDetail.closeDrawerAria} (Esc)`}
              className="inline-flex items-center gap-1.5 rounded-md p-1.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <kbd className="mono-num hidden rounded border border-[var(--wl-border)] bg-[var(--wl-bg)] px-1 py-0.5 text-[10px] font-medium sm:inline-block">
                Esc
              </kbd>
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {loading && !detail ? (
            <p className="text-xs text-[var(--wl-muted)]">{t.taskDetail.loadingDetails}</p>
          ) : !detail ? (
            <p className="text-xs text-[var(--wl-muted)]">{t.taskDetail.notFound}</p>
          ) : (
            <>
              <div>
                <h2 className="text-lg font-semibold leading-snug text-[var(--wl-text)]">
                  {detail.title}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[var(--wl-muted)]">
                  {detail.projectName && <span>{detail.projectName}</span>}
                  <PriorityText priority={detail.priority} />
                  {dueInfo && (
                    <span
                      className={cn(
                        'mono-num',
                        dueInfo.isOverdue && detail.status !== 'done' && 'text-red-600 dark:text-red-400',
                      )}
                    >
                      {t.common.due} {dueInfo.fullLabel}
                    </span>
                  )}
                  {detail.requesterName && (
                    <span>
                      {t.taskDetail.requesterPrefix} {detail.requesterName}
                    </span>
                  )}
                </div>
                <div className="mono-num mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--wl-muted)]">
                  {formatDateTimeFull(detail.createdAt, dateLocale) && (
                    <span>
                      {t.common.created}: {formatDateTimeFull(detail.createdAt, dateLocale)}
                    </span>
                  )}
                  {formatDateTimeFull(detail.updatedAt, dateLocale) && (
                    <span>
                      {t.common.updated}: {formatDateTimeFull(detail.updatedAt, dateLocale)}
                    </span>
                  )}
                  {detail.completedAt && formatDateTimeFull(detail.completedAt, dateLocale) && (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {t.common.completed}: {formatDateTimeFull(detail.completedAt, dateLocale)}
                    </span>
                  )}
                  {detail.archivedAt && formatDateTimeFull(detail.archivedAt, dateLocale) && (
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <span>
                        {t.common.archivedAt}: {formatDateTimeFull(detail.archivedAt, dateLocale)}
                      </span>
                      <button
                        type="button"
                        disabled={restoringTask}
                        onClick={() => void handleRestoreFromArchive()}
                        className="inline-flex items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--wl-text)] hover:border-indigo-500/40 hover:text-indigo-600 disabled:opacity-50 dark:hover:text-indigo-300"
                      >
                        <RotateCcw className="size-3" />
                        {restoringTask ? t.taskDetail.restoring : t.taskDetail.restoreToBoard}
                      </button>
                    </span>
                  )}
                </div>
                {detail.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {detail.tags.map((tag) => (
                      <TagPill key={tag.id} tag={tag} />
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                      {t.taskDetail.workflowStatus}
                    </label>
                    <select
                      value={detail.status}
                      disabled={restoringTask}
                      onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
                      className="w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500 disabled:opacity-50"
                    >
                      {TASK_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {t.status[status]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <form onSubmit={handleSaveDueDate}>
                    <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                      {t.common.dueAt}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="datetime-local"
                        value={dueLocal}
                        onChange={(e) => setDueLocal(e.target.value)}
                        aria-label={t.common.dueAt}
                        className="mono-num min-w-0 flex-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                      />
                      {dueLocal !== toLocalDatetimeInput(detail.dueAt) && (
                        <button
                          type="submit"
                          disabled={savingDue}
                          className="shrink-0 rounded-md bg-indigo-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {savingDue ? t.common.saving : t.common.save}
                        </button>
                      )}
                      {(detail.dueAt || dueLocal !== '') && (
                        <button
                          type="button"
                          disabled={savingDue}
                          onClick={() => void handleClearDueDate()}
                          title={t.taskDetail.clearDueDate}
                          aria-label={t.taskDetail.clearDueDate}
                          className="shrink-0 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2 py-1.5 text-[11px] text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)] disabled:opacity-50"
                        >
                          {t.common.clear}
                        </button>
                      )}
                    </div>
                  </form>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--wl-border)] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setShowRoundForm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <GitCommitHorizontal className="size-3.5" />
                    {t.taskDetail.submitRound(detail.currentRoundNumber + 1)}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-500/20 bg-indigo-500/5 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                  <Sparkles className="size-3.5" />
                  {t.taskDetail.aiActionsLabel}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      openAiDrawer(t.taskDetail.aiPromptSplit(detail.title, detail.id))
                    }
                    className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]"
                  >
                    {t.taskDetail.splitFeedback}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openAiDrawer(t.taskDetail.aiPromptDraftMsg(detail.title, detail.id))
                    }
                    className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]"
                  >
                    {t.taskDetail.draftReviewMsg}
                  </button>
                </div>
              </div>

              {showSharePanel && (
                <TaskSharePanel
                  key={detail.id}
                  taskId={detail.id}
                  onClose={() => setShowSharePanel(false)}
                  onError={setFeedbackMsg}
                />
              )}

              {detail.description && (
                <div className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-3.5">
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
                    {t.taskDetail.descriptionHeading}
                  </p>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--wl-text)]">
                    {detail.description}
                  </p>
                </div>
              )}

              {feedbackMsg && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                  {feedbackMsg}
                </p>
              )}

              <TaskRevisionsSection
                key={`rev-${detail.id}`}
                detail={detail}
                detailLoaded={detailLoaded}
                loading={loading}
                showRoundForm={showRoundForm}
                onSetShowRoundForm={setShowRoundForm}
                onDetailChange={setDetail}
                onError={setFeedbackMsg}
              />

              <TaskAttachmentsSection
                detail={detail}
                onDetailChange={setDetail}
                onError={setFeedbackMsg}
              />

              <TaskRemindersSection
                key={`rem-${detail.id}`}
                detail={detail}
                onDetailChange={setDetail}
                onError={setFeedbackMsg}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
