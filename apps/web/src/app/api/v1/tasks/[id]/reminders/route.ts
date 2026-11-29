import {
  createTaskReminderSchema,
  type ReminderKind,
  type TaskReminderDto,
} from '@workloop/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { taskReminders, tasks } from '@/db/schema';
import { created, fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

function mapReminderDto(row: typeof taskReminders.$inferSelect): TaskReminderDto {
  return {
    id: row.id,
    taskId: row.taskId,
    kind: row.kind as ReminderKind,
    remindAt: row.remindAt.toISOString(),
    channelPush: row.channelPush,
    channelEmail: row.channelEmail,
    sentAt: row.sentAt?.toISOString() ?? null,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:read');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id: taskId } = await params;
    const db = getDb();
    const rows = await db
      .select()
      .from(taskReminders)
      .where(
        and(
          eq(taskReminders.taskId, taskId),
          eq(taskReminders.ownerId, ownerId),
          isNull(taskReminders.cancelledAt),
        ),
      )
      .orderBy(asc(taskReminders.remindAt));

    return ok(rows.map(mapReminderDto));
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id: taskId } = await params;
    const body = await request.json().catch(() => null);
    const parsed = createTaskReminderSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const [task] = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.ownerId, ownerId)))
      .limit(1);

    if (!task) {
      return fail('NOT_FOUND', 'Task not found', 404);
    }

    const [inserted] = await db
      .insert(taskReminders)
      .values({
        ownerId,
        taskId,
        kind: 'custom',
        remindAt: new Date(parsed.data.remindAt),
        channelPush: parsed.data.channelPush,
        channelEmail: parsed.data.channelEmail,
      })
      .returning();

    return created(mapReminderDto(inserted));
  } catch (error) {
    return authErrorResponse(error);
  }
}
