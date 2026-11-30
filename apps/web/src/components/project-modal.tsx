'use client';

import { formatProjectCategory, PROJECT_CATEGORY_SUGGESTIONS } from '@workloop/shared';
import { X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cn } from '@/lib/cn';
import { ESCAPE_PRIORITY, useEscapeLayer } from './keyboard-provider';
import { useLocale } from './locale-provider';
import { useWorkspace } from './workspace-context';

const PRESET_COLORS = ['#4F46E5', '#0D9488', '#0284C7', '#D97706', '#DC2626', '#7C3AED'] as const;

export function ProjectModal() {
  const { t } = useLocale();
  const {
    isProjectModalOpen,
    editingProject,
    closeProjectModal,
    createProject,
    updateProject,
  } = useWorkspace();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [color, setColor] = useState('#4F46E5');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backdropMouseDownRef = useRef(false);

  useEscapeLayer('project-modal', isProjectModalOpen, ESCAPE_PRIORITY.MODAL, closeProjectModal);

  useEffect(() => {
    if (!isProjectModalOpen) return;
    if (editingProject) {
      setName(editingProject.name);
      setCategory(formatProjectCategory(editingProject.category));
      setColor(editingProject.color || '#4F46E5');
    } else {
      setName('');
      setCategory('General');
      setColor('#4F46E5');
    }
    setError(null);
  }, [isProjectModalOpen, editingProject]);

  if (!isProjectModalOpen) return null;

  const isEditMode = editingProject !== null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    setSubmitting(true);
    setError(null);
    const normalizedCategory = category.trim() || 'General';

    try {
      if (editingProject) {
        await updateProject(editingProject.id, {
          name: trimmedName,
          category: normalizedCategory,
          color,
        });
      } else {
        await createProject(trimmedName, normalizedCategory, color);
      }
      closeProjectModal();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEditMode
            ? t.projectModal.errUpdate
            : t.projectModal.errCreate,
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) {
          closeProjectModal();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-[var(--wl-border)] pb-3">
          <h2 id="project-modal-title" className="text-base font-semibold text-[var(--wl-text)]">
            {isEditMode ? t.projectModal.editTitle : t.projectModal.newTitle}
          </h2>
          <button
            type="button"
            onClick={closeProjectModal}
            aria-label={t.projectModal.closeModalAria}
            title={`${t.projectModal.closeModalAria} (Esc)`}
            className="rounded-md p-1 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--wl-muted)]">
              {t.projectModal.nameLabel}
            </label>
            <input
              type="text"
              required
              autoFocus
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.projectModal.namePlaceholder}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--wl-muted)]">
              {t.projectModal.categoryLabel}
            </label>
            <input
              type="text"
              maxLength={40}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="General"
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PROJECT_CATEGORY_SUGGESTIONS.map((suggestion) => {
                const active = category.trim().toLowerCase() === suggestion.toLowerCase();
                return (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setCategory(suggestion)}
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-[11px] font-medium transition',
                      active
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                        : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                    )}
                  >
                    {suggestion}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--wl-muted)]">
              {t.projectModal.colorLabel}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_COLORS.map((swatch) => {
                const active = color.toLowerCase() === swatch.toLowerCase();
                return (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={`${t.projectModal.colorLabel} ${swatch}`}
                    className={cn(
                      'size-6 rounded-full border-2 transition',
                      active ? 'scale-110 border-[var(--wl-text)]' : 'border-transparent',
                    )}
                    style={{ backgroundColor: swatch }}
                  />
                );
              })}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                aria-label={t.projectModal.customColorAria}
                className="ml-1 h-7 w-8 cursor-pointer rounded border border-[var(--wl-border)] bg-transparent p-0.5"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--wl-border)] pt-3">
            <button
              type="button"
              onClick={closeProjectModal}
              className="rounded-lg border border-[var(--wl-border)] px-3 py-2 text-xs font-medium text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting
                ? t.common.saving
                : isEditMode
                  ? t.common.saveChanges
                  : t.projectModal.createProject}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
