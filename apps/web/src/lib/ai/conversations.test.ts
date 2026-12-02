import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMessagePreview,
  formatConversationMessages,
  formatConversationSummaries,
  normalizeStoredDraftCards,
  parseConversationId,
  parseConversationListQuery,
} from './conversations.ts';

test('parseConversationListQuery defaults to 25 and enforces 1..50 bounds', () => {
  const emptyResult = parseConversationListQuery(new URLSearchParams());
  assert.equal(emptyResult.success, true);
  if (emptyResult.success) {
    assert.equal(emptyResult.data.limit, 25);
  }

  const minResult = parseConversationListQuery(new URLSearchParams('limit=1'));
  assert.equal(minResult.success, true);
  if (minResult.success) {
    assert.equal(minResult.data.limit, 1);
  }

  const maxResult = parseConversationListQuery(new URLSearchParams('limit=50'));
  assert.equal(maxResult.success, true);
  if (maxResult.success) {
    assert.equal(maxResult.data.limit, 50);
  }

  for (const invalid of ['0', '-5', '51', 'abc']) {
    const res = parseConversationListQuery(new URLSearchParams(`limit=${invalid}`));
    assert.equal(res.success, false, `Expected limit=${invalid} to fail`);
  }
});

test('parseConversationId accepts valid UUIDs and rejects malformed strings', () => {
  const valid = parseConversationId('8c6821c6-c53d-4299-95da-818c78a41db3');
  assert.equal(valid.success, true);

  assert.equal(parseConversationId('not-a-uuid').success, false);
  assert.equal(parseConversationId('').success, false);
});

test('normalizeStoredDraftCards keeps valid cards and drops invalid entries', () => {
  assert.deepEqual(normalizeStoredDraftCards(null), []);
  assert.deepEqual(normalizeStoredDraftCards('invalid'), []);

  const cards = normalizeStoredDraftCards([
    {
      kind: 'task_brief',
      toolName: 'proposeTaskFromBrief',
      rawToolCall: { type: 'function', function: { name: 'proposeTaskFromBrief', arguments: {} } },
      proposal: { title: 'Prepare sprint deck' },
    },
    {
      kind: 'unknown_kind',
      toolName: 'foo',
      proposal: {},
    },
    {
      kind: 'review_message',
      toolName: 'draftReviewMessage',
      proposal: null,
    },
    {
      kind: 'task_brief',
      toolName: 'proposeTaskFromBrief',
      rawToolCall: null,
      proposal: { title: 'Missing rawToolCall' },
    },
    {
      kind: 'task_brief',
      toolName: 'proposeTaskFromBrief',
      rawToolCall: { id: 'tc-1' },
      proposal: ['not-an-object'],
    },
    null,
  ]);

  assert.equal(cards.length, 1);
  assert.equal(cards[0]?.kind, 'task_brief');
});

test('buildMessagePreview collapses whitespace and truncates cleanly', () => {
  assert.equal(buildMessagePreview('   \n  \t '), null);
  assert.equal(buildMessagePreview(null), null);
  assert.equal(buildMessagePreview('Hello\n\n  Workloop   AI'), 'Hello Workloop AI');

  const long = 'a'.repeat(120);
  const truncated = buildMessagePreview(long, 20);
  assert.equal(truncated?.length, 20);
  assert.equal(truncated?.endsWith('…'), true);
});

test('formatConversationMessages filters tool/system rows, keeps draft-card-only replies, and preserves ratings', () => {
  const formatted = formatConversationMessages(
    [
      {
        id: 'm1',
        role: 'user',
        content: 'Buat tugas baru',
        draftCardJson: null,
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
      },
      {
        id: 'm2',
        role: 'tool',
        content: '[proposeTaskFromBrief] {"ok":true}',
        draftCardJson: null,
        createdAt: new Date('2026-12-01T10:00:01.000Z'),
      },
      {
        id: 'm3',
        role: 'assistant',
        content: '',
        draftCardJson: [
          {
            kind: 'task_brief',
            toolName: 'proposeTaskFromBrief',
            rawToolCall: {
              type: 'function',
              function: { name: 'proposeTaskFromBrief', arguments: {} },
            },
            proposal: { title: 'Review Q4 metrics' },
          },
        ],
        createdAt: new Date('2026-12-01T10:00:02.000Z'),
      },
      {
        id: 'm4',
        role: 'assistant',
        content: '   ',
        draftCardJson: null,
        createdAt: new Date('2026-12-01T10:00:03.000Z'),
      },
    ],
    [
      { messageId: 'm3', rating: 'up' },
      { messageId: 'm3', rating: null },
    ],
  );

  assert.equal(formatted.length, 2);
  assert.equal(formatted[0]?.id, 'm1');
  assert.equal(formatted[0]?.rating, null);
  assert.equal(formatted[1]?.id, 'm3');
  assert.equal(formatted[1]?.draftCards.length, 1);
  assert.equal(formatted[1]?.rating, 'up');
});

test('formatConversationSummaries counts visible messages and picks last non-empty preview', () => {
  const summaries = formatConversationSummaries(
    [
      {
        id: 'c1',
        title: 'Workload summary',
        createdAt: new Date('2026-12-01T08:00:00.000Z'),
        updatedAt: new Date('2026-12-01T09:00:00.000Z'),
      },
      {
        id: 'c2',
        title: 'Empty chat',
        createdAt: new Date('2026-12-01T07:00:00.000Z'),
        updatedAt: new Date('2026-12-01T07:00:00.000Z'),
      },
    ],
    [
      { conversationId: 'c1', role: 'user', content: 'Ringkas tugas hari ini' },
      { conversationId: 'c1', role: 'tool', content: '[listTasks] []' },
      { conversationId: 'c1', role: 'assistant', content: 'Ada 2 tugas prioritas tinggi.' },
    ],
  );

  assert.equal(summaries.length, 2);
  assert.equal(summaries[0]?.messageCount, 2);
  assert.equal(summaries[0]?.lastMessagePreview, 'Ada 2 tugas prioritas tinggi.');
  assert.equal(summaries[1]?.messageCount, 0);
  assert.equal(summaries[1]?.lastMessagePreview, null);
});
