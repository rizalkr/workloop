import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorkloopClient, isWorkloopApiError, WorkloopApiError } from '../src/client';

interface RecordedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
}

function createMockFetch(
  handler: (call: RecordedCall) => Response | Promise<Response>,
): { fetch: typeof fetch; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headers: Record<string, string> = {};
    if (init?.headers) {
      const h = new Headers(init.headers);
      h.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });
    }
    const call: RecordedCall = {
      url,
      method: init?.method ?? 'GET',
      headers,
      body: typeof init?.body === 'string' ? init.body : undefined,
    };
    calls.push(call);
    return handler(call);
  };

  return { fetch: mockFetch, calls };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';
const UUID_3 = '33333333-3333-4333-8333-333333333333';
const NOW = '2026-12-02T08:00:00.000Z';

function makeTaskDto(overrides: Record<string, unknown> = {}) {
  return {
    id: UUID_1,
    projectId: UUID_2,
    projectName: 'Workloop',
    title: 'Sample task',
    description: null,
    status: 'backlog',
    priority: 'medium',
    position: 1000,
    dueAt: null,
    completedAt: null,
    archivedAt: null,
    source: 'manual',
    requesterName: null,
    currentRoundNumber: 0,
    createdAt: NOW,
    updatedAt: NOW,
    tags: [],
    openRevisionItemsCount: 0,
    ...overrides,
  };
}

function makeTaskDetailDto(overrides: Record<string, unknown> = {}) {
  return {
    ...makeTaskDto(),
    revisionRounds: [],
    attachments: [],
    reminders: [],
    ...overrides,
  };
}

test('attaches Bearer token from async getAccessToken, strips trailing slash, and encodes query params', async () => {
  const { fetch, calls } = createMockFetch(() =>
    jsonResponse({ ok: true, data: [makeTaskDto()] }),
  );

  const client = createWorkloopClient({
    baseUrl: 'https://www.workloop.my.id/',
    getAccessToken: async () => 'eyJ.jwt.token',
    fetch,
  });

  const tasks = await client.tasks.list({
    status: 'in_progress',
    projectId: UUID_2,
    archived: false,
    q: '',
  });

  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].id, UUID_1);
  assert.equal(calls.length, 1);
  assert.equal(
    calls[0].url,
    `https://www.workloop.my.id/api/v1/tasks?status=in_progress&projectId=${UUID_2}&archived=false`,
  );
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].headers.authorization, 'Bearer eyJ.jwt.token');
});

test('omits Authorization header when token is null and allows per-request header override', async () => {
  const { fetch, calls } = createMockFetch(() =>
    jsonResponse({ ok: true, data: [] }),
  );

  const client = createWorkloopClient({
    getAccessToken: () => null,
    fetch,
  });

  await client.projects.list();
  assert.equal(calls[0].headers.authorization, undefined);

  await client.request('GET', '/api/v1/projects', {
    headers: { Authorization: 'Bearer wl_live_override' },
  });
  assert.equal(calls[1].headers.authorization, 'Bearer wl_live_override');
});

test('validates request payloads via Zod before calling fetch and applies schema defaults', async () => {
  const { fetch, calls } = createMockFetch(() =>
    jsonResponse({ ok: true, data: makeTaskDetailDto() }, 201),
  );
  const client = createWorkloopClient({ accessToken: 'tok', fetch });

  await assert.rejects(
    () => client.tasks.create({ title: '   ' }),
    (err: unknown) => {
      assert.ok(isWorkloopApiError(err));
      assert.equal(err.status, 400);
      assert.equal(err.code, 'VALIDATION_ERROR');
      return true;
    },
  );
  assert.equal(calls.length, 0);

  await client.tasks.create({ title: 'New task' });
  assert.equal(calls.length, 1);
  const sent = JSON.parse(calls[0].body ?? '{}');
  assert.equal(sent.title, 'New task');
  assert.equal(sent.status, 'backlog');
  assert.equal(sent.priority, 'medium');
});

