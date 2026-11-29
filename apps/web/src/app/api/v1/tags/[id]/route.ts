import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { tags } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    const db = getDb();
    const [deleted] = await db
      .delete(tags)
      .where(and(eq(tags.id, id), eq(tags.ownerId, ownerId)))
      .returning({ id: tags.id });

    if (!deleted) {
      return fail('NOT_FOUND', 'Tag not found', 404);
    }

    return ok({ deletedId: deleted.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
