import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { shareLinks } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { authErrorResponse, requireInteractiveUser } from '@/lib/auth';

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await requireInteractiveUser(request);
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    const db = getDb();
    const [revoked] = await db
      .update(shareLinks)
      .set({ revokedAt: new Date(), tokenEncrypted: null })
      .where(and(eq(shareLinks.id, id), eq(shareLinks.ownerId, ownerId)))
      .returning({ id: shareLinks.id });

    if (!revoked) {
      return fail('NOT_FOUND', 'Share link not found', 404);
    }

    return ok({ revokedId: revoked.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
