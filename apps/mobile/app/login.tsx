import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../src/context/auth-context';
import { MONO_FONT, useThemeColors } from '../src/theme/colors';

export default function LoginScreen() {
  const colors = useThemeColors();
  const { isConfigured, missingKeys, signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Email and password are required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await signIn(trimmedEmail, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.brandRow}>
              <View style={[styles.logoBox, { backgroundColor: colors.accent }]}>
                <Ionicons name="layers-outline" size={20} color="#FFFFFF" />
              </View>
              <View style={styles.brandText}>
                <Text style={[styles.appName, { color: colors.text }]}>Workloop</Text>
                <Text style={[styles.subtitle, { color: colors.muted }]}>
                  Android Companion
                </Text>
              </View>
            </View>

            {!isConfigured ? (
              <View
                style={[
                  styles.warningBox,
                  { backgroundColor: colors.warningSoft, borderColor: colors.warning },
                ]}
              >
                <Text style={[styles.warningTitle, { color: colors.warning }]}>
                  Environment configuration required
                </Text>
                <Text style={[styles.warningDesc, { color: colors.text }]}>
                  Set the following EXPO_PUBLIC variables in apps/mobile/.env before signing
                  in:
                </Text>
                {missingKeys.map((key) => (
                  <Text key={key} style={[styles.monoLine, { color: colors.muted }]}>
                    - {key}
                  </Text>
                ))}
              </View>
            ) : (
              <View style={styles.form}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Sign in to your workspace
                </Text>
                <Text style={[styles.sectionDesc, { color: colors.muted }]}>
                  Session Bearer JWT is encrypted in Android Keystore.
                </Text>

                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: colors.muted }]}>Email</Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder="you@example.com"
                    placeholderTextColor={colors.muted}
                    editable={!submitting}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.bg,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: colors.muted }]}>Password</Text>
                  <View
                    style={[
                      styles.passwordWrap,
                      { backgroundColor: colors.bg, borderColor: colors.border },
                    ]}
                  >
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="Enter your password"
                      placeholderTextColor={colors.muted}
                      editable={!submitting}
                      onSubmitEditing={() => void handleSignIn()}
                      style={[styles.passwordInput, { color: colors.text }]}
                    />
                    <Pressable
                      onPress={() => setShowPassword((prev) => !prev)}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                      style={styles.eyeButton}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={colors.muted}
                      />
                    </Pressable>
                  </View>
                </View>

                {error ? (
                  <View
                    style={[
                      styles.errorBox,
                      { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
                    ]}
                  >
                    <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
                  </View>
                ) : null}

                <Pressable
                  onPress={() => void handleSignIn()}
                  disabled={submitting}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.submitButton,
                    {
                      backgroundColor: colors.accent,
                      opacity: submitting ? 0.7 : pressed ? 0.88 : 1,
                    },
                  ]}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.submitText}>Sign In</Text>
                  )}
                </Pressable>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 20,
    gap: 20,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    gap: 2,
  },
  appName: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
  },
  warningBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    gap: 6,
  },
  warningTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  warningDesc: {
    fontSize: 12,
    lineHeight: 18,
  },
  monoLine: {
    fontFamily: MONO_FONT,
    fontSize: 12,
  },
  form: {
    gap: 14,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  sectionDesc: {
    fontSize: 12,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  eyeButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
  },
  submitButton: {
    minHeight: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
