'use client';

function getFirebaseClientConfig() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim();
  const messagingSenderId = process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim();
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim();
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim();

  if (!apiKey || !projectId || !messagingSenderId || !appId || !vapidKey) {
    return null;
  }

  return {
    firebaseConfig: {
      apiKey,
      ...(authDomain ? { authDomain } : {}),
      projectId,
      ...(storageBucket ? { storageBucket } : {}),
      messagingSenderId,
      appId,
    },
    vapidKey,
  };
}

export function isFcmClientConfigured(): boolean {
  return Boolean(getFirebaseClientConfig());
}

export async function requestWebPushToken(): Promise<string> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    throw new Error('This browser does not support Web Push notifications');
  }

  const cfg = getFirebaseClientConfig();
  if (!cfg) {
    throw new Error('Firebase Web Push environment variables are not configured');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was not granted');
  }

  const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
  await registration.update().catch(() => {});
  const readyRegistration = await navigator.serviceWorker.ready;
  const { getApp, getApps, initializeApp } = await import('firebase/app');
  const { getMessaging, getToken, isSupported } = await import('firebase/messaging');

  const supported = await isSupported();
  if (!supported) {
    throw new Error('Firebase Messaging is not supported in this browser context');
  }

  const app = getApps().length > 0 ? getApp() : initializeApp(cfg.firebaseConfig);
  const messaging = getMessaging(app);
  const token = await getToken(messaging, {
    vapidKey: cfg.vapidKey,
    serviceWorkerRegistration: readyRegistration,
  });

  if (!token) {
    throw new Error('Could not obtain FCM registration token');
  }

  return token;
}
