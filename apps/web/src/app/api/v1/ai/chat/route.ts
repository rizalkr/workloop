import {
  aiChatRequestSchema,
  type AiChatDonePayload,
  type AiDraftCardDto,
  type AiReadCitationDto,
  type AiToolCall,
  type ProjectDto,
} from '@workloop/shared';
import { and, asc, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured, type WorkloopDb } from '@/db';
import { aiConversations, aiMessages, projects } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import {
  streamLLMChat,
  type LlmWireMessage,
  type ResolvedLlmConfig,
} from '@/lib/ai/llm-client';
import { resolveUserLlmConfig } from '@/lib/ai/user-settings';
import { buildWorkloopSystemPrompt, getJakartaNowContext } from '@/lib/ai/prompts';
import { formatSSE } from '@/lib/ai/stream-utils';
import { buildDraftCard, executeReadTool, isDraftTool, isReadTool } from '@/lib/ai/tools';
import { authErrorResponse, requireInteractiveUser } from '@/lib/auth';
import { ensureDefaultTags } from '@/lib/task-queries';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const MAX_TOOL_ROUNDS = 2;

function getToolStatusMessage(toolName: string): string {
  switch (toolName) {
    case 'listTasks':
      return 'Mencari daftar task yang relevan...';
    case 'getTaskRevisionHistory':
      return 'Mengambil riwayat revisi task...';
    case 'getWorkloadSummary':
      return 'Menghitung ringkasan workload...';
    case 'proposeTaskFromBrief':
      return 'Menyusun Draft Confirmation Card task...';
    case 'proposeRevisionItems':
      return 'Memecah poin feedback menjadi checklist revisi...';
    case 'draftReviewMessage':
      return 'Menyusun draft pesan review...';
    default:
      return `Menjalankan tool ${toolName}...`;
  }
}

function buildDraftReadySummary(cards: AiDraftCardDto[]): string {
  if (cards.length === 0) return '';
  if (cards.some((c) => c.kind === 'task_brief')) {
    return 'Draft task sudah disiapkan. Silakan periksa dan edit field pada Draft Confirmation Card di bawah sebelum menyimpan.';
  }
  if (cards.some((c) => c.kind === 'revision_items')) {
    return 'Checklist revisi sudah dipecah menjadi draft. Silakan tinjau atau edit item sebelum diterapkan ke task.';
  }
  return 'Draft pesan review sudah disiapkan. Anda dapat mengedit, menyisipkan share link, lalu menyalin pesan.';
}

