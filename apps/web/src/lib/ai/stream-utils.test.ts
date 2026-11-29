import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createToolCallSuppressionFilter,
  parseSSEFrames,
  parseToolCalls,
  stripToolCallBlocks,
} from './stream-utils.ts';

test('suppression filter hides <tool_call> at start across char-by-char chunks', () => {
  const filter = createToolCallSuppressionFilter();
  const input = '<tool_call>{"name":"listTasks","arguments":{"dueRange":"today"}}</tool_call>';
  let emitted = '';
  for (const ch of input) {
    emitted += filter.push(ch);
  }
  emitted += filter.flush();
  assert.equal(emitted, '');
  assert.equal(filter.isSuppressing(), true);
});

test('suppression filter hides leading whitespace followed by <tool_call>', () => {
  const filter = createToolCallSuppressionFilter();
  const chunks = ['\n  ', ' <to', 'ol_c', 'all>{"name":"getWorkloadSummary","arguments":{}}</tool_call>'];
  let emitted = '';
  for (const chunk of chunks) {
    emitted += filter.push(chunk);
  }
  emitted += filter.flush();
  assert.equal(emitted, '');
  assert.equal(filter.isSuppressing(), true);
});

test('suppression filter emits preamble text and suppresses mid-stream <tool_call>', () => {
  const filter = createToolCallSuppressionFilter();
  const chunks = ['Sebentar ya, ', 'saya cek <to', 'ol_call>{"name":"listTasks","arguments":{}}</tool_call>'];
  let emitted = '';
  for (const chunk of chunks) {
    emitted += filter.push(chunk);
  }
  emitted += filter.flush();
  assert.equal(emitted, 'Sebentar ya, saya cek ');
  assert.equal(filter.isSuppressing(), true);
});

test('suppression filter preserves normal text containing < and trailing < at EOF', () => {
  const filter = createToolCallSuppressionFilter();
  const chunks = ['Target latency ', '< 500ms, nilai a <', ' b, dan x <'];
  let emitted = '';
  for (const chunk of chunks) {
    emitted += filter.push(chunk);
  }
  emitted += filter.flush();
  assert.equal(emitted, 'Target latency < 500ms, nilai a < b, dan x <');
  assert.equal(filter.isSuppressing(), false);
});

test('parseToolCalls handles object and double-encoded string arguments', () => {
  const raw = [
    '<tool_call>{"name":"listTasks","arguments":{"dueRange":"overdue"}}</tool_call>',
    '<tool_call>{"name":"proposeTaskFromBrief","arguments":"{\\"title\\":\\"Fix ETL\\",\\"priority\\":\\"high\\"}"}</tool_call>',
    '<tool_call>{invalid json}</tool_call>',
  ].join('\n');

  const calls = parseToolCalls(raw);
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.function.name, 'listTasks');
  assert.deepEqual(calls[0]?.function.arguments, { dueRange: 'overdue' });
  assert.equal(calls[1]?.function.name, 'proposeTaskFromBrief');
  assert.deepEqual(calls[1]?.function.arguments, { title: 'Fix ETL', priority: 'high' });
});

test('stripToolCallBlocks removes all XML tool blocks cleanly', () => {
  const raw = 'Halo\n<tool_call>{"name":"listTasks","arguments":{}}</tool_call>\nSelesai';
  assert.equal(stripToolCallBlocks(raw), 'Halo\n\nSelesai');
});

test('parseSSEFrames handles CRLF, comments, multi-line data, and partial trailing frame', () => {
  const raw =
    ': keep-alive\r\n\r\n' +
    'event: token\r\ndata: {"delta":"Halo"}\r\n\r\n' +
    'event: done\r\ndata: {"ok":\r\ndata: true}\r\n\r\n' +
    'event: token\r\ndata: {"delta":"par';

  const parsed = parseSSEFrames(raw);
  assert.equal(parsed.events.length, 2);
  assert.deepEqual(parsed.events[0], { event: 'token', data: '{"delta":"Halo"}' });
  assert.deepEqual(parsed.events[1], { event: 'done', data: '{"ok":\ntrue}' });
  assert.equal(parsed.remaining, 'event: token\ndata: {"delta":"par');
});
