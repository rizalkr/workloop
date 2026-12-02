import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import type { NextRequest } from 'next/server';
import type { WorkloopDb } from '@/db';
import { hashSecret } from './api-keys.ts';
import {
  MIN_SHARE_COOKIE_SECRET_LENGTH,
  PIN_MAX_ATTEMPTS,
  buildSharePath,
  checkPinRateLimit,
  checkPinRateLimitAsync,
  clearPinFailures,
  clearPinFailuresAsync,
  createPinCookieValue,
  decryptShareToken,
  encryptShareToken,
  extractClientIp,
  generateShareToken,
  getPinCookieName,
  hasExplicitShareCookieSecret,
  hashPin,
  isDistributedRateLimitConfigured,
  isShareCookieSecretConfigured,
  recordPinFailure,
  recordPinFailureAsync,
  resolveShareLink,
  resolveSharePathFromEncrypted,
  verifyPin,
  verifyPinCookieValue,
} from './share-links.ts';

const TEST_COOKIE_SECRET = 'test-share-cookie-secret-32-bytes!';
const trackedRateLimitKeys: Array<{ ip: string; tokenHash: string }> = [];
const env = process.env as Record<string, string | undefined>;

let originalNodeEnv: string | undefined;
let originalCookieSecret: string | undefined;
let originalCronSecret: string | undefined;
let originalDatabaseUrl: string | undefined;
let originalUpstashUrl: string | undefined;
let originalUpstashToken: string | undefined;
let originalAiEncryptionKey: string | undefined;
let originalShareTokenEncryptionKey: string | undefined;

function trackRateLimit(ip: string, tokenHash: string): void {
  trackedRateLimitKeys.push({ ip, tokenHash });
}

function restoreEnv(key: string, value: string | undefined): void {
  if (value === undefined) {
    delete env[key];
  } else {
    env[key] = value;
  }
}

function makeRequest(options?: { headers?: Record<string, string>; cookies?: Record<string, string> }): NextRequest {
  const cookieMap = new Map(Object.entries(options?.cookies ?? {}));
  return {
    headers: new Headers(options?.headers),
    cookies: {
      get(name: string) {
        const value = cookieMap.get(name);
        return value === undefined ? undefined : { name, value };
      },
    },
  } as unknown as NextRequest;
}

beforeEach(() => {
  originalNodeEnv = env.NODE_ENV;
  originalCookieSecret = env.SHARE_COOKIE_SECRET;
  originalCronSecret = env.CRON_SECRET;
  originalDatabaseUrl = env.DATABASE_URL;
  originalUpstashUrl = env.UPSTASH_REDIS_REST_URL;
  originalUpstashToken = env.UPSTASH_REDIS_REST_TOKEN;
  originalAiEncryptionKey = env.AI_SETTINGS_ENCRYPTION_KEY;
  originalShareTokenEncryptionKey = env.SHARE_TOKEN_ENCRYPTION_KEY;

  env.SHARE_COOKIE_SECRET = TEST_COOKIE_SECRET;
  delete env.UPSTASH_REDIS_REST_URL;
  delete env.UPSTASH_REDIS_REST_TOKEN;
  delete env.AI_SETTINGS_ENCRYPTION_KEY;
  delete env.SHARE_TOKEN_ENCRYPTION_KEY;
});

afterEach(() => {
  while (trackedRateLimitKeys.length > 0) {
    const entry = trackedRateLimitKeys.pop();
    if (entry) {
      clearPinFailures(entry.ip, entry.tokenHash);
    }
  }
  restoreEnv('NODE_ENV', originalNodeEnv);
  restoreEnv('SHARE_COOKIE_SECRET', originalCookieSecret);
  restoreEnv('CRON_SECRET', originalCronSecret);
  restoreEnv('DATABASE_URL', originalDatabaseUrl);
  restoreEnv('UPSTASH_REDIS_REST_URL', originalUpstashUrl);
  restoreEnv('UPSTASH_REDIS_REST_TOKEN', originalUpstashToken);
  restoreEnv('AI_SETTINGS_ENCRYPTION_KEY', originalAiEncryptionKey);
  restoreEnv('SHARE_TOKEN_ENCRYPTION_KEY', originalShareTokenEncryptionKey);
});

