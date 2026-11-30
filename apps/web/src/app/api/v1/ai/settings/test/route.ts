import { AI_BYOK_PRESET_META, testAiSettingsSchema } from '@workloop/shared';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { decryptSecret } from '@/lib/ai/crypto';
import { testLlmConnection } from '@/lib/ai/llm-client';
import { getUserAiSettingsRow, resolvePresetOrCustomBaseUrl } from '@/lib/ai/user-settings';
import { authErrorResponse, requireInteractiveUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(
      request,
      'Personal API keys cannot test AI provider settings; use an interactive session',
    );

    const body = await request.json().catch(() => null);
    const parsed = testAiSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    let apiKey = parsed.data.apiKey?.trim() ?? '';
    if (!apiKey) {
      if (!isDatabaseConfigured()) {
        return fail('API_KEY_REQUIRED', 'Enter an API key to test this connection.', 400);
      }
      const existing = await getUserAiSettingsRow(getDb(), ownerId);
      if (!existing?.apiKeyEncrypted) {
        return fail(
          'API_KEY_REQUIRED',
          'Enter an API key or save one first before testing connection.',
          400,
        );
      }
      try {
        apiKey = decryptSecret(existing.apiKeyEncrypted);
      } catch {
        return fail(
          'ENCRYPTION_ERROR',
          'Stored API key could not be decrypted. Please re-enter your API key.',
          400,
        );
      }
    }

    let baseUrl: string;
    try {
      baseUrl = await resolvePresetOrCustomBaseUrl(
        parsed.data.providerPreset,
        parsed.data.baseUrl,
      );
    } catch (err) {
      return fail(
        'INVALID_BASE_URL',
        err instanceof Error ? err.message : 'Invalid Base URL',
        400,
      );
    }

    const result = await testLlmConnection({
      source: 'byok',
      provider: 'openai-compatible',
      providerLabel: AI_BYOK_PRESET_META[parsed.data.providerPreset].label,
      preset: parsed.data.providerPreset,
      baseUrl,
      apiKey,
      modelName: parsed.data.modelName,
      skipHealthProbe: false,
    });

    return ok(result);
  } catch (error) {
    return authErrorResponse(error);
  }
}
