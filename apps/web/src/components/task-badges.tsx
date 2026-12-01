'use client';

import type { TagDto, TaskPriority, TaskStatus } from '@workloop/shared';
import { cn } from '@/lib/cn';
import { useLocale } from './locale-provider';

const STATUS_CLASSES: Record<TaskStatus, string> = {
  backlog:
    'border-slate-300/70 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300',
  in_progress:
    'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:border-indigo-400/30 dark:text-indigo-300',
  ready_for_review:
    'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-400/30 dark:text-sky-300',
  revision_needed:
    'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:text-amber-300',
  approved:
    'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:text-emerald-300',
  done: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/30 dark:text-emerald-300',
};

const PRIORITY_CLASSES: Record<TaskPriority, string> = {
  low: 'text-slate-500 dark:text-slate-400',
  medium: 'text-sky-600 dark:text-sky-400',
  high: 'text-amber-600 dark:text-amber-400',
  urgent: 'text-red-600 dark:text-red-400 font-semibold',
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  const { t } = useLocale();
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        STATUS_CLASSES[status],
      )}
    >
      {t.status[status]}
    </span>
  );
}

export function PriorityText({ priority }: { priority: TaskPriority }) {
  const { t } = useLocale();
  return (
    <span
      className={cn(
        'text-[11px] font-medium uppercase tracking-wide',
        PRIORITY_CLASSES[priority],
      )}
    >
      {t.priority[priority]}
    </span>
  );
}

export function TagPill({ tag }: { tag: TagDto }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--wl-border)] bg-[var(--wl-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--wl-text)]">
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: tag.color }}
        aria-hidden="true"
      />
      {tag.name}
    </span>
  );
}

function parseValidDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateShort(
  iso: string | null | undefined,
  dateLocale = 'id-ID',
): string | null {
  const date = parseValidDate(iso);
  if (!date) return null;

  return new Intl.DateTimeFormat(dateLocale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeFull(
  iso: string | null | undefined,
  dateLocale = 'id-ID',
): string | null {
  const date = parseValidDate(iso);
  if (!date) return null;

  return new Intl.DateTimeFormat(dateLocale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function toLocalDatetimeInput(iso: string | null | undefined): string {
  const date = parseValidDate(iso);
  if (!date) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatDueShort(
  iso: string | null,
  dateLocale = 'id-ID',
): { label: string; fullLabel: string; isOverdue: boolean } | null {
  const target = parseValidDate(iso);
  if (!target) return null;

  const isOverdue = target.getTime() < Date.now();
  const label = formatDateShort(iso, dateLocale);
  const fullLabel = formatDateTimeFull(iso, dateLocale);
  if (!label || !fullLabel) return null;

  return { label, fullLabel, isOverdue };
}