test('extractClientIp prefers first x-forwarded-for IP, falls back to x-real-ip, and truncates long values', () => {
  assert.equal(
    extractClientIp(makeRequest({ headers: { 'x-forwarded-for': ' 203.0.113.5 , 10.0.0.1' } })),
    '203.0.113.5',
  );
  assert.equal(
    extractClientIp(makeRequest({ headers: { 'x-real-ip': ' 198.51.100.7 ' } })),
    '198.51.100.7',
  );
  assert.equal(extractClientIp(makeRequest()), 'unknown');

  const overlong = 'a'.repeat(120);
  assert.equal(extractClientIp(makeRequest({ headers: { 'x-forwarded-for': overlong } })).length, 64);
});

test('generateShareToken returns unique base64url token and matching sha256 hash', () => {
  const first = generateShareToken();
  const second = generateShareToken();

  assert.match(first.plaintext, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(first.tokenHash, hashSecret(first.plaintext));
  assert.notEqual(first.plaintext, second.plaintext);
  assert.notEqual(first.tokenHash, second.tokenHash);
});

test('hashPin and verifyPin use salted scrypt hashes and reject wrong or malformed hashes', () => {
  const hashA = hashPin('123456');
  const hashB = hashPin('123456');

  assert.match(hashA, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.notEqual(hashA, hashB);
  assert.equal(verifyPin('123456', hashA), true);
  assert.equal(verifyPin('654321', hashA), false);

  assert.equal(verifyPin('123456', 'plain$salt$hash'), false);
  assert.equal(verifyPin('123456', 'scrypt$onlytwo'), false);
  assert.equal(verifyPin('123456', 'scrypt$$abcd'), false);
  assert.equal(verifyPin('123456', 'scrypt$001122$deadbeef'), false);
});

test('getPinCookieName scopes cookie name to token hash prefix', () => {
  const tokenHash = hashSecret('sample-share-token');
  assert.equal(getPinCookieName(tokenHash), `wl_share_pin_${tokenHash.slice(0, 16)}`);
});

test('createPinCookieValue and verifyPinCookieValue validate signature, token binding, secret, and TTL', (t) => {
  const tokenHash = hashSecret('share-token-1');
  const otherTokenHash = hashSecret('share-token-2');
  const startMs = 1_700_000_000_000;
  t.mock.timers.enable({ apis: ['Date'], now: startMs });

  try {
    const cookie = createPinCookieValue(tokenHash);
    assert.equal(cookie.maxAge, 12 * 60 * 60);
    assert.equal(verifyPinCookieValue(cookie.value, tokenHash), true);

    assert.equal(verifyPinCookieValue(undefined, tokenHash), false);
    assert.equal(verifyPinCookieValue('', tokenHash), false);
    assert.equal(verifyPinCookieValue('malformed.cookie', tokenHash), false);
    assert.equal(verifyPinCookieValue(cookie.value, otherTokenHash), false);

    const [prefix, expStr, sig] = cookie.value.split('.');
    assert.equal(verifyPinCookieValue(`${prefix}.${Number(expStr) + 1}.${sig}`, tokenHash), false);
    assert.equal(verifyPinCookieValue(`${prefix}.${expStr}.${sig.slice(0, -1)}X`, tokenHash), false);

    process.env.SHARE_COOKIE_SECRET = 'rotated-cookie-secret-value-here!';
    assert.equal(verifyPinCookieValue(cookie.value, tokenHash), false);
    process.env.SHARE_COOKIE_SECRET = TEST_COOKIE_SECRET;

    t.mock.timers.tick(12 * 60 * 60 * 1000 + 1000);
    assert.equal(verifyPinCookieValue(cookie.value, tokenHash), false);
  } finally {
    t.mock.timers.reset();
  }
});

test('PIN rate limiting blocks after max failures, isolates keys, clears, and resets after window', (t) => {
  const ip = '203.0.113.10';
  const otherIp = '203.0.113.11';
  const tokenHash = hashSecret('rate-limit-token');
  trackRateLimit(ip, tokenHash);
  trackRateLimit(otherIp, tokenHash);

  const startMs = 1_700_000_000_000;
  t.mock.timers.enable({ apis: ['Date'], now: startMs });

  try {
    assert.deepEqual(checkPinRateLimit(ip, tokenHash), {
      allowed: true,
      retryAfterSeconds: 0,
      remainingAttempts: PIN_MAX_ATTEMPTS,
    });

    for (let i = 1; i < PIN_MAX_ATTEMPTS; i++) {
      const remaining = recordPinFailure(ip, tokenHash);
      assert.equal(remaining, PIN_MAX_ATTEMPTS - i);
      const status = checkPinRateLimit(ip, tokenHash);
      assert.equal(status.allowed, true);
      assert.equal(status.remainingAttempts, PIN_MAX_ATTEMPTS - i);
    }

    assert.equal(recordPinFailure(ip, tokenHash), 0);
    const blocked = checkPinRateLimit(ip, tokenHash);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remainingAttempts, 0);
    assert.equal(blocked.retryAfterSeconds, 15 * 60);

    // Independent (ip, tokenHash) bucket stays unaffected.
    assert.equal(checkPinRateLimit(otherIp, tokenHash).allowed, true);

    // Clearing failures restores allowance immediately.
    clearPinFailures(ip, tokenHash);
    assert.equal(checkPinRateLimit(ip, tokenHash).allowed, true);

    // Window expiry automatically resets blocked entries.
    for (let i = 0; i < PIN_MAX_ATTEMPTS; i++) {
      recordPinFailure(ip, tokenHash);
    }
    assert.equal(checkPinRateLimit(ip, tokenHash).allowed, false);

    t.mock.timers.tick(15 * 60 * 1000 + 1);
    assert.deepEqual(checkPinRateLimit(ip, tokenHash), {
      allowed: true,
      retryAfterSeconds: 0,
      remainingAttempts: PIN_MAX_ATTEMPTS,
    });
  } finally {
    t.mock.timers.reset();
  }
});

test('resolveShareLink handles not_found, pin_required, and valid access', async () => {
  function makeMockDb(row: Record<string, unknown> | null) {
    let updateCalls = 0;
    const db = {
      select() {
        return {
          from() {
            return {
              where() {
                return {
                  async limit() {
                    return row ? [row] : [];
                  },
                };
              },
            };
          },
        };
      },
      update() {
        updateCalls += 1;
        return {
          set() {
            return {
              where() {
                return Promise.resolve();
              },
            };
          },
        };
      },
    } as unknown as WorkloopDb;

    return { db, getUpdateCalls: () => updateCalls };
  }

  const missing = makeMockDb(null);
  const notFoundRes = await resolveShareLink(missing.db, makeRequest(), 'raw-token', 'task');
  assert.deepEqual(notFoundRes, { status: 'not_found' });
  assert.equal(missing.getUpdateCalls(), 0);

  const tokenHash = hashSecret('raw-token');
  const pinProtectedRow = {
    id: 'link-1',
    tokenHash,
    scope: 'task',
    pinHash: hashPin('998877'),
  };

  const withoutCookie = makeMockDb(pinProtectedRow);
  const pinRequiredRes = await resolveShareLink(
    withoutCookie.db,
    makeRequest(),
    ' raw-token ',
    'task',
  );
  assert.equal(pinRequiredRes.status, 'pin_required');
  assert.equal(withoutCookie.getUpdateCalls(), 0);

  const validCookie = createPinCookieValue(tokenHash).value;
  const withCookie = makeMockDb(pinProtectedRow);
  const okWithPinRes = await resolveShareLink(
    withCookie.db,
    makeRequest({ cookies: { [getPinCookieName(tokenHash)]: validCookie } }),
    'raw-token',
    'task',
  );
  assert.equal(okWithPinRes.status, 'ok');
  assert.equal(withCookie.getUpdateCalls(), 1);

  const openRow = { id: 'link-2', tokenHash, scope: 'project', pinHash: null };
  const openDb = makeMockDb(openRow);
  const okOpenRes = await resolveShareLink(openDb.db, makeRequest(), 'raw-token', 'project');
  assert.equal(okOpenRes.status, 'ok');
  assert.equal(openDb.getUpdateCalls(), 1);
});

test('production cookie signing fails closed without SHARE_COOKIE_SECRET and ignores CRON_SECRET/DATABASE_URL', async () => {
  const { createHmac } = await import('node:crypto');
  const tokenHash = hashSecret('prod-share-token');

  env.NODE_ENV = 'production';
  delete env.SHARE_COOKIE_SECRET;
  env.CRON_SECRET = 'cron-secret-should-never-sign-share-cookies';
  env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';

  assert.equal(isShareCookieSecretConfigured(), false);
  assert.equal(hasExplicitShareCookieSecret(), false);
  assert.throws(
    () => createPinCookieValue(tokenHash),
    /SHARE_COOKIE_SECRET is missing or too short/,
  );

  const exp = Math.floor(Date.now() / 1000) + 3600;
  const payload = `${tokenHash.slice(0, 24)}.${exp}`;
  for (const leakedSecret of [
    env.CRON_SECRET,
    env.DATABASE_URL,
    'workloop-dev-share-secret',
  ]) {
    const forgedSig = createHmac('sha256', leakedSecret).update(payload).digest('base64url');
    assert.equal(verifyPinCookieValue(`${payload}.${forgedSig}`, tokenHash), false);
  }
});

test('SHARE_COOKIE_SECRET shorter than minimum length is rejected in dev and production', () => {
  const tokenHash = hashSecret('short-secret-token');
  const shortSecret = 'x'.repeat(MIN_SHARE_COOKIE_SECRET_LENGTH - 1);

  for (const mode of ['test', 'production']) {
    env.NODE_ENV = mode;
    env.SHARE_COOKIE_SECRET = shortSecret;
    assert.equal(isShareCookieSecretConfigured(), false);
    assert.equal(hasExplicitShareCookieSecret(), false);
    assert.throws(
      () => createPinCookieValue(tokenHash),
      /SHARE_COOKIE_SECRET is missing or too short/,
    );
    assert.equal(verifyPinCookieValue('prefix.9999999999.sig', tokenHash), false);
  }
});

test('non-production uses an ephemeral random secret instead of a static fallback when unset', async () => {
  const { createHmac } = await import('node:crypto');
  const tokenHash = hashSecret('dev-ephemeral-token');

  env.NODE_ENV = 'test';
  delete env.SHARE_COOKIE_SECRET;

  assert.equal(isShareCookieSecretConfigured(), true);
  assert.equal(hasExplicitShareCookieSecret(), false);

  const cookie = createPinCookieValue(tokenHash);
  assert.equal(verifyPinCookieValue(cookie.value, tokenHash), true);

  const exp = Math.floor(Date.now() / 1000) + 3600;
  const payload = `${tokenHash.slice(0, 24)}.${exp}`;
  const staticSig = createHmac('sha256', 'workloop-dev-share-secret')
    .update(payload)
    .digest('base64url');
  assert.equal(verifyPinCookieValue(`${payload}.${staticSig}`, tokenHash), false);
});

test('async PIN rate limiting uses Upstash Redis REST pipeline when configured and falls back on errors', async (t) => {
  const ip = '203.0.113.77';
  const tokenHash = hashSecret('distributed-rl-token');
  trackRateLimit(ip, tokenHash);

  assert.equal(isDistributedRateLimitConfigured(), false);

  env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com/';
  env.UPSTASH_REDIS_REST_TOKEN = 'upstash-test-token';
  assert.equal(isDistributedRateLimitConfigured(), true);

  const recordedBodies: Array<Array<Array<string | number>>> = [];
  let mockCounter = 0;
  let mockPttl = -1;
  let shouldFailFetch = false;

  const fetchMock = t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      if (shouldFailFetch) {
        throw new Error('Upstash unreachable');
      }
      assert.equal(String(input), 'https://redis.example.com/pipeline');
      const headers = new Headers(init?.headers);
      assert.equal(headers.get('authorization'), 'Bearer upstash-test-token');

      const rawBody = String(init?.body ?? '[]');
      assert.equal(rawBody.includes(ip), false);
      const commands = JSON.parse(rawBody) as Array<Array<string | number>>;
      recordedBodies.push(commands);

      const results = commands.map((cmd) => {
        const op = cmd[0];
        if (op === 'INCR') {
          mockCounter += 1;
          return { result: mockCounter };
        }
        if (op === 'GET') {
          return { result: mockCounter === 0 ? null : String(mockCounter) };
        }
        if (op === 'PTTL') {
          return { result: mockPttl };
        }
        if (op === 'PEXPIRE') {
          mockPttl = Number(cmd[2]);
          return { result: 1 };
        }
        if (op === 'DEL') {
          mockCounter = 0;
          mockPttl = -1;
          return { result: 1 };
        }
        return { result: null };
      });

      return new Response(JSON.stringify(results), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  );

  try {
    const initial = await checkPinRateLimitAsync(ip, tokenHash);
    assert.deepEqual(initial, {
      allowed: true,
      retryAfterSeconds: 0,
      remainingAttempts: PIN_MAX_ATTEMPTS,
    });

    const afterFirst = await recordPinFailureAsync(ip, tokenHash);
    assert.equal(afterFirst, PIN_MAX_ATTEMPTS - 1);
    assert.equal(
      recordedBodies.some((batch) => batch[0]?.[0] === 'PEXPIRE'),
      true,
    );

    for (let i = 1; i < PIN_MAX_ATTEMPTS; i++) {
      await recordPinFailureAsync(ip, tokenHash);
    }
    const blocked = await checkPinRateLimitAsync(ip, tokenHash);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remainingAttempts, 0);
    assert.equal(blocked.retryAfterSeconds, 15 * 60);

    await clearPinFailuresAsync(ip, tokenHash);
    const reset = await checkPinRateLimitAsync(ip, tokenHash);
    assert.equal(reset.allowed, true);
    assert.equal(reset.remainingAttempts, PIN_MAX_ATTEMPTS);

    // Graceful fallback to local in-memory limiter when Upstash fails
    shouldFailFetch = true;
    const localRemaining = await recordPinFailureAsync(ip, tokenHash);
    assert.equal(localRemaining, PIN_MAX_ATTEMPTS - 1);
    const localStatus = await checkPinRateLimitAsync(ip, tokenHash);
    assert.equal(localStatus.allowed, true);
    assert.equal(localStatus.remainingAttempts, PIN_MAX_ATTEMPTS - 1);
  } finally {
    fetchMock.mock.restore();
  }
});

