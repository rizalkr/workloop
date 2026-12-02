'use client';

import { Check, Copy, Link2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useLocale } from '@/components/locale-provider';
import { useWorkspace } from '@/components/workspace-context';

interface SharingSettingsTabProps {
  onError: (msg: string | null) => void;
}

export function SharingSettingsTab({ onError }: SharingSettingsTabProps) {
  const { t } = useLocale();
  const { projects, shareLinks, createShareLink, revokeShareLink } = useWorkspace();

  const activeProjects = projects.filter((p) => !p.isArchived);

  const [shareProjectId, setShareProjectId] = useState('');
  const [shareLabel, setShareLabel] = useState('');
  const [sharePin, setSharePin] = useState('');
  const [shareCanCreate, setShareCanCreate] = useState(true);
  const [shareExpiryDays, setShareExpiryDays] = useState('30');
  const [revealedShareUrl, setRevealedShareUrl] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  async function handleCreateProjectShareLink(e: FormEvent) {
    e.preventDefault();
    const targetProjectId = shareProjectId || activeProjects[0]?.id;
    if (!targetProjectId) {
      onError(t.settings.errNeedProjectForShare);
      return;
    }
    onError(null);
    setRevealedShareUrl(null);
    try {
      const res = await createShareLink({
        scope: 'project',
        projectId: targetProjectId,
        label: shareLabel.trim() || null,
        pin: sharePin.trim() || null,
        canCreateRequest: shareCanCreate,
        canSubmitRevision: false,
        expiresInDays: shareExpiryDays === 'never' ? null : Number(shareExpiryDays),
      });
      if (res) {
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        setRevealedShareUrl(`${origin}${res.sharePath}`);
      }
      setShareLabel('');
      setSharePin('');
    } catch (err) {
      onError(err instanceof Error ? err.message : t.settings.errCreateShareLink);
    }
  }

  async function copyShareUrl() {
    if (!revealedShareUrl) return;
    await navigator.clipboard.writeText(revealedShareUrl);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  }

  async function copySavedLink(linkId: string, sharePath: string) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    await navigator.clipboard.writeText(`${origin}${sharePath}`);
    setCopiedLinkId(linkId);
    setTimeout(() => setCopiedLinkId((prev) => (prev === linkId ? null : prev)), 2000);
  }

  return (
    <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
      <div className="mb-4 flex items-center gap-2">
        <Link2 className="size-4 text-indigo-500" />
        <div>
          <h2 className="text-sm font-semibold text-[var(--wl-text)]">
            {t.settings.sharingTitle}
          </h2>
          <p className="text-xs text-[var(--wl-muted)]">{t.settings.sharingSubtitle}</p>
        </div>
      </div>

      {activeProjects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--wl-border)] bg-[var(--wl-bg)] p-4 text-xs text-[var(--wl-muted)]">
          {t.settings.createProjectFirstPrefix}{' '}
          <Link href="/projects" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            {t.common.projects}
          </Link>{' '}
          {t.settings.createProjectFirstSuffix}
        </div>
      ) : (
        <form
          onSubmit={handleCreateProjectShareLink}
          className="space-y-3 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <select
              value={shareProjectId || activeProjects[0]?.id || ''}
              onChange={(e) => setShareProjectId(e.target.value)}
              className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            >
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={shareLabel}
              onChange={(e) => setShareLabel(e.target.value)}
              placeholder={t.settings.shareLabelPlaceholder}
              className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            />
            <input
              type="text"
              inputMode="numeric"
              value={sharePin}
              onChange={(e) => setSharePin(e.target.value)}
              placeholder={t.settings.sharePinPlaceholder}
              className="mono-num rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            />
            <select
              value={shareExpiryDays}
              onChange={(e) => setShareExpiryDays(e.target.value)}
              className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            >
              <option value="7">{t.common.expires7Days}</option>
              <option value="30">{t.common.expires30Days}</option>
              <option value="90">{t.common.expires90Days}</option>
              <option value="never">{t.common.noExpiration}</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-[var(--wl-muted)]">
              <input
                type="checkbox"
                checked={shareCanCreate}
                onChange={(e) => setShareCanCreate(e.target.checked)}
                className="size-3.5 accent-indigo-600"
              />
              {t.settings.allowStakeholderRequests}
            </label>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              {t.settings.createProjectShareLink}
            </button>
          </div>
        </form>
      )}

      {revealedShareUrl && (
        <div className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {t.settings.copyShareWarning}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="mono-num flex-1 overflow-x-auto rounded border border-emerald-500/30 bg-[var(--wl-surface)] px-3 py-2 text-xs text-[var(--wl-text)]">
              {revealedShareUrl}
            </code>
            <button
              type="button"
              onClick={() => void copyShareUrl()}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-2 text-xs font-medium text-[var(--wl-text)]"
            >
              {copiedShare ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
              {copiedShare ? t.common.copied : t.common.copy}
            </button>
          </div>
        </div>
      )}

      <div className="mt-4 space-y-2">
        {shareLinks.map((link) => (
          <div
            key={link.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3.5 py-2.5 text-xs"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="mono-num rounded bg-[var(--wl-elevated)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--wl-muted)]">
                  {link.scope === 'project' ? '/p/...' : '/r/...'}
                </span>
                <span className="font-medium text-[var(--wl-text)]">
                  {link.label || link.projectName || link.taskTitle || t.settings.shareLinkFallback}
                </span>
                {link.hasPin && (
                  <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-600 dark:text-indigo-300">
                    {t.common.pinProtected}
                  </span>
                )}
                {link.revokedAt && (
                  <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-600 dark:text-red-400">
                    {t.common.revoked}
                  </span>
                )}
              </div>
              <p className="mono-num mt-1 text-[11px] text-[var(--wl-muted)]">
                {link.projectName || link.taskTitle || ''}
                {link.lastAccessedAt
                  ? ` | ${t.settings.lastAccessed(link.lastAccessedAt.slice(0, 10))}`
                  : ''}
              </p>
            </div>

            {!link.revokedAt && (
              <div className="flex items-center gap-2">
                {link.sharePath && (
                  <button
                    type="button"
                    onClick={() => void copySavedLink(link.id, link.sharePath!)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]"
                  >
                    {copiedLinkId === link.id ? (
                      <Check className="size-3 text-emerald-500" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    {copiedLinkId === link.id ? t.common.copied : t.common.copy}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void revokeShareLink(link.id)}
                  className="rounded-md border border-red-500/30 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  {t.common.revoke}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
