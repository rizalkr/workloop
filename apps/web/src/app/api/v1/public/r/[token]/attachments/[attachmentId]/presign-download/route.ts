import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { createPresignedDownloadUrl, isR2Configured } from '@/lib/r2';
import { resolveShareLink } from '@/lib/share-links';

export async function GET(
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
        eq(attachments.uploadStatus, 'ready'),
      ),
    )
    .limit(1);

  if (!record) {
    return fail('NOT_FOUND', 'Attachment not found', 404);
  }

  const [downloadUrl, fileDownloadUrl] = await Promise.all([
    createPresignedDownloadUrl({
      key: record.r2Key,
      filename: record.originalFilename,
      disposition: 'inline',
      expiresInSeconds: 900,
    }),
    createPresignedDownloadUrl({
      key: record.r2Key,
      filename: record.originalFilename,
      disposition: 'attachment',
      expiresInSeconds: 900,
    }),
  ]);

  return ok({
    id: record.id,
    downloadUrl,
    fileDownloadUrl,
    expiresInSeconds: 900,
  });
}
