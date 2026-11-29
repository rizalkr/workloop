import { createApiKeySchema } from '@workloop/shared';
import { desc, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { apiKeys } from '@/db/schema';
import { generatePersonalApiKey } from '@/lib/api-keys';
import { created, fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, requireInteractiveUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(request);
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const db = getDb();
    const rows = await db
      .select({
        id: apiKeys.id,
        name: apiKeys.name,
        keyPrefix: apiKeys.keyPrefix,
        scopes: apiKeys.scopes,
        lastUsedAt: apiKeys.lastUsedAt,
        expiresAt: apiKeys.expiresAt,
        revokedAt: apiKeys.revokedAt,
        createdAt: apiKeys.createdAt,
      })
      .from(apiKeys)
      .where(eq(apiKeys.ownerId, ownerId))
      .orderBy(desc(apiKeys.createdAt));

    return ok(
      rows.map((row) => ({
        ...row,
        lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
        expiresAt: row.expiresAt?.toISOString() ?? null,
        revokedAt: row.revokedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(request);
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const body = await request.json().catch(() => null);
    const parsed = createApiKeySchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const { plaintext, keyPrefix, keyHash } = generatePersonalApiKey();
    const expiresAt = parsed.data.expiresInDays
      ? new Date(Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000)
      : null;

    const db = getDb();
    const [inserted] = await db
      .insert(apiKeys)
      .values({
        ownerId,
        name: parsed.data.name,
        keyPrefix,
        keyHash,
        scopes: parsed.data.scopes,
        expiresAt,
      })
      .returning({
        id: apiKeys.id,
        name: apiKeys.name,
        keyPrefix: apiKeys.keyPrefix,
        scopes: apiKeys.scopes,
        lastUsedAt: apiKeys.lastUsedAt,
        expiresAt: apiKeys.expiresAt,
        revokedAt: apiKeys.revokedAt,
        createdAt: apiKeys.createdAt,
      });

    return created({
      apiKey: {
        ...inserted,
        lastUsedAt: inserted.lastUsedAt?.toISOString() ?? null,
        expiresAt: inserted.expiresAt?.toISOString() ?? null,
        revokedAt: inserted.revokedAt?.toISOString() ?? null,
        createdAt: inserted.createdAt.toISOString(),
      },
      // Shown once upon creation; never persisted or returned again.
      plaintextToken: plaintext,
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
