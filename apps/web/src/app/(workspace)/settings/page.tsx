'use client';

import {
  API_KEY_SCOPES,
  type AiHealthDto,
  type ApiKeyScope,
  type Locale,
  type TagDto,
} from '@workloop/shared';
import {
  BellRing,
  Check,
  Copy,
  FolderKanban,
  Keyboard,
  KeyRound,
  Languages,
  Link2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AiByokSettings } from '@/components/ai-byok-settings';
import { ESCAPE_PRIORITY, useEscapeLayer, useKeyboard } from '@/components/keyboard-provider';
import { useLocale } from '@/components/locale-provider';
import { useTheme, type ThemeMode } from '@/components/theme-provider';
import { useWorkspace } from '@/components/workspace-context';
import { cn } from '@/lib/cn';
import { isFcmClientConfigured, requestWebPushToken } from '@/lib/fcm-client';

type SettingsTab = 'general' | 'notifications' | 'sharing' | 'developer';

export default function SettingsPage() {
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const { locale, setLocale, t } = useLocale();
  const { singleKeyEnabled, setSingleKeyEnabled, openShortcutsHelp } = useKeyboard();
  const {
    mode: workspaceMode,
    projects,
    tags,
    apiKeys,
    shareLinks,
    deviceTokens,
    r2Enabled,
    fcmServerEnabled,
    mailerProvider,
    createTag,
    updateTag,
    deleteTag,
    createShareLink,
    revokeShareLink,
    registerDeviceToken,
    revokeDeviceToken,
    createPersonalApiKey,
    revokePersonalApiKey,
  } = useWorkspace();

  const settingsTabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'general', label: t.settings.tabs.general },
    { id: 'notifications', label: t.settings.tabs.notifications },
    { id: 'sharing', label: t.settings.tabs.sharing },
    { id: 'developer', label: t.settings.tabs.developer },
  ];

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const activeProjects = projects.filter((p) => !p.isArchived);

  // New tag form + inline tag editing
  const [tagName, setTagName] = useState('');
  const [tagColor, setTagColor] = useState('#4F46E5');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editTagName, setEditTagName] = useState('');
  const [editTagColor, setEditTagColor] = useState('#4F46E5');
  const [savingTag, setSavingTag] = useState(false);

  useEscapeLayer(
    'settings-edit-tag',
    Boolean(editingTagId),
    ESCAPE_PRIORITY.PAGE_PANEL,
    () => setEditingTagId(null),
  );

  // Project share link form
  const [shareProjectId, setShareProjectId] = useState('');
  const [shareLabel, setShareLabel] = useState('');
  const [sharePin, setSharePin] = useState('');
  const [shareCanCreate, setShareCanCreate] = useState(true);
  const [shareExpiryDays, setShareExpiryDays] = useState('30');
  const [revealedShareUrl, setRevealedShareUrl] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  // Push notification state
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [testPushBusy, setTestPushBusy] = useState(false);
  const [testEmailBusy, setTestEmailBusy] = useState(false);

  // Personal API Key form
  const [keyName, setKeyName] = useState('');
  const [keyScopes, setKeyScopes] = useState<ApiKeyScope[]>(['tasks:read', 'tasks:write']);
  const [expiryDays, setExpiryDays] = useState<string>('90');
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  async function handleCreateTag(e: FormEvent) {
    e.preventDefault();
    if (!tagName.trim()) return;
    setError(null);
    try {
      await createTag(tagName.trim(), tagColor);
      setTagName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.errCreateTag);
    }
  }

  function startEditTag(tag: TagDto) {
    setEditingTagId(tag.id);
    setEditTagName(tag.name);
    setEditTagColor(tag.color);
    setError(null);
  }

  async function handleSaveTag(tagId: string) {
    const trimmed = editTagName.trim();
    if (!trimmed) return;
    setSavingTag(true);
    setError(null);
    try {
      await updateTag(tagId, { name: trimmed, color: editTagColor });
      setEditingTagId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.errUpdateTag);
    } finally {
      setSavingTag(false);
    }
  }

  async function handleCreateProjectShareLink(e: FormEvent) {
    e.preventDefault();
    const targetProjectId = shareProjectId || activeProjects[0]?.id;
    if (!targetProjectId) {
      setError(t.settings.errNeedProjectForShare);
      return;
    }
    setError(null);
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
      setError(err instanceof Error ? err.message : t.settings.errCreateShareLink);
    }
  }

  async function copyShareUrl() {
    if (!revealedShareUrl) return;
    await navigator.clipboard.writeText(revealedShareUrl);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  }

  async function handleEnableWebPush() {
    setPushBusy(true);
    setPushStatusMsg(null);
    setError(null);
    try {
      if (workspaceMode === 'preview' && !isFcmClientConfigured()) {
        await registerDeviceToken({
          token: `preview_web_fcm_${Math.random().toString(16).slice(2, 14)}`,
          platform: 'web_fcm',
          deviceLabel: 'Preview Browser',
        });
        setPushStatusMsg(t.settings.pushPreviewRegistered);
        return;
      }

      const token = await requestWebPushToken();
      await registerDeviceToken({
        token,
        platform: 'web_fcm',
        deviceLabel: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
      });
      setPushStatusMsg(t.settings.pushLiveRegistered);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.errEnableWebPush);
    } finally {
      setPushBusy(false);
    }
  }

  async function handleSendTestPush() {
    setTestPushBusy(true);
    setPushStatusMsg(null);
    setError(null);
    try {
      const res = await fetch('/api/v1/notifications/test-push', { method: 'POST' });
      const json = (await res.json().catch(() => null)) as
        | { ok?: boolean; data?: { sent: number; totalDevices: number }; error?: { message?: string } }
        | null;
      if (!res.ok || !json?.ok || !json.data) {
        throw new Error(json?.error?.message || t.settings.errTestPush);
      }
      setPushStatusMsg(t.settings.testPushSent(json.data.sent, json.data.totalDevices));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.errTestPush);
    } finally {
      setTestPushBusy(false);
    }
  }

  async function handleSendTestEmail() {
    setTestEmailBusy(true);
    setPushStatusMsg(null);
    setError(null);
    try {
      const res = await fetch('/api/v1/notifications/test-email', { method: 'POST' });
      const json = (await res.json().catch(() => null)) as
        | { ok?: boolean; data?: { provider: string; to: string }; error?: { message?: string } }
        | null;
      if (!res.ok || !json?.ok || !json.data) {
        throw new Error(json?.error?.message || t.settings.errTestEmail);
      }
      setPushStatusMsg(t.settings.testEmailSent(json.data.to, json.data.provider));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.errTestEmail);
    } finally {
      setTestEmailBusy(false);
    }
  }

  async function handleCreateApiKey(e: FormEvent) {
    e.preventDefault();
    if (!keyName.trim() || keyScopes.length === 0) return;
    setError(null);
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
      setError(err instanceof Error ? err.message : t.settings.errCreateApiKey);
    }
  }

  async function copyToken() {
    if (!revealedToken) return;
    await navigator.clipboard.writeText(revealedToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const languageOptions: Array<{ code: Locale; label: string }> = [
    { code: 'id', label: t.common.languageIndonesian },
    { code: 'en', label: t.common.languageEnglish },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
          {t.settings.title}
        </h1>
        <p className="text-xs text-[var(--wl-muted)]">{t.settings.subtitle}</p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-1">
        {settingsTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              setError(null);
            }}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium transition',
              activeTab === tab.id
                ? 'bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                : 'text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {activeTab === 'general' && (
        <div className="space-y-4">
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4">
              <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                {t.settings.appearanceTitle}
              </h2>
              <p className="mt-1 text-xs text-[var(--wl-muted)]">
                {t.settings.appearanceSubtitle}
              </p>
              <div className="mt-3 flex gap-2">
                {(['system', 'light', 'dark'] as ThemeMode[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setThemeMode(option)}
                    className={cn(
                      'rounded-lg border px-3 py-1.5 text-xs font-medium transition',
                      themeMode === option
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                        : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)]',
                    )}
                  >
                    {t.settings.themeOptions[option]}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4">
              <div className="flex items-center gap-2">
                <Languages className="size-4 text-indigo-500" />
                <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                  {t.settings.languageTitle}
                </h2>
              </div>
              <p className="mt-1 text-xs text-[var(--wl-muted)]">
                {t.settings.languageSubtitle}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {languageOptions.map((option) => (
                  <button
                    key={option.code}
                    type="button"
                    onClick={() => setLocale(option.code)}
                    className={cn(
                      'rounded-lg border px-3 py-1.5 text-xs font-medium transition',
                      locale === option.code
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                        : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)]',
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4">
            <div className="min-w-[220px] flex-1">
              <div className="flex items-center gap-2">
                <Keyboard className="size-4 text-indigo-500" />
                <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                  {t.shortcuts.settingsTitle}
                </h2>
              </div>
              <p className="mt-1 text-xs font-medium text-[var(--wl-text)]">
                {t.shortcuts.singleKeyLabel}
              </p>
              <p className="mt-0.5 text-xs text-[var(--wl-muted)]">
                {t.shortcuts.singleKeyDescription}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-1">
                <button
                  type="button"
                  onClick={() => setSingleKeyEnabled(true)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition',
                    singleKeyEnabled
                      ? 'bg-indigo-600/15 text-indigo-600 dark:text-indigo-300'
                      : 'text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                  )}
                >
                  {t.shortcuts.enabled}
                </button>
                <button
                  type="button"
                  onClick={() => setSingleKeyEnabled(false)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition',
                    !singleKeyEnabled
                      ? 'bg-indigo-600/15 text-indigo-600 dark:text-indigo-300'
                      : 'text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                  )}
                >
                  {t.shortcuts.disabled}
                </button>
              </div>
              <button
                type="button"
                onClick={openShortcutsHelp}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:border-indigo-500/40"
              >
                {t.shortcuts.viewAllShortcuts}
              </button>
            </div>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4">
            <div>
              <div className="flex items-center gap-2">
                <FolderKanban className="size-4 text-indigo-500" />
                <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                  {t.common.projects}
                </h2>
              </div>
              <p className="mt-1 text-xs text-[var(--wl-muted)]">
                {t.settings.projectsCardSubtitle(activeProjects.length)}
              </p>
            </div>
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:border-indigo-500/40"
            >
              {t.settings.openProjects}
            </Link>
          </section>

          <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
            <h2 className="mb-1 text-sm font-semibold text-[var(--wl-text)]">
              {t.settings.customTagsTitle}
            </h2>
            <p className="mb-3 text-xs text-[var(--wl-muted)]">
              {t.settings.customTagsSubtitle}
            </p>
            <form onSubmit={handleCreateTag} className="mb-4 flex gap-2">
              <input
                type="text"
                required
                maxLength={40}
                value={tagName}
                onChange={(e) => setTagName(e.target.value)}
                placeholder={t.settings.newTagPlaceholder}
                className="flex-1 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              />
              <input
                type="color"
                value={tagColor}
                onChange={(e) => setTagColor(e.target.value)}
                aria-label={t.settings.newTagColorAria}
                className="h-8 w-8 cursor-pointer rounded border border-[var(--wl-border)] bg-transparent p-0.5"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="size-3.5" />
                {t.common.add}
              </button>
            </form>

            {tags.length === 0 ? (
              <p className="text-xs text-[var(--wl-muted)]">{t.settings.noTagsYet}</p>
            ) : (
              <div className="space-y-2">
                {tags.map((tag) => {
                  const isEditing = editingTagId === tag.id;
                  return (
                    <div
                      key={tag.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs"
                    >
                      {isEditing ? (
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <input
                            type="text"
                            maxLength={40}
                            value={editTagName}
                            onChange={(e) => setEditTagName(e.target.value)}
                            className="min-w-[140px] flex-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                          />
                          <input
                            type="color"
                            value={editTagColor}
                            onChange={(e) => setEditTagColor(e.target.value)}
                            aria-label={t.settings.editTagColorAria}
                            className="h-7 w-7 cursor-pointer rounded border border-[var(--wl-border)] bg-transparent p-0.5"
                          />
                          <button
                            type="button"
                            disabled={savingTag || !editTagName.trim()}
                            onClick={() => void handleSaveTag(tag.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                          >
                            <Check className="size-3" />
                            {t.common.save}
                          </button>
                          <button
                            type="button"
                            disabled={savingTag}
                            onClick={() => setEditingTagId(null)}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] px-2 py-1 text-xs text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
                          >
                            <X className="size-3" />
                            {t.common.cancel}
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-2 font-medium text-[var(--wl-text)]">
                            <span
                              className="size-2.5 rounded-full"
                              style={{ backgroundColor: tag.color }}
                            />
                            {tag.name}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditTag(tag)}
                              aria-label={`${t.common.edit} ${tag.name}`}
                              className="rounded p-1 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteTag(tag.id)}
                              aria-label={`${t.common.delete} ${tag.name}`}
                              className="rounded p-1 text-[var(--wl-muted)] hover:bg-red-500/10 hover:text-red-500"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'notifications' && (
        <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BellRing className="size-4 text-indigo-500" />
              <div>
                <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                  {t.settings.pushTitle}
                </h2>
                <p className="text-xs text-[var(--wl-muted)]">{t.settings.pushSubtitle}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={pushBusy || testPushBusy}
                onClick={() => void handleEnableWebPush()}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {pushBusy ? t.settings.registeringPush : t.settings.enableWebPush}
              </button>
              <button
                type="button"
                disabled={testPushBusy || pushBusy || !fcmServerEnabled || deviceTokens.length === 0}
                onClick={() => void handleSendTestPush()}
                className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)] disabled:opacity-50"
              >
                {testPushBusy ? t.settings.sendingTestPush : t.settings.sendTestPush}
              </button>
              <button
                type="button"
                disabled={testEmailBusy || !mailerProvider}
                onClick={() => void handleSendTestEmail()}
                className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)] disabled:opacity-50"
              >
                {testEmailBusy ? t.settings.sendingTestEmail : t.settings.sendTestEmail}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <span
              className={cn(
                'rounded px-2 py-0.5 font-medium',
                fcmServerEnabled
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
              )}
            >
              {t.settings.fcmServer}: {fcmServerEnabled ? t.settings.configured : t.settings.notConfigured}
            </span>
            <span
              className={cn(
                'rounded px-2 py-0.5 font-medium',
                mailerProvider
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
              )}
            >
              {t.settings.emailMailer}:{' '}
              {mailerProvider ? mailerProvider.toUpperCase() : t.settings.notConfigured}
            </span>
          </div>

          {pushStatusMsg && (
            <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {pushStatusMsg}
            </p>
          )}

          {deviceTokens.length > 0 && (
            <div className="mt-4 space-y-2">
              {deviceTokens.map((device) => (
                <div
                  key={device.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-medium text-[var(--wl-text)]">
                      {device.deviceLabel || device.platform}
                    </span>
                    <span className="mono-num ml-2 text-[11px] text-[var(--wl-muted)]">
                      {device.platform} | {device.tokenPreview}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void revokeDeviceToken(device.id)}
                    className="text-red-600 hover:underline dark:text-red-400"
                  >
                    {t.common.revoke}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'sharing' && (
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
                  <button
                    type="button"
                    onClick={() => void revokeShareLink(link.id)}
                    className="rounded-md border border-red-500/30 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                  >
                    {t.common.revoke}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'developer' && (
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
      )}
    </div>
  );
}
