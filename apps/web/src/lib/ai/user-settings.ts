import 'server-only';

import {
  AI_BYOK_PRESETS,
  AI_BYOK_PRESET_META,
  AI_PROVIDER_SOURCES,
  type AiByokPreset,
  type AiProviderSource,
  type AiUserSettingsDto,
} from '@workloop/shared';
import { eq } from 'drizzle-orm';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { WorkloopDb } from '@/db';
import { userAiSettings } from '@/db/schema';
import { decryptSecret, isAiEncryptionConfigured } from './crypto';
import { getServerDefaultLlmConfig, type ResolvedLlmConfig } from './llm-client';

export type UserAiSettingsRow = typeof userAiSettings.$inferSelect;

const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal']);

function isPrivateIpv4Octets(a: number, b: number, c: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function expandIpv6Hextets(ip: string): number[] | null {
  let clean = ip.toLowerCase();
  const lastColon = clean.lastIndexOf(':');
  if (clean.includes('.')) {
    const v4Part = clean.slice(lastColon + 1);
    const octets = v4Part.split('.').map(Number);
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return null;
    }
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    clean = `${clean.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = clean.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if (halves.length === 1 ? missing !== 0 : missing < 0) return null;

  const groups = [...left, ...Array(Math.max(0, missing)).fill('0'), ...right];
  if (groups.length !== 8) return null;

  const hextets = groups.map((g) => Number.parseInt(g, 16));
  if (hextets.some((h) => Number.isNaN(h) || h < 0 || h > 0xffff)) return null;
  return hextets;
}

function isPrivateOrReservedIp(rawIp: string): boolean {
  const noZone = rawIp.split('%')[0]?.trim() ?? '';
  const family = isIP(noZone);
  if (family === 4) {
    const octets = noZone.split('.').map(Number);
    return isPrivateIpv4Octets(octets[0], octets[1], octets[2]);
  }
  if (family === 6) {
    const h = expandIpv6Hextets(noZone);
    if (!h) return true;
    const isAllZeroPrefix = h.slice(0, 7).every((x) => x === 0);
    if (isAllZeroPrefix && (h[7] === 0 || h[7] === 1)) return true; // :: and ::1
    if ((h[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((h[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((h[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    if (h[0] === 0x2001 && h[1] === 0x0db8) return true; // documentation
    // ::ffff:0:0/96 IPv4-mapped IPv6
    if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) {
      const a = (h[6] >> 8) & 0xff;
      const b = h[6] & 0xff;
      const c = (h[7] >> 8) & 0xff;
      return isPrivateIpv4Octets(a, b, c);
    }
    return false;
  }
  return true;
}

/**
 * Validates a custom OpenAI-compatible base URL against SSRF vectors (requires public HTTPS).
 */
export async function validateCustomBaseUrl(rawUrl: string): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Custom Base URL must be a valid HTTPS URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Custom Base URL must use https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Custom Base URL must not embed credentials.');
  }

  const bareHost = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !bareHost ||
    BLOCKED_HOSTNAMES.has(bareHost) ||
    bareHost.endsWith('.localhost') ||
    bareHost.endsWith('.local') ||
    bareHost.endsWith('.internal')
  ) {
    throw new Error('Custom Base URL host is not allowed.');
  }

  if (isIP(bareHost)) {
    if (isPrivateOrReservedIp(bareHost)) {
      throw new Error('Private or reserved IP addresses are not allowed for Custom Base URL.');
    }
  } else {
    let resolved: Array<{ address: string; family: number }>;
    try {
      resolved = await lookup(bareHost, { all: true });
    } catch {
      throw new Error('Custom Base URL host could not be resolved.');
    }
    if (resolved.length === 0 || resolved.some((entry) => isPrivateOrReservedIp(entry.address))) {
      throw new Error('Custom Base URL resolved to a private or disallowed network address.');
    }
  }

  return parsed.toString().replace(/\/+$/, '');
}

export function normalizePreset(raw?: string | null): AiByokPreset {
  if (raw && (AI_BYOK_PRESETS as readonly string[]).includes(raw)) {
    return raw as AiByokPreset;
  }
  return 'gemini';
}

export function normalizeSource(raw?: string | null): AiProviderSource {
  if (raw && (AI_PROVIDER_SOURCES as readonly string[]).includes(raw)) {
    return raw as AiProviderSource;
  }
  return 'server';
}

export async function resolvePresetOrCustomBaseUrl(
  preset: AiByokPreset,
  customBaseUrl?: string | null,
): Promise<string> {
  if (preset !== 'custom') {
    return AI_BYOK_PRESET_META[preset].baseUrl;
  }
  const trimmed = customBaseUrl?.trim() ?? '';
  if (!trimmed) {
    throw new Error('Base URL is required when using the Custom OpenAI-Compatible preset.');
  }
  return validateCustomBaseUrl(trimmed);
}

export async function getUserAiSettingsRow(
  db: WorkloopDb,
  ownerId: string,
): Promise<UserAiSettingsRow | null> {
  const [row] = await db
    .select()
    .from(userAiSettings)
    .where(eq(userAiSettings.ownerId, ownerId))
    .limit(1);
  return row ?? null;
}

export function toUserAiSettingsDto(row: UserAiSettingsRow | null): AiUserSettingsDto {
  const serverConfig = getServerDefaultLlmConfig();
  const preset = normalizePreset(row?.providerPreset);
  const activeSource =
    row?.activeSource === 'byok' && row.apiKeyEncrypted ? 'byok' : 'server';

  return {
    activeSource,
    providerPreset: preset,
    baseUrl: preset === 'custom' ? (row?.baseUrl ?? null) : null,
    modelName: row?.modelName ?? AI_BYOK_PRESET_META[preset].defaultModel,
    hasApiKey: Boolean(row?.apiKeyEncrypted),
    apiKeyHint: row?.apiKeyHint ?? null,
    serverDefaultConfigured: Boolean(serverConfig),
    serverDefaultModel: serverConfig?.modelName ?? null,
    encryptionConfigured: isAiEncryptionConfigured(),
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

export async function resolveUserLlmConfig(
  db: WorkloopDb,
  ownerId: string,
  requestedSource?: AiProviderSource,
): Promise<{
  config: ResolvedLlmConfig | null;
  row: UserAiSettingsRow | null;
  serverConfig: ResolvedLlmConfig | null;
  effectiveSource: AiProviderSource;
}> {
  const [row, serverConfig] = await Promise.all([
    getUserAiSettingsRow(db, ownerId),
    Promise.resolve(getServerDefaultLlmConfig()),
  ]);

  const effectiveSource: AiProviderSource =
    requestedSource ?? (row?.activeSource === 'byok' && row.apiKeyEncrypted ? 'byok' : 'server');

  if (effectiveSource === 'byok') {
    if (!row?.apiKeyEncrypted) {
      return { config: null, row, serverConfig, effectiveSource };
    }
    const preset = normalizePreset(row.providerPreset);
    const baseUrl = await resolvePresetOrCustomBaseUrl(preset, row.baseUrl);
    const apiKey = decryptSecret(row.apiKeyEncrypted);

    return {
      config: {
        source: 'byok',
        provider: 'openai-compatible',
        providerLabel: AI_BYOK_PRESET_META[preset].label,
        preset,
        baseUrl,
        apiKey,
        modelName: row.modelName,
        skipHealthProbe: true,
      },
      row,
      serverConfig,
      effectiveSource,
    };
  }

  return {
    config: serverConfig,
    row,
    serverConfig,
    effectiveSource,
  };
}
