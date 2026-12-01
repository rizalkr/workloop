import { updateRevisionDecisionSchema, type TaskStatus } from '@workloop/shared';
import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { revisionItems, revisionRounds, tasks } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

export async function PATCH(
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
    const parsed = updateRevisionDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const result = await db.transaction(async (tx) => {
      const [round] = await tx
        .select()
        .from(revisionRounds)
        .where(and(eq(revisionRounds.id, revisionRoundId), eq(revisionRounds.ownerId, ownerId)))
        .limit(1);

      if (!round) return null;

      const now = new Date();
      const decision = parsed.data.decision;
      const decidedAt = decision === 'pending' ? null : now;
      const decidedBy = decision === 'pending' ? null : 'owner';

      const [updatedRound] = await tx
        .update(revisionRounds)
        .set({
          decision,
          decidedBy,
          decidedAt,
          updatedAt: now,
        })
        .where(and(eq(revisionRounds.id, revisionRoundId), eq(revisionRounds.ownerId, ownerId)))
        .returning();

      const items = parsed.data.items ?? [];
      const addedItems =
        decision === 'revision_requested' && items.length > 0
          ? await tx
              .insert(revisionItems)
              .values(
                items.map((item, idx) => ({
                  ownerId,
                  revisionRoundId,
                  taskId: round.taskId,
                  content: item.content,
                  sourceNote: item.sourceNote ?? null,
                  position: idx,
                  createdBy: parsed.data.createdBy ?? 'owner',
                })),
              )
              .returning()
          : [];

      let nextTaskStatus: TaskStatus = 'ready_for_review';
      if (decision === 'revision_requested') {
        nextTaskStatus = 'revision_needed';
      } else if (decision === 'approved') {
        nextTaskStatus = parsed.data.markDone ? 'done' : 'approved';
      }

      await tx
        .update(tasks)
        .set({
          status: nextTaskStatus,
          completedAt: nextTaskStatus === 'done' ? now : null,
          updatedAt: now,
        })
        .where(and(eq(tasks.id, round.taskId), eq(tasks.ownerId, ownerId)));

      return {
        round: updatedRound,
        taskStatus: nextTaskStatus,
        addedItems,
      };
    });

    if (!result) {
      return fail('NOT_FOUND', 'Revision round not found', 404);
    }

    return ok({
      round: {
        ...result.round,
        decidedAt: result.round.decidedAt?.toISOString() ?? null,
        createdAt: result.round.createdAt.toISOString(),
        updatedAt: result.round.updatedAt.toISOString(),
      },
      taskStatus: result.taskStatus,
      addedItems: result.addedItems.map((item) => ({
        ...item,
        resolvedAt: item.resolvedAt?.toISOString() ?? null,
        createdAt: item.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
