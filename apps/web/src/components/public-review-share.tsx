'use client';

import type {
  AttachmentDto,
  RevisionRoundDto,
  TaskPriority,
  TaskStatus,
} from '@workloop/shared';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { cn } from '@/lib/cn';
import { triggerFormSubmitOnModEnter } from '@/lib/keyboard';
import { useLocale } from './locale-provider';
import {
  formatDateShort,
  formatDateTimeFull,
  formatDueShort,
  PriorityText,
  StatusBadge,
} from './task-badges';

interface ReviewShareState {
  pinRequired: boolean;
  label: string | null;
  canSubmitRevision?: boolean;
  r2Enabled?: boolean;
  task?: {
    id: string;
    projectName: string | null;
    title: string;
    description: string | null;
    status: TaskStatus;
    priority: TaskPriority;
    dueAt: string | null;
    currentRoundNumber: number;
    revisionRounds: RevisionRoundDto[];
    attachments: AttachmentDto[];
  };
}

export function PublicReviewShare({ token }: { token: string }) {
  const { locale, dateLocale, toggleLocale, t } = useLocale();
  const [data, setData] = useState<ReviewShareState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [pin, setPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  const [reviewerName, setReviewerName] = useState('');
  const [draftItems, setDraftItems] = useState<string[]>(['']);
  const [busy, setBusy] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [lightbox, setLightbox] = useState<{
    url: string;
    filename: string;
    mimeType: string;
  } | null>(null);
  const backdropMouseDownRef = useRef(false);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && lightbox) {
        e.preventDefault();
        setLightbox(null);
        return;
      }
      triggerFormSubmitOnModEnter(e);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightbox]);

  const loadReview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/public/r/${encodeURIComponent(token)}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message ?? t.publicShare.errInvalidReview);
        setData(null);
        return;
      }
      setData(json.data as ReviewShareState);
    } catch {
      setError(t.publicShare.errLoadReview);
    } finally {
      setLoading(false);
    }
    // Keep callback stable across locale toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    void loadReview();
  }, [loadReview]);

  async function handleVerifyPin(e: FormEvent) {
    e.preventDefault();
    if (!pin.trim()) return;
    setPinBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/public/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, pin: pin.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message ?? t.publicShare.errIncorrectPin);
        return;
      }
      setPin('');
      await loadReview();
    } catch {
      setError(t.publicShare.errVerifyPin);
    } finally {
      setPinBusy(false);
    }
  }

  async function handleOpenAttachment(att: AttachmentDto) {
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/public/r/${encodeURIComponent(token)}/attachments/${att.id}/presign-download`,
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? t.publicShare.errFetchPreview);
      }
      const url = json.data.downloadUrl as string;
      if (att.mimeType.startsWith('image/')) {
        setLightbox({ url, filename: att.originalFilename, mimeType: att.mimeType });
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.publicShare.errOpenAttachment);
    }
  }

  async function handleUploadAttachment(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !data?.task) return;
    setBusy(true);
    setError(null);

    try {
      const latestRound = data.task.revisionRounds[0] ?? null;
      const presignRes = await fetch(`/api/v1/public/r/${encodeURIComponent(token)}/presign-upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          revisionRoundId: latestRound?.id ?? null,
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
        }),
      });
      const presignJson = await presignRes.json();
      if (!presignRes.ok || !presignJson.ok) {
        throw new Error(presignJson?.error?.message ?? t.publicShare.errUploadFailed);
      }

      const putRes = await fetch(presignJson.data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(t.publicShare.errUploadFailed);
      }

      const confirmRes = await fetch(
        `/api/v1/public/r/${encodeURIComponent(token)}/attachments/${presignJson.data.attachmentId}/confirm`,
        { method: 'POST' },
      );
      const confirmJson = await confirmRes.json();
      if (!confirmRes.ok || !confirmJson.ok) {
        throw new Error(confirmJson?.error?.message ?? t.publicShare.errUploadFailed);
      }

      await loadReview();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.publicShare.errUploadFailed);
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/v1/public/r/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          reviewerName: reviewerName.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? t.publicShare.errApprove);
      }
      setData(json.data as ReviewShareState);
      setSuccessMsg(t.publicShare.approvedSuccess);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.publicShare.errApprove);
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestRevision(e: FormEvent) {
    e.preventDefault();
    const cleaned = draftItems.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      setError(t.publicShare.errNeedRevisionPoint);
      return;
    }

    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/v1/public/r/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_revision',
          reviewerName: reviewerName.trim() || null,
          items: cleaned.map((content) => ({ content })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? t.publicShare.errRevisionSubmit);
      }
      setData(json.data as ReviewShareState);
      setDraftItems(['']);
      setSuccessMsg(t.publicShare.revisionSubmittedSuccess);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.publicShare.errRevisionSubmit);
    } finally {
      setBusy(false);
    }
  }

  const task = data?.task;
  const latestRound = task?.revisionRounds[0] ?? null;
  const dueInfo = task ? formatDueShort(task.dueAt, dateLocale) : null;

  return (
    <div className="min-h-screen bg-[var(--wl-bg)] px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex items-center justify-between gap-3 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="size-4" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                {t.publicShare.reviewPortalTag}
              </p>
              <h1 className="text-sm font-semibold text-[var(--wl-text)]">
                {task?.projectName || data?.label || t.publicShare.reviewPortalFallback}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {task && <StatusBadge status={task.status} />}
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={t.common.switchLanguage}
              title={t.common.switchLanguage}
              className="mono-num rounded-md border border-[var(--wl-border)] px-2 py-1 text-[11px] font-semibold uppercase text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              {locale.toUpperCase()}
            </button>
          </div>
        </header>

        {loading ? (
          <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-8 text-center text-xs text-[var(--wl-muted)]">
            {t.publicShare.loadingDeliverable}
          </div>
        ) : error && !data ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        ) : data?.pinRequired ? (
          <form
            onSubmit={handleVerifyPin}
            className="mx-auto max-w-sm space-y-4 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-6"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--wl-text)]">
              <Lock className="size-4 text-indigo-500" />
              {t.publicShare.pinRequired}
            </div>
            <p className="text-xs text-[var(--wl-muted)]">
              {t.publicShare.reviewPinDesc(data.label || t.publicShare.reviewPortalFallback)}
            </p>
            <input
              type="password"
              inputMode="numeric"
              required
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder={t.publicShare.pinPlaceholder}
              className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500"
            />
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={pinBusy}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {pinBusy ? t.publicShare.verifying : t.publicShare.unlockDeliverable}
            </button>
          </form>
        ) : task ? (
          <>
            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            {successMsg && (
              <p className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-4 shrink-0" />
                {successMsg}
              </p>
            )}

            <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[var(--wl-text)]">{task.title}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <PriorityText priority={task.priority} />
                  {dueInfo && (
                    <span
                      className={cn(
                        'mono-num text-xs',
                        dueInfo.isOverdue && task.status !== 'done'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-[var(--wl-muted)]',
                      )}
                    >
                      {t.common.due} {dueInfo.fullLabel}
                    </span>
                  )}
                  {task.currentRoundNumber > 0 && (
                    <span className="mono-num rounded border border-[var(--wl-border)] bg-[var(--wl-elevated)] px-2 py-0.5 text-xs font-medium text-[var(--wl-text)]">
                      v{task.currentRoundNumber}
                    </span>
                  )}
                </div>
              </div>
              {task.description && (
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[var(--wl-muted)]">
                  {task.description}
                </p>
              )}
            </section>

            {task.attachments.length > 0 && (
              <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
                  {t.publicShare.deliverableAttachments(task.attachments.length)}
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {task.attachments.map((att) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => void handleOpenAttachment(att)}
                      className="flex items-center justify-between rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-left text-xs hover:border-indigo-500/50"
                    >
                      <span className="flex items-center gap-2 truncate text-[var(--wl-text)]">
                        <FileText className="size-3.5 shrink-0 text-indigo-500" />
                        <span className="truncate">{att.originalFilename}</span>
                      </span>
                      <span className="mono-num ml-2 flex shrink-0 items-center gap-2 text-[10px] text-[var(--wl-muted)]">
                        <span>{Math.max(1, Math.round(att.sizeBytes / 1024))} KB</span>
                        {formatDateShort(att.createdAt, dateLocale) && (
                          <span title={formatDateTimeFull(att.createdAt, dateLocale) ?? undefined}>
                            {formatDateShort(att.createdAt, dateLocale)}
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {data.canSubmitRevision && latestRound && (
              <section className="space-y-4 rounded-xl border border-indigo-500/35 bg-[var(--wl-surface)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--wl-text)]">
                      {t.publicShare.reviewDecisionTitle(latestRound.versionNumber)}
                    </h3>
                    <p className="text-xs text-[var(--wl-muted)]">
                      {t.publicShare.reviewDecisionDesc}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApprove()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="size-3.5" />
                    {t.publicShare.approveDeliverable}
                  </button>
                </div>

                <form onSubmit={handleRequestRevision} className="space-y-3 border-t border-[var(--wl-border)] pt-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                        {t.publicShare.yourNameOptional}
                      </label>
                      <input
                        type="text"
                        value={reviewerName}
                        onChange={(e) => setReviewerName(e.target.value)}
                        placeholder={t.publicShare.reviewerNamePlaceholder}
                        className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                      />
                    </div>
                    {data.r2Enabled && (
                      <div className="flex items-end">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]">
                          <Upload className="size-3.5" />
                          {busy ? t.taskDetail.uploading : t.publicShare.uploadReference}
                          <input
                            type="file"
                            className="hidden"
                            disabled={busy}
                            onChange={handleUploadAttachment}
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-medium text-[var(--wl-muted)]">
                      {t.publicShare.revisionChecklistItems}
                    </p>
                    {draftItems.map((itemVal, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={itemVal}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((v, i) => (i === idx ? e.target.value : v)),
                            )
                          }
                          placeholder={t.publicShare.revisionItemPlaceholder(idx + 1)}
                          className="flex-1 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                        />
                        {draftItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={t.publicShare.removeItemAria}
                            className="text-[var(--wl-muted)] hover:text-red-500"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setDraftItems((prev) => [...prev, ''])}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      <Plus className="size-3.5" />
                      {t.publicShare.addAnotherPoint}
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    <RotateCcw className="size-3.5" />
                    {t.publicShare.requestRevision}
                  </button>
                </form>
              </section>
            )}

            <section className="space-y-3 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
                {t.publicShare.versionHistoryHeading(task.revisionRounds.length)}
              </h3>
              {task.revisionRounds.length === 0 ? (
                <p className="text-xs text-[var(--wl-muted)]">{t.publicShare.noVersionsYet}</p>
              ) : (
                <div className="space-y-3">
                  {task.revisionRounds.map((round) => (
                    <div
                      key={round.id}
                      className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-4"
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
                              · {t.taskDetail.decidedAtPrefix}{' '}
                              {formatDateTimeFull(round.decidedAt, dateLocale)}
                            </span>
                          )}
                        </div>
                        {round.previewUrl && /^https?:\/\//i.test(round.previewUrl) && (
                          <a
                            href={round.previewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            {t.publicShare.openPreview}
                            <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                      {round.summaryChangelog && (
                        <p className="mt-2 text-xs text-[var(--wl-text)]">
                          {round.summaryChangelog}
                        </p>
                      )}
                      {round.items.length > 0 && (
                        <ul className="mt-3 space-y-1.5 border-t border-[var(--wl-border)] pt-2.5 text-xs">
                          {round.items.map((item) => (
                            <li key={item.id}>
                              <span
                                className={
                                  item.isResolved
                                    ? 'text-[var(--wl-muted)] line-through'
                                    : 'text-[var(--wl-text)]'
                                }
                              >
                                {item.isResolved ? t.publicShare.resolvedPrefix : '- '}
                                {item.content}
                              </span>
                              {item.sourceNote && (
                                <p className="mt-0.5 whitespace-pre-wrap pl-3 text-[11px] text-[var(--wl-muted)]">
                                  {item.sourceNote}
                                </p>
                              )}
                              <p className="mono-num mt-0.5 flex flex-wrap items-center gap-x-2 pl-3 text-[10px] text-[var(--wl-muted)]">
                                {formatDateTimeFull(item.createdAt, dateLocale) && (
                                  <span>
                                    {t.common.created}{' '}
                                    {formatDateTimeFull(item.createdAt, dateLocale)}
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
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t.publicShare.openPreview}
          onMouseDown={(e) => {
            backdropMouseDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (backdropMouseDownRef.current && e.target === e.currentTarget) {
              setLightbox(null);
            }
            backdropMouseDownRef.current = false;
          }}
        >
          <div className="max-h-[90vh] max-w-4xl overflow-hidden rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--wl-border)] px-4 py-2.5">
              <span className="truncate text-xs font-medium text-[var(--wl-text)]">
                {lightbox.filename}
              </span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label={t.publicShare.closeLightboxAria}
                className="rounded p-1 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="max-h-[80vh] overflow-auto p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.url}
                alt={lightbox.filename}
                className="max-h-[75vh] w-auto rounded object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
