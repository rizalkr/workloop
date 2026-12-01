import { updateTaskSchema } from '@workloop/shared';
import { and, eq, inArray } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { tags, taskTags, tasks } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { getTaskDetailForOwner } from '@/lib/task-queries';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:read');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    const db = getDb();
    const detail = await getTaskDetailForOwner(db, ownerId, id);
    if (!detail) {
      return fail('NOT_FOUND', 'Task not found', 404);
    }
    return ok(detail);
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const input = parsed.data;

    const patchValues: Record<string, unknown> = { updatedAt: new Date() };
    if (input.title !== undefined) patchValues.title = input.title;
    if (input.description !== undefined) patchValues.description = input.description;
    if (input.projectId !== undefined) patchValues.projectId = input.projectId;
    if (input.priority !== undefined) patchValues.priority = input.priority;
    if (input.dueAt !== undefined) {
      patchValues.dueAt = input.dueAt ? new Date(input.dueAt) : null;
    }
    if (input.requesterName !== undefined) patchValues.requesterName = input.requesterName;
    if (input.position !== undefined) patchValues.position = input.position;

    let updated: string | null = null;
    if (input.tagIds === undefined) {
      const [row] = await db
        .update(tasks)
        .set(patchValues)
        .where(and(eq(tasks.id, id), eq(tasks.ownerId, ownerId)))
        .returning({ id: tasks.id });
      updated = row?.id ?? null;
    } else {
      const nextTagIds = input.tagIds;
      updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(tasks)
          .set(patchValues)
          .where(and(eq(tasks.id, id), eq(tasks.ownerId, ownerId)))
          .returning({ id: tasks.id });

        if (!row) return null;

        await tx.delete(taskTags).where(eq(taskTags.taskId, id));
        if (nextTagIds.length > 0) {
          const ownedTags = await tx
            .select({ id: tags.id })
            .from(tags)
            .where(and(eq(tags.ownerId, ownerId), inArray(tags.id, nextTagIds)));
          if (ownedTags.length > 0) {
            await tx
              .insert(taskTags)
              .values(ownedTags.map((tag) => ({ taskId: id, tagId: tag.id })))
              .onConflictDoNothing();
          }
        }

        return row.id;
      });
    }

    if (!updated) {
      return fail('NOT_FOUND', 'Task not found', 404);
    }

    const detail = await getTaskDetailForOwner(db, ownerId, id);
    return ok(detail);
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(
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
    const [deleted] = await db
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.ownerId, ownerId)))
      .returning({ id: tasks.id });

    if (!deleted) {
      return fail('NOT_FOUND', 'Task not found', 404);
    }

    return ok({ deletedId: deleted.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
