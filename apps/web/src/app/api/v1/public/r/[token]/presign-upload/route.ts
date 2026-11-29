import { publicPresignUploadSchema } from '@workloop/shared';
import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments, revisionRounds } from '@/db/schema';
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
  if (parsed.data.revisionRoundId) {
    const [round] = await db
      .select({ id: revisionRounds.id })
      .from(revisionRounds)
      .where(
        and(
          eq(revisionRounds.id, parsed.data.revisionRoundId),
          eq(revisionRounds.taskId, link.taskId!),
          eq(revisionRounds.ownerId, link.ownerId),
        ),
      )
      .limit(1);
    if (!round) {
      return fail('NOT_FOUND', 'Revision round not found for this task', 404);
    }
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
      revisionRoundId: parsed.data.revisionRoundId ?? null,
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
