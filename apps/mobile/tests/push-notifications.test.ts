import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANDROID_NOTIFICATION_CHANNEL_ID,
  REGISTERED_FCM_TOKEN_STORAGE_KEY,
  formatDeviceLabel,
  registerAndroidPushToken,
  revokeRegisteredPushToken,
  syncRefreshedPushToken,
  type DeviceTokensApi,
  type NativePushProvider,
  type PushTokenStorage,
} from '../src/lib/push-notifications';

function createMemoryStorage(initial: Record<string, string> = {}): PushTokenStorage & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    async getItem(key: string) {
      return data.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      data.set(key, value);
    },
    async removeItem(key: string) {
      data.delete(key);
    },
  };
}

test('formatDeviceLabel builds trimmed label with fallback', () => {
  assert.equal(formatDeviceLabel('Google', 'Pixel 8'), 'Android - Google Pixel 8');
  assert.equal(formatDeviceLabel(null, undefined), 'Android Device');
});

test('registerAndroidPushToken creates workloop_default channel, registers android_fcm token, and revokes rotated token', async () => {
  const storage = createMemoryStorage({
    [REGISTERED_FCM_TOKEN_STORAGE_KEY]: 'old-fcm-token',
  });
  const callOrder: string[] = [];
  const registered: Array<{ platform: string; token: string; deviceLabel?: string }> = [];
  const revoked: string[] = [];

  const api: DeviceTokensApi = {
    async register(input) {
      callOrder.push('register');
      registered.push(input);
      return { id: 'tok-1' };
    },
    async revokeByToken(token) {
      callOrder.push('revokeByToken');
      revoked.push(token);
      return { revokedId: 'old-id' };
    },
  };

  const provider: NativePushProvider = {
    isSupportedPlatform: () => true,
    async ensureAndroidChannel(channelId) {
      callOrder.push(`channel:${channelId}`);
    },
    async requestPermission() {
      callOrder.push('permission');
      return true;
    },
    async getNativeDeviceToken() {
      callOrder.push('getToken');
      return '  new-fcm-token  ';
    },
    getDeviceLabel: () => 'Android - Samsung SM-S921B',
  };

  const result = await registerAndroidPushToken({ api, storage, provider });

  assert.deepEqual(result, { status: 'registered', token: 'new-fcm-token' });
  assert.deepEqual(callOrder, [
    `channel:${ANDROID_NOTIFICATION_CHANNEL_ID}`,
    'permission',
    'getToken',
    'register',
    'revokeByToken',
  ]);
  assert.deepEqual(registered, [
    {
      platform: 'android_fcm',
      token: 'new-fcm-token',
      deviceLabel: 'Android - Samsung SM-S921B',
    },
  ]);
  assert.deepEqual(revoked, ['old-fcm-token']);
  assert.equal(storage.data.get(REGISTERED_FCM_TOKEN_STORAGE_KEY), 'new-fcm-token');
});

test('registerAndroidPushToken skips unsupported platforms and respects denied permission', async () => {
  const storage = createMemoryStorage();
  let apiCalled = false;
  const api: DeviceTokensApi = {
    async register() {
      apiCalled = true;
      return { id: '1' };
    },
    async revokeByToken() {
      apiCalled = true;
      return { revokedId: '1' };
    },
  };

  const unsupported = await registerAndroidPushToken({
    api,
    storage,
    provider: {
      isSupportedPlatform: () => false,
      ensureAndroidChannel: async () => {},
      requestPermission: async () => true,
      getNativeDeviceToken: async () => 'tok',
      getDeviceLabel: () => 'Simulator',
    },
  });
  assert.deepEqual(unsupported, { status: 'skipped', reason: 'unsupported_platform' });

  const denied = await registerAndroidPushToken({
    api,
    storage,
    provider: {
      isSupportedPlatform: () => true,
      ensureAndroidChannel: async () => {},
      requestPermission: async () => false,
      getNativeDeviceToken: async () => 'tok',
      getDeviceLabel: () => 'Android',
    },
  });
  assert.deepEqual(denied, { status: 'denied', reason: 'permission_denied' });
  assert.equal(apiCalled, false);
});

test('registerAndroidPushToken catches native or network errors gracefully', async () => {
  const storage = createMemoryStorage();
  const result = await registerAndroidPushToken({
    api: {
      async register() {
        throw new Error('Network unreachable');
      },
      async revokeByToken() {
        return { revokedId: '1' };
      },
    },
    storage,
    provider: {
      isSupportedPlatform: () => true,
      ensureAndroidChannel: async () => {},
      requestPermission: async () => true,
      getNativeDeviceToken: async () => 'fcm-123',
      getDeviceLabel: () => 'Android - Pixel',
    },
  });

  assert.deepEqual(result, { status: 'error', reason: 'Network unreachable' });
});

test('syncRefreshedPushToken updates token and revokes previous token', async () => {
  const storage = createMemoryStorage({
    [REGISTERED_FCM_TOKEN_STORAGE_KEY]: 'token-v1',
  });
  const events: string[] = [];

  const result = await syncRefreshedPushToken({
    token: 'token-v2',
    deviceLabel: 'Android - Pixel',
    api: {
      async register(input) {
        events.push(`register:${input.token}`);
        return { id: '2' };
      },
      async revokeByToken(token) {
        events.push(`revoke:${token}`);
        return { revokedId: '1' };
      },
    },
    storage,
  });

  assert.deepEqual(result, { status: 'registered', token: 'token-v2' });
  assert.deepEqual(events, ['register:token-v2', 'revoke:token-v1']);
  assert.equal(storage.data.get(REGISTERED_FCM_TOKEN_STORAGE_KEY), 'token-v2');
});

test('revokeRegisteredPushToken revokes server token and clears storage even on API error', async () => {
  const storage = createMemoryStorage({
    [REGISTERED_FCM_TOKEN_STORAGE_KEY]: 'stale-token',
  });
  const revoked: string[] = [];

  const okResult = await revokeRegisteredPushToken({
    api: {
      async register() {
        return { id: '1' };
      },
      async revokeByToken(token) {
        revoked.push(token);
        return { revokedId: 'id-1' };
      },
    },
    storage,
  });
  assert.deepEqual(okResult, { revoked: true });
  assert.deepEqual(revoked, ['stale-token']);
  assert.equal(storage.data.has(REGISTERED_FCM_TOKEN_STORAGE_KEY), false);

  const storageFail = createMemoryStorage({
    [REGISTERED_FCM_TOKEN_STORAGE_KEY]: 'already-gone-token',
  });
  const errResult = await revokeRegisteredPushToken({
    api: {
      async register() {
        return { id: '1' };
      },
      async revokeByToken() {
        throw new Error('404 Not Found');
      },
    },
    storage: storageFail,
  });
  assert.deepEqual(errResult, { revoked: false, reason: 'api_error' });
  assert.equal(storageFail.data.has(REGISTERED_FCM_TOKEN_STORAGE_KEY), false);
});
