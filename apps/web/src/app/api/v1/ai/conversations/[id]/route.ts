import type { AiConversationDetailDto } from '@workloop/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { aiConversations, aiFeedback, aiMessages } from '@/db/schema';
import {
  formatConversationMessages,
  parseConversationId,
  type StoredFeedbackRow,
} from '@/lib/ai/conversations';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { AuthHttpError, authErrorResponse, requireInteractiveUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await requireInteractiveUser(
      request,
      'Personal API keys cannot access AI conversations; use an interactive session',
    );

    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    const parsed = parseConversationId(id);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const conversationId = parsed.data.id;
    const db = getDb();

    const [conv] = await db
      .select({
        id: aiConversations.id,
        title: aiConversations.title,
        createdAt: aiConversations.createdAt,
        updatedAt: aiConversations.updatedAt,
      })
      .from(aiConversations)
      .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.ownerId, ownerId)))
      .limit(1);

    if (!conv) {
      return fail('NOT_FOUND', 'Conversation not found', 404);
    }

    const messageRows = await db
      .select({
        id: aiMessages.id,
        role: aiMessages.role,
        content: aiMessages.content,
        draftCardJson: aiMessages.draftCardJson,
        createdAt: aiMessages.createdAt,
      })
      .from(aiMessages)
      .where(
        and(
          eq(aiMessages.conversationId, conv.id),
          eq(aiMessages.ownerId, ownerId),
          inArray(aiMessages.role, ['user', 'assistant']),
        ),
      )
      .orderBy(asc(aiMessages.createdAt), asc(aiMessages.id));

    const assistantIds = messageRows
      .filter((row) => row.role === 'assistant')
      .map((row) => row.id);

    let feedbackRows: StoredFeedbackRow[] = [];
    if (assistantIds.length > 0) {
      feedbackRows = await db
        .select({
          messageId: aiFeedback.messageId,
          rating: aiFeedback.rating,
          createdAt: aiFeedback.createdAt,
        })
        .from(aiFeedback)
        .where(and(eq(aiFeedback.ownerId, ownerId), inArray(aiFeedback.messageId, assistantIds)))
        .orderBy(asc(aiFeedback.createdAt), asc(aiFeedback.id));
    }

    return ok<AiConversationDetailDto>({
      id: conv.id,
      title: conv.title,
      createdAt: conv.createdAt.toISOString(),
      updatedAt: conv.updatedAt.toISOString(),
      messages: formatConversationMessages(messageRows, feedbackRows),
    });
  } catch (error) {
    if (error instanceof AuthHttpError) {
      return authErrorResponse(error);
    }
    console.error('[GET /api/v1/ai/conversations/[id]] Failed:', error);
    return fail('INTERNAL_ERROR', 'Failed to load AI conversation', 500);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await requireInteractiveUser(
      request,
      'Personal API keys cannot delete AI conversations; use an interactive session',
    );

    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    const parsed = parseConversationId(id);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const conversationId = parsed.data.id;
    const db = getDb();

    const [deleted] = await db
      .delete(aiConversations)
      .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.ownerId, ownerId)))
      .returning({ id: aiConversations.id });

    if (!deleted) {
      return fail('NOT_FOUND', 'Conversation not found', 404);
    }

    return ok({ id: deleted.id, deleted: true });
  } catch (error) {
    if (error instanceof AuthHttpError) {
      return authErrorResponse(error);
    }
    console.error('[DELETE /api/v1/ai/conversations/[id]] Failed:', error);
    return fail('INTERNAL_ERROR', 'Failed to delete AI conversation', 500);
  }
}
