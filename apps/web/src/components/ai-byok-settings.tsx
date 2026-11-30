'use client';

import {
  AI_BYOK_PRESETS,
  AI_BYOK_PRESET_META,
  type AiByokPreset,
  type AiConnectionTestResultDto,
  type AiProviderSource,
  type AiUserSettingsDto,
} from '@workloop/shared';
import {
  CheckCircle2,
  Cpu,
  ExternalLink,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { cn } from '@/lib/cn';
import { useLocale } from './locale-provider';
import { useWorkspace } from './workspace-context';

interface AiByokSettingsProps {
  onSettingsChange?: () => void;
}

export function AiByokSettings({ onSettingsChange }: AiByokSettingsProps) {
  const { t } = useLocale();
  const { mode: workspaceMode } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<AiUserSettingsDto | null>(null);
  const [activeSource, setActiveSource] = useState<AiProviderSource>('server');
  const [providerPreset, setProviderPreset] = useState<AiByokPreset>('gemini');
  const [baseUrl, setBaseUrl] = useState('');
  const [modelName, setModelName] = useState(AI_BYOK_PRESET_META.gemini.defaultModel);
  const [apiKeyInput, setApiKeyInput] = useState('');

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [testResult, setTestResult] = useState<AiConnectionTestResultDto | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applyDto = useCallback((dto: AiUserSettingsDto) => {
    setSettings(dto);
    setActiveSource(dto.activeSource);
    setProviderPreset(dto.providerPreset);
    setBaseUrl(dto.baseUrl ?? '');
    setModelName(dto.modelName || AI_BYOK_PRESET_META[dto.providerPreset].defaultModel);
  }, []);

  useEffect(() => {
    if (workspaceMode === 'preview') {
      setLoading(false);
      return;
    }

    let cancelled = false;
    fetch('/api/v1/ai/settings', { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json?.ok) {
          applyDto(json.data as AiUserSettingsDto);
        } else {
          setError(json?.error?.message ?? t.settings.byokErrLoad);
        }
      })
      .catch(() => {
        if (!cancelled) setError(t.settings.byokErrLoad);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceMode, applyDto, t.settings.byokErrLoad]);

  function handleSelectPreset(nextPreset: AiByokPreset) {
    const prevMeta = AI_BYOK_PRESET_META[providerPreset];
    const nextMeta = AI_BYOK_PRESET_META[nextPreset];
    setProviderPreset(nextPreset);
    setTestResult(null);
    setNotice(null);
    setError(null);

    if (!modelName.trim() || modelName.trim() === prevMeta.defaultModel) {
      setModelName(nextMeta.defaultModel);
    }
    if (nextPreset !== 'custom') {
      setBaseUrl('');
    }
  }

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    setNotice(null);
    setError(null);

    try {
      const res = await fetch('/api/v1/ai/settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerPreset,
          baseUrl: providerPreset === 'custom' ? baseUrl.trim() || null : null,
          modelName: modelName.trim(),
          apiKey: apiKeyInput.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setError(json?.error?.message ?? t.settings.byokErrTest);
        return;
      }
      setTestResult(json.data as AiConnectionTestResultDto);
    } catch {
      setError(t.settings.byokErrTest);
    } finally {
      setTesting(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);

    try {
      const res = await fetch('/api/v1/ai/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activeSource,
          providerPreset,
          baseUrl: providerPreset === 'custom' ? baseUrl.trim() || null : null,
          modelName: modelName.trim(),
          apiKey: apiKeyInput.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setError(json?.error?.message ?? t.settings.byokErrSave);
        return;
      }
      applyDto(json.data as AiUserSettingsDto);
      setApiKeyInput('');
      setNotice(t.settings.byokSavedNotice);
      onSettingsChange?.();
    } catch {
      setError(t.settings.byokErrSave);
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveKey() {
    setRemoving(true);
    setTestResult(null);
    setNotice(null);
    setError(null);

    try {
      const res = await fetch('/api/v1/ai/settings', { method: 'DELETE' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setError(json?.error?.message ?? t.settings.byokErrRemove);
        return;
      }
      applyDto(json.data as AiUserSettingsDto);
      setApiKeyInput('');
      setNotice(t.settings.byokRemovedNotice);
      onSettingsChange?.();
    } catch {
      setError(t.settings.byokErrRemove);
    } finally {
      setRemoving(false);
    }
  }

  const presetMeta = AI_BYOK_PRESET_META[providerPreset];

  return (
    <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Zap className="mt-0.5 size-4 shrink-0 text-indigo-500" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--wl-text)]">{t.settings.byokTitle}</h2>
            <p className="text-xs text-[var(--wl-muted)]">{t.settings.byokSubtitle}</p>
          </div>
        </div>
        {settings?.hasApiKey && settings.apiKeyHint && (
          <span className="mono-num rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            {t.settings.byokApiKeySavedHint(settings.apiKeyHint)}
          </span>
        )}
      </div>

      {workspaceMode === 'preview' ? (
        <p className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2.5 text-xs text-[var(--wl-muted)]">
          {t.settings.byokPreviewNotice}
        </p>
      ) : loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-[var(--wl-muted)]">
          <Loader2 className="size-3.5 animate-spin" />
          <span>{t.common.loading}</span>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          {settings && !settings.encryptionConfigured && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              {t.settings.byokEncryptionMissing}
            </div>
          )}

          <div>
            <p className="mb-1.5 text-[11px] font-medium text-[var(--wl-muted)]">
              {t.settings.byokDefaultEngine}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setActiveSource('byok')}
                className={cn(
                  'rounded-lg border p-3 text-left transition',
                  activeSource === 'byok'
                    ? 'border-indigo-500 bg-indigo-500/10'
                    : 'border-[var(--wl-border)] bg-[var(--wl-bg)] hover:border-indigo-500/40',
                )}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--wl-text)]">
                  <Zap className="size-3.5 text-indigo-500" />
                  <span>{t.settings.byokEngineByok}</span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--wl-muted)]">
                  {t.settings.byokEngineByokDesc}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveSource('server')}
                className={cn(
                  'rounded-lg border p-3 text-left transition',
                  activeSource === 'server'
                    ? 'border-indigo-500 bg-indigo-500/10'
                    : 'border-[var(--wl-border)] bg-[var(--wl-bg)] hover:border-indigo-500/40',
                )}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--wl-text)]">
                  <Cpu className="size-3.5 text-indigo-500" />
                  <span>{t.settings.byokEngineServer}</span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--wl-muted)]">
                  {settings?.serverDefaultConfigured
                    ? `${t.settings.byokEngineServerDesc} (${settings.serverDefaultModel ?? 'workloop'})`
                    : t.settings.byokEngineServerUnconfigured}
                </p>
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-[var(--wl-muted)]">
                {t.settings.byokPresetLabel}
              </p>
              {presetMeta.docsUrl && (
                <a
                  href={presetMeta.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:underline dark:text-indigo-300"
                >
                  <span>{t.settings.byokGetApiKey}</span>
                  <ExternalLink className="size-3" />
                </a>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {AI_BYOK_PRESETS.map((preset) => {
                const active = providerPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={cn(
                      'rounded-lg border px-3 py-2 text-left text-xs font-medium transition',
                      active
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                        : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-text)] hover:border-indigo-500/40',
                    )}
                  >
                    {AI_BYOK_PRESET_META[preset].label}
                  </button>
                );
              })}
            </div>
          </div>

          {providerPreset === 'custom' && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                {t.settings.byokBaseUrlLabel}
              </label>
              <input
                type="url"
                required
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder={t.settings.byokBaseUrlPlaceholder}
                className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                {t.settings.byokModelLabel}
              </label>
              <input
                type="text"
                required
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                placeholder={t.settings.byokModelPlaceholder}
                className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              />
              {presetMeta.suggestedModels.length > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  <span className="text-[10px] text-[var(--wl-muted)]">
                    {t.settings.byokSuggestedModels}
                  </span>
                  {presetMeta.suggestedModels.map((candidate) => (
                    <button
                      key={candidate}
                      type="button"
                      onClick={() => setModelName(candidate)}
                      className={cn(
                        'mono-num rounded border px-1.5 py-0.5 text-[10px] transition',
                        modelName === candidate
                          ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                          : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                      )}
                    >
                      {candidate}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                {t.settings.byokApiKeyLabel}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-2.5 top-2 size-3.5 text-[var(--wl-muted)]" />
                <input
                  type="password"
                  autoComplete="new-password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    settings?.hasApiKey
                      ? t.settings.byokApiKeyPlaceholderSaved
                      : t.settings.byokApiKeyPlaceholderNew
                  }
                  className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] py-1.5 pl-8 pr-3 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                />
              </div>
              <p className="mt-1.5 flex items-center gap-1 text-[10px] text-[var(--wl-muted)]">
                <ShieldCheck className="size-3 shrink-0 text-emerald-500" />
                <span>{t.settings.byokEncryptionNote}</span>
              </p>
            </div>
          </div>

          {testResult && (
            <div
              className={cn(
                'flex items-center gap-2 rounded-lg border px-3 py-2 text-xs',
                testResult.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
              )}
            >
              {testResult.ok ? (
                <CheckCircle2 className="size-4 shrink-0" />
              ) : (
                <XCircle className="size-4 shrink-0" />
              )}
              <span className="mono-num">
                {testResult.message} ({testResult.model} · {testResult.latencyMs}ms)
              </span>
            </div>
          )}

          {notice && (
            <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {notice}
            </p>
          )}

          {error && (
            <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={testing || !modelName.trim()}
                onClick={() => void handleTestConnection()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)] disabled:opacity-50"
              >
                {testing && <Loader2 className="size-3.5 animate-spin" />}
                <span>{testing ? t.settings.byokTesting : t.settings.byokTestConnection}</span>
              </button>

              <button
                type="submit"
                disabled={saving || !modelName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving && <Loader2 className="size-3.5 animate-spin" />}
                <span>{saving ? t.settings.byokSaving : t.settings.byokSave}</span>
              </button>
            </div>

            {settings?.hasApiKey && (
              <button
                type="button"
                disabled={removing}
                onClick={() => void handleRemoveKey()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400"
              >
                <Trash2 className="size-3.5" />
                <span>{removing ? t.settings.byokRemoving : t.settings.byokRemoveKey}</span>
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