test('parses API error envelopes and handles non-JSON HTTP errors or malformed 200 responses', async () => {
  const envelopeMock = createMockFetch(() =>
    jsonResponse(
      { ok: false, error: { code: 'UNAUTHORIZED', message: 'Invalid token', details: { scope: 'tasks:read' } } },
      401,
    ),
  );
  const client1 = createWorkloopClient({ fetch: envelopeMock.fetch });
  await assert.rejects(
    () => client1.tasks.get(UUID_1),
    (err: unknown) =>
      err instanceof WorkloopApiError &&
      err.status === 401 &&
      err.code === 'UNAUTHORIZED' &&
      err.message === 'Invalid token' &&
      (err.details as { scope?: string })?.scope === 'tasks:read',
  );

  const htmlMock = createMockFetch(
    () => new Response('Bad Gateway', { status: 502, statusText: 'Bad Gateway' }),
  );
  const client2 = createWorkloopClient({ fetch: htmlMock.fetch });
  await assert.rejects(
    () => client2.projects.list(),
    (err: unknown) =>
      isWorkloopApiError(err) && err.status === 502 && err.code === 'HTTP_ERROR',
  );

  const badResponseMock = createMockFetch(() =>
    jsonResponse({ ok: true, data: [{ id: UUID_1, title: 123 }] }),
  );
  const strictClient = createWorkloopClient({ fetch: badResponseMock.fetch });
  await assert.rejects(
    () => strictClient.tasks.list(),
    (err: unknown) =>
      isWorkloopApiError(err) && err.code === 'INVALID_RESPONSE',
  );

  const lenientClient = createWorkloopClient({
    fetch: badResponseMock.fetch,
    validateResponses: false,
  });
  const unchecked = await lenientClient.tasks.list();
  assert.equal(unchecked.length, 1);
});

test('covers tasks, projects, revisions, attachments, notifications, and device-tokens endpoints', async () => {
  const { fetch, calls } = createMockFetch((call) => {
    if (call.method === 'PATCH' && call.url.endsWith(`/api/v1/tasks/${UUID_1}/status`)) {
      return jsonResponse({
        ok: true,
        data: {
          id: UUID_1,
          status: 'done',
          position: 500,
          completedAt: NOW,
          archivedAt: null,
          updatedAt: NOW,
        },
      });
    }
    if (call.method === 'POST' && call.url.endsWith('/api/v1/projects')) {
      return jsonResponse(
        {
          ok: true,
          data: {
            id: UUID_2,
            name: 'Mobile App',
            slug: 'mobile-app-ab12',
            category: 'General',
            color: '#4F46E5',
            isArchived: false,
          },
        },
        201,
      );
    }
    if (call.method === 'POST' && call.url.endsWith(`/api/v1/tasks/${UUID_1}/revisions`)) {
      return jsonResponse(
        {
          ok: true,
          data: {
            id: UUID_3,
            taskId: UUID_1,
            versionNumber: 1,
            previewUrl: 'https://staging.example.com',
            summaryChangelog: 'v1',
            decision: 'pending',
            decidedBy: null,
            decidedAt: null,
            createdAt: NOW,
            updatedAt: NOW,
            items: [],
            attachments: [],
            taskStatus: 'ready_for_review',
          },
        },
        201,
      );
    }
    if (call.method === 'PATCH' && call.url.endsWith(`/api/v1/revisions/${UUID_3}/decision`)) {
      return jsonResponse({
        ok: true,
        data: {
          round: {
            id: UUID_3,
            taskId: UUID_1,
            versionNumber: 1,
            previewUrl: null,
            summaryChangelog: null,
            decision: 'approved',
            decidedBy: 'owner',
            decidedAt: NOW,
            createdAt: NOW,
            updatedAt: NOW,
          },
          taskStatus: 'done',
          addedItems: [],
        },
      });
    }
    if (call.method === 'POST' && call.url.endsWith('/api/v1/attachments/presign-upload')) {
      return jsonResponse(
        {
          ok: true,
          data: {
            attachmentId: UUID_3,
            uploadUrl: 'https://r2.example.com/upload',
            expiresInSeconds: 300,
          },
        },
        201,
      );
    }
    if (call.method === 'GET' && call.url.includes('/api/v1/notifications')) {
      return jsonResponse({
        ok: true,
        data: {
          items: [
            {
              id: UUID_3,
              taskId: UUID_1,
              type: 'reminder',
              title: 'Due soon',
              body: 'Task due in 1 hour',
              deepLink: `/board?task=${UUID_1}`,
              isRead: false,
              readAt: null,
              createdAt: NOW,
            },
          ],
          unreadCount: 1,
        },
      });
    }
    if (call.method === 'POST' && call.url.endsWith('/api/v1/device-tokens')) {
      return jsonResponse(
        {
          ok: true,
          data: {
            id: UUID_3,
            platform: 'android_fcm',
            deviceLabel: 'Pixel 8',
            tokenPreview: 'fcm_tok...999',
            lastSeenAt: NOW,
            revokedAt: null,
            createdAt: NOW,
          },
        },
        201,
      );
    }
    if (call.method === 'DELETE' && call.url.endsWith(`/api/v1/device-tokens/${UUID_3}`)) {
      return jsonResponse({ ok: true, data: { revokedId: UUID_3 } });
    }
    return jsonResponse({ ok: false, error: { code: 'NOT_FOUND', message: 'Unhandled mock route' } }, 404);
  });

  const client = createWorkloopClient({
    baseUrl: 'https://www.workloop.my.id',
    accessToken: 'wl_live_test',
    fetch,
  });

  const statusRes = await client.tasks.updateStatus(UUID_1, { status: 'done', position: 500 });
  assert.equal(statusRes.status, 'done');

  const project = await client.projects.create({ name: 'Mobile App' });
  assert.equal(project.category, 'General');

  const round = await client.revisions.createRound(UUID_1, {
    previewUrl: 'https://staging.example.com',
    summaryChangelog: 'v1',
  });
  assert.equal(round.taskStatus, 'ready_for_review');

  const decision = await client.revisions.decide(UUID_3, { decision: 'approved', markDone: true });
  assert.equal(decision.taskStatus, 'done');

  const presign = await client.attachments.presignUpload({
    taskId: UUID_1,
    filename: 'shot.png',
    mimeType: 'image/png',
    sizeBytes: 2048,
  });
  assert.equal(presign.attachmentId, UUID_3);

  const notifs = await client.notifications.list({ unreadOnly: true, limit: 10 });
  assert.equal(notifs.unreadCount, 1);
  assert.ok(calls[5].url.endsWith('/api/v1/notifications?unreadOnly=true&limit=10'));

  const device = await client.deviceTokens.register({
    token: 'fcm_token_android_123456',
    platform: 'android_fcm',
    deviceLabel: 'Pixel 8',
  });
  assert.equal(device.platform, 'android_fcm');

  const revoked = await client.deviceTokens.revoke(UUID_3);
  assert.equal(revoked.revokedId, UUID_3);
});

