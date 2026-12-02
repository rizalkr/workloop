import { TASK_STATUSES, type TaskStatus } from '@workloop/shared';

export const KANBAN_POSITION_STEP = 1024;
const MIN_POSITION_GAP = 1e-6;

/**
 * Match Postgres column ordering: `position ASC, created_at DESC`.
 */
export function sortColumnTasks<T extends { position: number; createdAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.position !== b.position) {
      return a.position - b.position;
    }
    return b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : 0;
  });
}

/**
 * Compute the persistent float position for dropping `draggedTaskId` at `targetIndex`
 * inside `orderedColumnTasks`, rebalancing evenly if adjacent positions collide.
 */
export function computeDropPosition<
  T extends { id: string; position: number; createdAt: string },
>(
  orderedColumnTasks: T[],
  draggedTaskId: string,
  targetIndex: number,
): { position: number; rebalanced: Array<{ id: string; position: number }> } {
  const siblings = orderedColumnTasks.filter((task) => task.id !== draggedTaskId);
  const clampedIndex = Math.max(0, Math.min(targetIndex, siblings.length));

  if (siblings.length === 0) {
    return { position: KANBAN_POSITION_STEP, rebalanced: [] };
  }

  if (clampedIndex === 0) {
    return { position: siblings[0].position - KANBAN_POSITION_STEP, rebalanced: [] };
  }

  if (clampedIndex === siblings.length) {
    return {
      position: siblings[siblings.length - 1].position + KANBAN_POSITION_STEP,
      rebalanced: [],
    };
  }

  const prev = siblings[clampedIndex - 1];
  const next = siblings[clampedIndex];
  const midpoint = (prev.position + next.position) / 2;

  if (next.position - prev.position > MIN_POSITION_GAP && midpoint > prev.position && midpoint < next.position) {
    return {
      position: midpoint,
      rebalanced: [],
    };
  }

  // Rebalance all items evenly when legacy position collisions or float exhaustion block midpoint insertion.
  const fullOrderIds = [
    ...siblings.slice(0, clampedIndex).map((item) => item.id),
    draggedTaskId,
    ...siblings.slice(clampedIndex).map((item) => item.id),
  ];
  const existingPositions = new Map(siblings.map((item) => [item.id, item.position]));

  let draggedPosition = (clampedIndex + 1) * KANBAN_POSITION_STEP;
  const rebalanced: Array<{ id: string; position: number }> = [];

  fullOrderIds.forEach((id, idx) => {
    const nextPosition = (idx + 1) * KANBAN_POSITION_STEP;
    if (id === draggedTaskId) {
      draggedPosition = nextPosition;
    } else if (existingPositions.get(id) !== nextPosition) {
      rebalanced.push({ id, position: nextPosition });
    }
  });

  return { position: draggedPosition, rebalanced };
}

export function getAdjacentStatus(status: TaskStatus, direction: 'prev' | 'next'): TaskStatus | null {
  const index = TASK_STATUSES.indexOf(status);
  if (index === -1) return null;
  const nextIndex = direction === 'prev' ? index - 1 : index + 1;
  return TASK_STATUSES[nextIndex] ?? null;
}
