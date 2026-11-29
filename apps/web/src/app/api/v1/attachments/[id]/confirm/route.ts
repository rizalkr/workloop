import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { headR2Object, isR2Configured } from '@/lib/r2';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'attachments:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }
    if (!isR2Configured()) {
      return fail('R2_UNCONFIGURED', 'Cloudflare R2 storage is not configured', 503);
    }

    const { id } = await params;
    const db = getDb();

    const [record] = await db
      .select()
      .from(attachments)
      .where(and(eq(attachments.id, id), eq(attachments.ownerId, ownerId)))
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
      .set({
        uploadStatus: 'ready',
        confirmedAt: new Date(),
      })
      .where(and(eq(attachments.id, id), eq(attachments.ownerId, ownerId)))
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
  } catch (error) {
    return authErrorResponse(error);
  }
}
