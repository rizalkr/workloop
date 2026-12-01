'use client';

import {
  TASK_STATUSES,
  type TaskDetailDto,
  type TaskStatus,
} from '@workloop/shared';
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  GitCommitHorizontal,
  Link2,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { cn } from '@/lib/cn';
import { ESCAPE_PRIORITY, useEscapeLayer } from './keyboard-provider';
import { useLocale } from './locale-provider';
import {
  formatDateShort,
  formatDateTimeFull,
  formatDueShort,
  PriorityText,
  StatusBadge,
  TagPill,
  toLocalDatetimeInput,
} from './task-badges';
import { useWorkspace } from './workspace-context';

export function TaskDetailDrawer() {
  const { t, dateLocale } = useLocale();
  const {
    tasks,
    archivedTasks,
    selectedTaskId,
    closeTask,
    getCachedTaskDetail,
    loadTaskDetail,
    updateTask,
    updateTaskStatus,
    submitRevisionRound,
    decideRevisionRound,
    addRevisionItem,
    updateRevisionItem,
    toggleRevisionItem,
    deleteRevisionItem,
    uploadTaskAttachment,
    deleteAttachment,
    getAttachmentDownloadUrl,
    createTaskReminder,
    deleteTaskReminder,
    shareLinks,
    createShareLink,
    revokeShareLink,
    openAiDrawer,
  } = useWorkspace();

  const [detail, setDetail] = useState<TaskDetailDto | null>(null);
  const [detailLoaded, setDetailLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [changelog, setChangelog] = useState('');
  const [showRoundForm, setShowRoundForm] = useState(false);
  const [showSharePanel, setShowSharePanel] = useState(false);
  const [newItemText, setNewItemText] = useState('');
  const [newItemNote, setNewItemNote] = useState('');
  const [reviseRoundId, setReviseRoundId] = useState<string | null>(null);
  const [reviseItemText, setReviseItemText] = useState('');
  const [reviseItemNote, setReviseItemNote] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemContent, setEditItemContent] = useState('');
  const [editItemNote, setEditItemNote] = useState('');

  // Share link form
  const [shareLabel, setShareLabel] = useState('');
  const [sharePin, setSharePin] = useState('');
  const [shareExpiryDays, setShareExpiryDays] = useState('14');
  const [shareCanRevise, setShareCanRevise] = useState(true);
  const [revealedShareUrl, setRevealedShareUrl] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  // Custom reminder form
  const [remindLocal, setRemindLocal] = useState('');
  const [remindPush, setRemindPush] = useState(true);
  const [remindEmail, setRemindEmail] = useState(false);

  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dueLocal, setDueLocal] = useState('');
  const [savingDue, setSavingDue] = useState(false);
  const backdropMouseDownRef = useRef(false);
  const tasksRef = useRef(tasks);
  const archivedTasksRef = useRef(archivedTasks);

  useEffect(() => {
    tasksRef.current = tasks;
    archivedTasksRef.current = archivedTasks;
  }, [tasks, archivedTasks]);

  useEscapeLayer(
    'task-detail-edit-item',
    Boolean(selectedTaskId && editingItemId),
    ESCAPE_PRIORITY.DRAWER_SUBPANEL_HIGH,
    () => setEditingItemId(null),
  );
  useEscapeLayer(
    'task-detail-revise-round',
    Boolean(selectedTaskId && reviseRoundId),
    ESCAPE_PRIORITY.DRAWER_SUBPANEL_MED,
    () => setReviseRoundId(null),
  );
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
    setRevealedShareUrl(null);
    setReviseRoundId(null);
    setNewItemText('');
    setNewItemNote('');
    setReviseItemText('');
    setReviseItemNote('');
    setEditingItemId(null);
    setEditItemContent('');
    setEditItemNote('');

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

  const latestRound = detail?.revisionRounds[0] ?? null;
  const allLatestResolved =
    Boolean(latestRound) &&
    (latestRound?.items.length ?? 0) > 0 &&
    latestRound!.items.every((item) => item.isResolved);
  const taskShareLinks = detail ? shareLinks.filter((link) => link.taskId === detail.id) : [];

  async function handleStatusChange(nextStatus: TaskStatus) {
    if (!detail) return;
    const prevDetail = detail;
    const nowIso = new Date().toISOString();
    setFeedbackMsg(null);
    setDetail({
      ...prevDetail,
      status: nextStatus,
      completedAt: nextStatus === 'done' ? nowIso : null,
      updatedAt: nowIso,
    });
    try {
      await updateTaskStatus(prevDetail.id, nextStatus);
    } catch (err) {
      setDetail(prevDetail);
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errUpdateDecision);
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

  async function handleRoundSubmit(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setFeedbackMsg(null);

    try {
      const updated = await submitRevisionRound(detail.id, {
        previewUrl: previewUrl.trim() || null,
        summaryChangelog: changelog.trim() || null,
      });
      if (updated) setDetail(updated);
      setPreviewUrl('');
      setChangelog('');
      setShowRoundForm(false);
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errSubmitRound);
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveRound(roundId: string, markDone: boolean) {
    if (!detail) return;
    setBusy(true);
    setFeedbackMsg(null);
    try {
      const updated = await decideRevisionRound(detail.id, roundId, {
        decision: 'approved',
        markDone,
      });
      if (updated) setDetail(updated);
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errUpdateDecision);
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestRevisionDecision(e: FormEvent, roundId: string) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setFeedbackMsg(null);
    try {
      const items = reviseItemText.trim()
        ? [
            {
              content: reviseItemText.trim(),
              sourceNote: reviseItemNote.trim() || null,
            },
          ]
        : undefined;
      const updated = await decideRevisionRound(detail.id, roundId, {
        decision: 'revision_requested',
        items,
      });
      if (updated) setDetail(updated);
      setReviseRoundId(null);
      setReviseItemText('');
      setReviseItemNote('');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errRequestRevision);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddChecklistItem(e: FormEvent) {
    e.preventDefault();
    if (!detail || !latestRound || !newItemText.trim()) return;
    const text = newItemText.trim();
    const note = newItemNote.trim() || null;
    setFeedbackMsg(null);
    try {
      const updated = await addRevisionItem(detail.id, latestRound.id, text, note);
      if (updated) setDetail(updated);
      setNewItemText('');
      setNewItemNote('');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errAddChecklist);
    }
  }

  function startEditItem(item: { id: string; content: string; sourceNote: string | null }) {
    setEditingItemId(item.id);
    setEditItemContent(item.content);
    setEditItemNote(item.sourceNote ?? '');
  }

  async function handleSaveEditItem(e: FormEvent, roundId: string, itemId: string) {
    e.preventDefault();
    if (!detail || !editItemContent.trim()) return;
    const prevDetail = detail;
    const nextContent = editItemContent.trim();
    const nextNote = editItemNote.trim() || null;
    setBusy(true);
    setFeedbackMsg(null);
    setEditingItemId(null);
    setDetail({
      ...prevDetail,
      revisionRounds: prevDetail.revisionRounds.map((round) =>
        round.id === roundId
          ? {
              ...round,
              items: round.items.map((item) =>
                item.id === itemId
                  ? { ...item, content: nextContent, sourceNote: nextNote }
                  : item,
              ),
            }
          : round,
      ),
    });
    try {
      const updated = await updateRevisionItem(prevDetail.id, roundId, itemId, {
        content: nextContent,
        sourceNote: nextNote,
      });
      if (updated) setDetail(updated);
    } catch (err) {
      setDetail(prevDetail);
      setEditingItemId(itemId);
      setEditItemContent(nextContent);
      setEditItemNote(nextNote ?? '');
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errUpdateChecklist);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleItem(roundId: string, itemId: string, current: boolean) {
    if (!detail) return;
    const nextResolved = !current;
    const nowIso = new Date().toISOString();
    const prevResolvedAt =
      detail.revisionRounds
        .find((r) => r.id === roundId)
        ?.items.find((i) => i.id === itemId)?.resolvedAt ?? null;
    setFeedbackMsg(null);
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            revisionRounds: prev.revisionRounds.map((round) =>
              round.id === roundId
                ? {
                    ...round,
                    items: round.items.map((item) =>
                      item.id === itemId
                        ? { ...item, isResolved: nextResolved, resolvedAt: nextResolved ? nowIso : null }
                        : item,
                    ),
                  }
                : round,
            ),
          }
        : prev,
    );
    try {
      const updated = await toggleRevisionItem(detail.id, roundId, itemId, nextResolved);
      if (updated) setDetail(updated);
    } catch (err) {
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              revisionRounds: prev.revisionRounds.map((round) =>
                round.id === roundId
                  ? {
                      ...round,
                      items: round.items.map((item) =>
                        item.id === itemId
                          ? { ...item, isResolved: current, resolvedAt: prevResolvedAt }
                          : item,
                      ),
                    }
                  : round,
              ),
            }
          : prev,
      );
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errUpdateChecklist);
    }
  }

  async function handleDeleteItem(roundId: string, itemId: string) {
    if (!detail) return;
    const prevDetail = detail;
    setFeedbackMsg(null);
    setDetail({
      ...prevDetail,
      revisionRounds: prevDetail.revisionRounds.map((round) =>
        round.id === roundId
          ? { ...round, items: round.items.filter((item) => item.id !== itemId) }
          : round,
      ),
    });
    try {
      const updated = await deleteRevisionItem(prevDetail.id, roundId, itemId);
      if (updated) setDetail(updated);
    } catch (err) {
      setDetail(prevDetail);
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errDeleteChecklist);
    }
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !detail) return;

    setBusy(true);
    setFeedbackMsg(null);
    try {
      const updated = await uploadTaskAttachment(detail.id, file, latestRound?.id ?? null);
      if (updated) setDetail(updated);
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errUpload);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAttachment(attachmentId: string) {
    if (!detail) return;
    const prevDetail = detail;
    setFeedbackMsg(null);
    setDetail({
      ...prevDetail,
      attachments: prevDetail.attachments.filter((att) => att.id !== attachmentId),
      revisionRounds: prevDetail.revisionRounds.map((round) => ({
        ...round,
        attachments: round.attachments.filter((att) => att.id !== attachmentId),
      })),
    });
    try {
      const updated = await deleteAttachment(prevDetail.id, attachmentId);
      if (updated) setDetail(updated);
    } catch (err) {
      setDetail(prevDetail);
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errOpenAttachment);
    }
  }

  async function handleOpenAttachment(attachmentId: string) {
    try {
      const url = await getAttachmentDownloadUrl(attachmentId);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errOpenAttachment);
    }
  }

  async function handleCreateShareLink(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setFeedbackMsg(null);
    try {
      const res = await createShareLink({
        scope: 'task',
        taskId: detail.id,
        label: shareLabel.trim() || null,
        pin: sharePin.trim() || null,
        canCreateRequest: false,
        canSubmitRevision: shareCanRevise,
        expiresInDays: shareExpiryDays === 'never' ? null : Number(shareExpiryDays),
      });
      if (res) {
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        setRevealedShareUrl(`${origin}${res.sharePath}`);
      }
      setShareLabel('');
      setSharePin('');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errCreateShareLink);
    } finally {
      setBusy(false);
    }
  }

  async function copyShareUrl() {
    if (!revealedShareUrl) return;
    await navigator.clipboard.writeText(revealedShareUrl);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  }

  async function handleCreateReminder(e: FormEvent) {
    e.preventDefault();
    if (!detail || !remindLocal) return;
    setBusy(true);
    setFeedbackMsg(null);
    try {
      const created = await createTaskReminder(detail.id, {
        remindAt: new Date(remindLocal).toISOString(),
        channelPush: remindPush,
        channelEmail: remindEmail,
      });
      if (created) {
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                reminders: [
                  ...prev.reminders.filter((r) => r.id !== created.id),
                  created,
                ].sort((a, b) => a.remindAt.localeCompare(b.remindAt)),
              }
            : prev,
        );
      }
      setRemindLocal('');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errScheduleReminder);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteReminder(reminderId: string) {
    if (!detail) return;
    const prevDetail = detail;
    setFeedbackMsg(null);
    setDetail({
      ...prevDetail,
      reminders: prevDetail.reminders.filter((r) => r.id !== reminderId),
    });
    try {
      const updated = await deleteTaskReminder(prevDetail.id, reminderId);
      if (updated) setDetail(updated);
    } catch (err) {
      setDetail(prevDetail);
      setFeedbackMsg(err instanceof Error ? err.message : t.taskDetail.errScheduleReminder);
    }
  }

  const dueInfo = detail ? formatDueShort(detail.dueAt, dateLocale) : null;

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
            {detail && (
              <button
                type="button"
                onClick={() => setShowSharePanel((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]"
              >
                <Link2 className="size-3.5" />
                {t.taskDetail.share}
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
                    <span>
                      {t.common.archivedAt}: {formatDateTimeFull(detail.archivedAt, dateLocale)}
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
                      onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
                      className="w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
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
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]">
                    <Upload className="size-3.5" />
                    {busy ? t.taskDetail.uploading : t.taskDetail.attachFile}
                    <input type="file" className="hidden" disabled={busy} onChange={handleFileUpload} />
                  </label>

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
                <section className="space-y-3 rounded-lg border border-indigo-500/35 bg-[var(--wl-bg)] p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[var(--wl-text)]">
                      {t.taskDetail.sharePanelTitle}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowSharePanel(false)}
                      className="text-xs text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
                    >
                      {t.common.close}
                    </button>
                  </div>

                  <form onSubmit={handleCreateShareLink} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={shareLabel}
                      onChange={(e) => setShareLabel(e.target.value)}
                      placeholder={t.taskDetail.shareLabelPlaceholder}
                      className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={sharePin}
                      onChange={(e) => setSharePin(e.target.value)}
                      placeholder={t.taskDetail.sharePinPlaceholder}
                      className="mono-num rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                    />
                    <select
                      value={shareExpiryDays}
                      onChange={(e) => setShareExpiryDays(e.target.value)}
                      className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
                    >
                      <option value="7">{t.taskDetail.expires7Days}</option>
                      <option value="14">{t.taskDetail.expires14Days}</option>
                      <option value="30">{t.taskDetail.expires30Days}</option>
                      <option value="never">{t.common.noExpiration}</option>
                    </select>

                    <label className="flex items-center gap-2 text-xs text-[var(--wl-muted)] sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={shareCanRevise}
                        onChange={(e) => setShareCanRevise(e.target.checked)}
                        className="size-3.5 accent-indigo-600"
                      />
                      {t.taskDetail.allowApproveRevise}
                    </label>

                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      {t.taskDetail.createReviewLink}
                    </button>
                  </form>

                  {revealedShareUrl && (
                    <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3">
                      <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        {t.taskDetail.shareCreatedHint}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <code className="mono-num flex-1 truncate rounded border border-emerald-500/30 bg-[var(--wl-surface)] px-2.5 py-1 text-[11px] text-[var(--wl-text)]">
                          {revealedShareUrl}
                        </code>
                        <button
                          type="button"
                          onClick={copyShareUrl}
                          className="inline-flex items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-[11px] text-[var(--wl-text)]"
                        >
                          {copiedShare ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
                          {copiedShare ? t.common.copied : t.common.copy}
                        </button>
                      </div>
                    </div>
                  )}

                  {taskShareLinks.length > 0 && (
                    <div className="space-y-1.5">
                      {taskShareLinks.map((link) => (
                        <div
                          key={link.id}
                          className="flex items-center justify-between rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className="font-medium text-[var(--wl-text)]">
                              {link.label || t.taskDetail.reviewLinkFallback}
                            </span>
                            {link.hasPin && (
                              <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-600 dark:text-indigo-300">
                                PIN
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
                              className="text-red-600 hover:underline dark:text-red-400"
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

              {allLatestResolved && detail.status === 'revision_needed' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-xs text-indigo-700 dark:text-indigo-300">
                    <Sparkles className="size-4 shrink-0" />
                    <span>
                      {t.taskDetail.allItemsResolved(
                        latestRound?.versionNumber ?? 1,
                        detail.currentRoundNumber + 1,
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRoundForm(true)}
                    className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    {t.taskDetail.submitRound(detail.currentRoundNumber + 1)}
                  </button>
                </div>
              )}

              {showRoundForm && (
                <form
                  onSubmit={handleRoundSubmit}
                  className="space-y-3 rounded-lg border border-indigo-500/40 bg-[var(--wl-bg)] p-4"
                >
                  <p className="text-xs font-semibold text-[var(--wl-text)]">
                    {t.taskDetail.submitRoundTitle(detail.currentRoundNumber + 1)}
                  </p>
                  <input
                    type="url"
                    value={previewUrl}
                    onChange={(e) => setPreviewUrl(e.target.value)}
                    placeholder={t.taskDetail.previewUrlPlaceholder}
                    className="w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                  />
                  <textarea
                    rows={2}
                    value={changelog}
                    onChange={(e) => setChangelog(e.target.value)}
                    placeholder={t.taskDetail.changelogPlaceholder}
                    className="w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRoundForm(false)}
                      className="rounded-md border border-[var(--wl-border)] px-3 py-1.5 text-xs text-[var(--wl-muted)]"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      {t.taskDetail.saveRound(detail.currentRoundNumber + 1)}
                    </button>
                  </div>
                </form>
              )}

              {detail.attachments.length > 0 && (
                <section className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
                    <Paperclip className="size-3.5" />
                    {t.taskDetail.attachmentsHeading(detail.attachments.length)}
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {detail.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs hover:border-indigo-500/50"
                      >
                        <button
                          type="button"
                          onClick={() => void handleOpenAttachment(att.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left text-[var(--wl-text)]"
                        >
                          <FileText className="size-3.5 shrink-0 text-indigo-500" />
                          <span className="truncate">{att.originalFilename}</span>
                        </button>
                        <div className="ml-2 flex shrink-0 items-center gap-2">
                          <span className="mono-num text-[10px] text-[var(--wl-muted)]">
                            {Math.max(1, Math.round(att.sizeBytes / 1024))} KB
                          </span>
                          {formatDateShort(att.createdAt, dateLocale) && (
                            <span
                              title={formatDateTimeFull(att.createdAt, dateLocale) ?? undefined}
                              className="mono-num text-[10px] text-[var(--wl-muted)]"
                            >
                              {formatDateShort(att.createdAt, dateLocale)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteAttachment(att.id)}
                            aria-label={`${t.common.delete} ${att.originalFilename}`}
                            className="text-[var(--wl-muted)] hover:text-red-500"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
                  {t.taskDetail.revisionRoundsHeading(detail.revisionRounds.length)}
                </h3>

                {detail.revisionRounds.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--wl-border)] p-4 text-xs text-[var(--wl-muted)]">
                    {!detailLoaded && loading
                      ? t.taskDetail.loadingDetails
                      : t.taskDetail.noRevisionRounds}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {detail.revisionRounds.map((round, idx) => (
                      <div
                        key={round.id}
                        className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="mono-num rounded bg-indigo-500/15 px-2 py-0.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                              v{round.versionNumber}
                            </span>
                            <span className="text-[11px] capitalize text-[var(--wl-muted)]">
                              {round.decision.replace('_', ' ')}
                              {round.decidedBy ? ` (${round.decidedBy})` : ''}
                            </span>
                            {formatDateTimeFull(round.createdAt, dateLocale) && (
                              <span className="mono-num text-[11px] text-[var(--wl-muted)]">
                                {formatDateTimeFull(round.createdAt, dateLocale)}
                              </span>
                            )}
                            {round.decidedAt && formatDateTimeFull(round.decidedAt, dateLocale) && (
                              <span className="mono-num text-[11px] text-[var(--wl-muted)]">
                                · {t.taskDetail.decidedAtPrefix} {formatDateTimeFull(round.decidedAt, dateLocale)}
                              </span>
                            )}
                          </div>
                          {round.previewUrl && (
                            <a
                              href={round.previewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                            >
                              {t.taskDetail.preview}
                              <ExternalLink className="size-3" />
                            </a>
                          )}
                        </div>

                        {round.summaryChangelog && (
                          <p className="mt-2 text-xs text-[var(--wl-text)]">{round.summaryChangelog}</p>
                        )}

                        {idx === 0 && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--wl-border)] pt-2.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleApproveRound(round.id, false)}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                            >
                              <Check className="size-3" />
                              {t.taskDetail.approve}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleApproveRound(round.id, true)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="size-3" />
                              {t.taskDetail.approveAndDone}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                setReviseRoundId((prev) => (prev === round.id ? null : round.id))
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                            >
                              <RotateCcw className="size-3" />
                              {t.taskDetail.requestRevision}
                            </button>
                          </div>
                        )}

                        {reviseRoundId === round.id && (
                          <form
                            onSubmit={(e) => void handleRequestRevisionDecision(e, round.id)}
                            className="mt-2 space-y-2 rounded-md border border-amber-500/30 bg-[var(--wl-surface)] p-2.5"
                          >
                            <input
                              type="text"
                              value={reviseItemText}
                              onChange={(e) => setReviseItemText(e.target.value)}
                              placeholder={t.taskDetail.initialReviseItemPlaceholder}
                              className="w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1 text-xs text-[var(--wl-text)] outline-none focus:border-amber-500"
                            />
                            <textarea
                              rows={2}
                              value={reviseItemNote}
                              onChange={(e) => setReviseItemNote(e.target.value)}
                              placeholder={t.taskDetail.reviseNotePlaceholder}
                              className="w-full resize-y rounded-md border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-amber-500"
                            />
                            <div className="flex justify-end">
                              <button
                                type="submit"
                                disabled={busy}
                                className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700"
                              >
                                {t.taskDetail.markRevisionNeeded}
                              </button>
                            </div>
                          </form>
                        )}

                        {round.items.length > 0 && (
                          <ul className="mt-3 space-y-2 border-t border-[var(--wl-border)] pt-2.5">
                            {round.items.map((item) => (
                              <li key={item.id} className="rounded-md bg-[var(--wl-surface)]/50 px-2 py-1.5">
                                {editingItemId === item.id ? (
                                  <form
                                    onSubmit={(e) => void handleSaveEditItem(e, round.id, item.id)}
                                    className="space-y-1.5"
                                  >
                                    <input
                                      type="text"
                                      required
                                      value={editItemContent}
                                      onChange={(e) => setEditItemContent(e.target.value)}
                                      placeholder={t.taskDetail.editItemTitlePlaceholder}
                                      className="w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                                    />
                                    <textarea
                                      rows={3}
                                      value={editItemNote}
                                      onChange={(e) => setEditItemNote(e.target.value)}
                                      placeholder={t.taskDetail.editItemNotePlaceholder}
                                      className="w-full resize-y rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                                    />
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setEditingItemId(null)}
                                        className="rounded-md border border-[var(--wl-border)] px-2 py-1 text-[11px] text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
                                      >
                                        {t.common.cancel}
                                      </button>
                                      <button
                                        type="submit"
                                        disabled={busy || !editItemContent.trim()}
                                        className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                                      >
                                        {t.common.save}
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex min-w-0 flex-1 items-start gap-2 text-xs">
                                      <input
                                        id={`rev-item-${item.id}`}
                                        type="checkbox"
                                        checked={item.isResolved}
                                        onChange={() =>
                                          void handleToggleItem(round.id, item.id, item.isResolved)
                                        }
                                        className="mt-0.5 size-3.5 shrink-0 cursor-pointer rounded border-[var(--wl-border)] accent-indigo-600"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <label
                                          htmlFor={`rev-item-${item.id}`}
                                          className={cn(
                                            'block cursor-pointer',
                                            item.isResolved
                                              ? 'text-[var(--wl-muted)] line-through'
                                              : 'text-[var(--wl-text)]',
                                          )}
                                        >
                                          {item.content}
                                        </label>
                                        {item.sourceNote && (
                                          <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-[var(--wl-muted)]">
                                            {item.sourceNote}
                                          </p>
                                        )}
                                        <p className="mono-num mt-1 flex flex-wrap items-center gap-x-2 text-[10px] text-[var(--wl-muted)]">
                                          {formatDateTimeFull(item.createdAt, dateLocale) && (
                                            <span>
                                              {t.common.created} {formatDateTimeFull(item.createdAt, dateLocale)}
                                            </span>
                                          )}
                                          {item.isResolved &&
                                            item.resolvedAt &&
                                            formatDateTimeFull(item.resolvedAt, dateLocale) && (
                                              <span>
                                                · {t.taskDetail.resolvedAtPrefix}{' '}
                                                {formatDateTimeFull(item.resolvedAt, dateLocale)}
                                              </span>
                                            )}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => startEditItem(item)}
                                        aria-label={t.taskDetail.editItemAria}
                                        className="p-0.5 text-[var(--wl-muted)] hover:text-indigo-500"
                                      >
                                        <Pencil className="size-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteItem(round.id, item.id)}
                                        aria-label={t.taskDetail.deleteItemAria}
                                        className="p-0.5 text-[var(--wl-muted)] hover:text-red-500"
                                      >
                                        <Trash2 className="size-3" />
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}

                        {idx === 0 && (
                          <form
                            onSubmit={handleAddChecklistItem}
                            className="mt-3 space-y-2 border-t border-[var(--wl-border)] pt-2.5"
                          >
                            <input
                              type="text"
                              value={newItemText}
                              onChange={(e) => setNewItemText(e.target.value)}
                              placeholder={t.taskDetail.newItemPlaceholder}
                              className="w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                            />
                            <textarea
                              rows={2}
                              value={newItemNote}
                              onChange={(e) => setNewItemNote(e.target.value)}
                              placeholder={t.taskDetail.newItemNotePlaceholder}
                              className="w-full resize-y rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                            />
                            <div className="flex justify-end">
                              <button
                                type="submit"
                                disabled={!newItemText.trim()}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)] disabled:opacity-50"
                              >
                                <Plus className="size-3" />
                                {t.common.add}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
                  <BellRing className="size-3.5" />
                  {t.taskDetail.remindersHeading(detail.reminders.length)}
                </h3>

                <form
                  onSubmit={handleCreateReminder}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-3"
                >
                  <input
                    type="datetime-local"
                    required
                    value={remindLocal}
                    onChange={(e) => setRemindLocal(e.target.value)}
                    className="mono-num flex-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                  />
                  <label className="flex items-center gap-1 text-[11px] text-[var(--wl-muted)]">
                    <input
                      type="checkbox"
                      checked={remindPush}
                      onChange={(e) => setRemindPush(e.target.checked)}
                      className="size-3.5 accent-indigo-600"
                    />
                    {t.taskDetail.push}
                  </label>
                  <label className="flex items-center gap-1 text-[11px] text-[var(--wl-muted)]">
                    <input
                      type="checkbox"
                      checked={remindEmail}
                      onChange={(e) => setRemindEmail(e.target.checked)}
                      className="size-3.5 accent-indigo-600"
                    />
                    {t.taskDetail.email}
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <Plus className="size-3" />
                    {t.taskDetail.schedule}
                  </button>
                </form>

                {detail.reminders.length > 0 && (
                  <div className="space-y-1.5">
                    {detail.reminders.map((rem) => (
                      <div
                        key={rem.id}
                        className="flex items-center justify-between rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[var(--wl-elevated)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--wl-muted)]">
                            {rem.kind}
                          </span>
                          <span className="mono-num text-[var(--wl-text)]">
                            {new Date(rem.remindAt).toLocaleString(dateLocale)}
                          </span>
                          {rem.channelPush && (
                            <span className="text-[10px] text-indigo-600 dark:text-indigo-300">
                              {t.taskDetail.push}
                            </span>
                          )}
                          {rem.channelEmail && (
                            <span className="text-[10px] text-emerald-600 dark:text-emerald-300">
                              {t.taskDetail.email}
                            </span>
                          )}
                          {rem.sentAt && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                              {t.taskDetail.sent}
                            </span>
                          )}
                        </div>
                        {!rem.sentAt && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteReminder(rem.id)}
                            aria-label={t.taskDetail.cancelReminderAria}
                            className="text-[var(--wl-muted)] hover:text-red-500"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
