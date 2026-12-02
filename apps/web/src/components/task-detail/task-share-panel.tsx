'use client';

import { Check, Copy } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLocale } from '../locale-provider';
import { useWorkspace } from '../workspace-context';

interface TaskSharePanelProps {
  taskId: string;
  onClose: () => void;
  onError: (msg: string | null) => void;
}

export function TaskSharePanel({ taskId, onClose, onError }: TaskSharePanelProps) {
  const { t } = useLocale();
  const { shareLinks, createShareLink, revokeShareLink } = useWorkspace();

  const [shareLabel, setShareLabel] = useState('');
  const [sharePin, setSharePin] = useState('');
  const [shareExpiryDays, setShareExpiryDays] = useState('14');
  const [shareCanRevise, setShareCanRevise] = useState(true);
  const [revealedShareUrl, setRevealedShareUrl] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const taskShareLinks = shareLinks.filter((link) => link.taskId === taskId);

  async function handleCreateShareLink(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    onError(null);
    try {
      const res = await createShareLink({
        scope: 'task',
        taskId,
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
      onError(err instanceof Error ? err.message : t.taskDetail.errCreateShareLink);
    } finally {
      setSubmitting(false);
    }
  }

  async function copyShareUrl() {
    if (!revealedShareUrl) return;
    await navigator.clipboard.writeText(revealedShareUrl);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  }

  return (
    <section className="space-y-3 rounded-lg border border-indigo-500/35 bg-[var(--wl-bg)] p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-[var(--wl-text)]">
          {t.taskDetail.sharePanelTitle}
        </p>
        <button
          type="button"
          onClick={onClose}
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
          disabled={submitting}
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
  );
}
