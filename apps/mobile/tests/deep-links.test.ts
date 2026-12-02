import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildExpoRouterHref,
  parseDeepLinkUrl,
  resolveNotificationDeepLink,
} from '../src/lib/deep-links';

const TASK_UUID = '11111111-1111-4111-8111-111111111111';
const ROUND_UUID = '22222222-2222-4222-8222-222222222222';
const NOTIF_UUID = '33333333-3333-4333-8333-333333333333';

test('parseDeepLinkUrl resolves relative web routes, full URLs, and workloop:// scheme links', () => {
  assert.deepEqual(parseDeepLinkUrl(`/today?task=${TASK_UUID}`), {
    kind: 'task',
    taskId: TASK_UUID,
  });

  assert.deepEqual(parseDeepLinkUrl(`/board?task=${TASK_UUID}&tab=revisions`), {
    kind: 'task',
    taskId: TASK_UUID,
    section: 'revisions',
  });

  assert.deepEqual(
    parseDeepLinkUrl(`https://www.workloop.my.id/tasks/${TASK_UUID}?round=${ROUND_UUID}`),
    {
      kind: 'task',
      taskId: TASK_UUID,
      roundId: ROUND_UUID,
      section: 'revisions',
    },
  );

  assert.deepEqual(parseDeepLinkUrl(`workloop://task/${TASK_UUID}`), {
    kind: 'task',
    taskId: TASK_UUID,
  });

  assert.deepEqual(
    parseDeepLinkUrl(`workloop://task/${TASK_UUID}/revisions?roundId=${ROUND_UUID}`),
    {
      kind: 'task',
      taskId: TASK_UUID,
      roundId: ROUND_UUID,
      section: 'revisions',
    },
  );

  assert.deepEqual(parseDeepLinkUrl('/today'), { kind: 'today' });
  assert.deepEqual(parseDeepLinkUrl('workloop://today'), { kind: 'today' });
});

test('parseDeepLinkUrl rejects unsafe schemes and non-UUID task IDs', () => {
  assert.equal(parseDeepLinkUrl('javascript:alert(1)'), null);
  assert.equal(parseDeepLinkUrl('file:///etc/passwd'), null);
  assert.equal(parseDeepLinkUrl('//evil.example/today'), null);
  assert.equal(parseDeepLinkUrl('workloop://task/../login'), null);
  assert.equal(parseDeepLinkUrl('/tasks/not-a-uuid'), null);
  assert.equal(parseDeepLinkUrl('/unknown/path'), null);
});

test('resolveNotificationDeepLink auto-focuses revisions on stakeholder revision/approval alerts and preserves notificationId', () => {
  const revisionTap = resolveNotificationDeepLink({
    notificationId: NOTIF_UUID,
    taskId: TASK_UUID,
    type: 'stakeholder_revision',
    deepLink: `/today?task=${TASK_UUID}`,
  });

  assert.deepEqual(revisionTap, {
    kind: 'task',
    taskId: TASK_UUID,
    section: 'revisions',
    notificationId: NOTIF_UUID,
  });

  const directTaskDataFallback = resolveNotificationDeepLink({
    notificationId: NOTIF_UUID,
    taskId: TASK_UUID,
    revisionRoundId: ROUND_UUID,
    type: 'reminder',
    deepLink: '/today',
  });

  assert.deepEqual(directTaskDataFallback, {
    kind: 'task',
    taskId: TASK_UUID,
    roundId: ROUND_UUID,
    section: 'revisions',
    notificationId: NOTIF_UUID,
  });

  const digestTap = resolveNotificationDeepLink({
    notificationId: NOTIF_UUID,
    type: 'daily_digest',
    deepLink: '/today',
  });

  assert.deepEqual(digestTap, {
    kind: 'today',
    notificationId: NOTIF_UUID,
  });
});

test('buildExpoRouterHref builds clean Expo Router destinations', () => {
  assert.equal(buildExpoRouterHref({ kind: 'today' }), '/');
  assert.equal(
    buildExpoRouterHref({ kind: 'task', taskId: TASK_UUID }),
    `/task/${TASK_UUID}`,
  );
  assert.equal(
    buildExpoRouterHref({
      kind: 'task',
      taskId: TASK_UUID,
      section: 'revisions',
      roundId: ROUND_UUID,
    }),
    `/task/${TASK_UUID}?section=revisions&roundId=${ROUND_UUID}`,
  );
});
