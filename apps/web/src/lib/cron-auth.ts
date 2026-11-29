import 'server-only';

import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { fail } from './api-response';

/**
 * Verifies internal pg_cron / pg_net webhook calls with constant-time comparison.
 * Returns null when authorized, or a NextResponse error otherwise.
 */
export function verifyCronRequest(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return fail('CRON_UNCONFIGURED', 'CRON_SECRET is not configured', 503);
  }

  const authHeader = request.headers.get('authorization');
  if (!authHeader?.toLowerCase().startsWith('bearer ')) {
    return fail('UNAUTHORIZED', 'Missing cron bearer token', 401);
  }

  const presented = authHeader.slice(7).trim();
  const a = createHash('sha256').update(presented).digest();
  const b = createHash('sha256').update(secret).digest();

  if (!timingSafeEqual(a, b)) {
    return fail('UNAUTHORIZED', 'Invalid cron secret', 401);
  }

  return null;
}
