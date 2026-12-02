import { createWorkloopClient, type WorkloopClient } from '@workloop/shared/client';
import { mobileEnv } from './env';
import { getSupabaseClient } from './supabase';

export function createMobileApiClient(): WorkloopClient {
  return createWorkloopClient({
    baseUrl: mobileEnv.apiUrl,
    getAccessToken: async () => {
      const supabase = getSupabaseClient();
      if (!supabase) return null;
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    },
  });
}

export const mobileApi = createMobileApiClient();
