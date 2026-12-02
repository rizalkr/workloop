import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SFT_V2_SYSTEM_PROMPT,
  buildSftV2Record,
  isTrainableFeedbackRow,
  normalizeSftToolCalls,
  serializeSftV2Jsonl,
  type AiFeedbackExportRow,
} from './sft-export.ts';

function makeRow(overrides: Partial<AiFeedbackExportRow> = {}): AiFeedbackExportRow {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    ownerId: '00000000-0000-4000-8000-000000000001',
    messageId: '22222222-2222-4222-8222-222222222222',
    promptMessagesJson: [
      { role: 'user', content: 'Cek task overdue dong' },
      { role: 'tool', content: '[listTasks] {"total":1,"results":[{"title":"Fix auth"}]}' },
      { role: 'assistant', content: 'Ada 1 task overdue.' },
    ],
    rawToolCallsJson: null,
    correctedToolCallsJson: null,
    rating: 'up',
    notes: null,
    exportedToSftAt: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    ...overrides,
  };
}

test('isTrainableFeedbackRow filters negative-only feedback without corrections', () => {
  assert.equal(isTrainableFeedbackRow({ rating: 'up', correctedToolCallsJson: null }), true);
  assert.equal(isTrainableFeedbackRow({ rating: 'down', correctedToolCallsJson: null }), false);
  assert.equal(isTrainableFeedbackRow({ rating: null, correctedToolCallsJson: [] }), false);
  assert.equal(
    isTrainableFeedbackRow({
      rating: 'down',
      correctedToolCallsJson: [
        { id: 'c1', type: 'function', function: { name: 'proposeTaskFromBrief', arguments: { title: 'Test' } } },
      ],
    }),
    true,
  );
  assert.equal(
    isTrainableFeedbackRow({
      rating: null,
      correctedToolCallsJson: [
        { type: 'function', function: { name: 'listTasks', arguments: { dueRange: 'overdue' } } },
      ],
    }),
    true,
  );
});

test('normalizeSftToolCalls stringifies arguments and fills missing ids', () => {
  const normalized = normalizeSftToolCalls([
    {
      type: 'function',
      function: {
        name: 'proposeTaskFromBrief',
        arguments: { title: 'Audit API', priority: 'high' },
      },
    },
  ]);

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].id, 'call_1');
  assert.equal(normalized[0].function.name, 'proposeTaskFromBrief');
  assert.deepEqual(JSON.parse(normalized[0].function.arguments), {
    title: 'Audit API',
    priority: 'high',
  });
});

test('buildSftV2Record prepends system prompt, parses tool messages, and prefers corrected tool calls', () => {
  const row = makeRow({
    rawToolCallsJson: [
      {
        id: 'call_raw',
        type: 'function',
        function: { name: 'proposeTaskFromBrief', arguments: { title: 'Draft', priority: 'low' } },
      },
    ],
    correctedToolCallsJson: [
      {
        id: 'call_fix',
        type: 'function',
        function: { name: 'proposeTaskFromBrief', arguments: { title: 'Final Title', priority: 'urgent' } },
      },
    ],
    rating: 'down',
    notes: 'Priority upgraded to urgent',
  });

  const record = buildSftV2Record(row);

  assert.equal(record.messages[0].role, 'system');
  assert.equal(record.messages[0].content, SFT_V2_SYSTEM_PROMPT);
  assert.equal(record.messages[1].role, 'user');
  assert.equal(record.messages[2].role, 'tool');
  assert.equal(record.messages[2].name, 'listTasks');
  assert.equal(record.messages[2].content, '{"total":1,"results":[{"title":"Fix auth"}]}');

  const last = record.messages[record.messages.length - 1];
  assert.equal(last.role, 'assistant');
  assert.equal(last.tool_calls?.[0]?.id, 'call_fix');
  assert.deepEqual(JSON.parse(last.tool_calls?.[0]?.function.arguments ?? '{}'), {
    title: 'Final Title',
    priority: 'urgent',
  });

  assert.equal(record.metadata.has_correction, true);
  assert.equal(record.metadata.trainable, true);
  assert.equal(record.metadata.notes, 'Priority upgraded to urgent');
  assert.ok(Array.isArray(record.tools) && record.tools.length === 6);
});

test('buildSftV2Record appends synthetic assistant turn when history ends with user message', () => {
  const row = makeRow({
    promptMessagesJson: [{ role: 'user', content: 'Buat task besok' }],
    rawToolCallsJson: [
      {
        type: 'function',
        function: { name: 'proposeTaskFromBrief', arguments: { title: 'Task Besok' } },
      },
    ],
  });

  const record = buildSftV2Record(row);
  assert.equal(record.messages.length, 3);
  assert.equal(record.messages[2].role, 'assistant');
  assert.equal(record.messages[2].tool_calls?.[0]?.function.name, 'proposeTaskFromBrief');

  const jsonl = serializeSftV2Jsonl([record]);
  const lines = jsonl.trim().split('\n');
  assert.equal(lines.length, 1);
  const parsed = JSON.parse(lines[0]) as { metadata: { feedback_id: string } };
  assert.equal(parsed.metadata.feedback_id, row.id);
  assert.equal(serializeSftV2Jsonl([]), '');
});
