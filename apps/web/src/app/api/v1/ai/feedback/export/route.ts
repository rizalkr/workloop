import { exportAiFeedbackSchema, type AiSftExportResultDto } from '@workloop/shared';
import { NextResponse, type NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { exportAiFeedbackRows } from '@/lib/ai/sft-export';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, requireInteractiveUser } from '@/lib/auth';
import { verifyCronRequest } from '@/lib/cron-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const hasCronAuth =
      Boolean(process.env.CRON_SECRET?.trim()) && verifyCronRequest(request) === null;

    let callerOwnerId: string | undefined;
    if (!hasCronAuth) {
      const auth = await requireInteractiveUser(
        request,
        'Personal API keys cannot export AI SFT feedback; use an interactive session or CRON_SECRET',
      );
      callerOwnerId = auth.ownerId;
    }

    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const rawText = await request.text().catch(() => '');
    let rawBody: unknown = {};
    if (rawText.trim()) {
      try {
        rawBody = JSON.parse(rawText);
      } catch {
        return fail('INVALID_JSON', 'Request body must be valid JSON', 400);
      }
    }

    const parsed = exportAiFeedbackSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const targetOwnerId = hasCronAuth ? parsed.data.ownerId : callerOwnerId;

    const result = await exportAiFeedbackRows(db, {
      ownerId: targetOwnerId,
      limit: parsed.data.limit,
      markExported: parsed.data.markExported,
      includeExported: parsed.data.includeExported,
      includeNegativeOnly: parsed.data.includeNegativeOnly,
    });

    if (parsed.data.format === 'json') {
      const payload: AiSftExportResultDto = {
        exportedCount: result.exportedCount,
        markedExported: result.markedExported,
        exportedAt: result.exportedAt,
        records: result.records,
      };
      return ok(payload);
    }

    const dateStamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(result.jsonl, {
      status: 200,
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Content-Disposition': `attachment; filename="workloop-sft-v2-${dateStamp}.jsonl"`,
        'Cache-Control': 'no-store',
        'X-Workloop-Export-Count': String(result.exportedCount),
        'X-Workloop-Export-Marked': String(result.markedExported),
      },
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
