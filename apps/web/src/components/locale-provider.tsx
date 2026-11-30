'use client';

import { DEFAULT_LOCALE, type Locale } from '@workloop/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MESSAGES, type Messages } from '@/lib/i18n/messages';

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: Messages;
  dateLocale: string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);
const STORAGE_KEY = 'workloop-locale';
const COOKIE_NAME = 'workloop-locale';

function normalizeLocale(value: string | null | undefined): Locale {
  return value === 'en' || value === 'id' ? value : DEFAULT_LOCALE;
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    const stored = normalizeLocale(window.localStorage.getItem(STORAGE_KEY));
    setLocaleState(stored);
    document.documentElement.lang = stored;
  }, []);

  const setLocale = useCallback((next: Locale) => {
    const resolved = normalizeLocale(next);
    setLocaleState(resolved);
    window.localStorage.setItem(STORAGE_KEY, resolved);
    document.cookie = `${COOKIE_NAME}=${resolved}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = resolved;
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'id' ? 'en' : 'id');
  }, [locale, setLocale]);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      t: MESSAGES[locale],
      dateLocale: locale === 'id' ? 'id-ID' : 'en-GB',
    }),
    [locale, setLocale, toggleLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error('useLocale must be used inside LocaleProvider');
  }
  return ctx;
}