async function runAgenticChat(params: {
  db: WorkloopDb;
  ownerId: string;
  conversationId: string;
  systemPrompt: string;
  userMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
  maxNewTokens: number;
  llmConfig: ResolvedLlmConfig;
  signal?: AbortSignal;
  onEvent?: (event: string, data: unknown) => void;
}): Promise<AiChatDonePayload> {
  const {
    db,
    ownerId,
    conversationId,
    systemPrompt,
    userMessages,
    maxNewTokens,
    llmConfig,
    signal,
    onEvent,
  } = params;

  const conversation: LlmWireMessage[] = [
    { role: 'system', content: systemPrompt },
    ...userMessages.map((m) => ({ role: m.role, content: m.content })),
  ];

  const allDraftCards: AiDraftCardDto[] = [];
  const allCitations: AiReadCitationDto[] = [];
  const allRawToolCalls: AiToolCall[] = [];
  const toolsUsed: string[] = [];
  const toolMessagesToPersist: Array<{ name: string; content: string }> = [];
  let finalText = '';

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    onEvent?.('status', {
      stage: round === 0 ? 'thinking' : 'generating',
      message:
        round === 0
          ? 'Memproses permintaan...'
          : 'Menyusun jawaban berdasarkan data Workloop...',
    });

    let roundText = '';
    let pendingToolCalls: AiToolCall[] = [];

    for await (const evt of streamLLMChat(conversation, {
      maxNewTokens,
      temperature: 0.0,
      signal,
      config: llmConfig,
    })) {
      if (evt.event === 'token') {
        roundText += evt.data.delta;
        onEvent?.('token', { delta: evt.data.delta });
      } else if (evt.event === 'tool_call') {
        pendingToolCalls = evt.data.tool_calls;
      } else if (evt.event === 'error') {
        throw new Error(evt.data.detail);
      } else if (evt.event === 'done' && evt.data.content && !roundText) {
        roundText = evt.data.content;
      }
    }

    if (pendingToolCalls.length === 0 || round === MAX_TOOL_ROUNDS) {
      finalText = roundText.trim();
      break;
    }

    const normalizedRoundToolCalls = pendingToolCalls.map((tc, idx) => ({
      ...tc,
      id: tc.id || `call_${round}_${idx + 1}`,
    }));

    conversation.push({
      role: 'assistant',
      content: '',
      tool_calls: normalizedRoundToolCalls,
    });
    allRawToolCalls.push(
      ...normalizedRoundToolCalls.map((tc) => ({
        id: tc.id,
        type: tc.type,
        function: tc.function,
      })),
    );

    let executedReadToolCount = 0;
    const roundDraftCards: AiDraftCardDto[] = [];

    for (const tc of normalizedRoundToolCalls) {
      const toolName = tc.function.name;
      toolsUsed.push(toolName);
      onEvent?.('status', {
        stage: 'tool',
        tool: toolName,
        message: getToolStatusMessage(toolName),
      });

      if (isReadTool(toolName)) {
        executedReadToolCount += 1;
        const result = await executeReadTool(db, ownerId, tc);
        allCitations.push(result.citation);
        onEvent?.('citation', result.citation);

        const serialized = JSON.stringify(result.llmPayload);
        conversation.push({
          role: 'tool',
          name: toolName,
          tool_call_id: tc.id,
          content: serialized,
        });
        toolMessagesToPersist.push({ name: toolName, content: serialized });
      } else if (isDraftTool(toolName)) {
        const draftResult = await buildDraftCard(db, ownerId, tc);
        allDraftCards.push(draftResult.card);
        roundDraftCards.push(draftResult.card);
        onEvent?.('draft_card', draftResult.card);

        const serialized = JSON.stringify(draftResult.llmPayload);
        conversation.push({
          role: 'tool',
          name: toolName,
          tool_call_id: tc.id,
          content: serialized,
        });
        toolMessagesToPersist.push({ name: toolName, content: serialized });
      } else {
        const serialized = JSON.stringify({ error: `Unsupported tool: ${toolName}` });
        conversation.push({
          role: 'tool',
          name: toolName,
          tool_call_id: tc.id,
          content: serialized,
        });
      }
    }

    // When a round produced only draft cards (no read tools), finish cleanly without an extra GPU round.
    if (executedReadToolCount === 0 && roundDraftCards.length > 0) {
      if (!roundText.trim()) {
        const summary = buildDraftReadySummary(roundDraftCards);
        finalText = summary;
        onEvent?.('token', { delta: summary });
      } else {
        finalText = roundText.trim();
      }
      break;
    }
  }

  if (toolMessagesToPersist.length > 0) {
    await db.insert(aiMessages).values(
      toolMessagesToPersist.map((tm) => ({
        ownerId,
        conversationId,
        role: 'tool' as const,
        content: `[${tm.name}] ${tm.content}`,
      })),
    );
  }

  const [savedAssistant] = await db
    .insert(aiMessages)
    .values({
      ownerId,
      conversationId,
      role: 'assistant',
      content: finalText || (allDraftCards.length > 0 ? buildDraftReadySummary(allDraftCards) : ''),
      toolCallsJson: allRawToolCalls.length > 0 ? allRawToolCalls : null,
      draftCardJson: allDraftCards.length > 0 ? allDraftCards : null,
    })
    .returning({ id: aiMessages.id });

  await db
    .update(aiConversations)
    .set({ updatedAt: new Date() })
    .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.ownerId, ownerId)));

  return {
    conversationId,
    messageId: savedAssistant.id,
    content: finalText,
    draftCards: allDraftCards,
    citations: allCitations,
    toolsUsed,
  };
}

