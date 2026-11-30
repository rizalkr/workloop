import { AI_BYOK_PRESET_META, type AiHealthDto, type AiProviderSource } from '@workloop/shared';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { ok } from '@/lib/api-response';
import { checkLLMHealth, getServerDefaultLlmConfig } from '@/lib/ai/llm-client';
import {
  getUserAiSettingsRow,
  normalizePreset,
  resolveUserLlmConfig,
  type UserAiSettingsRow,
} from '@/lib/ai/user-settings';
import {
  authErrorResponse,
  isLocalDevAuthEnabled,
  requireInteractiveUser,
} from '@/lib/auth';
import { isSupabaseServerConfigured } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const sourceParam = request.nextUrl.searchParams.get('source');
    const requestedSource: AiProviderSource | undefined =
      sourceParam === 'byok' || sourceParam === 'server' ? sourceParam : undefined;
    const probe = request.nextUrl.searchParams.get('probe') === '1';

    let ownerId: string | null = null;
    let userRow: UserAiSettingsRow | null = null;

    if (isSupabaseServerConfigured() || isLocalDevAuthEnabled()) {
      const auth = await requireInteractiveUser(
        request,
        'Personal API keys cannot access AI health; use an interactive session',
      );
      ownerId = auth.ownerId;
      if (isDatabaseConfigured()) {
        userRow = await getUserAiSettingsRow(getDb(), ownerId);
      }
    }

    const serverConfig = getServerDefaultLlmConfig();
    const byokConfigured = Boolean(userRow?.apiKeyEncrypted);
    const byokPreset = byokConfigured && userRow ? normalizePreset(userRow.providerPreset) : null;
    const byokModel = byokConfigured && userRow ? userRow.modelName : null;
    const activeSource: AiProviderSource =
      byokConfigured && userRow?.activeSource === 'byok' ? 'byok' : 'server';
    const targetSource: AiProviderSource = requestedSource ?? activeSource;

    const meta: Partial<AiHealthDto> = {
      source: targetSource,
      activeSource,
      byokConfigured,
      byokPreset,
      byokModel,
      serverConfigured: Boolean(serverConfig),
      serverModel: serverConfig?.modelName ?? null,
    };

    if (targetSource === 'byok') {
      if (!byokConfigured || !userRow || !byokPreset) {
        return ok<AiHealthDto>({
          status: 'unconfigured',
          provider: 'openai-compatible',
          model: null,
          adapter: null,
          availableAdapters: [],
          device: null,
          dtype: null,
          latencyMs: null,
          ...meta,
        });
      }

      if (!probe || !ownerId || !isDatabaseConfigured()) {
        return ok<AiHealthDto>({
          status: 'online',
          provider: 'openai-compatible',
          model: userRow.modelName,
          adapter: AI_BYOK_PRESET_META[byokPreset].label,
          availableAdapters: [userRow.modelName],
          device: byokPreset,
          dtype: null,
          latencyMs: 0,
          ...meta,
        });
      }

      try {
        const resolved = await resolveUserLlmConfig(getDb(), ownerId, 'byok');
        const probed = await checkLLMHealth({
          config: resolved.config,
          forceProbe: true,
          meta,
        });
        return ok(probed);
      } catch {
        return ok<AiHealthDto>({
          status: 'offline',
          provider: 'openai-compatible',
          model: userRow.modelName,
          adapter: AI_BYOK_PRESET_META[byokPreset].label,
          availableAdapters: [],
          device: byokPreset,
          dtype: null,
          latencyMs: null,
          ...meta,
        });
      }
    }

    const serverHealth = await checkLLMHealth({
      config: serverConfig,
      forceProbe: probe,
      meta,
    });
    return ok(serverHealth);
  } catch (error) {
    return authErrorResponse(error);
  }
}
