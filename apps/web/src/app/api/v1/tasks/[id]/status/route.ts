import { updateTaskStatusSchema } from '@workloop/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, isDatabaseConfigured } from '@/db';
import { tasks } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { AuthHttpError, authErrorResponse, resolveApiAuth } from '@/lib/auth';

const taskIdSchema = z.string().uuid('Invalid task ID');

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
    const parsedId = taskIdSchema.safeParse(id);
    if (!parsedId.success) {
      return fail('VALIDATION_ERROR', 'Invalid task ID', 400);
    }

    const body = await request.json().catch(() => null);
    const parsed = updateTaskStatusSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const now = new Date();
    const archivedAtValue =
      parsed.data.archived === false
        ? null
        : parsed.data.archived === true
          ? now
          : parsed.data.status === 'done'
            ? undefined
            : null;
    const completedAtValue =
      parsed.data.status !== 'done'
        ? null
        : parsed.data.archived === false
          ? now
          : sql`CASE WHEN ${tasks.status} = 'done' AND ${tasks.completedAt} IS NOT NULL AND ${tasks.archivedAt} IS NULL THEN ${tasks.completedAt} ELSE ${now.toISOString()}::timestamptz END`;

    const db = getDb();
    const updated = await db.transaction(async (tx) => {
      const [primary] = await tx
        .update(tasks)
        .set({
          status: parsed.data.status,
          ...(parsed.data.position !== undefined ? { position: parsed.data.position } : {}),
          completedAt: completedAtValue,
          archivedAt: archivedAtValue,
          updatedAt: now,
        })
        .where(and(eq(tasks.id, parsedId.data), eq(tasks.ownerId, ownerId)))
        .returning({
          id: tasks.id,
          status: tasks.status,
          position: tasks.position,
          completedAt: tasks.completedAt,
          archivedAt: tasks.archivedAt,
          updatedAt: tasks.updatedAt,
        });

      if (!primary) {
        return null;
      }

      if (parsed.data.rebalance && parsed.data.rebalance.length > 0) {
        for (const item of parsed.data.rebalance) {
          if (item.id === parsedId.data) continue;
          await tx
            .update(tasks)
            .set({ position: item.position, updatedAt: now })
            .where(and(eq(tasks.id, item.id), eq(tasks.ownerId, ownerId)));
        }
      }

      return primary;
    });

    if (!updated) {
      return fail('NOT_FOUND', 'Task not found', 404);
    }

    return ok({
      id: updated.id,
      status: updated.status,
      position: updated.position,
      completedAt: updated.completedAt?.toISOString() ?? null,
      archivedAt: updated.archivedAt?.toISOString() ?? null,
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (error) {
    if (error instanceof AuthHttpError) {
      return authErrorResponse(error);
    }
    console.error('[PATCH /api/v1/tasks/[id]/status] Error:', error);
    return fail('INTERNAL_ERROR', 'Failed to update task status', 500);
  }
}
