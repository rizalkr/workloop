'use client';

import {
  RECURRING_CADENCES,
  TASK_PRIORITIES,
  type AiDraftCardDto,
  type AiReviewChannel,
  type AiRevisionItemsDraftCard,
  type AiReviewMessageDraftCard,
  type AiTaskBriefDraftCard,
  type AiToolCall,
  type RecurringCadence,
  type TaskPriority,
} from '@workloop/shared';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitPullRequestDraft,
  Link2,
  MessageSquareText,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { cn } from '@/lib/cn';
import { useLocale } from './locale-provider';
import { findActiveTaskShareLink } from './workspace/workspace-helpers';
import { useWorkspace } from './workspace-context';

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function submitAiCorrectionFeedback(params: {
  messageId: string | null;
  correctedToolCalls: AiToolCall[];
  notes?: string;
}) {
  if (!params.messageId) return;
  try {
    await fetch('/api/v1/ai/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messageId: params.messageId,
        rating: 'up',
        correctedToolCalls: params.correctedToolCalls,
        notes: params.notes ?? null,
      }),
    });
  } catch {
    // Feedback logging should never block primary task confirmation
  }
}

function TaskBriefCard({
  card,
  messageId,
  onCloseDrawer,
}: {
  card: AiTaskBriefDraftCard;
  messageId: string | null;
  onCloseDrawer: () => void;
}) {
  const { t } = useLocale();
  const {
    mode,
    projects,
    tags,
    createTask,
    createTaskReminder,
    createRecurringRule,
    openTask,
  } = useWorkspace();

  const p = card.proposal;
  const [title, setTitle] = useState(p.title);
  const [projectId, setProjectId] = useState(p.projectId ?? '');
  const [priority, setPriority] = useState<TaskPriority>(p.priority);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(p.tagIds);
  const [dueLocal, setDueLocal] = useState(toLocalDatetimeInput(p.dueAt));
  const [reminderLocal, setReminderLocal] = useState(toLocalDatetimeInput(p.reminderAt));
  const [requesterName, setRequesterName] = useState(p.requesterName ?? '');
  const [description, setDescription] = useState(p.description ?? '');
  const [createRecurring, setCreateRecurring] = useState(Boolean(p.recurringCadence));
  const [cadence, setCadence] = useState<RecurringCadence>(p.recurringCadence ?? 'weekly');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedTaskId, setSavedTaskId] = useState<string | null>(null);

  function toggleTag(tagId: string) {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  }

  function hasEdits(): boolean {
    const origDue = toLocalDatetimeInput(p.dueAt);
    const origRem = toLocalDatetimeInput(p.reminderAt);
    const origTags = [...p.tagIds].sort().join(',');
    const curTags = [...selectedTagIds].sort().join(',');
    return (
      title.trim() !== p.title.trim() ||
      (projectId || null) !== (p.projectId || null) ||
      priority !== p.priority ||
      curTags !== origTags ||
      dueLocal !== origDue ||
      reminderLocal !== origRem ||
      requesterName.trim() !== (p.requesterName ?? '').trim() ||
      description.trim() !== (p.description ?? '').trim() ||
      (createRecurring ? cadence : null) !== (p.recurringCadence ?? null)
    );
  }

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || busy || savedTaskId) return;
    setBusy(true);
    setError(null);

    try {
      const dueIso = dueLocal ? new Date(dueLocal).toISOString() : null;
      const reminderIso = reminderLocal ? new Date(reminderLocal).toISOString() : null;

      const created = await createTask({
        title: title.trim(),
        description: description.trim() || null,
        projectId: projectId || null,
        status: 'backlog',
        priority,
        dueAt: dueIso,
        requesterName: requesterName.trim() || null,
        tagIds: selectedTagIds,
        source: 'ai_draft',
      });

      if (created && reminderIso) {
        await createTaskReminder(created.id, {
          remindAt: reminderIso,
          channelPush: true,
          channelEmail: false,
        });
      }

      if (createRecurring) {
        await createRecurringRule({
          projectId: projectId || null,
          titleTemplate: title.trim(),
          descriptionTemplate: description.trim() || null,
          priority,
          defaultTagIds: selectedTagIds,
          cadence,
          intervalValue: 1,
          timeOfDay: '08:00:00',
          timezone: 'Asia/Jakarta',
          isActive: true,
        });
      }

      if (mode === 'live' && messageId && hasEdits()) {
        const selectedTagNames = tags
          .filter((tag) => selectedTagIds.includes(tag.id))
          .map((tag) => tag.name);
        await submitAiCorrectionFeedback({
          messageId,
          correctedToolCalls: [
            {
              id: card.rawToolCall.id,
              type: 'function',
              function: {
                name: 'proposeTaskFromBrief',
                arguments: {
                  title: title.trim(),
                  projectId: projectId || null,
                  description: description.trim() || null,
                  tags: selectedTagNames,
                  priority,
                  dueAt: dueIso,
                  reminderAt: reminderIso,
                  requesterName: requesterName.trim() || null,
                  recurringCadence: createRecurring ? cadence : null,
                },
              },
            },
          ],
          notes: 'Owner edited task draft confirmation card before saving',
        });
      }

      setSavedTaskId(created?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.ai.errSaveDraft);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void handleConfirm(e)}
      className="rounded-xl border border-indigo-500/30 bg-[var(--wl-surface)] p-3.5 text-xs"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-300">
          <Sparkles className="size-3.5" />
          {t.ai.cardTaskTitle}
        </span>
        {savedTaskId && (
          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-3" />
            {t.ai.savedBadge}
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
            {t.ai.fieldTitle}
          </label>
          <input
            type="text"
            required
            disabled={Boolean(savedTaskId)}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.common.project}
            </label>
            <select
              disabled={Boolean(savedTaskId)}
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2 py-1.5 text-xs text-[var(--wl-text)]"
            >
              <option value="">{t.common.noProject}</option>
              {projects
                .filter((proj) => !proj.isArchived)
                .map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.common.priority}
            </label>
            <select
              disabled={Boolean(savedTaskId)}
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2 py-1.5 text-xs text-[var(--wl-text)]"
            >
              {TASK_PRIORITIES.map((prio) => (
                <option key={prio} value={prio}>
                  {t.priority[prio]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
            {t.common.tags}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => {
              const active = selectedTagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  disabled={Boolean(savedTaskId)}
                  onClick={() => toggleTag(tag.id)}
                  className={cn(
                    'rounded-md border px-2 py-0.5 text-[11px] transition',
                    active
                      ? 'border-indigo-500 bg-indigo-500/15 font-medium text-indigo-600 dark:text-indigo-300'
                      : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)]',
                  )}
                >
                  {tag.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.ai.fieldDueAt}
            </label>
            <input
              type="datetime-local"
              disabled={Boolean(savedTaskId)}
              value={dueLocal}
              onChange={(e) => setDueLocal(e.target.value)}
              className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2 py-1.5 text-xs text-[var(--wl-text)]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.ai.fieldReminder}
            </label>
            <input
              type="datetime-local"
              disabled={Boolean(savedTaskId)}
              value={reminderLocal}
              onChange={(e) => setReminderLocal(e.target.value)}
              className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2 py-1.5 text-xs text-[var(--wl-text)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.ai.fieldRequester}
            </label>
            <input
              type="text"
              disabled={Boolean(savedTaskId)}
              value={requesterName}
              onChange={(e) => setRequesterName(e.target.value)}
              placeholder={t.ai.requesterPlaceholder}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            />
          </div>

          <div className="flex flex-col justify-end">
            <label className="flex items-center gap-2 text-[11px] text-[var(--wl-text)]">
              <input
                type="checkbox"
                disabled={Boolean(savedTaskId)}
                checked={createRecurring}
                onChange={(e) => setCreateRecurring(e.target.checked)}
                className="size-3.5 accent-indigo-600"
              />
              <CalendarClock className="size-3.5 text-[var(--wl-muted)]" />
              {t.ai.alsoCreateRecurring}
            </label>
            {createRecurring && (
              <select
                disabled={Boolean(savedTaskId)}
                value={cadence}
                onChange={(e) => setCadence(e.target.value as RecurringCadence)}
                className="mt-1 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2 py-1 text-xs text-[var(--wl-text)]"
              >
                {RECURRING_CADENCES.map((c) => (
                  <option key={c} value={c}>
                    {t.cadence[c]}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
            {t.ai.fieldDescription}
          </label>
          <textarea
            rows={2}
            disabled={Boolean(savedTaskId)}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {error && <p className="mt-2 text-[11px] text-red-600 dark:text-red-400">{error}</p>}

      <div className="mt-3 flex items-center justify-end gap-2">
        {savedTaskId ? (
          <button
            type="button"
            onClick={() => {
              openTask(savedTaskId);
              onCloseDrawer();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <ExternalLink className="size-3.5" />
            {t.ai.openTask}
          </button>
        ) : (
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Check className="size-3.5" />
            {busy ? t.common.saving : t.ai.confirmAndSave}
          </button>
        )}
      </div>
    </form>
  );
}

function RevisionItemsCard({
  card,
  messageId,
  onCloseDrawer,
}: {
  card: AiRevisionItemsDraftCard;
  messageId: string | null;
  onCloseDrawer: () => void;
}) {
  const { t } = useLocale();
  const {
    mode,
    tasks,
    loadTaskDetail,
    submitRevisionRound,
    decideRevisionRound,
    updateTaskStatus,
    openTask,
  } = useWorkspace();

  const p = card.proposal;
  const [taskId, setTaskId] = useState(p.taskId ?? tasks[0]?.id ?? '');
  const [targetStatus, setTargetStatus] = useState<'revision_needed' | 'in_progress'>(
    p.targetStatus,
  );
  const [items, setItems] = useState(
    p.items.length > 0 ? p.items : [{ content: '', sourceNote: null }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedTaskId, setAppliedTaskId] = useState<string | null>(null);

  function updateItem(idx: number, content: string) {
    setItems((prev) => prev.map((item, i) => (i === idx ? { ...item, content } : item)));
  }

  function updateItemNote(idx: number, sourceNote: string) {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, sourceNote: sourceNote || null } : item)),
    );
  }

  function removeItem(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  function addRow() {
    setItems((prev) => [...prev, { content: '', sourceNote: null }]);
  }

  function hasEdits(cleanItems: Array<{ content: string; sourceNote: string | null }>): boolean {
    if (taskId !== (p.taskId ?? '') || targetStatus !== p.targetStatus) return true;
    if (cleanItems.length !== p.items.length) return true;
    return cleanItems.some(
      (item, idx) =>
        item.content !== p.items[idx]?.content ||
        (item.sourceNote ?? null) !== (p.items[idx]?.sourceNote ?? null),
    );
  }

  async function handleApply(e: FormEvent) {
    e.preventDefault();
    const cleanItems = items
      .map((item) => ({
        content: item.content.trim(),
        sourceNote: item.sourceNote?.trim() || null,
      }))
      .filter((item) => item.content.length > 0);
    if (!taskId || cleanItems.length === 0 || busy || appliedTaskId) return;

    setBusy(true);
    setError(null);
    try {
      let roundId = taskId === p.taskId ? p.activeRoundId : null;
      if (!roundId) {
        const detail = await loadTaskDetail(taskId);
        roundId = detail?.revisionRounds[0]?.id ?? null;
      }

      if (roundId) {
        await decideRevisionRound(taskId, roundId, {
          decision: 'revision_requested',
          createdBy: 'ai_draft',
          items: cleanItems,
        });
        if (targetStatus === 'in_progress') {
          await updateTaskStatus(taskId, 'in_progress');
        }
      } else {
        await submitRevisionRound(taskId, {
          summaryChangelog: p.roundNote ?? 'AI-parsed review feedback',
          createdBy: 'ai_draft',
          items: cleanItems,
        });
        if (targetStatus === 'in_progress') {
          await updateTaskStatus(taskId, 'in_progress');
        }
      }

      if (mode === 'live' && messageId && hasEdits(cleanItems)) {
        await submitAiCorrectionFeedback({
          messageId,
          correctedToolCalls: [
            {
              id: card.rawToolCall.id,
              type: 'function',
              function: {
                name: 'proposeRevisionItems',
                arguments: {
                  taskId,
                  targetStatus,
                  roundNote: p.roundNote,
                  items: cleanItems,
                },
              },
            },
          ],
          notes: 'Owner edited revision checklist draft before applying',
        });
      }

      setAppliedTaskId(taskId);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.ai.errApplyRevision);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void handleApply(e)}
      className="rounded-xl border border-amber-500/35 bg-[var(--wl-surface)] p-3.5 text-xs"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-300">
          <GitPullRequestDraft className="size-3.5" />
          {t.ai.cardRevisionTitle}
          {p.activeVersionNumber ? ` (v${p.activeVersionNumber})` : ''}
        </span>
        {appliedTaskId && (
          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-3" />
            {t.ai.appliedBadge}
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.ai.targetTask}
            </label>
            <select
              required
              disabled={Boolean(appliedTaskId)}
              value={taskId}
              onChange={(e) => setTaskId(e.target.value)}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2 py-1.5 text-xs text-[var(--wl-text)]"
            >
              <option value="">{t.ai.selectTask}</option>
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.ai.targetStatus}
            </label>
            <select
              disabled={Boolean(appliedTaskId)}
              value={targetStatus}
              onChange={(e) =>
                setTargetStatus(e.target.value as 'revision_needed' | 'in_progress')
              }
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2 py-1.5 text-xs text-[var(--wl-text)]"
            >
              <option value="revision_needed">{t.status.revision_needed}</option>
              <option value="in_progress">{t.status.in_progress}</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium text-[var(--wl-muted)]">
              {t.ai.checklistItemsCount(items.length)}
            </label>
            {!appliedTaskId && (
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                <Plus className="size-3" />
                {t.ai.addRow}
              </button>
            )}
          </div>

          {items.map((item, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  required
                  disabled={Boolean(appliedTaskId)}
                  value={item.content}
                  onChange={(e) => updateItem(idx, e.target.value)}
                  placeholder={t.ai.revisionPointPlaceholder(idx + 1)}
                  className="flex-1 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-amber-500"
                />
                {!appliedTaskId && items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    aria-label={t.ai.removeRowAria}
                    className="rounded p-1 text-[var(--wl-muted)] hover:text-red-500"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                disabled={Boolean(appliedTaskId)}
                value={item.sourceNote ?? ''}
                onChange={(e) => updateItemNote(idx, e.target.value)}
                placeholder={t.ai.revisionNotePlaceholder}
                className="w-full resize-y rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-[11px] text-[var(--wl-text)] outline-none focus:border-amber-500"
              />
            </div>
          ))}
        </div>
      </div>

      {error && <p className="mt-2 text-[11px] text-red-600 dark:text-red-400">{error}</p>}

      <div className="mt-3 flex items-center justify-end gap-2">
        {appliedTaskId ? (
          <button
            type="button"
            onClick={() => {
              openTask(appliedTaskId);
              onCloseDrawer();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <ExternalLink className="size-3.5" />
            {t.ai.openTask}
          </button>
        ) : (
          <button
            type="submit"
            disabled={busy || !taskId}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60"
          >
            <Check className="size-3.5" />
            {busy ? t.common.saving : t.ai.confirmAndApply}
          </button>
        )}
      </div>
    </form>
  );
}

function ReviewMessageCard({
  card,
  messageId,
}: {
  card: AiReviewMessageDraftCard;
  messageId: string | null;
}) {
  const { t } = useLocale();
  const { mode, shareLinks, createShareLink } = useWorkspace();
  const p = card.proposal;

  const [channel, setChannel] = useState<AiReviewChannel>(p.channel);
  const [subject, setSubject] = useState(
    p.subject ?? (p.taskTitle ? `[Review] ${p.taskTitle}` : ''),
  );
  const [body, setBody] = useState(p.messageBody);
  const [copied, setCopied] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleInsertShareLink() {
    if (!p.taskId || linkBusy) return;
    setLinkBusy(true);
    setError(null);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const existing = findActiveTaskShareLink(shareLinks, p.taskId);
      let sharePath = existing?.sharePath ?? null;
      if (!sharePath) {
        const created = await createShareLink({
          scope: 'task',
          taskId: p.taskId,
          label: p.versionNumber ? `Review v${p.versionNumber}` : 'Deliverable Review',
          canCreateRequest: false,
          canSubmitRevision: true,
          expiresInDays: null,
        });
        sharePath = created?.sharePath ?? null;
      }
      if (sharePath) {
        const fullUrl = `${origin}${sharePath}`;
        setBody((prev) =>
          prev.includes('/r/{token}')
            ? prev.replace(/\[Gunakan tombol .*?\]/, `Link review interaktif: ${fullUrl}`)
            : `${prev.trim()}\n\nLink review interaktif: ${fullUrl}`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.ai.errCreateLink);
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleCopy() {
    const fullText =
      channel === 'email' && subject.trim() ? `Subject: ${subject.trim()}\n\n${body}` : body;
    await navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);

    if (
      mode === 'live' &&
      messageId &&
      (channel !== p.channel || body.trim() !== p.messageBody.trim())
    ) {
      await submitAiCorrectionFeedback({
        messageId,
        correctedToolCalls: [
          {
            id: card.rawToolCall.id,
            type: 'function',
            function: {
              name: 'draftReviewMessage',
              arguments: {
                taskId: p.taskId,
                channel,
                versionNumber: p.versionNumber,
                includeShareLink: p.includeShareLink,
              },
            },
          },
        ],
        notes: 'Owner adjusted drafted review message before copying',
      });
    }
  }

  return (
    <div className="rounded-xl border border-emerald-500/35 bg-[var(--wl-surface)] p-3.5 text-xs">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
          <MessageSquareText className="size-3.5" />
          {t.ai.cardMessageTitle}
          {p.taskTitle ? ` — ${p.taskTitle}` : ''}
        </span>

        <div className="flex items-center gap-1 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-0.5">
          {(['whatsapp', 'email'] as AiReviewChannel[]).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannel(ch)}
              className={cn(
                'rounded-md px-2 py-0.5 text-[11px] font-medium capitalize transition',
                channel === ch
                  ? 'bg-indigo-600 text-white'
                  : 'text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
              )}
            >
              {ch}
            </button>
          ))}
        </div>
      </div>

      {channel === 'email' && (
        <div className="mb-2">
          <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
            {t.ai.subject}
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
          />
        </div>
      )}

      <textarea
        rows={6}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-2 text-xs leading-relaxed text-[var(--wl-text)] outline-none focus:border-emerald-500"
      />

      {error && <p className="mt-1.5 text-[11px] text-red-600 dark:text-red-400">{error}</p>}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        {p.taskId ? (
          <button
            type="button"
            disabled={linkBusy}
            onClick={() => void handleInsertShareLink()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)] disabled:opacity-60"
          >
            <Link2 className="size-3.5" />
            {linkBusy ? t.ai.generatingLink : t.ai.generateInsertLink}
          </button>
        ) : (
          <span />
        )}

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? t.common.copied : t.ai.copyMessage}
        </button>
      </div>
    </div>
  );
}

export function AiDraftCardList({
  cards,
  messageId,
  onCloseDrawer,
}: {
  cards: AiDraftCardDto[];
  messageId: string | null;
  onCloseDrawer: () => void;
}) {
  if (cards.length === 0) return null;

  return (
    <div className="mt-2 space-y-2.5">
      {cards.map((card, index) => {
        if (card.kind === 'task_brief') {
          return (
            <TaskBriefCard
              key={`${card.kind}-${index}`}
              card={card}
              messageId={messageId}
              onCloseDrawer={onCloseDrawer}
            />
          );
        }
        if (card.kind === 'revision_items') {
          return (
            <RevisionItemsCard
              key={`${card.kind}-${index}`}
              card={card}
              messageId={messageId}
              onCloseDrawer={onCloseDrawer}
            />
          );
        }
        return (
          <ReviewMessageCard key={`${card.kind}-${index}`} card={card} messageId={messageId} />
        );
      })}
    </div>
  );
}
