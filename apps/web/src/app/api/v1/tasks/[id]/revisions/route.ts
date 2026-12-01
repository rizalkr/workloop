import { createRevisionRoundSchema } from '@workloop/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { revisionItems, revisionRounds, tasks } from '@/db/schema';
import { created, fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'revisions:read');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id: taskId } = await params;
    const db = getDb();
    const rounds = await db
      .select()
      .from(revisionRounds)
      .where(and(eq(revisionRounds.taskId, taskId), eq(revisionRounds.ownerId, ownerId)))
      .orderBy(desc(revisionRounds.versionNumber));

    return ok(
      rounds.map((r) => ({
        ...r,
        decidedAt: r.decidedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'revisions:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id: taskId } = await params;
    const body = await request.json().catch(() => ({}));
    const parsed = createRevisionRoundSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const result = await db.transaction(async (tx) => {
      const [task] = await tx
        .select({ id: tasks.id, currentRoundNumber: tasks.currentRoundNumber })
        .from(tasks)
        .where(and(eq(tasks.id, taskId), eq(tasks.ownerId, ownerId)))
        .limit(1);

      if (!task) return null;

      const [latestRound] = await tx
        .select({ versionNumber: revisionRounds.versionNumber })
        .from(revisionRounds)
        .where(eq(revisionRounds.taskId, taskId))
        .orderBy(desc(revisionRounds.versionNumber))
        .limit(1);

      const nextVersion = Math.max(task.currentRoundNumber, latestRound?.versionNumber ?? 0) + 1;
      const now = new Date();

      const [round] = await tx
        .insert(revisionRounds)
        .values({
          ownerId,
          taskId,
          versionNumber: nextVersion,
          previewUrl: parsed.data.previewUrl ?? null,
          summaryChangelog: parsed.data.summaryChangelog ?? null,
          decision: 'pending',
        })
        .returning();

      const itemsToInsert = parsed.data.items ?? [];
      const insertedItems =
        itemsToInsert.length > 0
          ? await tx
              .insert(revisionItems)
              .values(
                itemsToInsert.map((item, idx) => ({
                  ownerId,
                  revisionRoundId: round.id,
                  taskId,
                  content: item.content,
                  sourceNote: item.sourceNote ?? null,
                  position: idx,
                  createdBy: parsed.data.createdBy ?? 'owner',
                })),
              )
              .returning()
          : [];

      const taskStatus = itemsToInsert.length > 0 ? 'revision_needed' : 'ready_for_review';

      await tx
        .update(tasks)
        .set({
          currentRoundNumber: nextVersion,
          status: taskStatus,
          completedAt: null,
          updatedAt: now,
        })
        .where(and(eq(tasks.id, taskId), eq(tasks.ownerId, ownerId)));

      return { round, insertedItems, taskStatus };
    });

    if (!result) {
      return fail('NOT_FOUND', 'Task not found', 404);
    }

    return created({
      ...result.round,
      decidedAt: result.round.decidedAt?.toISOString() ?? null,
      createdAt: result.round.createdAt.toISOString(),
      updatedAt: result.round.updatedAt.toISOString(),
      items: result.insertedItems.map((item) => ({
        ...item,
        resolvedAt: item.resolvedAt?.toISOString() ?? null,
        createdAt: item.createdAt.toISOString(),
      })),
      attachments: [],
      taskStatus: result.taskStatus,
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
