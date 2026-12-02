import assert from 'node:assert/strict';
import test from 'node:test';
import type { TaskDto } from '@workloop/shared';
import {
  buildQuickDueDateIso,
  formatDueLabel,
  groupTodayTasks,
} from '../src/lib/task-groups';

function makeTask(overrides: Partial<TaskDto> & { id: string; title: string }): TaskDto {
  return {
    projectId: null,
    description: null,
    status: 'backlog',
    priority: 'medium',
    position: 0,
    dueAt: null,
    completedAt: null,
    archivedAt: null,
    source: 'manual',
    requesterName: null,
    currentRoundNumber: 0,
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    tags: [],
    ...overrides,
  };
}

test('groupTodayTasks categorizes overdue, dueToday, needsRevision, otherOpen, and doneCount', () => {
  const now = new Date(2026, 11, 2, 10, 0, 0, 0);
  const overdueDue = new Date(2026, 11, 1, 17, 0, 0, 0).toISOString();
  const todayLater = new Date(2026, 11, 2, 18, 0, 0, 0).toISOString();
  const futureDue = new Date(2026, 11, 5, 18, 0, 0, 0).toISOString();

  const groups = groupTodayTasks(
    [
      makeTask({ id: 't-overdue', title: 'Overdue BI job', dueAt: overdueDue, priority: 'high' }),
      makeTask({ id: 't-today', title: 'Deploy API', dueAt: todayLater, priority: 'urgent' }),
      makeTask({
        id: 't-rev',
        title: 'Fix button spacing',
        status: 'revision_needed',
        openRevisionItemsCount: 2,
      }),
      makeTask({ id: 't-open', title: 'Future refactor', dueAt: futureDue }),
      makeTask({ id: 't-done', title: 'Already shipped', status: 'done', dueAt: overdueDue }),
    ],
    now,
  );

  assert.deepEqual(groups.overdue.map((t) => t.id), ['t-overdue']);
  assert.deepEqual(groups.dueToday.map((t) => t.id), ['t-today']);
  assert.deepEqual(groups.needsRevision.map((t) => t.id), ['t-rev']);
  assert.deepEqual(groups.otherOpen.map((t) => t.id), ['t-open']);
  assert.equal(groups.doneCount, 1);
});

test('formatDueLabel flags overdue timestamps and formats today labels', () => {
  const now = new Date(2026, 11, 2, 12, 0, 0, 0);
  const earlierToday = new Date(2026, 11, 2, 9, 30, 0, 0).toISOString();
  const tomorrow = new Date(2026, 11, 3, 18, 0, 0, 0).toISOString();

  assert.deepEqual(formatDueLabel(earlierToday, now), {
    label: 'Today 09:30',
    isOverdue: true,
  });
  assert.deepEqual(formatDueLabel(tomorrow, now), {
    label: 'Dec 3, 18:00',
    isOverdue: false,
  });
  assert.equal(formatDueLabel(null, now), null);
});

test('buildQuickDueDateIso builds local 18:00 ISO strings for presets', () => {
  const now = new Date(2026, 11, 2, 10, 15, 0, 0);
  assert.equal(buildQuickDueDateIso('none', now), null);

  const todayIso = buildQuickDueDateIso('today', now);
  assert.ok(todayIso);
  assert.equal(new Date(todayIso).getHours(), 18);
  assert.equal(new Date(todayIso).getDate(), 2);

  const tomorrowIso = buildQuickDueDateIso('tomorrow', now);
  assert.ok(tomorrowIso);
  assert.equal(new Date(tomorrowIso).getDate(), 3);

  const threeDaysIso = buildQuickDueDateIso('in_3_days', now);
  assert.ok(threeDaysIso);
  assert.equal(new Date(threeDaysIso).getDate(), 5);
});
