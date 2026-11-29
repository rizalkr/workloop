import { presignUploadSchema } from '@workloop/shared';
import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments, tasks } from '@/db/schema';
import { created, fail, fromZodError } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import {
  buildAttachmentKey,
  createPresignedUploadUrl,
  getR2BucketName,
  isR2Configured,
} from '@/lib/r2';

export async function POST(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'attachments:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }
    if (!isR2Configured()) {
      return fail('R2_UNCONFIGURED', 'Cloudflare R2 storage is not configured', 503);
    }

    const body = await request.json().catch(() => null);
    const parsed = presignUploadSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const [task] = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, parsed.data.taskId), eq(tasks.ownerId, ownerId)))
      .limit(1);

    if (!task) {
      return fail('NOT_FOUND', 'Task not found', 404);
    }

    const r2Key = buildAttachmentKey(ownerId, task.id, parsed.data.filename);
    const uploadUrl = await createPresignedUploadUrl({
      key: r2Key,
      mimeType: parsed.data.mimeType,
      sizeBytes: parsed.data.sizeBytes,
      expiresInSeconds: 300,
    });

    const [record] = await db
      .insert(attachments)
      .values({
        ownerId,
        taskId: task.id,
        revisionRoundId: parsed.data.revisionRoundId ?? null,
        uploadedBy: 'owner',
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
  } catch (error) {
    return authErrorResponse(error);
  }
}
