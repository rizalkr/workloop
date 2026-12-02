import type { Session, User } from '@supabase/supabase-js';
import type { WorkloopClient } from '@workloop/shared/client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { mobileApi } from '../lib/api';
import { mobileEnv } from '../lib/env';
import {
  registerCurrentDevicePushToken,
  revokeCurrentDevicePushToken,
  subscribeToPushTokenRefresh,
} from '../lib/push-runtime';
import { getSupabaseClient } from '../lib/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isConfigured: boolean;
  missingKeys: string[];
  client: WorkloopClient;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !mobileEnv.isConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (!userId || !mobileEnv.isConfigured) {
      return;
    }

    void registerCurrentDevicePushToken(mobileApi);
    const unsubscribe = subscribeToPushTokenRefresh(mobileApi);
    return () => {
      unsubscribe();
    };
  }, [userId]);

  const signIn = useCallback(async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || !mobileEnv.isConfigured) {
      throw new Error(`Missing configuration: ${mobileEnv.missingKeys.join(', ')}`);
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(error.message);
    }
    setSession(data.session ?? null);
  }, []);

  const signOut = useCallback(async () => {
    // Revoke while Supabase JWT is still valid; never block sign-out if network/API fails.
    await revokeCurrentDevicePushToken(mobileApi).catch(() => {});

    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        isConfigured: mobileEnv.isConfigured,
        missingKeys: mobileEnv.missingKeys,
        client: mobileApi,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
