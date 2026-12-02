'use client';

import {
  API_KEY_SCOPES,
  type AiHealthDto,
  type ApiKeyScope,
} from '@workloop/shared';
import { Check, Copy, ExternalLink, FileJson2, KeyRound, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AiByokSettings } from '@/components/ai-byok-settings';
import { useLocale } from '@/components/locale-provider';
import { useWorkspace } from '@/components/workspace-context';
import { cn } from '@/lib/cn';

interface DeveloperSettingsTabProps {
  onError: (msg: string | null) => void;
}

export function DeveloperSettingsTab({ onError }: DeveloperSettingsTabProps) {
  const { t } = useLocale();
  const { apiKeys, r2Enabled, createPersonalApiKey, revokePersonalApiKey } = useWorkspace();

  const [keyName, setKeyName] = useState('');
  const [keyScopes, setKeyScopes] = useState<ApiKeyScope[]>(['tasks:read', 'tasks:write']);
  const [expiryDays, setExpiryDays] = useState<string>('90');
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedSpecUrl, setCopiedSpecUrl] = useState(false);
  const [aiHealth, setAiHealth] = useState<AiHealthDto | null>(null);

  const refreshAiHealth = useCallback(() => {
    fetch('/api/v1/ai/health', { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (json?.ok) {
          setAiHealth(json.data as AiHealthDto);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshAiHealth();
  }, [refreshAiHealth]);

  function toggleScope(scope: ApiKeyScope) {
    setKeyScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    );
  }

  async function handleCreateApiKey(e: FormEvent) {
    e.preventDefault();
    if (!keyName.trim() || keyScopes.length === 0) return;
    onError(null);
    setRevealedToken(null);
    try {
      const result = await createPersonalApiKey(
        keyName.trim(),
        keyScopes,
        expiryDays === 'never' ? null : Number(expiryDays),
      );
      if (result) {
        setRevealedToken(result.plaintextToken);
      }
      setKeyName('');
    } catch (err) {
      onError(err instanceof Error ? err.message : t.settings.errCreateApiKey);
    }
  }

  async function copyToken() {
    if (!revealedToken) return;
    await navigator.clipboard.writeText(revealedToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function copyOpenApiUrl() {
    const specUrl = `${window.location.origin}/api/v1/openapi.json`;
    await navigator.clipboard.writeText(specUrl);
    setCopiedSpecUrl(true);
    setTimeout(() => setCopiedSpecUrl(false), 2000);
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-indigo-500" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                {t.settings.aiGatewayTitle}
              </h2>
              <p className="text-xs text-[var(--wl-muted)]">
                {t.settings.aiGatewayDescPrefix} <code className="mono-num">/api/v1/ai/chat</code>{' '}
                {t.settings.aiGatewayDescMiddle}{' '}
                <code className="mono-num">workloop-ai-service</code> (<code className="mono-num">workloop</code>{' '}
                {t.settings.aiGatewayDescSuffix})
              </p>
            </div>
          </div>

          <span
            className={cn(
              'mono-num rounded px-2.5 py-1 text-xs font-medium',
              aiHealth?.status === 'online'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : aiHealth?.status === 'standby'
                  ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
            )}
          >
            {aiHealth ? aiHealth.status.toUpperCase() : t.settings.checking}
          </span>
        </div>

        {aiHealth && (
          <div className="mono-num mt-3 flex flex-wrap gap-3 text-[11px] text-[var(--wl-muted)]">
            <span>
              {t.settings.provider}: {aiHealth.provider}
            </span>
            <span>
              {t.settings.adapter}: {aiHealth.adapter ?? '—'}
            </span>
            {aiHealth.availableAdapters.length > 0 && (
              <span>
                {t.settings.available}: {aiHealth.availableAdapters.join(', ')}
              </span>
            )}
            {aiHealth.latencyMs !== null && (
              <span>
                {t.settings.probe}: {aiHealth.latencyMs}ms
              </span>
            )}
          </div>
        )}
      </section>

      <AiByokSettings onSettingsChange={refreshAiHealth} />

      <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4">
        <h2 className="text-sm font-semibold text-[var(--wl-text)]">{t.settings.r2Title}</h2>
        <p className="mt-1 text-xs text-[var(--wl-muted)]">{t.settings.r2Desc}</p>
        <div className="mt-3 flex items-center gap-2 text-xs">
          <span
            className={cn(
              'rounded px-2 py-0.5 font-medium',
              r2Enabled
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
            )}
          >
            {r2Enabled ? t.settings.r2Configured : t.settings.r2NotConfigured}
          </span>
        </div>
      </section>

      <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="size-4 text-indigo-500" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--wl-text)]">
              {t.settings.apiKeysTitle}
            </h2>
            <p className="text-xs text-[var(--wl-muted)]">
              {t.settings.apiKeysDescPrefix} <code className="mono-num">/api/v1/tasks</code>.
            </p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3.5 py-2.5">
          <div className="flex items-start gap-2.5">
            <FileJson2 className="mt-0.5 size-4 shrink-0 text-indigo-500" />
            <div>
              <p className="text-xs font-medium text-[var(--wl-text)]">
                {t.settings.openApiTitle}{' '}
                <code className="mono-num rounded bg-[var(--wl-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--wl-muted)]">
                  /api/v1/openapi.json
                </code>
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--wl-muted)]">{t.settings.openApiDesc}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyOpenApiUrl()}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-xs font-medium text-[var(--wl-text)] hover:border-indigo-500/50"
            >
              {copiedSpecUrl ? (
                <Check className="size-3.5 text-emerald-500" />
              ) : (
                <Copy className="size-3.5" />
              )}
              {copiedSpecUrl ? t.common.copied : t.settings.openApiCopyUrl}
            </button>
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-500/15 dark:text-indigo-300"
            >
              {t.settings.openApiOpen}
              <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>

        <form onSubmit={handleCreateApiKey} className="space-y-3 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                {t.settings.keyLabel}
              </label>
              <input
                type="text"
                required
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder={t.settings.keyLabelPlaceholder}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                {t.settings.expiration}
              </label>
              <select
                value={expiryDays}
                onChange={(e) => setExpiryDays(e.target.value)}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
              >
                <option value="30">{t.common.expires30Days}</option>
                <option value="90">{t.common.expires90Days}</option>
                <option value="365">{t.common.expires1Year}</option>
                <option value="never">{t.common.noExpiration}</option>
              </select>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-medium text-[var(--wl-muted)]">
              {t.settings.scopes}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {API_KEY_SCOPES.map((scope) => {
                const active = keyScopes.includes(scope);
                return (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => toggleScope(scope)}
                    className={cn(
                      'mono-num rounded-md border px-2 py-1 text-[11px] transition',
                      active
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                        : 'border-[var(--wl-border)] bg-[var(--wl-surface)] text-[var(--wl-muted)]',
                    )}
                  >
                    {scope}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            {t.settings.generateApiKey}
          </button>
        </form>

        {revealedToken && (
          <div className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {t.settings.copyApiKeyWarning}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <code className="mono-num flex-1 overflow-x-auto rounded border border-emerald-500/30 bg-[var(--wl-surface)] px-3 py-2 text-xs text-[var(--wl-text)]">
                {revealedToken}
              </code>
              <button
                type="button"
                onClick={copyToken}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-2 text-xs font-medium text-[var(--wl-text)]"
              >
                {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                {copied ? t.common.copied : t.common.copy}
              </button>
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2">
          {apiKeys.map((key) => (
            <div
              key={key.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3.5 py-2.5 text-xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[var(--wl-text)]">{key.name}</span>
                  <code className="mono-num rounded bg-[var(--wl-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--wl-muted)]">
                    {key.keyPrefix}...
                  </code>
                  {key.revokedAt && (
                    <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-600 dark:text-red-400">
                      {t.common.revoked}
                    </span>
                  )}
                </div>
                <p className="mono-num mt-1 text-[11px] text-[var(--wl-muted)]">
                  {t.settings.scopes}: {key.scopes.join(', ')}
                  {key.lastUsedAt ? ` | ${t.settings.lastUsed(key.lastUsedAt.slice(0, 10))}` : ''}
                </p>
              </div>

              {!key.revokedAt && (
                <button
                  type="button"
                  onClick={() => void revokePersonalApiKey(key.id)}
                  className="rounded-md border border-red-500/30 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  {t.common.revoke}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
