import { createRevisionItemSchema } from '@workloop/shared';
import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { revisionItems, revisionRounds, tasks } from '@/db/schema';
import { created, fail, fromZodError } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'revisions:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id: revisionRoundId } = await params;
    const body = await request.json().catch(() => null);
    const parsed = createRevisionItemSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const item = await db.transaction(async (tx) => {
      const [round] = await tx
        .select({ id: revisionRounds.id, taskId: revisionRounds.taskId })
        .from(revisionRounds)
        .where(and(eq(revisionRounds.id, revisionRoundId), eq(revisionRounds.ownerId, ownerId)))
        .limit(1);

      if (!round) return null;

      const [inserted] = await tx
        .insert(revisionItems)
        .values({
          ownerId,
          revisionRoundId,
          taskId: round.taskId,
          content: parsed.data.content,
          sourceNote: parsed.data.sourceNote || null,
          createdBy: parsed.data.createdBy ?? 'owner',
        })
        .returning();

      await tx
        .update(tasks)
        .set({ status: 'revision_needed', updatedAt: new Date() })
        .where(and(eq(tasks.id, round.taskId), eq(tasks.ownerId, ownerId)));

      return inserted;
    });

    if (!item) {
      return fail('NOT_FOUND', 'Revision round not found', 404);
    }

    return created({
      ...item,
      resolvedAt: item.resolvedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
