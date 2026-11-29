'use client';

import {
  RECURRING_CADENCES,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  type RecurringCadence,
  type TaskPriority,
} from '@workloop/shared';
import { CalendarClock, Play, Plus, Power, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { PriorityText } from '@/components/task-badges';
import { useWorkspace } from '@/components/workspace-context';
import { cn } from '@/lib/cn';

const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
];

export default function RecurringPage() {
  const {
    recurringRules,
    projects,
    tags,
    createRecurringRule,
    updateRecurringRule,
    deleteRecurringRule,
    runRecurringRuleNow,
    openTask,
  } = useWorkspace();

  const [titleTemplate, setTitleTemplate] = useState('');
  const [descriptionTemplate, setDescriptionTemplate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [cadence, setCadence] = useState<RecurringCadence>('weekly');
  const [intervalValue, setIntervalValue] = useState(1);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1]);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [timeOfDay, setTimeOfDay] = useState('08:00');
  const [timezone, setTimezone] = useState('Asia/Jakarta');
  const [defaultTagIds, setDefaultTagIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function toggleWeekday(day: number) {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  function toggleTag(tagId: string) {
    setDefaultTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!titleTemplate.trim()) return;
    setBusy(true);
    setMessage(null);

    try {
      await createRecurringRule({
        projectId: projectId || null,
        titleTemplate: titleTemplate.trim(),
        descriptionTemplate: descriptionTemplate.trim() || null,
        priority,
        defaultTagIds,
        cadence,
        intervalValue: Math.max(1, intervalValue),
        daysOfWeek: cadence === 'weekly' ? (daysOfWeek.length > 0 ? daysOfWeek : [1]) : null,
        dayOfMonth: cadence === 'monthly' ? Math.min(31, Math.max(1, dayOfMonth)) : null,
        timeOfDay,
        timezone: timezone.trim() || 'Asia/Jakarta',
        isActive: true,
      });
      setTitleTemplate('');
      setDescriptionTemplate('');
      setDefaultTagIds([]);
      setMessage('Recurring BI schedule saved.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to create recurring rule');
    } finally {
      setBusy(false);
    }
  }

  async function handleRunNow(ruleId: string) {
    setBusy(true);
    setMessage(null);
    try {
      const task = await runRecurringRuleNow(ruleId);
      if (task) {
        setMessage(`Spawned task: ${task.title}`);
        openTask(task.id);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to run rule');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
          Recurring BI Schedules
        </h1>
        <p className="text-xs text-[var(--wl-muted)]">
          Automate daily, weekly, and monthly KPI refreshes via Supabase pg_cron or trigger manually anytime.
        </p>
      </div>

      {message && (
        <p className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-700 dark:text-indigo-300">
          {message}
        </p>
      )}

      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5"
      >
        <div className="flex items-center gap-2">
          <CalendarClock className="size-4 text-indigo-500" />
          <h2 className="text-sm font-semibold text-[var(--wl-text)]">New Recurring Rule</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              Title Template (supports {'{{date}}'} and {'{{month}}'})
            </label>
            <input
              type="text"
              required
              value={titleTemplate}
              onChange={(e) => setTitleTemplate(e.target.value)}
              placeholder="e.g., Weekly KPI Dashboard Refresh ({{date}})"
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              Project
            </label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            >
              <option value="">Personal / None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              Cadence
            </label>
            <select
              value={cadence}
              onChange={(e) => setCadence(e.target.value as RecurringCadence)}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)] capitalize"
            >
              {RECURRING_CADENCES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              Every (interval)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={intervalValue}
              onChange={(e) => setIntervalValue(Number(e.target.value) || 1)}
              className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              Time
            </label>
            <input
              type="time"
              value={timeOfDay}
              onChange={(e) => setTimeOfDay(e.target.value)}
              className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {TASK_PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              Timezone
            </label>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            />
          </div>
        </div>

        {cadence === 'weekly' && (
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-[var(--wl-muted)]">Days of Week</p>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day) => {
                const active = daysOfWeek.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleWeekday(day.value)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition',
                      active
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                        : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)]',
                    )}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {cadence === 'monthly' && (
          <div className="max-w-xs">
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              Day of Month (1–31)
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={dayOfMonth}
              onChange={(e) => setDayOfMonth(Number(e.target.value) || 1)}
              className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            />
          </div>
        )}

        <div>
          <p className="mb-1.5 text-[11px] font-medium text-[var(--wl-muted)]">Default Tags</p>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => {
              const active = defaultTagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium',
                    active
                      ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                      : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)]',
                  )}
                >
                  <span className="size-2 rounded-full" style={{ backgroundColor: tag.color }} />
                  {tag.name}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
            Notes / Checklist Template
          </label>
          <textarea
            rows={2}
            value={descriptionTemplate}
            onChange={(e) => setDescriptionTemplate(e.target.value)}
            placeholder="SQL tables to verify, dashboard links, or delivery checks..."
            className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          <Plus className="size-3.5" />
          Create Recurring Schedule
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--wl-text)]">
          Configured Rules ({recurringRules.length})
        </h2>

        {recurringRules.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--wl-border)] bg-[var(--wl-surface)] p-6 text-center text-xs text-[var(--wl-muted)]">
            No recurring BI rules yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {recurringRules.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[var(--wl-text)]">
                      {rule.titleTemplate}
                    </span>
                    <PriorityText priority={rule.priority} />
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[10px] font-medium uppercase',
                        rule.isActive
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-500/15 text-[var(--wl-muted)]',
                      )}
                    >
                      {rule.isActive ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  <p className="mono-num mt-1 text-[11px] text-[var(--wl-muted)]">
                    {rule.cadence.toUpperCase()} (every {rule.intervalValue}) at{' '}
                    {rule.timeOfDay.slice(0, 5)} {rule.timezone}
                    {rule.projectName ? ` | ${rule.projectName}` : ''}
                    {' | Next: '}
                    {new Date(rule.nextRunAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRunNow(rule.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
                  >
                    <Play className="size-3.5" />
                    Run Now
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void updateRecurringRule(rule.id, { isActive: !rule.isActive })}
                    title={rule.isActive ? 'Pause schedule' : 'Resume schedule'}
                    className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-1.5 text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
                  >
                    <Power className="size-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void deleteRecurringRule(rule.id)}
                    aria-label="Delete rule"
                    className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-1.5 text-[var(--wl-muted)] hover:text-red-500"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
