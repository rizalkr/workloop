'use client';

import {
  RECURRING_CADENCES,
  TASK_PRIORITIES,
  type RecurringCadence,
  type TaskPriority,
} from '@workloop/shared';
import { CalendarClock, Play, Plus, Power, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLocale } from '@/components/locale-provider';
import { PriorityText } from '@/components/task-badges';
import { useWorkspace } from '@/components/workspace-context';
import { cn } from '@/lib/cn';

const WEEKDAY_VALUES = [1, 2, 3, 4, 5, 6, 0] as const;

export default function RecurringPage() {
  const { t, dateLocale } = useLocale();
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
      setMessage(t.recurring.savedMessage);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t.recurring.errCreate);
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
        setMessage(t.recurring.spawnedMessage(task.title));
        openTask(task.id);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t.recurring.errRun);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
          {t.recurring.title}
        </h1>
        <p className="text-xs text-[var(--wl-muted)]">{t.recurring.subtitle}</p>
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
          <h2 className="text-sm font-semibold text-[var(--wl-text)]">
            {t.recurring.newRuleTitle}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.recurring.titleTemplateLabel}
            </label>
            <input
              type="text"
              required
              value={titleTemplate}
              onChange={(e) => setTitleTemplate(e.target.value)}
              placeholder={t.recurring.titleTemplatePlaceholder}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.common.project}
            </label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            >
              <option value="">{t.common.personalNone}</option>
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
              {t.recurring.cadenceLabel}
            </label>
            <select
              value={cadence}
              onChange={(e) => setCadence(e.target.value as RecurringCadence)}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            >
              {RECURRING_CADENCES.map((c) => (
                <option key={c} value={c}>
                  {t.cadence[c]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.recurring.intervalLabel}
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
              {t.recurring.timeLabel}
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
              {t.common.priority}
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {t.priority[p]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.recurring.timezoneLabel}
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
            <p className="mb-1.5 text-[11px] font-medium text-[var(--wl-muted)]">
              {t.recurring.daysOfWeekLabel}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_VALUES.map((dayValue) => {
                const active = daysOfWeek.includes(dayValue);
                return (
                  <button
                    key={dayValue}
                    type="button"
                    onClick={() => toggleWeekday(dayValue)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition',
                      active
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                        : 'border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-muted)]',
                    )}
                  >
                    {t.weekdays[dayValue]}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {cadence === 'monthly' && (
          <div className="max-w-xs">
            <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
              {t.recurring.dayOfMonthLabel}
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
          <p className="mb-1.5 text-[11px] font-medium text-[var(--wl-muted)]">
            {t.recurring.defaultTagsLabel}
          </p>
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
            {t.recurring.notesTemplateLabel}
          </label>
          <textarea
            rows={2}
            value={descriptionTemplate}
            onChange={(e) => setDescriptionTemplate(e.target.value)}
            placeholder={t.recurring.notesTemplatePlaceholder}
            className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          <Plus className="size-3.5" />
          {t.recurring.createButton}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--wl-text)]">
          {t.recurring.configuredRulesTitle(recurringRules.length)}
        </h2>

        {recurringRules.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--wl-border)] bg-[var(--wl-surface)] p-6 text-center text-xs text-[var(--wl-muted)]">
            {t.recurring.emptyRules}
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
                      {rule.isActive ? t.recurring.active : t.recurring.paused}
                    </span>
                  </div>

                  <p className="mono-num mt-1 text-[11px] text-[var(--wl-muted)]">
                    {t.recurring.everyInterval(t.cadence[rule.cadence], rule.intervalValue)}{' '}
                    {rule.timeOfDay.slice(0, 5)} {rule.timezone}
                    {rule.projectName ? ` | ${rule.projectName}` : ''}
                    {` | ${t.recurring.nextRunPrefix} `}
                    {new Date(rule.nextRunAt).toLocaleString(dateLocale)}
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
                    {t.recurring.runNow}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void updateRecurringRule(rule.id, { isActive: !rule.isActive })}
                    title={rule.isActive ? t.recurring.pauseTooltip : t.recurring.resumeTooltip}
                    className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-1.5 text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
                  >
                    <Power className="size-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void deleteRecurringRule(rule.id)}
                    aria-label={t.recurring.deleteAria}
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