test('encryptShareToken and decryptShareToken support key precedence, fail gracefully when unconfigured/tampered, and build reusable paths', () => {
  delete env.SHARE_TOKEN_ENCRYPTION_KEY;
  delete env.AI_SETTINGS_ENCRYPTION_KEY;
  delete env.SHARE_COOKIE_SECRET;
  assert.equal(encryptShareToken('tok_none'), null);
  assert.equal(decryptShareToken('v1:abc:def:ghi'), null);

  env.SHARE_COOKIE_SECRET = 'fallback-cookie-secret-16chars';
  const encryptedWithCookie = encryptShareToken('tok_cookie_123');
  assert.ok(encryptedWithCookie?.startsWith('v1:'));
  assert.equal(decryptShareToken(encryptedWithCookie), 'tok_cookie_123');

  // AI_SETTINGS_ENCRYPTION_KEY takes precedence over SHARE_COOKIE_SECRET
  env.AI_SETTINGS_ENCRYPTION_KEY = 'ai-encryption-key-32-chars-minimum!';
  assert.equal(decryptShareToken(encryptedWithCookie), null);
  const encryptedWithAi = encryptShareToken('tok_ai_456');
  assert.ok(encryptedWithAi?.startsWith('v1:'));
  assert.equal(decryptShareToken(encryptedWithAi), 'tok_ai_456');

  // SHARE_TOKEN_ENCRYPTION_KEY takes precedence over AI_SETTINGS_ENCRYPTION_KEY
  env.SHARE_TOKEN_ENCRYPTION_KEY = 'dedicated-share-token-key-16!';
  assert.equal(decryptShareToken(encryptedWithAi), null);
  const encryptedWithShare = encryptShareToken('tok_share_789');
  assert.ok(encryptedWithShare);
  assert.equal(decryptShareToken(encryptedWithShare), 'tok_share_789');

  // Malformed or tampered payloads fail closed (null)
  assert.equal(decryptShareToken(null), null);
  assert.equal(decryptShareToken('badformat'), null);
  const tamperedParts = encryptedWithShare!.split(':');
  tamperedParts[3] = 'AAAA';
  assert.equal(decryptShareToken(tamperedParts.join(':')), null);

  // Path builder & active/revoked resolver
  assert.equal(buildSharePath('task', 'abc'), '/r/abc');
  assert.equal(buildSharePath('project', 'xyz'), '/p/xyz');
  assert.equal(resolveSharePathFromEncrypted('task', encryptedWithShare, false), '/r/tok_share_789');
  assert.equal(
    resolveSharePathFromEncrypted('project', encryptedWithShare, false),
    '/p/tok_share_789',
  );
  assert.equal(resolveSharePathFromEncrypted('task', encryptedWithShare, true), null);
  assert.equal(resolveSharePathFromEncrypted('task', null, false), null);
});
