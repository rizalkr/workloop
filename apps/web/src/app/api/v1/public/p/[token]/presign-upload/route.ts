import { publicPresignUploadSchema } from '@workloop/shared';
import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments, tasks } from '@/db/schema';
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
  const resolved = await resolveShareLink(db, request, token, 'project');

  if (resolved.status === 'not_found') {
    return fail('NOT_FOUND', 'Share link is invalid, expired, or revoked', 404);
  }
  if (resolved.status === 'pin_required') {
    return fail('PIN_REQUIRED', 'PIN verification is required', 403);
  }
  if (!resolved.link.canCreateRequest) {
    return fail('FORBIDDEN', 'This share link does not allow uploading attachments', 403);
  }

  const body = await request.json().catch(() => null);
  const parsed = publicPresignUploadSchema.safeParse(body);
  if (!parsed.success || !parsed.data.taskId) {
    return parsed.success
      ? fail('VALIDATION_ERROR', 'taskId is required for project request attachments', 400)
      : fromZodError(parsed.error);
  }

  const { link } = resolved;
  const [task] = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(
      and(
        eq(tasks.id, parsed.data.taskId),
        eq(tasks.ownerId, link.ownerId),
        eq(tasks.projectId, link.projectId!),
        eq(tasks.source, 'stakeholder_link'),
      ),
    )
    .limit(1);

  if (!task) {
    return fail('NOT_FOUND', 'Task not found for this project link', 404);
  }

  const r2Key = buildAttachmentKey(link.ownerId, task.id, parsed.data.filename);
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
      taskId: task.id,
      revisionRoundId: null,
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