export async function POST(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(
      request,
      'Personal API keys cannot access AI chat; use an interactive session',
    );

    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const body = await request.json().catch(() => null);
    const parsed = aiChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();

    let resolvedLlm: Awaited<ReturnType<typeof resolveUserLlmConfig>>;
    try {
      resolvedLlm = await resolveUserLlmConfig(db, ownerId, parsed.data.source);
    } catch (err) {
      return fail(
        'AI_BYOK_ERROR',
        err instanceof Error
          ? err.message
          : 'Failed to load personal AI provider configuration.',
        400,
      );
    }

    const llmConfig = resolvedLlm.config;
    if (!llmConfig) {
      if (parsed.data.source === 'byok') {
        return fail(
          'AI_BYOK_NOT_CONFIGURED',
          'Personal AI provider (BYOK) is not configured in Settings.',
          400,
        );
      }
      return fail(
        'AI_SERVICE_UNCONFIGURED',
        'No AI provider is configured. Configure BYOK in Settings or LLM_SERVICE_URL on the server.',
        503,
      );
    }

    const [ownerProjectRows, ownerTags] = await Promise.all([
      db
        .select({
          id: projects.id,
          name: projects.name,
          slug: projects.slug,
          category: projects.category,
          color: projects.color,
          isArchived: projects.isArchived,
        })
        .from(projects)
        .where(and(eq(projects.ownerId, ownerId), eq(projects.isArchived, false)))
        .orderBy(asc(projects.name)),
      ensureDefaultTags(db, ownerId),
    ]);

    const jakarta = getJakartaNowContext();
    const systemPrompt = buildWorkloopSystemPrompt({
      jakarta,
      projects: ownerProjectRows as ProjectDto[],
      tags: ownerTags,
    });

    let conversationId = parsed.data.conversationId ?? null;
    const latestMessage = parsed.data.messages[parsed.data.messages.length - 1];

    if (conversationId) {
      const [existingConv] = await db
        .select({ id: aiConversations.id })
        .from(aiConversations)
        .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.ownerId, ownerId)))
        .limit(1);
      if (!existingConv) {
        return fail('NOT_FOUND', 'Conversation not found', 404);
      }
    } else {
      const firstUserMsg =
        parsed.data.messages.find((m) => m.role === 'user')?.content ?? latestMessage.content;
      const title = firstUserMsg.slice(0, 80).trim() || 'Workloop AI Chat';
      const [createdConv] = await db
        .insert(aiConversations)
        .values({ ownerId, title })
        .returning({ id: aiConversations.id });
      conversationId = createdConv.id;
    }

    await db.insert(aiMessages).values({
      ownerId,
      conversationId,
      role: latestMessage.role,
      content: latestMessage.content,
    });

    if (!parsed.data.stream) {
      try {
        const result = await runAgenticChat({
          db,
          ownerId,
          conversationId,
          systemPrompt,
          userMessages: parsed.data.messages,
          maxNewTokens: parsed.data.maxNewTokens,
          llmConfig,
          signal: request.signal,
        });
        return ok(result);
      } catch (error) {
        return fail(
          'AI_SERVICE_UNAVAILABLE',
          error instanceof Error ? error.message : 'Failed to reach Workloop AI service',
          502,
        );
      }
    }

    const encoder = new TextEncoder();
    const activeConversationId = conversationId;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const push = (event: string, data: unknown) => {
          try {
            controller.enqueue(encoder.encode(formatSSE(event, data)));
          } catch {
            // Client disconnected
          }
        };

        try {
          const result = await runAgenticChat({
            db,
            ownerId,
            conversationId: activeConversationId,
            systemPrompt,
            userMessages: parsed.data.messages,
            maxNewTokens: parsed.data.maxNewTokens,
            llmConfig,
            signal: request.signal,
            onEvent: push,
          });
          push('done', result);
        } catch (error) {
          push('error', {
            detail:
              error instanceof Error
                ? error.message
                : 'Terjadi gangguan saat menghubungi layanan Workloop AI.',
          });
        } finally {
          try {
            controller.close();
          } catch {
            // Already closed
          }
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
