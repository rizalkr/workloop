import { and, eq, inArray, lt } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { attachments } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { verifyCronRequest } from '@/lib/cron-auth';
import { emitOpsAlert, reportError } from '@/lib/observability';
import { deleteR2Object, isR2Configured } from '@/lib/r2';

export async function POST(request: NextRequest) {
  const authFailure = verifyCronRequest(request);
  if (authFailure) return authFailure;

  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }

  try {
    const db = getDb();
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const stale = await db
      .select({ id: attachments.id, r2Key: attachments.r2Key })
      .from(attachments)
      .where(and(eq(attachments.uploadStatus, 'pending'), lt(attachments.createdAt, cutoff)))
      .limit(100);

    if (stale.length === 0) {
      return ok({ cleanedCount: 0, failedCount: 0 });
    }

    let deletedIds: string[] = [];
    let failedCount = 0;

    if (isR2Configured()) {
      const results = await Promise.allSettled(stale.map((item) => deleteR2Object(item.r2Key)));
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') {
          deletedIds.push(stale[idx].id);
        } else {
          failedCount += 1;
        }
      });

      if (failedCount > 0) {
        await emitOpsAlert({
          channel: 'r2',
          key: 'cleanup-delete',
          severity: 'error',
          title: 'R2 Orphan Cleanup Partial Failure',
          message: `Failed to delete ${failedCount} of ${stale.length} pending R2 object(s)`,
          metadata: { failedCount, totalStale: stale.length },
        });
      }
    } else {
      deletedIds = stale.map((item) => item.id);
    }

    if (deletedIds.length > 0) {
      await db
        .update(attachments)
        .set({ uploadStatus: 'deleted' })
        .where(inArray(attachments.id, deletedIds));
    }

    return ok({ cleanedCount: deletedIds.length, failedCount });
  } catch (error) {
    await reportError(error, { source: 'cron.cleanup-r2' });
    await emitOpsAlert({
      channel: 'cron',
      key: 'cleanup-r2',
      severity: 'critical',
      title: 'Cron Job Failed: cleanup-r2',
      message: error instanceof Error ? error.message : 'R2 cleanup cron execution failed',
    });
    return fail('CRON_EXECUTION_ERROR', 'Cron job execution failed', 500);
  }
}
