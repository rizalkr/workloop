'use client';

import { ArrowRight, Eye, EyeOff, Layers, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useLocale } from '@/components/locale-provider';
import { createBrowserSupabaseClient, isSupabaseClientConfigured } from '@/lib/supabase/client';

type AuthMode = 'signin' | 'signup' | 'forgot';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const configured = isSupabaseClientConfigured();
  const { locale, toggleLocale, t } = useLocale();

  const [mode, setMode] = useState<AuthMode>(() => {
    const modeParam = searchParams.get('mode');
    if (modeParam === 'forgot') return 'forgot';
    if (modeParam === 'signup') return 'signup';
    return 'signin';
  });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dismissedQueryBanner, setDismissedQueryBanner] = useState(false);

  const authErrorParam = searchParams.get('auth_error');
  const queryError =
    authErrorParam === 'expired'
      ? t.login.errConfirmExpired
      : authErrorParam === 'invalid_link'
        ? t.login.errConfirmInvalid
        : authErrorParam === 'confirm_failed'
          ? t.login.errConfirmFailed
          : null;
  const queryNotice = searchParams.get('confirmed') === '1' ? t.login.confirmedNotice : null;

  const displayedError = error ?? (!dismissedQueryBanner ? queryError : null);
  const displayedNotice = notice ?? (!dismissedQueryBanner ? queryNotice : null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  function switchMode(nextMode: AuthMode) {
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setPendingConfirmationEmail(null);
    setResendCooldown(0);
    setMode(nextMode);
    setError(null);
    setNotice(null);
    setDismissedQueryBanner(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!configured) return;

    setError(null);
    setNotice(null);
    setDismissedQueryBanner(true);

    if (mode === 'signup') {
      if (password.length < 6) {
        setError(t.login.errPasswordTooShort);
        return;
      }
      if (password !== confirmPassword) {
        setError(t.login.errPasswordMismatch);
        return;
      }
    }

    setLoading(true);
    const normalizedEmail = email.trim();

    try {
      const supabase = createBrowserSupabaseClient();
      if (mode === 'forgot') {
        setPendingConfirmationEmail(null);
        const redirectTo = `${window.location.origin}/auth/confirm?next=/reset-password`;
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo,
        });
        if (resetError) throw resetError;
        setNotice(t.login.forgotNotice);
      } else if (mode === 'signup') {
        const emailRedirectTo = `${window.location.origin}/auth/confirm?next=/today`;
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: { emailRedirectTo },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          router.push('/today');
          router.refresh();
          return;
        }
        setPendingConfirmationEmail(normalizedEmail);
        setPassword('');
        setConfirmPassword('');
        setShowPassword(false);
        setShowConfirmPassword(false);
        setNotice(t.login.signUpNotice(normalizedEmail));
        setMode('signin');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (signInError) throw signInError;
        setPendingConfirmationEmail(null);
        router.push('/today');
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.login.errAuth);
    } finally {
      setLoading(false);
    }
  }

  async function handleResendConfirmation() {
    if (!configured || !pendingConfirmationEmail || resending || resendCooldown > 0) return;

    setResending(true);
    setError(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const emailRedirectTo = `${window.location.origin}/auth/confirm?next=/today`;
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: pendingConfirmationEmail,
        options: { emailRedirectTo },
      });
      if (resendError) {
        setError(resendError.message || t.login.errResendConfirmation);
        return;
      }
      setNotice(t.login.resendConfirmationSuccess(pendingConfirmationEmail));
      setResendCooldown(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.login.errResendConfirmation);
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--wl-bg)] px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-6 sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="size-4" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-[var(--wl-text)]">
                Workloop
              </h1>
              <p className="text-xs text-[var(--wl-muted)]">{t.login.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLocale}
            aria-label={t.common.switchLanguage}
            title={t.common.switchLanguage}
            className="mono-num shrink-0 rounded-md border border-[var(--wl-border)] px-2 py-1 text-[11px] font-semibold uppercase text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
          >
            {locale.toUpperCase()}
          </button>
        </div>

        {!configured ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm text-amber-700 dark:text-amber-300">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-medium">{t.login.previewTitle}</p>
                <p className="mt-1 text-xs opacity-90">{t.login.previewDesc}</p>
              </div>
            </div>
            <Link
              href="/today"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700"
            >
              {t.login.openPreview}
              <ArrowRight className="size-4" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                {mode === 'forgot'
                  ? t.login.forgotTitle
                  : mode === 'signup'
                    ? t.login.signUpTitle
                    : t.login.signInTitle}
              </h2>
              <p className="mt-1 text-xs text-[var(--wl-muted)]">
                {mode === 'forgot'
                  ? t.login.forgotDesc
                  : mode === 'signup'
                    ? t.login.signUpDesc
                    : t.login.signInDesc}
              </p>
            </div>

            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-medium text-[var(--wl-muted)]"
              >
                {t.login.emailLabel}
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.login.emailPlaceholder}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-[var(--wl-muted)]"
                  >
                    {t.login.passwordLabel}
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
                    >
                      {t.login.forgotPassword}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'signup' ? 6 : undefined}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'signup'
                        ? t.login.passwordPlaceholder
                        : t.login.signInPasswordPlaceholder
                    }
                    className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] py-2 pl-3 pr-10 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t.login.hidePassword : t.login.showPassword}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {mode === 'signup' && (
                  <p className="mt-1 text-[11px] text-[var(--wl-muted)]">{t.login.passwordHint}</p>
                )}
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="login-confirm-password"
                  className="mb-1.5 block text-xs font-medium text-[var(--wl-muted)]"
                >
                  {t.login.confirmPasswordLabel}
                </label>
                <div className="relative">
                  <input
                    id="login-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t.login.confirmPasswordPlaceholder}
                    className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] py-2 pl-3 pr-10 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? t.login.hidePassword : t.login.showPassword}
                    aria-pressed={showConfirmPassword}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
                {confirmPassword.length > 0 && password !== confirmPassword && (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    {t.login.errPasswordMismatch}
                  </p>
                )}
              </div>
            )}

            {displayedError && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {displayedError}
              </p>
            )}

            {displayedNotice && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                <p>{displayedNotice}</p>
                {pendingConfirmationEmail && notice && (
                  <button
                    type="button"
                    onClick={handleResendConfirmation}
                    disabled={resending || resendCooldown > 0}
                    className="mt-2 font-medium underline underline-offset-2 hover:opacity-80 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60"
                  >
                    {resending
                      ? t.login.resendingConfirmation
                      : resendCooldown > 0
                        ? t.login.resendConfirmationCooldown(resendCooldown)
                        : t.login.resendConfirmation}
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {loading
                ? t.login.pleaseWait
                : mode === 'forgot'
                  ? t.login.sendResetLink
                  : mode === 'signup'
                    ? t.login.createAccount
                    : t.login.signIn}
            </button>

            <button
              type="button"
              onClick={() =>
                switchMode(mode === 'forgot' ? 'signin' : mode === 'signup' ? 'signin' : 'signup')
              }
              className="w-full text-center text-xs text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
            >
              {mode === 'forgot'
                ? t.login.backToSignIn
                : mode === 'signup'
                  ? t.login.toggleHaveAccount
                  : t.login.toggleFirstTime}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
