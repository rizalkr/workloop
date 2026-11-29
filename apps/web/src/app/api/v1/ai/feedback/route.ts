import { aiFeedbackSchema, type AiFeedbackResultDto } from '@workloop/shared';
import { and, asc, eq, lte } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { aiFeedback, aiMessages } from '@/db/schema';
import { created, fail, fromZodError } from '@/lib/api-response';
import { authErrorResponse, requireInteractiveUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(
      request,
      'Personal API keys cannot submit AI feedback; use an interactive session',
    );

    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const body = await request.json().catch(() => null);
    const parsed = aiFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const [targetMessage] = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.id, parsed.data.messageId), eq(aiMessages.ownerId, ownerId)))
      .limit(1);

    if (!targetMessage) {
      return fail('NOT_FOUND', 'AI message not found', 404);
    }

    const historyRows = await db
      .select({
        role: aiMessages.role,
        content: aiMessages.content,
        toolCallsJson: aiMessages.toolCallsJson,
      })
      .from(aiMessages)
      .where(
        and(
          eq(aiMessages.conversationId, targetMessage.conversationId),
          eq(aiMessages.ownerId, ownerId),
          lte(aiMessages.createdAt, targetMessage.createdAt),
        ),
      )
      .orderBy(asc(aiMessages.createdAt));

    const promptMessagesJson = historyRows.map((row) => ({
      role: row.role,
      content: row.content,
      ...(row.toolCallsJson ? { tool_calls: row.toolCallsJson } : {}),
    }));

    const correctedToolCallsJson =
      parsed.data.correctedToolCalls && parsed.data.correctedToolCalls.length > 0
        ? parsed.data.correctedToolCalls
        : null;

    const [inserted] = await db
      .insert(aiFeedback)
      .values({
        ownerId,
        messageId: targetMessage.id,
        promptMessagesJson,
        rawToolCallsJson: targetMessage.toolCallsJson ?? null,
        correctedToolCallsJson,
        rating: parsed.data.rating ?? null,
        notes: parsed.data.notes ?? null,
      })
      .returning();

    const response: AiFeedbackResultDto = {
      id: inserted.id,
      messageId: inserted.messageId,
      rating: (inserted.rating as AiFeedbackResultDto['rating']) ?? null,
      hasCorrection: Boolean(inserted.correctedToolCallsJson),
      createdAt: inserted.createdAt.toISOString(),
    };

    return created(response);
  } catch (error) {
    return authErrorResponse(error);
  }
}
