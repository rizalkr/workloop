import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TASK_STATUSES } from '@workloop/shared';
import {
  computeDropPosition,
  getAdjacentStatus,
  KANBAN_POSITION_STEP,
  sortColumnTasks,
} from './kanban-order.ts';

function makeTask(id: string, position: number, createdAt: string) {
  return { id, position, createdAt };
}

describe('kanban-order helpers', () => {
  it('sorts by position ascending and createdAt descending on ties', () => {
    const sorted = sortColumnTasks([
      makeTask('b', 0, '2026-12-01T10:00:00.000Z'),
      makeTask('a', 0, '2026-12-02T10:00:00.000Z'),
      makeTask('c', -1024, '2026-11-30T10:00:00.000Z'),
      makeTask('d', 1024, '2026-12-02T12:00:00.000Z'),
    ]);

    assert.deepEqual(
      sorted.map((item) => item.id),
      ['c', 'a', 'b', 'd'],
    );
  });

  it('computes initial step on empty column drop', () => {
    const result = computeDropPosition([], 'task-1', 0);
    assert.deepEqual(result, { position: KANBAN_POSITION_STEP, rebalanced: [] });
  });

  it('computes top and bottom drop offsets without rebalancing', () => {
    const column = [
      makeTask('t1', 1024, '2026-12-01T00:00:00.000Z'),
      makeTask('t2', 2048, '2026-12-01T00:00:00.000Z'),
    ];

    const top = computeDropPosition(column, 't3', 0);
    assert.equal(top.position, 0);
    assert.deepEqual(top.rebalanced, []);

    const bottom = computeDropPosition(column, 't3', 2);
    assert.equal(bottom.position, 2048 + KANBAN_POSITION_STEP);
    assert.deepEqual(bottom.rebalanced, []);
  });

  it('computes midpoint between distinct positions', () => {
    const column = [
      makeTask('t1', 1024, '2026-12-01T00:00:00.000Z'),
      makeTask('t2', 2048, '2026-12-01T00:00:00.000Z'),
      makeTask('t3', 3072, '2026-12-01T00:00:00.000Z'),
    ];

    const moved = computeDropPosition(column, 't3', 1);
    assert.equal(moved.position, 1536);
    assert.deepEqual(moved.rebalanced, []);
  });

  it('rebalances legacy position=0 collisions cleanly for middle drops', () => {
    const legacy = [
      makeTask('t1', 0, '2026-12-03T00:00:00.000Z'),
      makeTask('t2', 0, '2026-12-02T00:00:00.000Z'),
      makeTask('t3', 0, '2026-12-01T00:00:00.000Z'),
    ];

    const moved = computeDropPosition(legacy, 't3', 1);
    assert.equal(moved.position, 2 * KANBAN_POSITION_STEP);
    assert.deepEqual(moved.rebalanced, [
      { id: 't1', position: 1 * KANBAN_POSITION_STEP },
      { id: 't2', position: 3 * KANBAN_POSITION_STEP },
    ]);
  });

  it('rebalances when float precision collapses midpoint equality', () => {
    const dense = [
      makeTask('t1', 1e16, '2026-12-01T00:00:00.000Z'),
      makeTask('t2', 1e16 + 2, '2026-12-01T00:00:00.000Z'),
    ];
    const moved = computeDropPosition(dense, 't3', 1);
    assert.equal(moved.position, 2 * KANBAN_POSITION_STEP);
    assert.equal(moved.rebalanced.length, 2);
  });

  it('handles same-column move down when dragged item starts above target', () => {
    const column = [
      makeTask('t1', 1024, '2026-12-01T00:00:00.000Z'),
      makeTask('t2', 2048, '2026-12-01T00:00:00.000Z'),
      makeTask('t3', 3072, '2026-12-01T00:00:00.000Z'),
    ];

    // Removing t1 leaves [t2, t3]; targetIndex=1 inserts between t2 and t3.
    const moved = computeDropPosition(column, 't1', 1);
    assert.equal(moved.position, 2560);
    assert.deepEqual(moved.rebalanced, []);
  });

  it('steps through adjacent statuses and returns null at boundaries', () => {
    const first = TASK_STATUSES[0];
    const last = TASK_STATUSES[TASK_STATUSES.length - 1];

    assert.equal(getAdjacentStatus(first, 'prev'), null);
    assert.equal(getAdjacentStatus(first, 'next'), TASK_STATUSES[1]);
    assert.equal(getAdjacentStatus(last, 'prev'), TASK_STATUSES[TASK_STATUSES.length - 2]);
    assert.equal(getAdjacentStatus(last, 'next'), null);
  });
});
