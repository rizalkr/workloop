'use client';

import { Download, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface ImagePreviewModalItem {
  url: string;
  downloadUrl: string;
  filename: string;
  sizeBytes?: number;
}

export function isSafePreviewHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface ImagePreviewModalProps {
  item: ImagePreviewModalItem | null;
  closeAriaLabel: string;
  downloadLabel: string;
  loadErrorLabel: string;
  onClose: () => void;
}

export function ImagePreviewModal({
  item,
  closeAriaLabel,
  downloadLabel,
  loadErrorLabel,
  onClose,
}: ImagePreviewModalProps) {
  const backdropMouseDownRef = useRef(false);
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageLoading(true);
    setImageError(false);
  }, [item?.url]);

  if (!item) return null;

  const safeUrl = isSafePreviewHttpUrl(item.url) ? item.url : null;
  const safeDownloadUrl = isSafePreviewHttpUrl(item.downloadUrl)
    ? item.downloadUrl
    : safeUrl;
  const sizeKb =
    typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes)
      ? `${Math.max(1, Math.round(item.sizeBytes / 1024))} KB`
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={item.filename}
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--wl-border)] px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-xs font-medium text-[var(--wl-text)]">
              {item.filename}
            </span>
            {sizeKb ? (
              <span className="mono-num shrink-0 text-[10px] text-[var(--wl-muted)]">
                {sizeKb}
              </span>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {safeDownloadUrl ? (
              <a
                href={safeDownloadUrl}
                download={item.filename}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1 text-xs font-medium text-[var(--wl-text)] transition hover:border-indigo-500/60 hover:bg-[var(--wl-elevated)]"
              >
                <Download className="size-3.5 text-indigo-500" />
                {downloadLabel}
              </a>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label={closeAriaLabel}
              className="rounded p-1 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="relative flex min-h-[240px] max-h-[80vh] items-center justify-center overflow-auto p-4">
          {imageLoading && !imageError && safeUrl ? (
            <div className="flex items-center justify-center py-12 text-[var(--wl-muted)]">
              <Loader2 className="size-6 animate-spin" />
            </div>
          ) : null}

          {!safeUrl || imageError ? (
            <p className="py-12 text-center text-xs text-red-400">{loadErrorLabel}</p>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={safeUrl}
              alt={item.filename}
              onLoad={() => setImageLoading(false)}
              onError={() => {
                setImageLoading(false);
                setImageError(true);
              }}
              className={`max-h-[75vh] w-auto rounded object-contain ${
                imageLoading ? 'hidden' : 'block'
              }`}
            />
          )}
        </div>
      </div>
    </div>
  );
}
