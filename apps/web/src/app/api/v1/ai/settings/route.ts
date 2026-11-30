import { upsertAiSettingsSchema } from '@workloop/shared';
import { eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { userAiSettings } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { encryptSecret, isAiEncryptionConfigured, maskApiKey } from '@/lib/ai/crypto';
import {
  getUserAiSettingsRow,
  resolvePresetOrCustomBaseUrl,
  toUserAiSettingsDto,
} from '@/lib/ai/user-settings';
import { authErrorResponse, requireInteractiveUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const INTERACTIVE_ONLY_MSG =
  'Personal API keys cannot access AI provider settings; use an interactive session';

export async function GET(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(request, INTERACTIVE_ONLY_MSG);

    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const row = await getUserAiSettingsRow(getDb(), ownerId);
    return ok(toUserAiSettingsDto(row));
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(request, INTERACTIVE_ONLY_MSG);

    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const body = await request.json().catch(() => null);
    const parsed = upsertAiSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const existing = await getUserAiSettingsRow(db, ownerId);
    const rawApiKey = parsed.data.apiKey?.trim() ?? '';
    const hasNewKey = rawApiKey.length > 0;

    if (hasNewKey && !isAiEncryptionConfigured()) {
      return fail(
        'ENCRYPTION_UNCONFIGURED',
        'AI_SETTINGS_ENCRYPTION_KEY is not configured on the server.',
        503,
      );
    }

    if (parsed.data.activeSource === 'byok' && !hasNewKey && !existing?.apiKeyEncrypted) {
      return fail(
        'API_KEY_REQUIRED',
        'Provide an API key before activating a personal AI provider.',
        400,
      );
    }

    let resolvedCustomBaseUrl: string | null = null;
    if (parsed.data.providerPreset === 'custom') {
      try {
        resolvedCustomBaseUrl = await resolvePresetOrCustomBaseUrl('custom', parsed.data.baseUrl);
      } catch (err) {
        return fail(
          'INVALID_BASE_URL',
          err instanceof Error ? err.message : 'Invalid custom Base URL',
          400,
        );
      }
    }

    const encryptedKey = hasNewKey
      ? encryptSecret(rawApiKey)
      : (existing?.apiKeyEncrypted ?? null);
    const keyHint = hasNewKey ? maskApiKey(rawApiKey) : (existing?.apiKeyHint ?? null);
    const now = new Date();

    const [saved] = await db
      .insert(userAiSettings)
      .values({
        ownerId,
        activeSource: parsed.data.activeSource,
        providerPreset: parsed.data.providerPreset,
        baseUrl: resolvedCustomBaseUrl,
        modelName: parsed.data.modelName,
        apiKeyEncrypted: encryptedKey,
        apiKeyHint: keyHint,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: userAiSettings.ownerId,
        set: {
          activeSource: parsed.data.activeSource,
          providerPreset: parsed.data.providerPreset,
          baseUrl: resolvedCustomBaseUrl,
          modelName: parsed.data.modelName,
          apiKeyEncrypted: encryptedKey,
          apiKeyHint: keyHint,
          updatedAt: now,
        },
      })
      .returning();

    return ok(toUserAiSettingsDto(saved));
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(request, INTERACTIVE_ONLY_MSG);

    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    await getDb().delete(userAiSettings).where(eq(userAiSettings.ownerId, ownerId));
    return ok(toUserAiSettingsDto(null));
  } catch (error) {
    return authErrorResponse(error);
  }
}
