import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { deleteR2Object, isR2Configured } from '@/lib/r2';

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'attachments:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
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

    if (isR2Configured()) {
      try {
        await deleteR2Object(record.r2Key);
      } catch {
        // Ignore missing object errors when cleaning up database state.
      }
    }

    await db
      .update(attachments)
      .set({ uploadStatus: 'deleted' })
      .where(and(eq(attachments.id, id), eq(attachments.ownerId, ownerId)));

    return ok({ deletedId: record.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
