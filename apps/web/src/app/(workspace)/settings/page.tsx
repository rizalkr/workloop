'use client';

import { useState } from 'react';
import { useLocale } from '@/components/locale-provider';
import { AccountSettingsTab } from '@/components/settings/account-settings-tab';
import { DeveloperSettingsTab } from '@/components/settings/developer-settings-tab';
import { GeneralSettingsTab } from '@/components/settings/general-settings-tab';
import { NotificationsSettingsTab } from '@/components/settings/notifications-settings-tab';
import { SharingSettingsTab } from '@/components/settings/sharing-settings-tab';
import { cn } from '@/lib/cn';

type SettingsTab = 'general' | 'notifications' | 'sharing' | 'developer' | 'account';

export default function SettingsPage() {
  const { t } = useLocale();
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [error, setError] = useState<string | null>(null);

  const settingsTabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'general', label: t.settings.tabs.general },
    { id: 'notifications', label: t.settings.tabs.notifications },
    { id: 'sharing', label: t.settings.tabs.sharing },
    { id: 'developer', label: t.settings.tabs.developer },
    { id: 'account', label: t.settings.tabs.account },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
          {t.settings.title}
        </h1>
        <p className="text-xs text-[var(--wl-muted)]">{t.settings.subtitle}</p>
      </div>

      <div
        role="tablist"
        aria-label={t.settings.title}
        className="flex flex-wrap gap-1 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-1"
      >
        {settingsTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActiveTab(tab.id);
                setError(null);
              }}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-medium transition',
                isActive
                  ? 'bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                  : 'text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {activeTab === 'general' && <GeneralSettingsTab onError={setError} />}
      {activeTab === 'notifications' && <NotificationsSettingsTab onError={setError} />}
      {activeTab === 'sharing' && <SharingSettingsTab onError={setError} />}
      {activeTab === 'developer' && <DeveloperSettingsTab onError={setError} />}
      {activeTab === 'account' && <AccountSettingsTab onError={setError} />}
    </div>
  );
}
