import 'server-only';

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { ShareLinkScope } from '@workloop/shared';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import type { WorkloopDb } from '@/db';
import { shareLinks } from '@/db/schema';
import { hashSecret } from './api-keys';

export const PIN_MAX_ATTEMPTS = 5;
const PIN_WINDOW_MS = 15 * 60 * 1000;
const PIN_SESSION_TTL_SECONDS = 12 * 60 * 60;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const pinRateLimits = new Map<string, RateLimitEntry>();

function pruneRateLimits(now: number) {
  if (pinRateLimits.size < 500) return;
  for (const [key, entry] of pinRateLimits.entries()) {
    if (entry.resetAt <= now) {
      pinRateLimits.delete(key);
    }
  }
}

export function extractClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export function checkPinRateLimit(
  ip: string,
  tokenHash: string,
): { allowed: boolean; retryAfterSeconds: number; remainingAttempts: number } {
  const now = Date.now();
  pruneRateLimits(now);

  const key = `${ip}:${tokenHash}`;
  const entry = pinRateLimits.get(key);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSeconds: 0, remainingAttempts: PIN_MAX_ATTEMPTS };
  }

  if (entry.count >= PIN_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
      remainingAttempts: 0,
    };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remainingAttempts: PIN_MAX_ATTEMPTS - entry.count,
  };
}

export function recordPinFailure(ip: string, tokenHash: string): number {
  const now = Date.now();
  const key = `${ip}:${tokenHash}`;
  const existing = pinRateLimits.get(key);

  if (!existing || existing.resetAt <= now) {
    pinRateLimits.set(key, { count: 1, resetAt: now + PIN_WINDOW_MS });
    return PIN_MAX_ATTEMPTS - 1;
  }

  const nextCount = existing.count + 1;
  pinRateLimits.set(key, { count: nextCount, resetAt: existing.resetAt });
  return Math.max(0, PIN_MAX_ATTEMPTS - nextCount);
}

export function clearPinFailures(ip: string, tokenHash: string): void {
  pinRateLimits.delete(`${ip}:${tokenHash}`);
}

export function generateShareToken(): { plaintext: string; tokenHash: string } {
  const plaintext = randomBytes(24).toString('base64url');
  return {
    plaintext,
    tokenHash: hashSecret(plaintext),
  };
}

export function hashPin(pin: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(pin, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const actual = scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function getCookieSecret(): string {
  return (
    process.env.SHARE_COOKIE_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    'workloop-dev-share-secret'
  );
}

export function getPinCookieName(tokenHash: string): string {
  return `wl_share_pin_${tokenHash.slice(0, 16)}`;
}

export function createPinCookieValue(tokenHash: string): { value: string; maxAge: number } {
  const exp = Math.floor(Date.now() / 1000) + PIN_SESSION_TTL_SECONDS;
  const payload = `${tokenHash.slice(0, 24)}.${exp}`;
  const sig = createHmac('sha256', getCookieSecret()).update(payload).digest('base64url');
  return {
    value: `${payload}.${sig}`,
    maxAge: PIN_SESSION_TTL_SECONDS,
  };
}

export function verifyPinCookieValue(rawCookie: string | undefined, tokenHash: string): boolean {
  if (!rawCookie) return false;
  const parts = rawCookie.split('.');
  if (parts.length !== 3) return false;

  const [prefix, expStr, sig] = parts;
  if (prefix !== tokenHash.slice(0, 24)) return false;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;

  const payload = `${prefix}.${expStr}`;
  const expectedSig = createHmac('sha256', getCookieSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export type ResolvedShareLinkResult =
  | { status: 'not_found' }
  | { status: 'pin_required'; link: typeof shareLinks.$inferSelect }
  | { status: 'ok'; link: typeof shareLinks.$inferSelect };

export async function resolveShareLink(
  db: WorkloopDb,
  request: NextRequest,
  rawToken: string,
  expectedScope: ShareLinkScope,
): Promise<ResolvedShareLinkResult> {
  const tokenHash = hashSecret(rawToken.trim());
  const now = new Date();

  const [link] = await db
    .select()
    .from(shareLinks)
    .where(
      and(
        eq(shareLinks.tokenHash, tokenHash),
        eq(shareLinks.scope, expectedScope),
        isNull(shareLinks.revokedAt),
        or(isNull(shareLinks.expiresAt), gt(shareLinks.expiresAt, now)),
      ),
    )
    .limit(1);

  if (!link) {
    return { status: 'not_found' };
  }

  if (link.pinHash) {
    const cookieVal = request.cookies.get(getPinCookieName(link.tokenHash))?.value;
    if (!verifyPinCookieValue(cookieVal, link.tokenHash)) {
      return { status: 'pin_required', link };
    }
  }

  void db
    .update(shareLinks)
    .set({ lastAccessedAt: now })
    .where(eq(shareLinks.id, link.id))
    .catch(() => {});

  return { status: 'ok', link };
}
