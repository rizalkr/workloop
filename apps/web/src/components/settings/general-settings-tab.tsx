'use client';

import type { Locale, TagDto } from '@workloop/shared';
import {
  Check,
  FolderKanban,
  Keyboard,
  Languages,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ESCAPE_PRIORITY, useEscapeLayer, useKeyboard } from '@/components/keyboard-provider';
import { useLocale } from '@/components/locale-provider';
import { useTheme, type ThemeMode } from '@/components/theme-provider';
import { useWorkspace } from '@/components/workspace-context';
import { cn } from '@/lib/cn';

interface GeneralSettingsTabProps {
  onError: (msg: string | null) => void;
}

export function GeneralSettingsTab({ onError }: GeneralSettingsTabProps) {
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const { locale, setLocale, t } = useLocale();
  const { singleKeyEnabled, setSingleKeyEnabled, openShortcutsHelp } = useKeyboard();
  const { projects, tags, createTag, updateTag, deleteTag } = useWorkspace();

  const activeProjects = projects.filter((p) => !p.isArchived);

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

  const languageOptions: Array<{ code: Locale; label: string }> = [
    { code: 'id', label: t.common.languageIndonesian },
    { code: 'en', label: t.common.languageEnglish },
  ];

  async function handleCreateTag(e: FormEvent) {
    e.preventDefault();
    if (!tagName.trim()) return;
    onError(null);
    try {
      await createTag(tagName.trim(), tagColor);
      setTagName('');
    } catch (err) {
      onError(err instanceof Error ? err.message : t.settings.errCreateTag);
    }
  }

  function startEditTag(tag: TagDto) {
    setEditingTagId(tag.id);
    setEditTagName(tag.name);
    setEditTagColor(tag.color);
    onError(null);
  }

  async function handleSaveTag(tagId: string) {
    const trimmed = editTagName.trim();
    if (!trimmed) return;
    setSavingTag(true);
    onError(null);
    try {
      await updateTag(tagId, { name: trimmed, color: editTagColor });
      setEditingTagId(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : t.settings.errUpdateTag);
    } finally {
      setSavingTag(false);
    }
  }

  return (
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
  );
}
