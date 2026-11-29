import { updateTaskStatusSchema } from '@workloop/shared';
import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { tasks } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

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
    const parsed = updateTaskStatusSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const now = new Date();
    const db = getDb();
    const [updated] = await db
      .update(tasks)
      .set({
        status: parsed.data.status,
        ...(parsed.data.position !== undefined ? { position: parsed.data.position } : {}),
        completedAt: parsed.data.status === 'done' ? now : null,
        archivedAt: parsed.data.status === 'done' ? undefined : null,
        updatedAt: now,
      })
      .where(and(eq(tasks.id, id), eq(tasks.ownerId, ownerId)))
      .returning({
        id: tasks.id,
        status: tasks.status,
        completedAt: tasks.completedAt,
        updatedAt: tasks.updatedAt,
      });

    if (!updated) {
      return fail('NOT_FOUND', 'Task not found', 404);
    }

    return ok({
      id: updated.id,
      status: updated.status,
      completedAt: updated.completedAt?.toISOString() ?? null,
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
