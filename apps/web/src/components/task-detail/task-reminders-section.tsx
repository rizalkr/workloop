'use client';

import type { TaskDetailDto } from '@workloop/shared';
import { BellRing, Plus, Trash2 } from 'lucide-react';
import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { useLocale } from '../locale-provider';
import { useWorkspace } from '../workspace-context';

interface TaskRemindersSectionProps {
  detail: TaskDetailDto;
  onDetailChange: Dispatch<SetStateAction<TaskDetailDto | null>>;
  onError: (msg: string | null) => void;
}

export function TaskRemindersSection({
  detail,
  onDetailChange,
  onError,
}: TaskRemindersSectionProps) {
  const { t, dateLocale } = useLocale();
  const { createTaskReminder, deleteTaskReminder } = useWorkspace();

  const [remindLocal, setRemindLocal] = useState('');
  const [remindPush, setRemindPush] = useState(true);
  const [remindEmail, setRemindEmail] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleCreateReminder(e: FormEvent) {
    e.preventDefault();
    if (!remindLocal) return;
    setBusy(true);
    onError(null);
    try {
      const created = await createTaskReminder(detail.id, {
        remindAt: new Date(remindLocal).toISOString(),
        channelPush: remindPush,
        channelEmail: remindEmail,
      });
      if (created) {
        onDetailChange((prev) =>
          prev
            ? {
                ...prev,
                reminders: [
                  ...prev.reminders.filter((r) => r.id !== created.id),
                  created,
                ].sort((a, b) => a.remindAt.localeCompare(b.remindAt)),
              }
            : prev,
        );
      }
      setRemindLocal('');
    } catch (err) {
      onError(err instanceof Error ? err.message : t.taskDetail.errScheduleReminder);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteReminder(reminderId: string) {
    const prevDetail = detail;
    onError(null);
    onDetailChange({
      ...prevDetail,
      reminders: prevDetail.reminders.filter((r) => r.id !== reminderId),
    });
    try {
      const updated = await deleteTaskReminder(prevDetail.id, reminderId);
      if (updated) onDetailChange(updated);
    } catch (err) {
      onDetailChange(prevDetail);
      onError(err instanceof Error ? err.message : t.taskDetail.errScheduleReminder);
    }
  }

  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
        <BellRing className="size-3.5" />
        {t.taskDetail.remindersHeading(detail.reminders.length)}
      </h3>

      <form
        onSubmit={handleCreateReminder}
        className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-3"
      >
        <input
          type="datetime-local"
          required
          value={remindLocal}
          onChange={(e) => setRemindLocal(e.target.value)}
          className="mono-num flex-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
        />
        <label className="flex items-center gap-1 text-[11px] text-[var(--wl-muted)]">
          <input
            type="checkbox"
            checked={remindPush}
            onChange={(e) => setRemindPush(e.target.checked)}
            className="size-3.5 accent-indigo-600"
          />
          {t.taskDetail.push}
        </label>
        <label className="flex items-center gap-1 text-[11px] text-[var(--wl-muted)]">
          <input
            type="checkbox"
            checked={remindEmail}
            onChange={(e) => setRemindEmail(e.target.checked)}
            className="size-3.5 accent-indigo-600"
          />
          {t.taskDetail.email}
        </label>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="size-3" />
          {t.taskDetail.schedule}
        </button>
      </form>

      {detail.reminders.length > 0 && (
        <div className="space-y-1.5">
          {detail.reminders.map((rem) => (
            <div
              key={rem.id}
              className="flex items-center justify-between rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-[var(--wl-elevated)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--wl-muted)]">
                  {rem.kind}
                </span>
                <span className="mono-num text-[var(--wl-text)]">
                  {new Date(rem.remindAt).toLocaleString(dateLocale)}
                </span>
                {rem.channelPush && (
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-300">
                    {t.taskDetail.push}
                  </span>
                )}
                {rem.channelEmail && (
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-300">
                    {t.taskDetail.email}
                  </span>
                )}
                {rem.sentAt && (
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                    {t.taskDetail.sent}
                  </span>
                )}
              </div>
              {!rem.sentAt && (
                <button
                  type="button"
                  onClick={() => void handleDeleteReminder(rem.id)}
                  aria-label={t.taskDetail.cancelReminderAria}
                  className="text-[var(--wl-muted)] hover:text-red-500"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
