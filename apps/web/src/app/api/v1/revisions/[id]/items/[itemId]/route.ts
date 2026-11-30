import { updateRevisionItemSchema } from '@workloop/shared';
import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { revisionItems } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'revisions:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id: revisionRoundId, itemId } = await params;
    const body = await request.json().catch(() => null);
    const parsed = updateRevisionItemSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const patch: Record<string, unknown> = {};
    if (parsed.data.content !== undefined) patch.content = parsed.data.content;
    if (parsed.data.sourceNote !== undefined) patch.sourceNote = parsed.data.sourceNote || null;
    if (parsed.data.isResolved !== undefined) {
      patch.isResolved = parsed.data.isResolved;
      patch.resolvedAt = parsed.data.isResolved ? new Date() : null;
    }

    const db = getDb();
    const [updated] = await db
      .update(revisionItems)
      .set(patch)
      .where(
        and(
          eq(revisionItems.id, itemId),
          eq(revisionItems.revisionRoundId, revisionRoundId),
          eq(revisionItems.ownerId, ownerId),
        ),
      )
      .returning();

    if (!updated) {
      return fail('NOT_FOUND', 'Revision item not found', 404);
    }

    return ok({
      ...updated,
      resolvedAt: updated.resolvedAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'revisions:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id: revisionRoundId, itemId } = await params;
    const db = getDb();
    const [deleted] = await db
      .delete(revisionItems)
      .where(
        and(
          eq(revisionItems.id, itemId),
          eq(revisionItems.revisionRoundId, revisionRoundId),
          eq(revisionItems.ownerId, ownerId),
        ),
      )
      .returning({ id: revisionItems.id });

    if (!deleted) {
      return fail('NOT_FOUND', 'Revision item not found', 404);
    }

    return ok({ deletedId: deleted.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
