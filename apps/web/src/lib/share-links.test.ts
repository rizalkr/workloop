import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import type { NextRequest } from 'next/server';
import type { WorkloopDb } from '@/db';
import { hashSecret } from './api-keys.ts';
import {
  PIN_MAX_ATTEMPTS,
  checkPinRateLimit,
  clearPinFailures,
  createPinCookieValue,
  extractClientIp,
  generateShareToken,
  getPinCookieName,
  hashPin,
  recordPinFailure,
  resolveShareLink,
  verifyPin,
  verifyPinCookieValue,
} from './share-links.ts';

const TEST_COOKIE_SECRET = 'test-share-cookie-secret-32-bytes!';
const trackedRateLimitKeys: Array<{ ip: string; tokenHash: string }> = [];

let originalCookieSecret: string | undefined;

function trackRateLimit(ip: string, tokenHash: string): void {
  trackedRateLimitKeys.push({ ip, tokenHash });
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
  originalCookieSecret = process.env.SHARE_COOKIE_SECRET;
  process.env.SHARE_COOKIE_SECRET = TEST_COOKIE_SECRET;
});

afterEach(() => {
  while (trackedRateLimitKeys.length > 0) {
    const entry = trackedRateLimitKeys.pop();
    if (entry) {
      clearPinFailures(entry.ip, entry.tokenHash);
    }
  }
  if (originalCookieSecret === undefined) {
    delete process.env.SHARE_COOKIE_SECRET;
  } else {
    process.env.SHARE_COOKIE_SECRET = originalCookieSecret;
  }
});

test('extractClientIp prefers first x-forwarded-for IP, falls back to x-real-ip, then unknown', () => {
  assert.equal(
    extractClientIp(makeRequest({ headers: { 'x-forwarded-for': ' 203.0.113.5 , 10.0.0.1' } })),
    '203.0.113.5',
  );
  assert.equal(
    extractClientIp(makeRequest({ headers: { 'x-real-ip': ' 198.51.100.7 ' } })),
    '198.51.100.7',
  );
  assert.equal(extractClientIp(makeRequest()), 'unknown');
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
