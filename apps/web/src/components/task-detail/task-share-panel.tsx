'use client';

import { Check, Copy, Link2, RefreshCw, Shield, Slash } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { formatDateShort } from '../task-badges';
import { useLocale } from '../locale-provider';
import { findActiveTaskShareLink } from '../workspace/workspace-helpers';
import { useWorkspace } from '../workspace-context';

interface TaskSharePanelProps {
  taskId: string;
  onClose: () => void;
  onError: (msg: string | null) => void;
}

export function TaskSharePanel({ taskId, onClose, onError }: TaskSharePanelProps) {
  const { t, dateLocale } = useLocale();
  const { shareLinks, createShareLink, revokeShareLink } = useWorkspace();

  const activeLink = findActiveTaskShareLink(shareLinks, taskId);

  const [sharePin, setSharePin] = useState('');
  const [shareCanRevise, setShareCanRevise] = useState(activeLink?.canSubmitRevision ?? true);
  const [justCreatedPath, setJustCreatedPath] = useState<string | null>(null);
  const [showRegenerateForm, setShowRegenerateForm] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const effectivePath = activeLink?.sharePath ?? justCreatedPath;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const fullShareUrl = effectivePath ? `${origin}${effectivePath}` : null;

  async function handleCreateOrRegenerate(e: FormEvent) {
    e.preventDefault();
    if (submitting || revoking) return;
    setSubmitting(true);
    onError(null);
    try {
      const res = await createShareLink({
        scope: 'task',
        taskId,
        label: null,
        pin: sharePin.trim() || null,
        canCreateRequest: false,
        canSubmitRevision: shareCanRevise,
        expiresInDays: null,
      });
      if (res) {
        setJustCreatedPath(res.sharePath);
      }
      setSharePin('');
      setShowRegenerateForm(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errCreateShareLink);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDisableLink() {
    if (!activeLink || submitting || revoking) return;
    setRevoking(true);
    onError(null);
    try {
      await revokeShareLink(activeLink.id);
      setJustCreatedPath(null);
      setShowRegenerateForm(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errCreateShareLink);
    } finally {
      setRevoking(false);
    }
  }

  async function copyShareUrl() {
    if (!fullShareUrl) return;
    await navigator.clipboard.writeText(fullShareUrl);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  }

  return (
    <section className="space-y-3 rounded-lg border border-indigo-500/35 bg-[var(--wl-bg)] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link2 className="size-3.5 text-indigo-500" />
          <p className="text-xs font-semibold text-[var(--wl-text)]">
            {t.taskDetail.sharePanelTitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
        >
          {t.common.close}
        </button>
      </div>

      {!activeLink ? (
        <form onSubmit={handleCreateOrRegenerate} className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={sharePin}
              onChange={(e) => setSharePin(e.target.value)}
              placeholder={t.taskDetail.sharePinPlaceholder}
              className="mono-num min-w-[180px] flex-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {t.taskDetail.activateReviewLink}
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--wl-muted)]">
            <input
              type="checkbox"
              checked={shareCanRevise}
              onChange={(e) => setShareCanRevise(e.target.checked)}
              className="size-3.5 accent-indigo-600"
            />
            {t.taskDetail.allowApproveRevise}
          </label>

          <p className="text-[11px] text-[var(--wl-muted)]">{t.taskDetail.shareNoExpiryHint}</p>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
              {t.taskDetail.shareActiveBadge}
            </span>
            <span className="rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2 py-0.5 text-[var(--wl-muted)]">
              {activeLink.expiresAt
                ? (formatDateShort(activeLink.expiresAt, dateLocale) ??
                    activeLink.expiresAt.slice(0, 10))
                : t.common.noExpiration}
            </span>
            {activeLink.hasPin && (
              <span className="inline-flex items-center gap-1 rounded bg-indigo-500/15 px-2 py-0.5 text-indigo-600 dark:text-indigo-300">
                <Shield className="size-2.5" />
                PIN
              </span>
            )}
            <span className="rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2 py-0.5 text-[var(--wl-muted)]">
              {activeLink.canSubmitRevision
                ? t.taskDetail.canReviewBadge
                : t.taskDetail.viewOnlyBadge}
            </span>
          </div>

          {fullShareUrl ? (
            <div className="rounded-md border border-emerald-500/35 bg-emerald-500/5 p-2.5">
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                {t.taskDetail.shareReusableHint}
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <code className="mono-num flex-1 truncate rounded border border-emerald-500/30 bg-[var(--wl-surface)] px-2.5 py-1 text-[11px] text-[var(--wl-text)]">
                  {fullShareUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void copyShareUrl()}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]"
                >
                  {copiedShare ? (
                    <Check className="size-3 text-emerald-500" />
                  ) : (
                    <Copy className="size-3" />
                  )}
                  {copiedShare ? t.common.copied : t.common.copy}
                </button>
              </div>
            </div>
          ) : (
            <p className="rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
              {t.taskDetail.legacyShareNotice}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={submitting || revoking}
              onClick={() => {
                setShareCanRevise(activeLink.canSubmitRevision);
                setShowRegenerateForm((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)] disabled:opacity-50"
            >
              <RefreshCw className="size-3" />
              {t.taskDetail.regenerateLink}
            </button>
            <button
              type="button"
              disabled={submitting || revoking}
              onClick={() => void handleDisableLink()}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-500/30 px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400"
            >
              <Slash className="size-3" />
              {t.taskDetail.disableLink}
            </button>
          </div>

          {showRegenerateForm && (
            <form
              onSubmit={handleCreateOrRegenerate}
              className="space-y-2 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] p-3"
            >
              <p className="text-[11px] text-[var(--wl-muted)]">
                {t.taskDetail.regenerateWarning}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={sharePin}
                  onChange={(e) => setSharePin(e.target.value)}
                  placeholder={t.taskDetail.sharePinPlaceholder}
                  className="mono-num min-w-[160px] flex-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {t.taskDetail.confirmRegenerate}
                </button>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-[var(--wl-muted)]">
                <input
                  type="checkbox"
                  checked={shareCanRevise}
                  onChange={(e) => setShareCanRevise(e.target.checked)}
                  className="size-3.5 accent-indigo-600"
                />
                {t.taskDetail.allowApproveRevise}
              </label>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
