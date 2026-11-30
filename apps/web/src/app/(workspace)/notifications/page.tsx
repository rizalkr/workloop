'use client';

import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useLocale } from '@/components/locale-provider';
import { useWorkspace } from '@/components/workspace-context';
import { cn } from '@/lib/cn';

export default function NotificationsPage() {
  const router = useRouter();
  const { t, dateLocale } = useLocale();
  const {
    notifications,
    unreadNotificationsCount,
    markNotificationsRead,
    refreshNotifications,
    openTask,
  } = useWorkspace();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [refreshing, setRefreshing] = useState(false);

  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await refreshNotifications();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--wl-text)]">
            {t.notifications.title}
          </h1>
          <p className="text-xs text-[var(--wl-muted)]">{t.notifications.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]"
          >
            <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
            {t.common.refresh}
          </button>

          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={() => void markNotificationsRead()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <CheckCheck className="size-3.5" />
              {t.notifications.markAllRead}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {(['all', 'unread'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={cn(
              'rounded-lg border px-3 py-1.5 text-xs font-medium transition',
              filter === tab
                ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                : 'border-[var(--wl-border)] bg-[var(--wl-surface)] text-[var(--wl-muted)]',
            )}
          >
            {tab === 'unread'
              ? t.notifications.unreadTab(unreadNotificationsCount)
              : t.notifications.allTab(notifications.length)}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--wl-border)] bg-[var(--wl-surface)] p-8 text-center">
          <Bell className="mx-auto mb-2 size-6 text-[var(--wl-muted)]" />
          <p className="text-xs text-[var(--wl-muted)]">
            {filter === 'unread' ? t.notifications.emptyUnread : t.notifications.emptyAll}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map((item) => (
            <div
              key={item.id}
              className={cn(
                'flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4 transition',
                item.isRead
                  ? 'border-[var(--wl-border)] bg-[var(--wl-surface)]'
                  : 'border-indigo-500/35 bg-indigo-500/5',
              )}
            >
              <button
                type="button"
                onClick={async () => {
                  if (!item.isRead) await markNotificationsRead([item.id]);
                  if (item.taskId) openTask(item.taskId);
                  else if (item.deepLink) router.push(item.deepLink);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-[var(--wl-border)] bg-[var(--wl-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--wl-muted)]">
                    {t.notificationType[item.type]}
                  </span>
                  <span className="text-xs font-semibold text-[var(--wl-text)]">{item.title}</span>
                  {!item.isRead && <span className="size-2 rounded-full bg-indigo-600" />}
                </div>
                <p className="mt-1 text-xs text-[var(--wl-muted)]">{item.body}</p>
                <p className="mono-num mt-1.5 text-[11px] text-[var(--wl-muted)]">
                  {new Date(item.createdAt).toLocaleString(dateLocale)}
                </p>
              </button>

              {!item.isRead && (
                <button
                  type="button"
                  onClick={() => void markNotificationsRead([item.id])}
                  className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]"
                >
                  {t.notifications.markRead}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
