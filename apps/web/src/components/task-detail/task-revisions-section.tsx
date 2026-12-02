'use client';

import type { AttachmentDto, TaskDetailDto } from '@workloop/shared';
import {
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  useState,
  type ChangeEvent,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from 'react';
import { cn } from '@/lib/cn';
import { ImagePreviewModal, type ImagePreviewModalItem } from '../image-preview-modal';
import { ESCAPE_PRIORITY, useEscapeLayer } from '../keyboard-provider';
import { useLocale } from '../locale-provider';
import { formatDateTimeFull } from '../task-badges';
import { useWorkspace } from '../workspace-context';

interface TaskRevisionsSectionProps {
  detail: TaskDetailDto;
  detailLoaded: boolean;
  loading: boolean;
  showRoundForm: boolean;
  onSetShowRoundForm: (show: boolean) => void;
  onDetailChange: Dispatch<SetStateAction<TaskDetailDto | null>>;
  onError: (msg: string | null) => void;
}

export function TaskRevisionsSection({
  detail,
  detailLoaded,
  loading,
  showRoundForm,
  onSetShowRoundForm,
  onDetailChange,
  onError,
}: TaskRevisionsSectionProps) {
  const { t, dateLocale } = useLocale();
  const {
    submitRevisionRound,
    decideRevisionRound,
    addRevisionItem,
    updateRevisionItem,
    toggleRevisionItem,
    deleteRevisionItem,
    uploadTaskAttachment,
    deleteAttachment,
    getAttachmentPresign,
  } = useWorkspace();

  const [previewUrl, setPreviewUrl] = useState('');
  const [changelog, setChangelog] = useState('');
  const [pendingRoundFiles, setPendingRoundFiles] = useState<File[]>([]);
  const [newItemText, setNewItemText] = useState('');
  const [newItemNote, setNewItemNote] = useState('');
  const [addingItem, setAddingItem] = useState(false);
  const [reviseRoundId, setReviseRoundId] = useState<string | null>(null);
  const [reviseItemText, setReviseItemText] = useState('');
  const [reviseItemNote, setReviseItemNote] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemContent, setEditItemContent] = useState('');
  const [editItemNote, setEditItemNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadingRoundId, setUploadingRoundId] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImagePreviewModalItem | null>(null);
  const [openingAttachmentId, setOpeningAttachmentId] = useState<string | null>(null);

  useEscapeLayer(
    'task-revision-attachment-preview',
    Boolean(preview),
    ESCAPE_PRIORITY.MODAL,
    () => setPreview(null),
  );
  useEscapeLayer(
    'task-detail-edit-item',
    Boolean(editingItemId),
    ESCAPE_PRIORITY.DRAWER_SUBPANEL_HIGH,
    () => setEditingItemId(null),
  );
  useEscapeLayer(
    'task-detail-revise-round',
    Boolean(reviseRoundId),
    ESCAPE_PRIORITY.DRAWER_SUBPANEL_MED,
    () => setReviseRoundId(null),
  );

  const latestRound = detail.revisionRounds[0] ?? null;
  const allLatestResolved =
    Boolean(latestRound) &&
    (latestRound?.items.length ?? 0) > 0 &&
    latestRound!.items.every((item) => item.isResolved);

  function handleSelectRoundFiles(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0) return;
    setPendingRoundFiles((prev) => [...prev, ...picked]);
  }

  async function handleUploadToRound(roundId: string, e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0 || uploadingRoundId !== null) return;

    setUploadingRoundId(roundId);
    onError(null);
    try {
      for (const file of picked) {
        const updated = await uploadTaskAttachment(detail.id, file, roundId);
        if (updated) onDetailChange(updated);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errUpload);
    } finally {
      setUploadingRoundId(null);
    }
  }

  async function handleOpenAttachment(att: AttachmentDto) {
    if (openingAttachmentId) return;
    setOpeningAttachmentId(att.id);
    onError(null);
    try {
      const urls = await getAttachmentPresign(att.id);
      if (!urls) return;
      if (att.mimeType.toLowerCase().startsWith('image/')) {
        setPreview({
          url: urls.downloadUrl,
          downloadUrl: urls.fileDownloadUrl,
          filename: att.originalFilename,
          sizeBytes: att.sizeBytes,
        });
      } else {
        window.open(urls.downloadUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errOpenAttachment);
    } finally {
      setOpeningAttachmentId(null);
    }
  }

  async function handleDeleteAttachment(attachmentId: string) {
    const prevDetail = detail;
    onError(null);
    onDetailChange({
      ...prevDetail,
      attachments: prevDetail.attachments.filter((att) => att.id !== attachmentId),
      revisionRounds: prevDetail.revisionRounds.map((round) => ({
        ...round,
        attachments: round.attachments.filter((att) => att.id !== attachmentId),
      })),
    });
    try {
      const updated = await deleteAttachment(prevDetail.id, attachmentId);
      if (updated) onDetailChange(updated);
    } catch (err) {
      onDetailChange(prevDetail);
      onError(err instanceof Error ? err.message : t.taskDetail.errOpenAttachment);
    }
  }

  async function handleRoundSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    onError(null);

    try {
      let latestDetail = await submitRevisionRound(detail.id, {
        previewUrl: previewUrl.trim() || null,
        summaryChangelog: changelog.trim() || null,
      });
      if (latestDetail) onDetailChange(latestDetail);

      const newRoundId = latestDetail?.revisionRounds[0]?.id ?? null;
      if (pendingRoundFiles.length > 0 && newRoundId) {
        for (let idx = 0; idx < pendingRoundFiles.length; idx++) {
          const file = pendingRoundFiles[idx];
          try {
            const afterUpload = await uploadTaskAttachment(detail.id, file, newRoundId);
            if (afterUpload) {
              latestDetail = afterUpload;
              onDetailChange(afterUpload);
            }
          } catch (uploadErr) {
            setPendingRoundFiles(pendingRoundFiles.slice(idx));
            setPreviewUrl('');
            setChangelog('');
            onError(uploadErr instanceof Error ? uploadErr.message : t.taskDetail.errUpload);
            return;
          }
        }
      }

      setPreviewUrl('');
      setChangelog('');
      setPendingRoundFiles([]);
      onSetShowRoundForm(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errSubmitRound);
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveRound(roundId: string, markDone: boolean) {
    setBusy(true);
    onError(null);
    try {
      const updated = await decideRevisionRound(detail.id, roundId, {
        decision: 'approved',
        markDone,
      });
      if (updated) onDetailChange(updated);
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errUpdateDecision);
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestRevisionDecision(e: FormEvent, roundId: string) {
    e.preventDefault();
    setBusy(true);
    onError(null);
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
      if (updated) onDetailChange(updated);
      setReviseRoundId(null);
      setReviseItemText('');
      setReviseItemNote('');
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errRequestRevision);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddChecklistItem(e: FormEvent) {
    e.preventDefault();
    if (!newItemText.trim() || addingItem) return;
    const text = newItemText.trim();
    const note = newItemNote.trim() || null;
    setAddingItem(true);
    onError(null);
    try {
      const updated = latestRound
        ? await addRevisionItem(detail.id, latestRound.id, text, note)
        : await submitRevisionRound(detail.id, {
            items: [{ content: text, sourceNote: note }],
          });
      if (updated) onDetailChange(updated);
      setNewItemText('');
      setNewItemNote('');
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errAddChecklist);
    } finally {
      setAddingItem(false);
    }
  }

  function startEditItem(item: { id: string; content: string; sourceNote: string | null }) {
    setEditingItemId(item.id);
    setEditItemContent(item.content);
    setEditItemNote(item.sourceNote ?? '');
  }

  async function handleSaveEditItem(e: FormEvent, roundId: string, itemId: string) {
    e.preventDefault();
    if (!editItemContent.trim()) return;
    const prevDetail = detail;
    const nextContent = editItemContent.trim();
    const nextNote = editItemNote.trim() || null;
    setBusy(true);
    onError(null);
    setEditingItemId(null);
    onDetailChange({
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
      if (updated) onDetailChange(updated);
    } catch (err) {
      onDetailChange(prevDetail);
      setEditingItemId(itemId);
      setEditItemContent(nextContent);
      setEditItemNote(nextNote ?? '');
      onError(err instanceof Error ? err.message : t.taskDetail.errUpdateChecklist);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleItem(roundId: string, itemId: string, current: boolean) {
    const nextResolved = !current;
    const nowIso = new Date().toISOString();
    const prevResolvedAt =
      detail.revisionRounds
        .find((r) => r.id === roundId)
        ?.items.find((i) => i.id === itemId)?.resolvedAt ?? null;
    onError(null);
    onDetailChange((prev) =>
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
      if (updated) onDetailChange(updated);
    } catch (err) {
      onDetailChange((prev) =>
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
      onError(err instanceof Error ? err.message : t.taskDetail.errUpdateChecklist);
    }
  }

  async function handleDeleteItem(roundId: string, itemId: string) {
    const prevDetail = detail;
    onError(null);
    onDetailChange({
      ...prevDetail,
      revisionRounds: prevDetail.revisionRounds.map((round) =>
        round.id === roundId
          ? { ...round, items: round.items.filter((item) => item.id !== itemId) }
          : round,
      ),
    });
    try {
      const updated = await deleteRevisionItem(prevDetail.id, roundId, itemId);
      if (updated) onDetailChange(updated);
    } catch (err) {
      onDetailChange(prevDetail);
      onError(err instanceof Error ? err.message : t.taskDetail.errDeleteChecklist);
    }
  }

  return (
    <>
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
            onClick={() => onSetShowRoundForm(true)}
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
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.taskDetail.previewUrlOptionalLabel}
            </label>
            <input
              type="url"
              value={previewUrl}
              onChange={(e) => setPreviewUrl(e.target.value)}
              placeholder={t.taskDetail.previewUrlPlaceholder}
              className="w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
            />
          </div>
          <textarea
            rows={2}
            value={changelog}
            onChange={(e) => setChangelog(e.target.value)}
            placeholder={t.taskDetail.changelogPlaceholder}
            className="w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
          />
          <div className="space-y-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]">
              <Upload className="size-3.5" />
              {t.taskDetail.attachRoundFiles}
              <input
                type="file"
                multiple
                className="hidden"
                disabled={busy}
                onChange={handleSelectRoundFiles}
              />
            </label>
            {pendingRoundFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {pendingRoundFiles.map((file, fileIdx) => (
                  <span
                    key={`${file.name}-${file.size}-${fileIdx}`}
                    className="inline-flex items-center gap-1.5 rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2 py-0.5 text-[11px] text-[var(--wl-text)]"
                  >
                    <Paperclip className="size-3 text-indigo-500" />
                    <span className="max-w-[180px] truncate">{file.name}</span>
                    <span className="mono-num text-[10px] text-[var(--wl-muted)]">
                      {Math.max(1, Math.round(file.size / 1024))} KB
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setPendingRoundFiles((prev) => prev.filter((_, idx) => idx !== fileIdx))
                      }
                      aria-label={`${t.common.delete} ${file.name}`}
                      className="text-[var(--wl-muted)] hover:text-red-500"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPendingRoundFiles([]);
                onSetShowRoundForm(false);
              }}
              className="rounded-md border border-[var(--wl-border)] px-3 py-1.5 text-xs text-[var(--wl-muted)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy ? t.common.saving : t.taskDetail.saveRound(detail.currentRoundNumber + 1)}
            </button>
          </div>
        </form>
      )}

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
          {t.taskDetail.revisionRoundsHeading(detail.revisionRounds.length)}
        </h3>

        {detail.revisionRounds.length === 0 ? (
          !detailLoaded && loading ? (
            <p className="rounded-lg border border-dashed border-[var(--wl-border)] p-4 text-xs text-[var(--wl-muted)]">
              {t.taskDetail.loadingDetails}
            </p>
          ) : (
            <div className="space-y-3 rounded-lg border border-dashed border-[var(--wl-border)] bg-[var(--wl-bg)] p-3.5">
              <p className="text-xs text-[var(--wl-muted)]">
                {t.taskDetail.noRevisionRoundsQuickHint}
              </p>
              <form onSubmit={handleAddChecklistItem} className="space-y-2">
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
                    disabled={!newItemText.trim() || addingItem}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)] disabled:opacity-50"
                  >
                    <Plus className="size-3" />
                    {addingItem ? t.common.saving : t.common.add}
                  </button>
                </div>
              </form>
            </div>
          )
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
                  <div className="flex items-center gap-2">
                    <label
                      title={t.taskDetail.attachToRoundTitle(round.versionNumber)}
                      aria-label={t.taskDetail.attachToRoundTitle(round.versionNumber)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2 py-1 text-[11px] font-medium text-[var(--wl-text)] transition hover:bg-[var(--wl-elevated)]',
                        uploadingRoundId !== null
                          ? 'pointer-events-none opacity-60'
                          : 'cursor-pointer',
                      )}
                    >
                      {uploadingRoundId === round.id ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Upload className="size-3" />
                      )}
                      {uploadingRoundId === round.id
                        ? t.taskDetail.uploading
                        : t.taskDetail.attachToRound}
                      <input
                        type="file"
                        multiple
                        className="hidden"
                        disabled={uploadingRoundId !== null}
                        onChange={(e) => void handleUploadToRound(round.id, e)}
                      />
                    </label>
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
                </div>

                {round.summaryChangelog && (
                  <p className="mt-2 text-xs text-[var(--wl-text)]">{round.summaryChangelog}</p>
                )}

                {round.attachments.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-[var(--wl-border)] pt-2.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--wl-muted)]">
                      <Paperclip className="size-3" />
                      {t.taskDetail.roundAttachmentsCount(round.attachments.length)}
                    </p>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {round.attachments.map((att) => {
                        const isImage = att.mimeType.toLowerCase().startsWith('image/');
                        const isOpening = openingAttachmentId === att.id;
                        return (
                          <div
                            key={att.id}
                            className="flex items-center justify-between rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs hover:border-indigo-500/50"
                          >
                            <button
                              type="button"
                              onClick={() => void handleOpenAttachment(att)}
                              disabled={Boolean(openingAttachmentId)}
                              className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[var(--wl-text)]"
                            >
                              {isOpening ? (
                                <Loader2 className="size-3.5 shrink-0 animate-spin text-indigo-500" />
                              ) : isImage ? (
                                <ImageIcon className="size-3.5 shrink-0 text-indigo-500" />
                              ) : (
                                <FileText className="size-3.5 shrink-0 text-indigo-500" />
                              )}
                              <span className="truncate">{att.originalFilename}</span>
                            </button>
                            <div className="ml-2 flex shrink-0 items-center gap-1.5">
                              {att.uploadedBy === 'stakeholder' && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                  {t.taskDetail.uploaderReviewer}
                                </span>
                              )}
                              <span className="mono-num text-[10px] text-[var(--wl-muted)]">
                                {Math.max(1, Math.round(att.sizeBytes / 1024))} KB
                              </span>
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
                        );
                      })}
                    </div>
                  </div>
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
                        disabled={!newItemText.trim() || addingItem}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)] disabled:opacity-50"
                      >
                        <Plus className="size-3" />
                        {addingItem ? t.common.saving : t.common.add}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <ImagePreviewModal
        item={preview}
        closeAriaLabel={t.publicShare.closeLightboxAria}
        downloadLabel={t.common.download}
        loadErrorLabel={t.common.imageLoadFailed}
        onClose={() => setPreview(null)}
      />
    </>
  );
}
