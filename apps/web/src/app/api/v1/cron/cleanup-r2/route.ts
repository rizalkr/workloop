import { and, eq, inArray, lt } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { verifyCronRequest } from '@/lib/cron-auth';
import { deleteR2Object, isR2Configured } from '@/lib/r2';

export async function POST(request: NextRequest) {
  const authFailure = verifyCronRequest(request);
  if (authFailure) return authFailure;

  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }

  const db = getDb();
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const stale = await db
    .select({ id: attachments.id, r2Key: attachments.r2Key })
    .from(attachments)
    .where(and(eq(attachments.uploadStatus, 'pending'), lt(attachments.createdAt, cutoff)))
    .limit(100);

  if (stale.length === 0) {
    return ok({ cleanedCount: 0 });
  }

  if (isR2Configured()) {
    await Promise.allSettled(stale.map((item) => deleteR2Object(item.r2Key)));
  }

  await db
    .update(attachments)
    .set({ uploadStatus: 'deleted' })
    .where(
      inArray(
        attachments.id,
        stale.map((item) => item.id),
      ),
    );

  return ok({ cleanedCount: stale.length });
}
