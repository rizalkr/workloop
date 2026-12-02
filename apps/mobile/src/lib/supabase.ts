import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, type AppStateStatus } from 'react-native';
import { mobileEnv } from './env';
import { createChunkedSecureStorage } from './secure-storage';

const secureStorage = createChunkedSecureStorage({
  getItemAsync: (key) => SecureStore.getItemAsync(key),
  setItemAsync: (key, value) => SecureStore.setItemAsync(key, value),
  deleteItemAsync: (key) => SecureStore.deleteItemAsync(key),
});

let cachedClient: SupabaseClient | null = null;
let appStateSubscribed = false;

export function getSupabaseClient(): SupabaseClient | null {
  if (!mobileEnv.supabaseUrl || !mobileEnv.supabaseKey) {
    return null;
  }

  if (!cachedClient) {
    cachedClient = createClient(mobileEnv.supabaseUrl, mobileEnv.supabaseKey, {
      auth: {
        storage: secureStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }

  if (!appStateSubscribed) {
    appStateSubscribed = true;
    AppState.addEventListener('change', (state: AppStateStatus) => {
      if (!cachedClient) return;
      if (state === 'active') {
        cachedClient.auth.startAutoRefresh();
      } else {
        cachedClient.auth.stopAutoRefresh();
      }
    });
  }

  return cachedClient;
}
