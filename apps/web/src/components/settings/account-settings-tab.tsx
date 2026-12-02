'use client';

import { Eye, EyeOff, KeyRound, ShieldAlert, User } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useLocale } from '@/components/locale-provider';
import { useWorkspace } from '@/components/workspace-context';
import { parseApiJson } from '@/components/workspace/workspace-helpers';
import {
  isValidDeleteConfirmation,
  normalizeDisplayName,
  validatePasswordChange,
} from '@/lib/account';

interface AccountSettingsTabProps {
  onError: (msg: string | null) => void;
}

export function AccountSettingsTab({ onError }: AccountSettingsTabProps) {
  const router = useRouter();
  const { t } = useLocale();
  const {
    mode,
    userEmail,
    userDisplayName,
    setUserDisplayName,
    accountDeletionEnabled,
  } = useWorkspace();

  const [displayNameInput, setDisplayNameInput] = useState(userDisplayName ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);

  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    onError(null);
    setProfileNotice(null);

    const normalized = normalizeDisplayName(displayNameInput);
    if (mode === 'preview') {
      setUserDisplayName(normalized);
      setDisplayNameInput(normalized ?? '');
      setProfileNotice(t.settings.account.profileSavedNotice);
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch('/api/v1/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: displayNameInput }),
      });
      const data = await parseApiJson<{ email: string | null; displayName: string | null }>(res);
      setUserDisplayName(data.displayName);
      setDisplayNameInput(data.displayName ?? '');
      setProfileNotice(t.settings.account.profileSavedNotice);
    } catch (err) {
      onError(err instanceof Error ? err.message : t.settings.account.errUpdateProfile);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleUpdatePassword(e: FormEvent) {
    e.preventDefault();
    onError(null);
    setPasswordNotice(null);
    if (mode === 'preview') return;

    const validation = validatePasswordChange({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!validation.ok) {
      const codeMap = {
        CURRENT_REQUIRED: t.settings.account.errCurrentPasswordRequired,
        TOO_SHORT: t.settings.account.errPasswordTooShort,
        TOO_LONG: t.settings.account.errPasswordTooLong,
        MISMATCH: t.settings.account.errPasswordMismatch,
        UNCHANGED: t.settings.account.errPasswordUnchanged,
      } as const;
      onError(codeMap[validation.code]);
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch('/api/v1/account/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      await parseApiJson<{ updated: boolean }>(res);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordNotice(t.settings.account.passwordUpdatedNotice);
    } catch (err) {
      onError(err instanceof Error ? err.message : t.settings.account.errUpdatePassword);
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleDeleteAccount(e: FormEvent) {
    e.preventDefault();
    onError(null);
    if (mode === 'preview' || !accountDeletionEnabled) return;

    if (!isValidDeleteConfirmation(deleteConfirmation)) {
      onError(t.settings.account.errConfirmDelete);
      return;
    }

    setDeletingAccount(true);
    try {
      const res = await fetch('/api/v1/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: deletePassword || undefined,
          confirmation: 'DELETE',
        }),
      });
      await parseApiJson<{ deleted: boolean }>(res);
      router.replace('/login');
      router.refresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : t.settings.account.errDeleteAccount);
    } finally {
      setDeletingAccount(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
        <div className="flex items-center gap-2">
          <User className="size-4 text-indigo-500" />
          <h2 className="text-sm font-semibold text-[var(--wl-text)]">
            {t.settings.account.profileTitle}
          </h2>
        </div>
        <p className="mt-1 text-xs text-[var(--wl-muted)]">
          {t.settings.account.profileSubtitle}
        </p>

        <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="account-email"
                className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]"
              >
                {t.settings.account.emailLabel}
              </label>
              <input
                id="account-email"
                type="email"
                readOnly
                value={userEmail ?? t.nav.localSession}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-elevated)] px-3 py-1.5 text-xs text-[var(--wl-muted)] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="account-display-name"
                className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]"
              >
                {t.settings.account.displayNameLabel}
              </label>
              <input
                id="account-display-name"
                type="text"
                maxLength={80}
                value={displayNameInput}
                onChange={(e) => setDisplayNameInput(e.target.value)}
                placeholder={t.settings.account.displayNamePlaceholder}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {profileNotice && (
            <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {profileNotice}
            </p>
          )}

          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {savingProfile ? t.settings.account.savingProfile : t.settings.account.saveProfile}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="size-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-[var(--wl-text)]">
              {t.settings.account.passwordTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswords((prev) => !prev)}
            aria-label={
              showPasswords
                ? t.settings.account.hidePasswordAria
                : t.settings.account.showPasswordAria
            }
            className="inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] px-2 py-1 text-[11px] text-[var(--wl-muted)] hover:text-[var(--wl-text)]"
          >
            {showPasswords ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </button>
        </div>
        <p className="mt-1 text-xs text-[var(--wl-muted)]">
          {t.settings.account.passwordSubtitle}
        </p>

        {mode === 'preview' && (
          <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            {t.settings.account.passwordPreviewNotice}
          </p>
        )}

        <form onSubmit={(e) => void handleUpdatePassword(e)} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="account-current-password"
                className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]"
              >
                {t.settings.account.currentPasswordLabel}
              </label>
              <input
                id="account-current-password"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="current-password"
                maxLength={128}
                disabled={mode === 'preview'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500 disabled:opacity-50"
              />
            </div>

            <div>
              <label
                htmlFor="account-new-password"
                className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]"
              >
                {t.settings.account.newPasswordLabel}
              </label>
              <input
                id="account-new-password"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                maxLength={128}
                disabled={mode === 'preview'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500 disabled:opacity-50"
              />
            </div>

            <div>
              <label
                htmlFor="account-confirm-password"
                className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]"
              >
                {t.settings.account.confirmPasswordLabel}
              </label>
              <input
                id="account-confirm-password"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                maxLength={128}
                disabled={mode === 'preview'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500 disabled:opacity-50"
              />
            </div>
          </div>

          {passwordNotice && (
            <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {passwordNotice}
            </p>
          )}

          <button
            type="submit"
            disabled={mode === 'preview' || savingPassword}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {savingPassword
              ? t.settings.account.updatingPassword
              : t.settings.account.updatePassword}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-red-500/30 bg-red-500/[0.04] p-5">
        <div className="flex items-center gap-2">
          <ShieldAlert className="size-4 text-red-600 dark:text-red-400" />
          <h2 className="text-sm font-semibold text-red-700 dark:text-red-300">
            {t.settings.account.dangerTitle}
          </h2>
        </div>
        <p className="mt-1 text-xs text-[var(--wl-muted)]">
          {t.settings.account.dangerSubtitle}
        </p>

        {mode === 'preview' ? (
          <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            {t.settings.account.dangerPreviewNotice}
          </p>
        ) : (
          !accountDeletionEnabled && (
            <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              {t.settings.account.dangerUnconfiguredNotice}
            </p>
          )
        )}

        <form onSubmit={(e) => void handleDeleteAccount(e)} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="account-delete-password"
                className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]"
              >
                {t.settings.account.dangerCurrentPasswordLabel}
              </label>
              <div className="relative">
                <input
                  id="account-delete-password"
                  type={showDeletePassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  maxLength={128}
                  disabled={mode === 'preview' || !accountDeletionEnabled}
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] py-1.5 pl-3 pr-8 text-xs text-[var(--wl-text)] outline-none focus:border-red-500 disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={mode === 'preview' || !accountDeletionEnabled}
                  onClick={() => setShowDeletePassword((prev) => !prev)}
                  aria-label={
                    showDeletePassword
                      ? t.settings.account.hidePasswordAria
                      : t.settings.account.showPasswordAria
                  }
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--wl-muted)] hover:text-[var(--wl-text)] disabled:opacity-50"
                >
                  {showDeletePassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="account-delete-confirm"
                className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]"
              >
                {t.settings.account.dangerConfirmLabel}
              </label>
              <input
                id="account-delete-confirm"
                type="text"
                autoComplete="off"
                disabled={mode === 'preview' || !accountDeletionEnabled}
                value={deleteConfirmation}
                onChange={(e) => setDeleteConfirmation(e.target.value)}
                placeholder={t.settings.account.dangerConfirmPlaceholder}
                className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs text-[var(--wl-text)] outline-none focus:border-red-500 disabled:opacity-50"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={
              mode === 'preview' ||
              !accountDeletionEnabled ||
              deletingAccount ||
              !isValidDeleteConfirmation(deleteConfirmation)
            }
            className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            {deletingAccount
              ? t.settings.account.deletingAccount
              : t.settings.account.deleteAccountButton}
          </button>
        </form>
      </section>
    </div>
  );
}
