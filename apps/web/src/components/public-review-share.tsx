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
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { PriorityText, StatusBadge } from './task-badges';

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

  const loadReview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/public/r/${encodeURIComponent(token)}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message ?? 'This review link is invalid or expired.');
        setData(null);
        return;
      }
      setData(json.data as ReviewShareState);
    } catch {
      setError('Failed to load deliverable review.');
    } finally {
      setLoading(false);
    }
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
        setError(json?.error?.message ?? 'Incorrect PIN');
        return;
      }
      setPin('');
      await loadReview();
    } catch {
      setError('PIN verification failed.');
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
        throw new Error(json?.error?.message ?? 'Could not fetch preview');
      }
      const url = json.data.downloadUrl as string;
      if (att.mimeType.startsWith('image/')) {
        setLightbox({ url, filename: att.originalFilename, mimeType: att.mimeType });
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open attachment');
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
        throw new Error(presignJson?.error?.message ?? 'Presign upload failed');
      }

      const putRes = await fetch(presignJson.data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Upload to storage failed');
      }

      const confirmRes = await fetch(
        `/api/v1/public/r/${encodeURIComponent(token)}/attachments/${presignJson.data.attachmentId}/confirm`,
        { method: 'POST' },
      );
      const confirmJson = await confirmRes.json();
      if (!confirmRes.ok || !confirmJson.ok) {
        throw new Error(confirmJson?.error?.message ?? 'Upload confirmation failed');
      }

      await loadReview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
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
        throw new Error(json?.error?.message ?? 'Could not submit approval');
      }
      setData(json.data as ReviewShareState);
      setSuccessMsg('Deliverable approved. The owner has been notified.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestRevision(e: FormEvent) {
    e.preventDefault();
    const cleaned = draftItems.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      setError('Add at least one revision checklist item.');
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
        throw new Error(json?.error?.message ?? 'Could not submit revision request');
      }
      setData(json.data as ReviewShareState);
      setDraftItems(['']);
      setSuccessMsg('Revision feedback submitted. The owner has been notified.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revision submission failed');
    } finally {
      setBusy(false);
    }
  }

  const task = data?.task;
  const latestRound = task?.revisionRounds[0] ?? null;

  return (
    <div className="min-h-screen bg-[var(--wl-bg)] px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex items-center justify-between rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="size-4" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                Workloop Deliverable Review
              </p>
              <h1 className="text-sm font-semibold text-[var(--wl-text)]">
                {task?.projectName || data?.label || 'Review Portal'}
              </h1>
            </div>
          </div>
          {task && <StatusBadge status={task.status} />}
        </header>

        {loading ? (
          <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-8 text-center text-xs text-[var(--wl-muted)]">
            Loading deliverable...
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
              PIN Required
            </div>
            <p className="text-xs text-[var(--wl-muted)]">
              Enter the 4–8 digit PIN to review {data.label || 'this deliverable'}.
            </p>
            <input
              type="password"
              inputMode="numeric"
              required
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter PIN..."
              className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500"
            />
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={pinBusy}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {pinBusy ? 'Verifying...' : 'Unlock Deliverable'}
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
                <div className="flex items-center gap-2">
                  <PriorityText priority={task.priority} />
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
                  Deliverable Attachments ({task.attachments.length})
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
                      <span className="mono-num ml-2 shrink-0 text-[10px] text-[var(--wl-muted)]">
                        {Math.max(1, Math.round(att.sizeBytes / 1024))} KB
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
                      Review Decision — Round v{latestRound.versionNumber}
                    </h3>
                    <p className="text-xs text-[var(--wl-muted)]">
                      Approve this deliverable or submit structured revision points.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApprove()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="size-3.5" />
                    Approve Deliverable
                  </button>
                </div>

                <form onSubmit={handleRequestRevision} className="space-y-3 border-t border-[var(--wl-border)] pt-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                        Your Name (optional)
                      </label>
                      <input
                        type="text"
                        value={reviewerName}
                        onChange={(e) => setReviewerName(e.target.value)}
                        placeholder="e.g., Product Lead"
                        className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                      />
                    </div>
                    {data.r2Enabled && (
                      <div className="flex items-end">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]">
                          <Upload className="size-3.5" />
                          {busy ? 'Uploading...' : 'Upload Reference Screenshot'}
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
                      Revision Checklist Items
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
                          placeholder={`Revision item #${idx + 1}...`}
                          className="flex-1 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                        />
                        {draftItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove item"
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
                      Add another revision point
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    <RotateCcw className="size-3.5" />
                    Request Revision
                  </button>
                </form>
              </section>
            )}

            <section className="space-y-3 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
                Version History ({task.revisionRounds.length})
              </h3>
              {task.revisionRounds.length === 0 ? (
                <p className="text-xs text-[var(--wl-muted)]">
                  No deliverable versions submitted yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {task.revisionRounds.map((round) => (
                    <div
                      key={round.id}
                      className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="mono-num rounded bg-indigo-500/15 px-2 py-0.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                            v{round.versionNumber}
                          </span>
                          <span className="text-[11px] capitalize text-[var(--wl-muted)]">
                            {round.decision.replace('_', ' ')}
                            {round.decidedBy ? ` (${round.decidedBy})` : ''}
                          </span>
                        </div>
                        {round.previewUrl && /^https?:\/\//i.test(round.previewUrl) && (
                          <a
                            href={round.previewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            Open Preview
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
                                {item.isResolved ? '[Resolved] ' : '- '}
                                {item.content}
                              </span>
                              {item.sourceNote && (
                                <p className="mt-0.5 whitespace-pre-wrap pl-3 text-[11px] text-[var(--wl-muted)]">
                                  {item.sourceNote}
                                </p>
                              )}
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
          aria-label="Attachment preview"
        >
          <div className="max-h-[90vh] max-w-4xl overflow-hidden rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--wl-border)] px-4 py-2.5">
              <span className="truncate text-xs font-medium text-[var(--wl-text)]">
                {lightbox.filename}
              </span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Close lightbox"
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
