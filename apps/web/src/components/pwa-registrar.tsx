'use client';

import { useEffect } from 'react';

/**
 * Registers the unified root-scope service worker (/firebase-messaging-sw.js)
 * so PWA installability, offline shell caching, and FCM Web Push share one registration.
 */
export function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' }).catch(() => {
      // Ignore registration failures in unsupported or private browsing contexts.
    });
  }, []);

  return null;
}
