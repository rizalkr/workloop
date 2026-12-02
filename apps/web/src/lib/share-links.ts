import 'server-only';

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import type { ShareLinkScope } from '@workloop/shared';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import type { WorkloopDb } from '@/db';
import { shareLinks } from '@/db/schema';
import { hashSecret } from './api-keys';

export const PIN_MAX_ATTEMPTS = 5;
export const MIN_SHARE_COOKIE_SECRET_LENGTH = 16;
const PIN_WINDOW_MS = 15 * 60 * 1000;
const PIN_SESSION_TTL_SECONDS = 12 * 60 * 60;
const RATE_LIMIT_PRUNE_THRESHOLD = 500;
const MAX_RATE_LIMIT_ENTRIES = 5_000;
const MAX_CLIENT_IP_LENGTH = 64;
const UPSTASH_TIMEOUT_MS = 2_000;

export interface PinRateLimitStatus {
  allowed: boolean;
  retryAfterSeconds: number;
  remainingAttempts: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

// Per-isolate fallback limiter; UPSTASH_REDIS_REST_* enables shared serverless state.
const pinRateLimits = new Map<string, RateLimitEntry>();

let ephemeralDevSecret: string | null = null;
let warnedEphemeralSecret = false;

function pruneRateLimits(now: number) {
  if (pinRateLimits.size >= RATE_LIMIT_PRUNE_THRESHOLD) {
    for (const [key, entry] of pinRateLimits.entries()) {
      if (entry.resetAt <= now) {
        pinRateLimits.delete(key);
      }
    }
  }

  if (pinRateLimits.size >= MAX_RATE_LIMIT_ENTRIES) {
    for (const key of pinRateLimits.keys()) {
      pinRateLimits.delete(key);
      if (pinRateLimits.size < MAX_RATE_LIMIT_ENTRIES) {
        break;
      }
    }
  }
}

export function extractClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return (forwarded.split(',')[0]?.trim() || 'unknown').slice(0, MAX_CLIENT_IP_LENGTH);
  }
  return (request.headers.get('x-real-ip')?.trim() || 'unknown').slice(0, MAX_CLIENT_IP_LENGTH);
}

export function checkPinRateLimit(ip: string, tokenHash: string): PinRateLimitStatus {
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
  pruneRateLimits(now);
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

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

export function isDistributedRateLimitConfigured(): boolean {
  return getUpstashConfig() !== null;
}

function getDistributedRateLimitKey(ip: string, tokenHash: string): string {
  return `workloop:pin-rl:${hashSecret(`${ip}:${tokenHash}`).slice(0, 32)}`;
}

async function runUpstashPipeline(
  commands: Array<Array<string | number>>,
): Promise<Array<{ result?: unknown; error?: string }> | null> {
  const config = getUpstashConfig();
  if (!config) return null;

  try {
    const response = await fetch(`${config.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(UPSTASH_TIMEOUT_MS),
    });

    if (!response.ok) {
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`[workloop] Upstash pipeline failed with status ${response.status}`);
      }
      return null;
    }

    const payload = (await response.json()) as unknown;
    if (!Array.isArray(payload)) {
      if (process.env.NODE_ENV !== 'test') {
        console.warn('[workloop] Upstash pipeline returned unexpected payload');
      }
      return null;
    }

    const items = payload as Array<{ result?: unknown; error?: string }>;
    const errored = items.find((item) => Boolean(item?.error));
    if (errored) {
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`[workloop] Upstash pipeline command error: ${errored.error}`);
      }
      return null;
    }

    return items;
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn(
        `[workloop] Upstash pipeline error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    return null;
  }
}

export async function checkPinRateLimitAsync(
  ip: string,
  tokenHash: string,
): Promise<PinRateLimitStatus> {
  if (isDistributedRateLimitConfigured()) {
    const key = getDistributedRateLimitKey(ip, tokenHash);
    const results = await runUpstashPipeline([
      ['GET', key],
      ['PTTL', key],
    ]);

    if (results && results.length === 2) {
      const count = Number(results[0]?.result ?? 0);
      const pttlMs = Number(results[1]?.result ?? -1);

      if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(pttlMs) || pttlMs <= 0) {
        return { allowed: true, retryAfterSeconds: 0, remainingAttempts: PIN_MAX_ATTEMPTS };
      }

      if (count >= PIN_MAX_ATTEMPTS) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil(pttlMs / 1000)),
          remainingAttempts: 0,
        };
      }

      return {
        allowed: true,
        retryAfterSeconds: 0,
        remainingAttempts: Math.max(0, PIN_MAX_ATTEMPTS - count),
      };
    }
  }

  return checkPinRateLimit(ip, tokenHash);
}

