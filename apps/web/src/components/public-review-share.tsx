'use client';

import type {
  AttachmentDto,
  RevisionRoundDto,
  TaskPriority,
  TaskStatus,
} from '@workloop/shared';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Images,
  Layers,
  Lock,
  Paperclip,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { cn } from '@/lib/cn';
import { triggerFormSubmitOnModEnter } from '@/lib/keyboard';
import { ImagePreviewModal, type ImagePreviewModalItem } from './image-preview-modal';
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
  const [viewMode, setViewMode] = useState<'rounds' | 'gallery'>('rounds');
  const [selectedRoundFilter, setSelectedRoundFilter] = useState<string>('latest');
  const [galleryRoundFilter, setGalleryRoundFilter] = useState<string>('all');

  const [lightbox, setLightbox] = useState<ImagePreviewModalItem | null>(null);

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
      const fileDownloadUrl = (json.data.fileDownloadUrl as string | undefined) ?? url;
      if (att.mimeType.toLowerCase().startsWith('image/')) {
        setLightbox({
          url,
          downloadUrl: fileDownloadUrl,
          filename: att.originalFilename,
          sizeBytes: att.sizeBytes,
        });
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
  const roundVersionById = new Map(
    (task?.revisionRounds ?? []).map((round) => [round.id, round.versionNumber]),
  );
  const generalAttachments = (task?.attachments ?? []).filter((att) => !att.revisionRoundId);
  const visibleRounds = !task
    ? []
    : selectedRoundFilter === 'all'
      ? task.revisionRounds
      : selectedRoundFilter === 'latest'
        ? latestRound
          ? [latestRound]
          : []
        : (() => {
            const match = task.revisionRounds.find((round) => round.id === selectedRoundFilter);
            return match ? [match] : latestRound ? [latestRound] : [];
          })();
  const isViewingLatestOrEmpty =
    !latestRound || selectedRoundFilter === 'latest' || selectedRoundFilter === latestRound.id;
  const filteredGalleryAttachments = !task
    ? []
    : galleryRoundFilter === 'all'
      ? task.attachments
      : galleryRoundFilter === 'general'
        ? generalAttachments
        : task.attachments.filter((att) => att.revisionRoundId === galleryRoundFilter);

  function renderAttachmentButton(
    att: AttachmentDto,
    options?: { showRoundBadge?: boolean },
  ) {
    const isImage = att.mimeType.toLowerCase().startsWith('image/');
    const roundVersion = att.revisionRoundId ? roundVersionById.get(att.revisionRoundId) : undefined;
    return (
      <button
        key={att.id}
        type="button"
        onClick={() => void handleOpenAttachment(att)}
        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-left text-xs hover:border-indigo-500/50"
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 text-[var(--wl-text)]">
          {isImage ? (
            <ImageIcon className="size-3.5 shrink-0 text-indigo-500" />
          ) : (
            <FileText className="size-3.5 shrink-0 text-indigo-500" />
          )}
          <span className="truncate">{att.originalFilename}</span>
        </span>
        <span className="mono-num flex shrink-0 items-center gap-1.5 text-[10px] text-[var(--wl-muted)]">
          {options?.showRoundBadge && (
            <span className="rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1.5 py-0.5 font-medium text-[var(--wl-text)]">
              {roundVersion ? `v${roundVersion}` : t.publicShare.generalBadge}
            </span>
          )}
          <span
            className={cn(
              'rounded px-1.5 py-0.5 font-medium',
              att.uploadedBy === 'stakeholder'
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'bg-[var(--wl-elevated)] text-[var(--wl-muted)]',
            )}
          >
            {att.uploadedBy === 'stakeholder'
              ? t.publicShare.uploaderReviewer
              : t.publicShare.uploaderOwner}
          </span>
          <span>{Math.max(1, Math.round(att.sizeBytes / 1024))} KB</span>
          {formatDateShort(att.createdAt, dateLocale) && (
            <span title={formatDateTimeFull(att.createdAt, dateLocale) ?? undefined}>
              {formatDateShort(att.createdAt, dateLocale)}
            </span>
          )}
        </span>
      </button>
    );
  }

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

            <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
              <section className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5 md:col-span-4">
                <div>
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
                </div>

                {task.revisionRounds.length > 0 && latestRound && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--wl-border)] pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRoundFilter('latest');
                          setViewMode('rounds');
                        }}
                        className={cn(
                          'mono-num rounded-md border px-2.5 py-1 text-xs font-medium transition',
                          viewMode === 'rounds' &&
                            (selectedRoundFilter === 'latest' ||
                              selectedRoundFilter === latestRound.id)
                            ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                        )}
                      >
                        v{latestRound.versionNumber} ({t.publicShare.latestBadge})
                      </button>
                      {task.revisionRounds.slice(1, 4).map((round) => (
                        <button
                          key={round.id}
                          type="button"
                          onClick={() => {
                            setSelectedRoundFilter(round.id);
                            setViewMode('rounds');
                          }}
                          className={cn(
                            'mono-num rounded-md border px-2.5 py-1 text-xs font-medium transition',
                            viewMode === 'rounds' && selectedRoundFilter === round.id
                              ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                              : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                          )}
                        >
                          v{round.versionNumber}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRoundFilter('all');
                          setViewMode('rounds');
                        }}
                        className={cn(
                          'rounded-md border px-2.5 py-1 text-xs font-medium transition',
                          viewMode === 'rounds' && selectedRoundFilter === 'all'
                            ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                        )}
                      >
                        {t.publicShare.allRounds} ({task.revisionRounds.length})
                      </button>
                    </div>

                    <select
                      aria-label={t.publicShare.filterRoundAria}
                      value={selectedRoundFilter}
                      onChange={(e) => {
                        setSelectedRoundFilter(e.target.value);
                        setViewMode('rounds');
                      }}
                      className="mono-num rounded-md border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                    >
                      <option value="latest">
                        v{latestRound.versionNumber} ({t.publicShare.latestBadge})
                      </option>
                      {task.revisionRounds.slice(1).map((round) => (
                        <option key={round.id} value={round.id}>
                          v{round.versionNumber}
                        </option>
                      ))}
                      <option value="all">
                        {t.publicShare.allRounds} ({task.revisionRounds.length})
                      </option>
                    </select>
                  </div>
                )}
              </section>

              <button
                type="button"
                onClick={() => setViewMode((prev) => (prev === 'gallery' ? 'rounds' : 'gallery'))}
                className={cn(
                  'flex flex-col justify-between gap-2 rounded-xl border p-4 text-left transition md:col-span-1',
                  viewMode === 'gallery'
                    ? 'border-indigo-500/60 bg-indigo-500/10'
                    : 'border-[var(--wl-border)] bg-[var(--wl-surface)] hover:border-indigo-500/40',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                    <Images className="size-4" />
                  </span>
                  <span className="mono-num rounded border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--wl-text)]">
                    {t.publicShare.filesCount(task.attachments.length)}
                  </span>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[var(--wl-text)]">
                    {t.publicShare.taskGallery}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--wl-muted)]">
                    {viewMode === 'gallery'
                      ? t.publicShare.backToRounds
                      : t.publicShare.viewAllFiles}
                  </p>
                </div>
              </button>
            </div>

            {viewMode === 'gallery' ? (
              <section className="space-y-4 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
                    {t.publicShare.taskGalleryHeading(task.attachments.length)}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setViewMode('rounds')}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]"
                  >
                    <ArrowLeft className="size-3.5" />
                    {t.publicShare.backToRounds}
                  </button>
                </div>

                {task.attachments.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGalleryRoundFilter('all')}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-xs font-medium',
                        galleryRoundFilter === 'all'
                          ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                          : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                      )}
                    >
                      {t.publicShare.allRounds} ({task.attachments.length})
                    </button>
                    {task.revisionRounds
                      .filter((round) => round.attachments.length > 0)
                      .map((round) => (
                        <button
                          key={round.id}
                          type="button"
                          onClick={() => setGalleryRoundFilter(round.id)}
                          className={cn(
                            'mono-num rounded-md border px-2.5 py-1 text-xs font-medium',
                            galleryRoundFilter === round.id
                              ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                              : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                          )}
                        >
                          v{round.versionNumber} ({round.attachments.length})
                        </button>
                      ))}
                    {generalAttachments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setGalleryRoundFilter('general')}
                        className={cn(
                          'rounded-md border px-2.5 py-1 text-xs font-medium',
                          galleryRoundFilter === 'general'
                            ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                        )}
                      >
                        {t.publicShare.generalBadge} ({generalAttachments.length})
                      </button>
                    )}
                  </div>
                )}

                {filteredGalleryAttachments.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--wl-border)] p-4 text-xs text-[var(--wl-muted)]">
                    {t.publicShare.noAttachmentsYet}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {filteredGalleryAttachments.map((att) =>
                      renderAttachmentButton(att, { showRoundBadge: true }),
                    )}
                  </div>
                )}
              </section>
            ) : (
              <>
                {data.canSubmitRevision && isViewingLatestOrEmpty && (
                  <section className="space-y-4 rounded-xl border border-indigo-500/35 bg-[var(--wl-surface)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--wl-text)]">
                          {t.publicShare.reviewDecisionTitle(latestRound?.versionNumber ?? 1)}
                        </h3>
                        <p className="text-xs text-[var(--wl-muted)]">
                          {!latestRound ? t.publicShare.reviewV0Hint : t.publicShare.reviewDecisionDesc}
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

                    <form
                      onSubmit={handleRequestRevision}
                      className="space-y-3 border-t border-[var(--wl-border)] pt-4"
                    >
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

                {data.canSubmitRevision && !isViewingLatestOrEmpty && latestRound && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-2.5 text-xs">
                    <span className="text-indigo-700 dark:text-indigo-300">
                      {t.publicShare.viewingOlderRoundHint(latestRound.versionNumber)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedRoundFilter('latest')}
                      className="mono-num rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      {t.publicShare.goToLatestRound(latestRound.versionNumber)}
                    </button>
                  </div>
                )}

                <section className="space-y-3 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
                    {selectedRoundFilter === 'all' || task.revisionRounds.length === 0
                      ? t.publicShare.versionHistoryHeading(task.revisionRounds.length)
                      : `v${visibleRounds[0]?.versionNumber ?? task.currentRoundNumber}`}
                  </h3>
                  {task.revisionRounds.length === 0 ? (
                    <div className="space-y-3">
                      <p className="text-xs text-[var(--wl-muted)]">{t.publicShare.noVersionsYet}</p>
                      {generalAttachments.length > 0 && (
                        <div className="space-y-2 border-t border-[var(--wl-border)] pt-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--wl-muted)]">
                            <Paperclip className="size-3" />
                            {t.publicShare.generalAttachmentsHeading(generalAttachments.length)}
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {generalAttachments.map((att) => renderAttachmentButton(att))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {visibleRounds.map((round) => (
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
                          {round.attachments.length > 0 && (
                            <div className="mt-3 space-y-2 border-t border-[var(--wl-border)] pt-2.5">
                              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--wl-muted)]">
                                <Paperclip className="size-3" />
                                {t.publicShare.roundAttachmentsHeading(round.attachments.length)}
                              </p>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {round.attachments.map((att) => renderAttachmentButton(att))}
                              </div>
                            </div>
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
            )}
          </>
        ) : null}
      </div>

      <ImagePreviewModal
        item={lightbox}
        closeAriaLabel={t.publicShare.closeLightboxAria}
        downloadLabel={t.common.download}
        loadErrorLabel={t.common.imageLoadFailed}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
