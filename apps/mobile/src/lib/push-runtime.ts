import type { WorkloopClient } from '@workloop/shared/client';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  ANDROID_NOTIFICATION_CHANNEL_ID,
  formatDeviceLabel,
  registerAndroidPushToken,
  revokeRegisteredPushToken,
  syncRefreshedPushToken,
  type NativePushProvider,
  type PushRegistrationResult,
  type PushRevocationResult,
} from './push-notifications';
import { createChunkedSecureStorage } from './secure-storage';

let foregroundConfigured = false;
const pushTokenStorage = createChunkedSecureStorage(SecureStore);

export function configureForegroundNotifications(): void {
  if (foregroundConfigured || Platform.OS === 'web') {
    return;
  }
  foregroundConfigured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function createNativePushProvider(): NativePushProvider {
  return {
    isSupportedPlatform: () => Platform.OS === 'android' && Device.isDevice,
    async ensureAndroidChannel(channelId: string): Promise<void> {
      if (Platform.OS !== 'android') return;
      await Notifications.setNotificationChannelAsync(channelId, {
        name: 'Workloop Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#4F46E5',
      });
    },
    async requestPermission(): Promise<boolean> {
      const existing = await Notifications.getPermissionsAsync();
      if (existing.status === 'granted') {
        return true;
      }
      const requested = await Notifications.requestPermissionsAsync();
      return requested.status === 'granted';
    },
    async getNativeDeviceToken(): Promise<string | null> {
      const result = await Notifications.getDevicePushTokenAsync();
      return typeof result.data === 'string' ? result.data : null;
    },
    getDeviceLabel: () => formatDeviceLabel(Device.brand, Device.modelName),
  };
}

export function registerCurrentDevicePushToken(
  client: WorkloopClient,
): Promise<PushRegistrationResult> {
  return registerAndroidPushToken({
    api: client.deviceTokens,
    storage: pushTokenStorage,
    provider: createNativePushProvider(),
  });
}

export function subscribeToPushTokenRefresh(client: WorkloopClient): () => void {
  if (Platform.OS !== 'android' || !Device.isDevice) {
    return () => {};
  }

  const subscription = Notifications.addPushTokenListener((deviceToken) => {
    const rawToken = typeof deviceToken.data === 'string' ? deviceToken.data : null;
    if (!rawToken) return;

    void syncRefreshedPushToken({
      token: rawToken,
      deviceLabel: formatDeviceLabel(Device.brand, Device.modelName),
      api: client.deviceTokens,
      storage: pushTokenStorage,
    });
  });

  return () => {
    subscription.remove();
  };
}

export function revokeCurrentDevicePushToken(
  client: WorkloopClient,
): Promise<PushRevocationResult> {
  return revokeRegisteredPushToken({
    api: client.deviceTokens,
    storage: pushTokenStorage,
  });
}

export { ANDROID_NOTIFICATION_CHANNEL_ID };
