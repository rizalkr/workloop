import { createBrowserClient } from '@supabase/ssr';
import { getSupabasePublicConfig } from './env';

export function isSupabaseClientConfigured(): boolean {
  return Boolean(getSupabasePublicConfig());
}

export function createBrowserSupabaseClient() {
  const config = getSupabasePublicConfig();

  if (!config) {
    throw new Error('Supabase browser credentials are not configured');
  }

  return createBrowserClient(config.url, config.key);
}
