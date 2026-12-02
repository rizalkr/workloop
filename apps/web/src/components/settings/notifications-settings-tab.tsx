'use client';

import { BellRing } from 'lucide-react';
import { useState } from 'react';
import { useLocale } from '@/components/locale-provider';
import { useWorkspace } from '@/components/workspace-context';
import { cn } from '@/lib/cn';
import { isFcmClientConfigured, requestWebPushToken } from '@/lib/fcm-client';

interface NotificationsSettingsTabProps {
  onError: (msg: string | null) => void;
}

export function NotificationsSettingsTab({ onError }: NotificationsSettingsTabProps) {
  const { t } = useLocale();
  const {
    mode: workspaceMode,
    fcmServerEnabled,
    mailerProvider,
    deviceTokens,
    registerDeviceToken,
    revokeDeviceToken,
  } = useWorkspace();

  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  async function handleEnableWebPush() {
    setPushBusy(true);
    setPushStatusMsg(null);
    onError(null);
    try {
      if (workspaceMode === 'preview' && !isFcmClientConfigured()) {
        await registerDeviceToken({
          token: `preview_web_fcm_${Math.random().toString(16).slice(2, 14)}`,
          platform: 'web_fcm',
          deviceLabel: 'Preview Browser',
        });
        setPushStatusMsg(t.settings.pushPreviewRegistered);
        return;
      }

      const token = await requestWebPushToken();
      await registerDeviceToken({
        token,
        platform: 'web_fcm',
        deviceLabel: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
      });
      setPushStatusMsg(t.settings.pushLiveRegistered);
    } catch (err) {
      onError(err instanceof Error ? err.message : t.settings.errEnableWebPush);
    } finally {
      setPushBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BellRing className="size-4 text-indigo-500" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--wl-text)]">
              {t.settings.pushTitle}
            </h2>
            <p className="text-xs text-[var(--wl-muted)]">{t.settings.pushSubtitle}</p>
          </div>
        </div>

        <button
          type="button"
          disabled={pushBusy}
          onClick={() => void handleEnableWebPush()}
          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {pushBusy ? t.settings.registeringPush : t.settings.enableWebPush}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <span
          className={cn(
            'rounded px-2 py-0.5 font-medium',
            fcmServerEnabled
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
          )}
        >
          {t.settings.fcmServer}: {fcmServerEnabled ? t.settings.configured : t.settings.notConfigured}
        </span>
        <span
          className={cn(
            'rounded px-2 py-0.5 font-medium',
            mailerProvider
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
          )}
        >
          {t.settings.emailMailer}:{' '}
          {mailerProvider ? mailerProvider.toUpperCase() : t.settings.notConfigured}
        </span>
      </div>

      {pushStatusMsg && (
        <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          {pushStatusMsg}
        </p>
      )}

      {deviceTokens.length > 0 && (
        <div className="mt-4 space-y-2">
          {deviceTokens.map((device) => (
            <div
              key={device.id}
              className="flex items-center justify-between rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs"
            >
              <div>
                <span className="font-medium text-[var(--wl-text)]">
                  {device.deviceLabel || device.platform}
                </span>
                <span className="mono-num ml-2 text-[11px] text-[var(--wl-muted)]">
                  {device.platform} | {device.tokenPreview}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void revokeDeviceToken(device.id)}
                className="text-red-600 hover:underline dark:text-red-400"
              >
                {t.common.revoke}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
