import { and, eq, isNull } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { apiKeys } from '@/db/schema';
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
      .update(apiKeys)
      .set({ revokedAt: new Date() })
      .where(and(eq(apiKeys.id, id), eq(apiKeys.ownerId, ownerId), isNull(apiKeys.revokedAt)))
      .returning({ id: apiKeys.id, revokedAt: apiKeys.revokedAt });

    if (!revoked) {
      return fail('NOT_FOUND', 'Active API key not found', 404);
    }

    return ok({
      id: revoked.id,
      revokedAt: revoked.revokedAt?.toISOString() ?? null,
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
