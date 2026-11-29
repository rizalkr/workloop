import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { deviceTokens } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request);
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    const db = getDb();
    const [revoked] = await db
      .update(deviceTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(deviceTokens.id, id), eq(deviceTokens.ownerId, ownerId)))
      .returning({ id: deviceTokens.id });

    if (!revoked) {
      return fail('NOT_FOUND', 'Device token not found', 404);
    }

    return ok({ revokedId: revoked.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
