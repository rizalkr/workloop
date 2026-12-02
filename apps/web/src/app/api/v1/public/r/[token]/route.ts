import { publicReviewActionSchema } from '@workloop/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { revisionItems, revisionRounds, tasks } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { dispatchNotification } from '@/lib/notifications';
import { isR2Configured } from '@/lib/r2';
import { resolveShareLink } from '@/lib/share-links';
import { getPublicReviewTaskDetail, type PublicReviewTaskDetail } from '@/lib/task-queries';

function toPublicReviewPayload(
  detail: PublicReviewTaskDetail,
  canSubmitRevision: boolean,
  label: string | null,
) {
  return {
    pinRequired: false as const,
    label,
    canSubmitRevision,
    r2Enabled: isR2Configured(),
    task: detail,
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }

  const { token } = await params;
  const db = getDb();
  const resolved = await resolveShareLink(db, request, token, 'task');

  if (resolved.status === 'not_found') {
    return fail('NOT_FOUND', 'Share link is invalid, expired, or revoked', 404);
  }

  if (resolved.status === 'pin_required') {
    return ok({
      pinRequired: true,
      label: resolved.link.label,
    });
  }

  const { link } = resolved;
  const detail = await getPublicReviewTaskDetail(db, link.ownerId, link.taskId!);
  if (!detail) {
    return fail('NOT_FOUND', 'Task not found', 404);
  }

  return ok(toPublicReviewPayload(detail, link.canSubmitRevision, link.label));
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }

  const { token } = await params;
  const db = getDb();
  const resolved = await resolveShareLink(db, request, token, 'task');

  if (resolved.status === 'not_found') {
    return fail('NOT_FOUND', 'Share link is invalid, expired, or revoked', 404);
  }
  if (resolved.status === 'pin_required') {
    return fail('PIN_REQUIRED', 'PIN verification is required', 403);
  }
  if (!resolved.link.canSubmitRevision) {
    return fail('FORBIDDEN', 'This share link is read-only', 403);
  }

  const body = await request.json().catch(() => null);
  const parsed = publicReviewActionSchema.safeParse(body);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { link } = resolved;
  const now = new Date();

  const outcome = await db.transaction(async (tx) => {
    const [task] = await tx
      .select({
        id: tasks.id,
        title: tasks.title,
        currentRoundNumber: tasks.currentRoundNumber,
      })
      .from(tasks)
      .where(and(eq(tasks.id, link.taskId!), eq(tasks.ownerId, link.ownerId)))
      .limit(1);

    if (!task) return { error: 'TASK_NOT_FOUND' as const };

    const [latestRound] = await tx
      .select()
      .from(revisionRounds)
      .where(and(eq(revisionRounds.taskId, task.id), eq(revisionRounds.ownerId, link.ownerId)))
      .orderBy(desc(revisionRounds.versionNumber))
      .limit(1);

    const isApprove = parsed.data.action === 'approve';
    const decisionValue = isApprove ? 'approved' : 'revision_requested';

    let targetRound = latestRound;
    if (targetRound) {
      await tx
        .update(revisionRounds)
        .set({
          decision: decisionValue,
          decidedBy: 'stakeholder',
          decidedAt: now,
          updatedAt: now,
        })
        .where(eq(revisionRounds.id, targetRound.id));
    } else {
      const [createdRound] = await tx
        .insert(revisionRounds)
        .values({
          ownerId: link.ownerId,
          taskId: task.id,
          versionNumber: 1,
          previewUrl: null,
          summaryChangelog: null,
          decision: decisionValue,
          decidedBy: 'stakeholder',
          decidedAt: now,
          updatedAt: now,
        })
        .returning();
      targetRound = createdRound;
    }

    if (!isApprove && parsed.data.items && parsed.data.items.length > 0) {
      const reviewerNote = parsed.data.reviewerName?.trim()
        ? `Reviewer: ${parsed.data.reviewerName.trim()}`
        : null;
      await tx.insert(revisionItems).values(
        parsed.data.items.map((item, idx) => ({
          ownerId: link.ownerId,
          revisionRoundId: targetRound.id,
          taskId: task.id,
          content: item.content,
          sourceNote: item.sourceNote ?? reviewerNote,
          position: idx,
          createdBy: 'stakeholder',
        })),
      );
    }

    await tx
      .update(tasks)
      .set({
        status: isApprove ? 'approved' : 'revision_needed',
        currentRoundNumber: Math.max(task.currentRoundNumber, targetRound.versionNumber),
        completedAt: null,
        updatedAt: now,
      })
      .where(eq(tasks.id, task.id));

    return {
      error: null,
      taskTitle: task.title,
      versionNumber: targetRound.versionNumber,
      roundId: targetRound.id,
      isApprove,
    };
  });

  if (outcome.error === 'TASK_NOT_FOUND') {
    return fail('NOT_FOUND', 'Task not found', 404);
  }

  const reviewerLabel = parsed.data.reviewerName?.trim() || 'Reviewer';
  await dispatchNotification(db, {
    ownerId: link.ownerId,
    taskId: link.taskId!,
    type: outcome.isApprove ? 'stakeholder_approved' : 'stakeholder_revision',
    title: outcome.isApprove
      ? `${reviewerLabel} approved v${outcome.versionNumber}`
      : `${reviewerLabel} requested revisions on v${outcome.versionNumber}`,
    body: outcome.taskTitle,
    deepLink: `/today?task=${link.taskId!}`,
    dedupeKey: `stakeholder-rev:${outcome.roundId}:${now.getTime()}`,
    sendPush: true,
    sendEmail: true,
  });

  const detail = await getPublicReviewTaskDetail(db, link.ownerId, link.taskId!);
  return ok(toPublicReviewPayload(detail!, link.canSubmitRevision, link.label));
}
