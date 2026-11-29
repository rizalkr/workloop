import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { taskReminders } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; reminderId: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id: taskId, reminderId } = await params;
    const db = getDb();
    const [cancelled] = await db
      .update(taskReminders)
      .set({ cancelledAt: new Date() })
      .where(
        and(
          eq(taskReminders.id, reminderId),
          eq(taskReminders.taskId, taskId),
          eq(taskReminders.ownerId, ownerId),
        ),
      )
      .returning({ id: taskReminders.id });

    if (!cancelled) {
      return fail('NOT_FOUND', 'Reminder not found', 404);
    }

    return ok({ cancelledId: cancelled.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
