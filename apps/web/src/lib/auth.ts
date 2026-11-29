import 'server-only';

import { createClient } from '@supabase/supabase-js';
import type { ApiKeyScope } from '@workloop/shared';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { apiKeys } from '@/db/schema';
import { hashSecret } from './api-keys';
import { fail } from './api-response';
import { createServerSupabaseClient, isSupabaseServerConfigured } from './supabase/server';

export interface AuthContext {
  ownerId: string;
  authType: 'session' | 'jwt' | 'api_key';
  scopes: ApiKeyScope[];
}

const DEFAULT_LOCAL_DEV_USER_ID = '00000000-0000-4000-8000-000000000001';
const DEFAULT_LOCAL_DEV_USER_EMAIL = 'dev@workloop.local';

export function isLocalDevAuthEnabled(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.LOCAL_DEV_AUTH?.trim() === 'true' &&
    !isSupabaseServerConfigured()
  );
}

export function getLocalDevUser(): { id: string; email: string } {
  return {
    id: process.env.LOCAL_DEV_USER_ID?.trim() || DEFAULT_LOCAL_DEV_USER_ID,
    email: process.env.LOCAL_DEV_USER_EMAIL?.trim() || DEFAULT_LOCAL_DEV_USER_EMAIL,
  };
}

export class AuthHttpError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export function authErrorResponse(error: unknown) {
  if (error instanceof AuthHttpError) {
    return fail(error.code, error.message, error.status);
  }
  return fail('UNAUTHORIZED', 'Authentication required', 401);
}

async function resolveBearerJwt(token: string): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new AuthHttpError('AUTH_UNCONFIGURED', 'Supabase auth is not configured', 503);
  }

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    throw new AuthHttpError('UNAUTHORIZED', 'Invalid or expired bearer token', 401);
  }

  return data.user.id;
}

async function resolvePersonalApiKey(
  rawKey: string,
  requiredScope?: ApiKeyScope,
): Promise<AuthContext> {
  if (!isDatabaseConfigured()) {
    throw new AuthHttpError('DB_UNCONFIGURED', 'Database is not configured', 503);
  }

  const db = getDb();
  const keyHash = hashSecret(rawKey);
  const now = new Date();

  const [record] = await db
    .select({
      id: apiKeys.id,
      ownerId: apiKeys.ownerId,
      scopes: apiKeys.scopes,
    })
    .from(apiKeys)
    .where(
      and(
        eq(apiKeys.keyHash, keyHash),
        isNull(apiKeys.revokedAt),
        or(isNull(apiKeys.expiresAt), gt(apiKeys.expiresAt, now)),
      ),
    )
    .limit(1);

  if (!record) {
    throw new AuthHttpError('UNAUTHORIZED', 'Invalid, expired, or revoked API key', 401);
  }

  const scopes = record.scopes as ApiKeyScope[];
  if (requiredScope && !scopes.includes('all') && !scopes.includes(requiredScope)) {
    throw new AuthHttpError(
      'FORBIDDEN_SCOPE',
      `API key lacks required scope: ${requiredScope}`,
      403,
    );
  }

  // Non-blocking audit update
  void db
    .update(apiKeys)
    .set({ lastUsedAt: now })
    .where(eq(apiKeys.id, record.id))
    .catch(() => {});

  return {
    ownerId: record.ownerId,
    authType: 'api_key',
    scopes,
  };
}

export async function resolveApiAuth(
  request: NextRequest,
  requiredScope?: ApiKeyScope,
): Promise<AuthContext> {
  const authHeader = request.headers.get('authorization');

  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.startsWith('wl_live_')) {
      return resolvePersonalApiKey(token, requiredScope);
    }

    const ownerId = await resolveBearerJwt(token);
    return { ownerId, authType: 'jwt', scopes: ['all'] };
  }

  if (!isSupabaseServerConfigured()) {
    if (isLocalDevAuthEnabled()) {
      return { ownerId: getLocalDevUser().id, authType: 'session', scopes: ['all'] };
    }
    throw new AuthHttpError('AUTH_UNCONFIGURED', 'Supabase auth is not configured', 503);
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new AuthHttpError('UNAUTHORIZED', 'Authentication required', 401);
  }

  return { ownerId: user.id, authType: 'session', scopes: ['all'] };
}

export async function requireInteractiveUser(
  request: NextRequest,
  forbiddenMessage = 'Personal API keys cannot manage other API keys; use an interactive session',
): Promise<AuthContext> {
  const ctx = await resolveApiAuth(request);
  if (ctx.authType === 'api_key') {
    throw new AuthHttpError('FORBIDDEN', forbiddenMessage, 403);
  }
  return ctx;
}
