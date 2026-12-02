import type { DevicePlatform } from '@workloop/shared';

export const ANDROID_NOTIFICATION_CHANNEL_ID = 'workloop_default';
export const REGISTERED_FCM_TOKEN_STORAGE_KEY = 'workloop.android_fcm_token';

export interface DeviceTokensApi {
  register(input: {
    platform: DevicePlatform;
    token: string;
    deviceLabel?: string;
  }): Promise<{ id: string }>;
  revokeByToken(token: string): Promise<{ revokedId: string }>;
}

export interface PushTokenStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface NativePushProvider {
  isSupportedPlatform(): boolean;
  ensureAndroidChannel(channelId: string): Promise<void>;
  requestPermission(): Promise<boolean>;
  getNativeDeviceToken(): Promise<string | null>;
  getDeviceLabel(): string;
}

export type PushRegistrationResult =
  | { status: 'registered'; token: string }
  | { status: 'skipped'; reason: 'unsupported_platform' | 'no_token' }
  | { status: 'denied'; reason: 'permission_denied' }
  | { status: 'error'; reason: string };

export interface PushRevocationResult {
  revoked: boolean;
  reason?: 'no_stored_token' | 'api_error';
}

export function formatDeviceLabel(brand?: string | null, modelName?: string | null): string {
  const parts = [brand?.trim(), modelName?.trim()].filter(
    (part): part is string => Boolean(part && part.length > 0),
  );
  if (parts.length === 0) {
    return 'Android Device';
  }
  return `Android - ${parts.join(' ')}`.slice(0, 120);
}

async function upsertAndRotateStoredToken(params: {
  token: string;
  deviceLabel: string;
  api: DeviceTokensApi;
  storage: PushTokenStorage;
}): Promise<string> {
  const previousToken = (await params.storage.getItem(REGISTERED_FCM_TOKEN_STORAGE_KEY))?.trim() || null;

  await params.api.register({
    platform: 'android_fcm',
    token: params.token,
    deviceLabel: params.deviceLabel,
  });

  await params.storage.setItem(REGISTERED_FCM_TOKEN_STORAGE_KEY, params.token);

  if (previousToken && previousToken !== params.token) {
    await params.api.revokeByToken(previousToken).catch(() => {});
  }

  return params.token;
}

export async function registerAndroidPushToken(params: {
  api: DeviceTokensApi;
  storage: PushTokenStorage;
  provider: NativePushProvider;
}): Promise<PushRegistrationResult> {
  if (!params.provider.isSupportedPlatform()) {
    return { status: 'skipped', reason: 'unsupported_platform' };
  }

  try {
    // Create the Android 8+ notification channel before requesting runtime permission on Android 13+.
    await params.provider.ensureAndroidChannel(ANDROID_NOTIFICATION_CHANNEL_ID);

    const granted = await params.provider.requestPermission();
    if (!granted) {
      return { status: 'denied', reason: 'permission_denied' };
    }

    const token = (await params.provider.getNativeDeviceToken())?.trim() ?? '';
    if (!token) {
      return { status: 'skipped', reason: 'no_token' };
    }

    await upsertAndRotateStoredToken({
      token,
      deviceLabel: params.provider.getDeviceLabel(),
      api: params.api,
      storage: params.storage,
    });

    return { status: 'registered', token };
  } catch (error) {
    return {
      status: 'error',
      reason: error instanceof Error ? error.message : 'Failed to register push token',
    };
  }
}

export async function syncRefreshedPushToken(params: {
  token: string | null | undefined;
  deviceLabel: string;
  api: DeviceTokensApi;
  storage: PushTokenStorage;
}): Promise<PushRegistrationResult> {
  const normalized = params.token?.trim() ?? '';
  if (!normalized) {
    return { status: 'skipped', reason: 'no_token' };
  }

  try {
    await upsertAndRotateStoredToken({
      token: normalized,
      deviceLabel: params.deviceLabel,
      api: params.api,
      storage: params.storage,
    });
    return { status: 'registered', token: normalized };
  } catch (error) {
    return {
      status: 'error',
      reason: error instanceof Error ? error.message : 'Failed to refresh push token',
    };
  }
}

export async function revokeRegisteredPushToken(params: {
  api: DeviceTokensApi;
  storage: PushTokenStorage;
}): Promise<PushRevocationResult> {
  const token = (await params.storage.getItem(REGISTERED_FCM_TOKEN_STORAGE_KEY))?.trim() ?? '';
  if (!token) {
    return { revoked: false, reason: 'no_stored_token' };
  }

  try {
    await params.api.revokeByToken(token);
    return { revoked: true };
  } catch {
    return { revoked: false, reason: 'api_error' };
  } finally {
    await params.storage.removeItem(REGISTERED_FCM_TOKEN_STORAGE_KEY).catch(() => {});
  }
}
