import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSentryEnvelope,
  emitOpsAlert,
  parseOpsWebhookUrl,
  parseSentryDsn,
  reportError,
  resetAlertCooldownsForTest,
  sanitizeMetadata,
} from './observability.ts';

test('parseSentryDsn validates standard and path-prefixed DSNs', () => {
  const valid = parseSentryDsn('https://abc123@o456.ingest.sentry.io/7890');
  assert.deepEqual(valid, {
    dsn: 'https://abc123@o456.ingest.sentry.io/7890',
    publicKey: 'abc123',
    projectId: '7890',
    envelopeUrl: 'https://o456.ingest.sentry.io/api/7890/envelope/',
  });

  const prefixed = parseSentryDsn('https://key1@sentry.example.com/sub/42');
  assert.equal(prefixed?.envelopeUrl, 'https://sentry.example.com/sub/api/42/envelope/');

  assert.equal(parseSentryDsn(''), null);
  assert.equal(parseSentryDsn('not-a-url'), null);
  assert.equal(parseSentryDsn('https://o456.ingest.sentry.io/7890'), null);
  assert.equal(parseSentryDsn('ftp://abc@example.com/1'), null);
});

test('parseOpsWebhookUrl enforces https outside local development', () => {
  assert.equal(
    parseOpsWebhookUrl('https://hooks.slack.com/services/T000/B000/XXX'),
    'https://hooks.slack.com/services/T000/B000/XXX',
  );
  assert.equal(parseOpsWebhookUrl('http://evil.example.com/webhook'), null);
  assert.equal(parseOpsWebhookUrl('javascript:alert(1)'), null);
});

test('sanitizeMetadata redacts sensitive keys and truncates long strings', () => {
  const longText = 'x'.repeat(600);
  const sanitized = sanitizeMetadata({
    apiKey: 'wl_live_secret',
    authorizationHeader: 'Bearer abc',
    nested: {
      passwordHash: 'scrypt$123',
      taskTitle: longText,
    },
  });

  assert.equal(sanitized?.apiKey, '[REDACTED]');
  assert.equal(sanitized?.authorizationHeader, '[REDACTED]');
  const nested = sanitized?.nested as Record<string, unknown>;
  assert.equal(nested.passwordHash, '[REDACTED]');
  assert.equal(typeof nested.taskTitle, 'string');
  assert.equal((nested.taskTitle as string).length, 503);
});

test('emitOpsAlert delivers webhook payloads, enforces cooldowns, and skips recursive email alerts', async () => {
  resetAlertCooldownsForTest();

  const origWebhook = process.env.OPS_ALERT_WEBHOOK_URL;
  const origCooldown = process.env.OPS_ALERT_COOLDOWN_MS;
  const origAlertEmail = process.env.OPS_ALERT_EMAIL;
  const origResend = process.env.RESEND_API_KEY;
  const origFetch = globalThis.fetch;

  const calls: Array<{ url: string; body: string }> = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), body: String(init?.body ?? '') });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  process.env.OPS_ALERT_WEBHOOK_URL = 'https://alerts.example.com/hook';
  process.env.OPS_ALERT_COOLDOWN_MS = '60000';
  process.env.OPS_ALERT_EMAIL = 'ops@example.com';
  process.env.RESEND_API_KEY = 're_test_key';

  try {
    // Email channel must never call Resend recursively
    const emailChannelRes = await emitOpsAlert({
      channel: 'email',
      key: 'resend',
      severity: 'error',
      title: 'Email delivery failed',
      message: 'HTTP 429 rate limited',
      metadata: { apiKey: 'secret-value' },
    });
    assert.equal(emailChannelRes.throttled, false);
    assert.equal(emailChannelRes.webhookOk, true);
    assert.equal(emailChannelRes.emailOk, null);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://alerts.example.com/hook');
    assert.ok(calls[0].body.includes('[REDACTED]'));

    // Second identical alert within cooldown is throttled
    const secondRes = await emitOpsAlert({
      channel: 'email',
      key: 'resend',
      severity: 'error',
      title: 'Email delivery failed',
      message: 'HTTP 429 rate limited',
    });
    assert.equal(secondRes.throttled, true);
    assert.equal(calls.length, 1);
  } finally {
    globalThis.fetch = origFetch;
    if (origWebhook === undefined) delete process.env.OPS_ALERT_WEBHOOK_URL;
    else process.env.OPS_ALERT_WEBHOOK_URL = origWebhook;
    if (origCooldown === undefined) delete process.env.OPS_ALERT_COOLDOWN_MS;
    else process.env.OPS_ALERT_COOLDOWN_MS = origCooldown;
    if (origAlertEmail === undefined) delete process.env.OPS_ALERT_EMAIL;
    else process.env.OPS_ALERT_EMAIL = origAlertEmail;
    if (origResend === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = origResend;
    resetAlertCooldownsForTest();
  }
});

test('reportError posts a valid Sentry envelope when SENTRY_DSN is configured', async () => {
  const origDsn = process.env.SENTRY_DSN;
  const origFetch = globalThis.fetch;

  const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(input),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: String(init?.body ?? ''),
    });
    return new Response('', { status: 200 });
  }) as typeof fetch;

  process.env.SENTRY_DSN = 'https://pub123@o999.ingest.sentry.io/42';

  try {
    await reportError(new Error('Database timeout'), {
      source: 'cron.reminders',
      tags: { job: 'reminders' },
      metadata: { secretToken: 'hide-me', batchSize: 10 },
    });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://o999.ingest.sentry.io/api/42/envelope/');
    const lines = calls[0].body.split('\n');
    assert.equal(lines.length, 3);
    const event = JSON.parse(lines[2]) as {
      logger: string;
      extra: Record<string, unknown>;
      exception: { values: Array<{ value: string }> };
    };
    assert.equal(event.logger, 'cron.reminders');
    assert.equal(event.exception.values[0].value, 'Database timeout');
    assert.equal(event.extra.secretToken, '[REDACTED]');
    assert.equal(event.extra.batchSize, 10);

    const parsed = parseSentryDsn(process.env.SENTRY_DSN)!;
    const envelope = buildSentryEnvelope(parsed, {
      errorInfo: { name: 'Error', message: 'Check' },
      source: 'unit',
      level: 'warning',
    });
    assert.equal(envelope.split('\n').length, 3);
  } finally {
    globalThis.fetch = origFetch;
    if (origDsn === undefined) delete process.env.SENTRY_DSN;
    else process.env.SENTRY_DSN = origDsn;
  }
});
