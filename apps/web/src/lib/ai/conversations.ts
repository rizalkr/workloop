import {
  aiConversationIdParamSchema,
  aiConversationListQuerySchema,
  type AiConversationMessageDto,
  type AiConversationSummaryDto,
  type AiDraftCardDto,
  type AiFeedbackRating,
} from '@workloop/shared';

const VALID_DRAFT_KINDS = new Set<AiDraftCardDto['kind']>([
  'task_brief',
  'revision_items',
  'review_message',
]);

export interface StoredConversationRow {
  id: string;
  title: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface StoredMessageSummaryRow {
  conversationId: string;
  role: string;
  content: string;
}

export interface StoredMessageDetailRow {
  id: string;
  role: string;
  content: string;
  draftCardJson: unknown;
  createdAt: Date | string;
}

export interface StoredFeedbackRow {
  messageId: string;
  rating: string | null;
  createdAt?: Date | string;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

export function parseConversationListQuery(searchParams: URLSearchParams) {
  const rawLimit = searchParams.get('limit');
  if (rawLimit === null || rawLimit.trim() === '') {
    return aiConversationListQuerySchema.safeParse({});
  }
  return aiConversationListQuerySchema.safeParse({ limit: rawLimit });
}

export function parseConversationId(id: string) {
  return aiConversationIdParamSchema.safeParse({ id });
}

export function normalizeStoredDraftCards(raw: unknown): AiDraftCardDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const normalized: AiDraftCardDto[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.kind === 'string' &&
      VALID_DRAFT_KINDS.has(candidate.kind as AiDraftCardDto['kind']) &&
      typeof candidate.toolName === 'string' &&
      candidate.rawToolCall !== null &&
      typeof candidate.rawToolCall === 'object' &&
      !Array.isArray(candidate.rawToolCall) &&
      candidate.proposal !== null &&
      typeof candidate.proposal === 'object' &&
      !Array.isArray(candidate.proposal)
    ) {
      normalized.push(item as AiDraftCardDto);
    }
  }
  return normalized;
}

export function buildMessagePreview(
  content: string | null | undefined,
  maxLen = 110,
): string | null {
  const normalized = (content ?? '').replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return null;
  }
  if (normalized.length <= maxLen) {
    return normalized;
  }
  return `${normalized.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export function formatConversationMessages(
  rows: StoredMessageDetailRow[],
  feedbackRows: StoredFeedbackRow[],
): AiConversationMessageDto[] {
  const ratingByMessage = new Map<string, AiFeedbackRating>();
  for (const fb of feedbackRows) {
    if (fb.rating === 'up' || fb.rating === 'down') {
      ratingByMessage.set(fb.messageId, fb.rating);
    }
  }

  const formatted: AiConversationMessageDto[] = [];
  for (const row of rows) {
    if (row.role !== 'user' && row.role !== 'assistant') {
      continue;
    }

    const draftCards =
      row.role === 'assistant' ? normalizeStoredDraftCards(row.draftCardJson) : [];
    if (row.content.trim().length === 0 && draftCards.length === 0) {
      continue;
    }

    formatted.push({
      id: row.id,
      role: row.role,
      content: row.content,
      draftCards,
      rating: row.role === 'assistant' ? (ratingByMessage.get(row.id) ?? null) : null,
      createdAt: toIsoString(row.createdAt),
    });
  }

  return formatted;
}

export function formatConversationSummaries(
  convRows: StoredConversationRow[],
  msgRows: StoredMessageSummaryRow[],
): AiConversationSummaryDto[] {
  const statsByConv = new Map<
    string,
    { messageCount: number; lastPreview: string | null }
  >();

  for (const msg of msgRows) {
    if (msg.role !== 'user' && msg.role !== 'assistant') {
      continue;
    }
    const current = statsByConv.get(msg.conversationId) ?? {
      messageCount: 0,
      lastPreview: null,
    };
    current.messageCount += 1;
    const preview = buildMessagePreview(msg.content);
    if (preview !== null) {
      current.lastPreview = preview;
    }
    statsByConv.set(msg.conversationId, current);
  }

  return convRows.map((conv) => {
    const stats = statsByConv.get(conv.id);
    return {
      id: conv.id,
      title: conv.title,
      messageCount: stats?.messageCount ?? 0,
      lastMessagePreview: stats?.lastPreview ?? null,
      createdAt: toIsoString(conv.createdAt),
      updatedAt: toIsoString(conv.updatedAt),
    };
  });
}
