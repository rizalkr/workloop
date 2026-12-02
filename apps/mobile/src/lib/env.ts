export interface MobileEnvConfig {
  apiUrl: string;
  supabaseUrl: string;
  supabaseKey: string;
  isConfigured: boolean;
  missingKeys: string[];
}

export interface MobileEnvSource {
  EXPO_PUBLIC_API_URL?: string;
  EXPO_PUBLIC_SUPABASE_URL?: string;
  EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
}

function normalizeHttpUrl(raw: string | undefined): string {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return trimmed.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function resolveMobileEnv(source: MobileEnvSource): MobileEnvConfig {
  const apiUrl = normalizeHttpUrl(source.EXPO_PUBLIC_API_URL);
  const supabaseUrl = normalizeHttpUrl(source.EXPO_PUBLIC_SUPABASE_URL);
  const supabaseKey =
    source.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    source.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    '';

  const missingKeys: string[] = [];
  if (!apiUrl) missingKeys.push('EXPO_PUBLIC_API_URL');
  if (!supabaseUrl) missingKeys.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!supabaseKey) missingKeys.push('EXPO_PUBLIC_SUPABASE_ANON_KEY');

  return {
    apiUrl,
    supabaseUrl,
    supabaseKey,
    isConfigured: missingKeys.length === 0,
    missingKeys,
  };
}

// Expo Metro statically inlines literal process.env.EXPO_PUBLIC_* reads.
export const mobileEnv = resolveMobileEnv({
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
});
