import type { AiConversationSummaryDto } from '@workloop/shared';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { aiConversations, aiMessages } from '@/db/schema';
import {
  formatConversationSummaries,
  parseConversationListQuery,
} from '@/lib/ai/conversations';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { AuthHttpError, authErrorResponse, requireInteractiveUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(
      request,
      'Personal API keys cannot access AI conversations; use an interactive session',
    );

    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const parsed = parseConversationListQuery(request.nextUrl.searchParams);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const convRows = await db
      .select({
        id: aiConversations.id,
        title: aiConversations.title,
        createdAt: aiConversations.createdAt,
        updatedAt: aiConversations.updatedAt,
      })
      .from(aiConversations)
      .where(eq(aiConversations.ownerId, ownerId))
      .orderBy(desc(aiConversations.updatedAt))
      .limit(parsed.data.limit);

    if (convRows.length === 0) {
      return ok<AiConversationSummaryDto[]>([]);
    }

    const convIds = convRows.map((row) => row.id);
    const msgRows = await db
      .select({
        conversationId: aiMessages.conversationId,
        role: aiMessages.role,
        content: sql<string>`left(btrim(${aiMessages.content}), 240)`,
      })
      .from(aiMessages)
      .where(
        and(
          eq(aiMessages.ownerId, ownerId),
          inArray(aiMessages.conversationId, convIds),
          inArray(aiMessages.role, ['user', 'assistant']),
        ),
      )
      .orderBy(asc(aiMessages.createdAt), asc(aiMessages.id));

    return ok<AiConversationSummaryDto[]>(formatConversationSummaries(convRows, msgRows));
  } catch (error) {
    if (error instanceof AuthHttpError) {
      return authErrorResponse(error);
    }
    console.error('[GET /api/v1/ai/conversations] Failed:', error);
    return fail('INTERNAL_ERROR', 'Failed to load AI conversations', 500);
  }
}
