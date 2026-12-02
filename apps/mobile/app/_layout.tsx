import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { Redirect, Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/context/auth-context';
import { TasksProvider } from '../src/context/tasks-context';
import {
  buildExpoRouterHref,
  parseDeepLinkUrl,
  resolveNotificationDeepLink,
  type MobileDeepLinkTarget,
} from '../src/lib/deep-links';
import type { RecoveredUpload } from '../src/lib/pending-upload';
import { checkAndQueuePendingPickerUpload } from '../src/lib/pending-upload-runtime';
import { configureForegroundNotifications } from '../src/lib/push-runtime';
import { useThemeColors } from '../src/theme/colors';

configureForegroundNotifications();

function AuthGate() {
  const { session, loading, client } = useAuth();
  const segments = useSegments();
  const colors = useThemeColors();
  const onLoginScreen = segments[0] === 'login';

  const [pendingTarget, setPendingTarget] = useState<MobileDeepLinkTarget | null>(null);
  const [pendingRecoveredUpload, setPendingRecoveredUpload] = useState<RecoveredUpload | null>(null);
  const handledResponseIdsRef = useRef<Set<string>>(new Set());
  const checkedPendingUploadRef = useRef(false);

  useEffect(() => {
    if (checkedPendingUploadRef.current) return;
    checkedPendingUploadRef.current = true;

    void checkAndQueuePendingPickerUpload()
      .then((recovered) => {
        if (recovered) {
          setPendingRecoveredUpload(recovered);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    function handleNotificationResponse(response: Notifications.NotificationResponse | null) {
      if (!response) return;
      const responseId = response.notification.request.identifier;
      if (handledResponseIdsRef.current.has(responseId)) {
        return;
      }
      handledResponseIdsRef.current.add(responseId);

      const data = response.notification.request.content.data as
        | Record<string, unknown>
        | undefined;
      const target = resolveNotificationDeepLink(data);
      if (target) {
        setPendingTarget(target);
      }
    }

    void Notifications.getLastNotificationResponseAsync()
      .then(handleNotificationResponse)
      .catch(() => {});

    const subscription = Notifications.addNotificationResponseReceivedListener(
      handleNotificationResponse,
    );

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    function handleIncomingUrl(url: string | null) {
      const target = parseDeepLinkUrl(url);
      if (target) {
        setPendingTarget(target);
      }
    }

    void Linking.getInitialURL()
      .then(handleIncomingUrl)
      .catch(() => {});

    const subscription = Linking.addEventListener('url', ({ url }) => {
      handleIncomingUrl(url);
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!pendingTarget || loading || !session || onLoginScreen) {
      return;
    }

    const target = pendingTarget;
    setPendingTarget(null);

    if (target.notificationId) {
      void client.notifications.markRead({ ids: [target.notificationId] }).catch(() => {});
    }

    if (target.kind === 'task') {
      router.push(buildExpoRouterHref(target) as never);
    } else {
      router.replace('/' as never);
    }
  }, [client, loading, onLoginScreen, pendingTarget, session]);

  useEffect(() => {
    if (!pendingRecoveredUpload || loading || !session || onLoginScreen) {
      return;
    }

    const recovered = pendingRecoveredUpload;
    setPendingRecoveredUpload(null);

    if (segments[0] !== 'task') {
      router.push(
        buildExpoRouterHref({
          kind: 'task',
          taskId: recovered.taskId,
          ...(recovered.revisionRoundId ? { roundId: recovered.revisionRoundId } : {}),
        }) as never,
      );
    }
  }, [loading, onLoginScreen, pendingRecoveredUpload, segments, session]);

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!session && !onLoginScreen) {
    return <Redirect href="/login" />;
  }

  if (session && onLoginScreen) {
    return <Redirect href="/" />;
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="task/[id]" options={{ title: 'Task Detail' }} />
      <Stack.Screen
        name="quick-add"
        options={{
          presentation: 'modal',
          title: 'Quick Add Task',
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const colors = useThemeColors();

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <TasksProvider>
          <StatusBar style={colors.isDark ? 'light' : 'dark'} />
          <AuthGate />
        </TasksProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
