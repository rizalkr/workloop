import { Redirect, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/context/auth-context';
import { TasksProvider } from '../src/context/tasks-context';
import { useThemeColors } from '../src/theme/colors';

function AuthGate() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const colors = useThemeColors();
  const onLoginScreen = segments[0] === 'login';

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