test('streams SSE events across split chunks for ai.chatStream and throws WorkloopApiError on non-2xx', async () => {
  const encoder = new TextEncoder();
  const sseChunks = [
    'event: status\ndata: {"stage":"thinking","message":"Memproses"}\n',
    '\nevent: token\ndata: {"delta":"Halo "}\n\nevent: token\n',
    'data: {"delta":"Workloop"}\n\nevent: done\ndata: {"conversationId":"c1","messageId":"m1","content":"Halo Workloop","draftCards":[],"citations":[],"toolsUsed":[]}\n\n',
  ];

  const { fetch } = createMockFetch((call) => {
    const body = JSON.parse(call.body ?? '{}');
    assert.equal(body.stream, true);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of sseChunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    });
  });

  const client = createWorkloopClient({ accessToken: 'eyJ.jwt', fetch });
  const events = [];
  for await (const evt of client.ai.chatStream({
    messages: [{ role: 'user', content: 'Ringkas task hari ini' }],
  })) {
    events.push(evt);
  }

  assert.equal(events.length, 4);
  assert.equal(events[0].event, 'status');
  assert.equal(events[1].event, 'token');
  assert.deepEqual(events[2], { event: 'token', data: { delta: 'Workloop' } });
  assert.equal(events[3].event, 'done');

  const errorMock = createMockFetch(() =>
    jsonResponse({ ok: false, error: { code: 'FORBIDDEN', message: 'Interactive session required' } }, 403),
  );
  const errClient = createWorkloopClient({ fetch: errorMock.fetch });
  await assert.rejects(
    async () => {
      for await (const _evt of errClient.ai.chatStream({
        messages: [{ role: 'user', content: 'Hi' }],
      })) {
        // should fail before yielding
      }
    },
    (err: unknown) => isWorkloopApiError(err) && err.status === 403 && err.code === 'FORBIDDEN',
  );
});
