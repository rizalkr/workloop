import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { recurringRules } from '@/db/schema';
import { created, fail } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { spawnTaskFromRecurringRule } from '@/lib/recurring';
import { getTaskDetailForOwner } from '@/lib/task-queries';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    const db = getDb();
    const [rule] = await db
      .select()
      .from(recurringRules)
      .where(and(eq(recurringRules.id, id), eq(recurringRules.ownerId, ownerId)))
      .limit(1);

    if (!rule) {
      return fail('NOT_FOUND', 'Recurring rule not found', 404);
    }

    const { taskId, nextRunAt } = await spawnTaskFromRecurringRule(db, rule, { manual: true });
    const task = await getTaskDetailForOwner(db, ownerId, taskId);

    return created({
      task,
      nextRunAt: nextRunAt.toISOString(),
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
