'use client';

import type { TaskDetailDto } from '@workloop/shared';
import { FileText, Paperclip, Trash2 } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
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
  const { deleteAttachment, getAttachmentDownloadUrl } = useWorkspace();

  if (detail.attachments.length === 0) return null;

  async function handleOpenAttachment(attachmentId: string) {
    try {
      const url = await getAttachmentDownloadUrl(attachmentId);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errOpenAttachment);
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
  );
}
