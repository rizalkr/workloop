'use client';

import { ArrowRight, CheckCircle2, Layers, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useLocale } from '@/components/locale-provider';
import { createBrowserSupabaseClient, isSupabaseClientConfigured } from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const router = useRouter();
  const configured = isSupabaseClientConfigured();
  const { locale, toggleLocale, t } = useLocale();

  const [checkingSession, setCheckingSession] = useState(configured);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    if (!configured) return;

    let cancelled = false;
    const supabase = createBrowserSupabaseClient();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === 'PASSWORD_RECOVERY' || Boolean(session)) {
        setHasSession(true);
        setCheckingSession(false);
      }
    });

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (cancelled) return;
        if (data.user) {
          setHasSession(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingSession(false);
        }
      });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [configured]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!configured || !hasSession) return;

    setError(null);

    if (password.length < 6) {
      setError(t.resetPassword.errTooShort);
      return;
    }

    if (password !== confirmPassword) {
      setError(t.resetPassword.errMismatch);
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message || t.resetPassword.errUpdate);
        return;
      }

      setPassword('');
      setConfirmPassword('');
      setUpdated(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.resetPassword.errUpdate);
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
        ) : checkingSession ? (
          <p className="py-6 text-center text-xs text-[var(--wl-muted)]">
            {t.resetPassword.checkingSession}
          </p>
        ) : updated ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-medium">{t.resetPassword.successTitle}</p>
                <p className="mt-1 text-xs opacity-90">{t.resetPassword.successDesc}</p>
              </div>
            </div>
            <Link
              href="/today"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700"
            >
              {t.resetPassword.continueToWorkspace}
              <ArrowRight className="size-4" />
            </Link>
          </div>
        ) : !hasSession ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm text-amber-700 dark:text-amber-300">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-medium">{t.resetPassword.invalidSessionTitle}</p>
                <p className="mt-1 text-xs opacity-90">{t.resetPassword.invalidSessionDesc}</p>
              </div>
            </div>
            <Link
              href="/login?mode=forgot"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700"
            >
              {t.resetPassword.requestNewLink}
            </Link>
            <Link
              href="/login"
              className="block w-full text-center text-xs text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
            >
              {t.login.backToSignIn}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                {t.resetPassword.title}
              </h2>
              <p className="mt-1 text-xs text-[var(--wl-muted)]">{t.resetPassword.description}</p>
            </div>

            <div>
              <label
                htmlFor="reset-new-password"
                className="mb-1.5 block text-xs font-medium text-[var(--wl-muted)]"
              >
                {t.resetPassword.newPasswordLabel}
              </label>
              <input
                id="reset-new-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.login.passwordPlaceholder}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="mb-1.5 block text-xs font-medium text-[var(--wl-muted)]"
              >
                {t.resetPassword.confirmPasswordLabel}
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.resetPassword.confirmPasswordPlaceholder}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {loading ? t.login.pleaseWait : t.resetPassword.submitButton}
            </button>

            <Link
              href="/login"
              className="block w-full text-center text-xs text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
            >
              {t.login.backToSignIn}
            </Link>
          </form>
        )}
      </div>
    </main>
  );
}
