import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { headR2Object, isR2Configured } from '@/lib/r2';
import { resolveShareLink } from '@/lib/share-links';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string; attachmentId: string }> },
) {
  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }
  if (!isR2Configured()) {
    return fail('R2_UNCONFIGURED', 'Cloudflare R2 storage is not configured', 503);
  }

  const { token, attachmentId } = await params;
  const db = getDb();
  const resolved = await resolveShareLink(db, request, token, 'task');

  if (resolved.status === 'not_found') {
    return fail('NOT_FOUND', 'Share link is invalid, expired, or revoked', 404);
  }
  if (resolved.status === 'pin_required') {
    return fail('PIN_REQUIRED', 'PIN verification is required', 403);
  }

  const { link } = resolved;
  const [record] = await db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.id, attachmentId),
        eq(attachments.taskId, link.taskId!),
        eq(attachments.ownerId, link.ownerId),
      ),
    )
    .limit(1);

  if (!record) {
    return fail('NOT_FOUND', 'Attachment not found', 404);
  }

  try {
    const head = await headR2Object(record.r2Key);
    if (head.ContentLength !== undefined && head.ContentLength !== record.sizeBytes) {
      return fail('SIZE_MISMATCH', 'Uploaded object size does not match presigned size', 400);
    }
  } catch {
    return fail('OBJECT_NOT_FOUND', 'Object was not found in Cloudflare R2', 400);
  }

  const [updated] = await db
    .update(attachments)
    .set({ uploadStatus: 'ready', confirmedAt: new Date() })
    .where(eq(attachments.id, record.id))
    .returning();

  return ok({
    id: updated.id,
    taskId: updated.taskId,
    revisionRoundId: updated.revisionRoundId,
    uploadedBy: updated.uploadedBy,
    originalFilename: updated.originalFilename,
    mimeType: updated.mimeType,
    sizeBytes: updated.sizeBytes,
    uploadStatus: updated.uploadStatus,
    createdAt: updated.createdAt.toISOString(),
  });
}
