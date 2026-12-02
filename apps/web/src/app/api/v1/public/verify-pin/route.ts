import { verifySharePinSchema } from '@workloop/shared';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { shareLinks } from '@/db/schema';
import { hashSecret } from '@/lib/api-keys';
import { fail, fromZodError } from '@/lib/api-response';
import {
  checkPinRateLimitAsync,
  clearPinFailuresAsync,
  createPinCookieValue,
  extractClientIp,
  getPinCookieName,
  isShareCookieSecretConfigured,
  recordPinFailureAsync,
  verifyPin,
} from '@/lib/share-links';

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }
  if (!isShareCookieSecretConfigured()) {
    return fail(
      'SHARE_SECRET_UNCONFIGURED',
      'SHARE_COOKIE_SECRET is not configured on the server',
      503,
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = verifySharePinSchema.safeParse(body);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const tokenHash = hashSecret(parsed.data.token.trim());
  const clientIp = extractClientIp(request);
  const limit = await checkPinRateLimitAsync(clientIp, tokenHash);

  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false as const,
        error: {
          code: 'RATE_LIMITED',
          message: `Too many failed PIN attempts. Try again in ${limit.retryAfterSeconds}s.`,
          details: { retryAfterSeconds: limit.retryAfterSeconds },
        },
      },
      {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSeconds) },
      },
    );
  }

  const db = getDb();
  const now = new Date();
  const [link] = await db
    .select({ id: shareLinks.id, pinHash: shareLinks.pinHash })
    .from(shareLinks)
    .where(
      and(
        eq(shareLinks.tokenHash, tokenHash),
        isNull(shareLinks.revokedAt),
        or(isNull(shareLinks.expiresAt), gt(shareLinks.expiresAt, now)),
      ),
    )
    .limit(1);

  if (!link) {
    const remaining = await recordPinFailureAsync(clientIp, tokenHash);
    return fail('INVALID_PIN', 'Invalid share link or PIN', 401, { remainingAttempts: remaining });
  }

  if (link.pinHash && !verifyPin(parsed.data.pin, link.pinHash)) {
    const remaining = await recordPinFailureAsync(clientIp, tokenHash);
    return fail('INVALID_PIN', 'Incorrect PIN code', 401, { remainingAttempts: remaining });
  }

  await clearPinFailuresAsync(clientIp, tokenHash);
  const cookie = createPinCookieValue(tokenHash);
  const response = NextResponse.json({ ok: true as const, data: { verified: true } });
  response.cookies.set(getPinCookieName(tokenHash), cookie.value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: cookie.maxAge,
  });
  return response;
}
