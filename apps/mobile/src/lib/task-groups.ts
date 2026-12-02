import type { TaskDto, TaskPriority } from '@workloop/shared';

export type QuickDuePreset = 'none' | 'today' | 'tomorrow' | 'in_3_days';

export interface TodayTaskGroups {
  overdue: TaskDto[];
  dueToday: TaskDto[];
  needsRevision: TaskDto[];
  otherOpen: TaskDto[];
  doneCount: number;
}

export interface DueLabelResult {
  label: string;
  isOverdue: boolean;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

function isSameLocalCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function compareByDueAndPriority(a: TaskDto, b: TaskDto): number {
  const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.POSITIVE_INFINITY;
  const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.POSITIVE_INFINITY;
  if (aDue !== bDue) return aDue - bDue;

  const rankDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
  if (rankDiff !== 0) return rankDiff;

  return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
}

function compareByPriorityAndUpdated(a: TaskDto, b: TaskDto): number {
  const rankDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
  if (rankDiff !== 0) return rankDiff;
  return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
}

export function groupTodayTasks(tasks: TaskDto[], now = new Date()): TodayTaskGroups {
  const nowMs = now.getTime();
  const overdue: TaskDto[] = [];
  const dueToday: TaskDto[] = [];
  const needsRevision: TaskDto[] = [];
  const otherOpen: TaskDto[] = [];
  let doneCount = 0;

  for (const task of tasks) {
    if (task.status === 'done') {
      doneCount += 1;
      continue;
    }

    const dueMs = task.dueAt ? new Date(task.dueAt).getTime() : null;
    const isOverdue = dueMs !== null && Number.isFinite(dueMs) && dueMs < nowMs;
    const isDueToday =
      dueMs !== null &&
      Number.isFinite(dueMs) &&
      dueMs >= nowMs &&
      isSameLocalCalendarDay(new Date(dueMs), now);
    const hasOpenRevision =
      task.status === 'revision_needed' || (task.openRevisionItemsCount ?? 0) > 0;

    if (isOverdue) overdue.push(task);
    if (isDueToday) dueToday.push(task);
    if (hasOpenRevision) needsRevision.push(task);
    if (!isOverdue && !isDueToday && !hasOpenRevision) {
      otherOpen.push(task);
    }
  }

  overdue.sort(compareByDueAndPriority);
  dueToday.sort(compareByDueAndPriority);
  needsRevision.sort(compareByPriorityAndUpdated);
  otherOpen.sort(compareByPriorityAndUpdated);

  return { overdue, dueToday, needsRevision, otherOpen, doneCount };
}

export function formatDueLabel(iso: string | null, now = new Date()): DueLabelResult | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  const isOverdue = date.getTime() < now.getTime();
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  const pad = (n: number) => String(n).padStart(2, '0');
  const timePart = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const label = isSameLocalCalendarDay(date, now)
    ? `Today ${timePart}`
    : `${monthNames[date.getMonth()]} ${date.getDate()}, ${timePart}`;

  return { label, isOverdue };
}

export function buildQuickDueDateIso(preset: QuickDuePreset, now = new Date()): string | null {
  if (preset === 'none') return null;

  const target = new Date(now);
  if (preset === 'tomorrow') {
    target.setDate(target.getDate() + 1);
  } else if (preset === 'in_3_days') {
    target.setDate(target.getDate() + 3);
  }
  target.setHours(18, 0, 0, 0);
  return target.toISOString();
}
