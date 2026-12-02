import { publicPresignUploadSchema } from '@workloop/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments, revisionRounds, tasks } from '@/db/schema';
import { created, fail, fromZodError } from '@/lib/api-response';
import {
  buildAttachmentKey,
  createPresignedUploadUrl,
  getR2BucketName,
  isR2Configured,
} from '@/lib/r2';
import { resolveShareLink } from '@/lib/share-links';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }
  if (!isR2Configured()) {
    return fail('R2_UNCONFIGURED', 'Cloudflare R2 storage is not configured', 503);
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
  const parsed = publicPresignUploadSchema.safeParse(body);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { link } = resolved;
  let targetRoundId: string | null = parsed.data.revisionRoundId ?? null;

  if (targetRoundId) {
    const [round] = await db
      .select({ id: revisionRounds.id })
      .from(revisionRounds)
      .where(
        and(
          eq(revisionRounds.id, targetRoundId),
          eq(revisionRounds.taskId, link.taskId!),
          eq(revisionRounds.ownerId, link.ownerId),
        ),
      )
      .limit(1);
    if (!round) {
      return fail('NOT_FOUND', 'Revision round not found for this task', 404);
    }
  } else {
    targetRoundId = await db.transaction(async (tx) => {
      const [latestRound] = await tx
        .select({ id: revisionRounds.id })
        .from(revisionRounds)
        .where(
          and(eq(revisionRounds.taskId, link.taskId!), eq(revisionRounds.ownerId, link.ownerId)),
        )
        .orderBy(desc(revisionRounds.versionNumber))
        .limit(1);

      if (latestRound) return latestRound.id;

      const now = new Date();
      const [createdRound] = await tx
        .insert(revisionRounds)
        .values({
          ownerId: link.ownerId,
          taskId: link.taskId!,
          versionNumber: 1,
          previewUrl: null,
          summaryChangelog: null,
          decision: 'pending',
        })
        .returning({ id: revisionRounds.id });

      await tx
        .update(tasks)
        .set({ currentRoundNumber: 1, updatedAt: now })
        .where(and(eq(tasks.id, link.taskId!), eq(tasks.ownerId, link.ownerId)));

      return createdRound.id;
    });
  }

  const r2Key = buildAttachmentKey(link.ownerId, link.taskId!, parsed.data.filename);
  const uploadUrl = await createPresignedUploadUrl({
    key: r2Key,
    mimeType: parsed.data.mimeType,
    sizeBytes: parsed.data.sizeBytes,
    expiresInSeconds: 300,
  });

  const [record] = await db
    .insert(attachments)
    .values({
      ownerId: link.ownerId,
      taskId: link.taskId!,
      revisionRoundId: targetRoundId,
      uploadedBy: 'stakeholder',
      r2Bucket: getR2BucketName(),
      r2Key,
      originalFilename: parsed.data.filename,
      mimeType: parsed.data.mimeType,
      sizeBytes: parsed.data.sizeBytes,
      uploadStatus: 'pending',
    })
    .returning();

  return created({
    attachmentId: record.id,
    uploadUrl,
    expiresInSeconds: 300,
  });
}