export async function recordPinFailureAsync(ip: string, tokenHash: string): Promise<number> {
  if (isDistributedRateLimitConfigured()) {
    const key = getDistributedRateLimitKey(ip, tokenHash);
    const results = await runUpstashPipeline([
      ['INCR', key],
      ['PTTL', key],
    ]);

    if (results && results.length === 2) {
      const count = Number(results[0]?.result ?? 1);
      const pttlMs = Number(results[1]?.result ?? -1);

      if (Number.isFinite(count)) {
        if (count === 1 || !Number.isFinite(pttlMs) || pttlMs < 0) {
          await runUpstashPipeline([['PEXPIRE', key, PIN_WINDOW_MS]]);
        }
        return Math.max(0, PIN_MAX_ATTEMPTS - count);
      }
    }
  }

  return recordPinFailure(ip, tokenHash);
}

export async function clearPinFailuresAsync(ip: string, tokenHash: string): Promise<void> {
  if (isDistributedRateLimitConfigured()) {
    const key = getDistributedRateLimitKey(ip, tokenHash);
    await runUpstashPipeline([['DEL', key]]);
  }
  clearPinFailures(ip, tokenHash);
}

export function generateShareToken(): { plaintext: string; tokenHash: string } {
  const plaintext = randomBytes(24).toString('base64url');
  return {
    plaintext,
    tokenHash: hashSecret(plaintext),
  };
}

const TOKEN_CIPHER_PREFIX = 'v1';

function resolveShareTokenEncryptionKey(): Buffer | null {
  const candidates = [
    process.env.SHARE_TOKEN_ENCRYPTION_KEY?.trim(),
    process.env.AI_SETTINGS_ENCRYPTION_KEY?.trim(),
    process.env.SHARE_COOKIE_SECRET?.trim(),
  ];
  const raw = candidates.find((value) => Boolean(value && value.length >= 16));
  if (!raw) return null;
  return createHash('sha256')
    .update('workloop:share-token:v1:')
    .update(raw, 'utf8')
    .digest();
}

export function encryptShareToken(plaintext: string): string | null {
  const key = resolveShareTokenEncryptionKey();
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${TOKEN_CIPHER_PREFIX}:${iv.toString('base64')}:${authTag.toString('base64')}:${ciphertext.toString('base64')}`;
}

export function decryptShareToken(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const key = resolveShareTokenEncryptionKey();
  if (!key) return null;

  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== TOKEN_CIPHER_PREFIX) {
    return null;
  }

  try {
    const [, ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(tagB64, 'base64');
    const ciphertext = Buffer.from(dataB64, 'base64');
    if (iv.length !== 12 || authTag.length !== 16) {
      return null;
    }

    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function buildSharePath(scope: ShareLinkScope, plaintextToken: string): string {
  return scope === 'project' ? `/p/${plaintextToken}` : `/r/${plaintextToken}`;
}

export function resolveSharePathFromEncrypted(
  scope: ShareLinkScope,
  tokenEncrypted: string | null | undefined,
  isRevoked: boolean,
): string | null {
  if (isRevoked || !tokenEncrypted) return null;
  const plaintext = decryptShareToken(tokenEncrypted);
  if (!plaintext) return null;
  return buildSharePath(scope, plaintext);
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

function resolveCookieSecret(): string | null {
  const configured = process.env.SHARE_COOKIE_SECRET?.trim();
  if (configured) {
    return configured.length >= MIN_SHARE_COOKIE_SECRET_LENGTH ? configured : null;
  }

  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = randomBytes(32).toString('hex');
  }
  if (!warnedEphemeralSecret && process.env.NODE_ENV !== 'test') {
    warnedEphemeralSecret = true;
    console.warn(
      '[workloop] SHARE_COOKIE_SECRET is not set; using an ephemeral dev-only secret. Set SHARE_COOKIE_SECRET (>= 16 chars) in production.',
    );
  }
  return ephemeralDevSecret;
}

export function isShareCookieSecretConfigured(): boolean {
  return resolveCookieSecret() !== null;
}

export function hasExplicitShareCookieSecret(): boolean {
  return (process.env.SHARE_COOKIE_SECRET?.trim().length ?? 0) >= MIN_SHARE_COOKIE_SECRET_LENGTH;
}

export function getPinCookieName(tokenHash: string): string {
  return `wl_share_pin_${tokenHash.slice(0, 16)}`;
}

export function createPinCookieValue(tokenHash: string): { value: string; maxAge: number } {
  const secret = resolveCookieSecret();
  if (!secret) {
    throw new Error(
      `SHARE_COOKIE_SECRET is missing or too short (minimum ${MIN_SHARE_COOKIE_SECRET_LENGTH} characters required).`,
    );
  }
  const exp = Math.floor(Date.now() / 1000) + PIN_SESSION_TTL_SECONDS;
  const payload = `${tokenHash.slice(0, 24)}.${exp}`;
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return {
    value: `${payload}.${sig}`,
    maxAge: PIN_SESSION_TTL_SECONDS,
  };
}

export function verifyPinCookieValue(rawCookie: string | undefined, tokenHash: string): boolean {
  const secret = resolveCookieSecret();
  if (!secret || !rawCookie) return false;
  const parts = rawCookie.split('.');
  if (parts.length !== 3) return false;

  const [prefix, expStr, sig] = parts;
  if (prefix !== tokenHash.slice(0, 24)) return false;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;

  const payload = `${prefix}.${expStr}`;
  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');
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
