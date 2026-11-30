'use client';

import { TASK_PRIORITIES, type TaskPriority } from '@workloop/shared';
import { Plus, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cn } from '@/lib/cn';
import { ESCAPE_PRIORITY, useEscapeLayer } from './keyboard-provider';
import { useLocale } from './locale-provider';
import { useWorkspace } from './workspace-context';

export function NewTaskModal() {
  const { t } = useLocale();
  const {
    isNewTaskOpen,
    newTaskDefaultProjectId,
    closeNewTask,
    projects,
    tags,
    createTask,
    createProject,
  } = useWorkspace();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueLocal, setDueLocal] = useState('');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showInlineProject, setShowInlineProject] = useState(false);
  const [inlineProjectName, setInlineProjectName] = useState('');
  const [inlineProjectColor, setInlineProjectColor] = useState('#4F46E5');
  const [creatingProject, setCreatingProject] = useState(false);
  const backdropMouseDownRef = useRef(false);

  useEscapeLayer(
    'new-task-inline-project',
    isNewTaskOpen && showInlineProject,
    ESCAPE_PRIORITY.MODAL_SUBPANEL,
    () => setShowInlineProject(false),
  );
  useEscapeLayer('new-task-modal', isNewTaskOpen, ESCAPE_PRIORITY.MODAL, closeNewTask);

  useEffect(() => {
    if (!isNewTaskOpen) return;
    setProjectId(newTaskDefaultProjectId ?? '');
    setShowInlineProject(false);
    setInlineProjectName('');
    setInlineProjectColor('#4F46E5');
    setError(null);
  }, [isNewTaskOpen, newTaskDefaultProjectId]);

  if (!isNewTaskOpen) return null;

  const selectableProjects = projects.filter((p) => !p.isArchived || p.id === projectId);

  function toggleTag(tagId: string) {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  }

  async function handleInlineCreateProject() {
    const trimmed = inlineProjectName.trim();
    if (!trimmed) return;
    setCreatingProject(true);
    setError(null);
    try {
      const created = await createProject(trimmed, 'General', inlineProjectColor);
      if (created) {
        setProjectId(created.id);
      }
      setInlineProjectName('');
      setShowInlineProject(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.newTaskModal.errCreateProject);
    } finally {
      setCreatingProject(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    setError(null);

    try {
      await createTask({
        title: title.trim(),
        description: description.trim() || null,
        projectId: projectId || null,
        status: 'backlog',
        priority,
        dueAt: dueLocal ? new Date(dueLocal).toISOString() : null,
        tagIds: selectedTagIds,
      });
      setTitle('');
      setDescription('');
      setProjectId('');
      setPriority('medium');
      setDueLocal('');
      setSelectedTagIds([]);
      closeNewTask();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.newTaskModal.errCreateTask);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-task-title"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) {
          closeNewTask();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-[var(--wl-border)] pb-3">
          <h2 id="new-task-title" className="text-base font-semibold text-[var(--wl-text)]">
            {t.newTaskModal.title}
          </h2>
          <button
            type="button"
            onClick={closeNewTask}
            aria-label={t.newTaskModal.closeModalAria}
            title={`${t.newTaskModal.closeModalAria} (Esc)`}
            className="rounded-md p-1 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--wl-muted)]">
              {t.newTaskModal.fieldTitle}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.newTaskModal.titlePlaceholder}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--wl-muted)]">
                  {t.common.project}
                </label>
                <button
                  type="button"
                  onClick={() => setShowInlineProject((prev) => !prev)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <Plus className="size-3" />
                  {t.common.new}
                </button>
              </div>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-2 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              >
                <option value="">{t.common.personalNone}</option>
                {selectableProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--wl-muted)]">
                {t.common.priority}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-2 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {t.priority[p]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--wl-muted)]">
                {t.common.dueAt}
              </label>
              <input
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {showInlineProject && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-2.5">
              <input
                type="text"
                maxLength={120}
                value={inlineProjectName}
                onChange={(e) => setInlineProjectName(e.target.value)}
                placeholder={t.newTaskModal.inlineProjectPlaceholder}
                className="min-w-[160px] flex-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              />
              <input
                type="color"
                value={inlineProjectColor}
                onChange={(e) => setInlineProjectColor(e.target.value)}
                aria-label={t.newTaskModal.inlineProjectColorAria}
                className="h-7 w-7 cursor-pointer rounded border border-[var(--wl-border)] bg-transparent p-0.5"
              />
              <button
                type="button"
                disabled={creatingProject || !inlineProjectName.trim()}
                onClick={() => void handleInlineCreateProject()}
                className="rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {creatingProject ? t.common.adding : t.common.create}
              </button>
              <button
                type="button"
                onClick={() => setShowInlineProject(false)}
                className="rounded-md border border-[var(--wl-border)] px-2.5 py-1.5 text-xs text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
              >
                {t.common.cancel}
              </button>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--wl-muted)]">
              {t.common.tags}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => {
                const active = selectedTagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition',
                      active
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                        : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                    )}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: tag.color }}
                      aria-hidden="true"
                    />
                    {tag.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--wl-muted)]">
              {t.newTaskModal.descriptionLabel}
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.newTaskModal.descriptionPlaceholder}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--wl-border)] pt-3">
            <button
              type="button"
              onClick={closeNewTask}
              className="rounded-lg border border-[var(--wl-border)] px-3 py-2 text-xs font-medium text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? t.common.creating : t.newTaskModal.createTask}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
