'use client';

import type { AttachmentDto, TaskDetailDto } from '@workloop/shared';
import { FileText, Image as ImageIcon, Loader2, Paperclip, Trash2, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type Dispatch, type SetStateAction } from 'react';
import { cn } from '@/lib/cn';
import { ImagePreviewModal, type ImagePreviewModalItem } from '../image-preview-modal';
import { ESCAPE_PRIORITY, useEscapeLayer } from '../keyboard-provider';
import { useLocale } from '../locale-provider';
import { formatDateShort, formatDateTimeFull } from '../task-badges';
import { useWorkspace } from '../workspace-context';

interface TaskAttachmentsSectionProps {
  detail: TaskDetailDto;
  onDetailChange: Dispatch<SetStateAction<TaskDetailDto | null>>;
  onError: (msg: string | null) => void;
}

export function TaskAttachmentsSection({
  detail,
  onDetailChange,
  onError,
}: TaskAttachmentsSectionProps) {
  const { t, dateLocale } = useLocale();
  const { uploadTaskAttachment, deleteAttachment, getAttachmentPresign } = useWorkspace();
  const [preview, setPreview] = useState<ImagePreviewModalItem | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [uploadingGeneral, setUploadingGeneral] = useState(false);

  useEscapeLayer(
    'task-attachment-image-preview',
    Boolean(preview),
    ESCAPE_PRIORITY.MODAL,
    () => setPreview(null),
  );

  const roundVersionById = new Map(
    detail.revisionRounds.map((round) => [round.id, round.versionNumber]),
  );

  async function handleGeneralFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0 || uploadingGeneral) return;

    setUploadingGeneral(true);
    onError(null);
    try {
      for (const file of picked) {
        const updated = await uploadTaskAttachment(detail.id, file, null);
        if (updated) onDetailChange(updated);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errUpload);
    } finally {
      setUploadingGeneral(false);
    }
  }

  async function handleOpenAttachment(att: AttachmentDto) {
    if (openingId) return;
    setOpeningId(att.id);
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
      setOpeningId(null);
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

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
          <Paperclip className="size-3.5" />
          {t.taskDetail.allAttachmentsHeading(detail.attachments.length)}
        </h3>
        <label
          className={cn(
            'inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2 py-1 text-[11px] font-medium text-[var(--wl-text)] transition hover:bg-[var(--wl-elevated)]',
            uploadingGeneral ? 'pointer-events-none opacity-60' : 'cursor-pointer',
          )}
        >
          {uploadingGeneral ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Upload className="size-3" />
          )}
          {uploadingGeneral ? t.taskDetail.uploading : t.taskDetail.attachGeneralFile}
          <input
            type="file"
            multiple
            className="hidden"
            disabled={uploadingGeneral}
            onChange={(e) => void handleGeneralFileUpload(e)}
          />
        </label>
      </div>
      {detail.attachments.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {detail.attachments.map((att) => {
          const isImage = att.mimeType.toLowerCase().startsWith('image/');
          const isOpening = openingId === att.id;
          const roundVersion = att.revisionRoundId
            ? roundVersionById.get(att.revisionRoundId)
            : undefined;
          return (
            <div
              key={att.id}
              className="flex items-center justify-between rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs hover:border-indigo-500/50"
            >
              <button
                type="button"
                onClick={() => void handleOpenAttachment(att)}
                disabled={Boolean(openingId)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left text-[var(--wl-text)]"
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
                <span className="mono-num rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--wl-muted)]">
                  {roundVersion ? `v${roundVersion}` : t.taskDetail.generalAttachmentBadge}
                </span>
                {att.uploadedBy === 'stakeholder' && (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                    {t.taskDetail.uploaderReviewer}
                  </span>
                )}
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
          );
        })}
        </div>
      )}

      <ImagePreviewModal
        item={preview}
        closeAriaLabel={t.publicShare.closeLightboxAria}
        downloadLabel={t.common.download}
        loadErrorLabel={t.common.imageLoadFailed}
        onClose={() => setPreview(null)}
      />
    </section>
  );
}
