'use client';

import { ArrowRight, Layers, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { useLocale } from '@/components/locale-provider';
import { createBrowserSupabaseClient, isSupabaseClientConfigured } from '@/lib/supabase/client';

type AuthMode = 'signin' | 'signup' | 'forgot';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const configured = isSupabaseClientConfigured();
  const { locale, toggleLocale, t } = useLocale();

  const [mode, setMode] = useState<AuthMode>(() =>
    searchParams.get('mode') === 'forgot' ? 'forgot' : 'signin',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

  function switchMode(nextMode: AuthMode) {
    if (nextMode === 'forgot' || mode === 'forgot') {
      setPassword('');
    }
    setMode(nextMode);
    setError(null);
    setNotice(null);
    setDismissedQueryBanner(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!configured) return;

    setLoading(true);
    setError(null);
    setNotice(null);
    setDismissedQueryBanner(true);

    const normalizedEmail = email.trim();

    try {
      const supabase = createBrowserSupabaseClient();
      if (mode === 'forgot') {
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
        setNotice(t.login.signUpNotice);
        setMode('signin');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (signInError) throw signInError;
        router.push('/today');
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.login.errAuth);
    } finally {
      setLoading(false);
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
            {mode === 'forgot' && (
              <div>
                <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                  {t.login.forgotTitle}
                </h2>
                <p className="mt-1 text-xs text-[var(--wl-muted)]">{t.login.forgotDesc}</p>
              </div>
            )}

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
                <input
                  id="login-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.login.passwordPlaceholder}
                  className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            )}

            {displayedError && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {displayedError}
              </p>
            )}

            {displayedNotice && (
              <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                {displayedNotice}
              </p>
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
