import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { createPresignedDownloadUrl, isR2Configured } from '@/lib/r2';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:read');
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
      .where(
        and(
          eq(attachments.id, id),
          eq(attachments.ownerId, ownerId),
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
  } catch (error) {
    return authErrorResponse(error);
  }
}
