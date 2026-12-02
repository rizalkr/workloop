'use client';

import type { NotificationDto } from '@workloop/shared';
import {
  Archive,
  Bell,
  CalendarClock,
  CheckCheck,
  CheckSquare,
  FolderKanban,
  Kanban,
  Keyboard,
  Layers,
  LogOut,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { createBrowserSupabaseClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import { AiDrawer } from './ai-drawer';
import { CommandPalette } from './command-palette';
import { ESCAPE_PRIORITY, useEscapeLayer, useKeyboard } from './keyboard-provider';
import { useLocale } from './locale-provider';
import { NewTaskModal } from './new-task-modal';
import { ProjectModal } from './project-modal';
import { ShortcutsHelpModal } from './shortcuts-help-modal';
import { TaskDetailDrawer } from './task-detail-drawer';
import { useTheme } from './theme-provider';
import { useWorkspace } from './workspace-context';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { locale, toggleLocale, t } = useLocale();
  const {
    openCommandPalette,
    openShortcutsHelp,
    modKeyLabel,
    singleKeyEnabled,
  } = useKeyboard();
  const {
    mode,
    userEmail,
    userDisplayName,
    projects,
    tasks,
    openNewTask,
    openNewProject,
    openAiDrawer,
    openTask,
    notifications,
    unreadNotificationsCount,
    markNotificationsRead,
  } = useWorkspace();

  const navItems = [
    { href: '/today', label: t.nav.today, icon: CheckSquare },
    { href: '/projects', label: t.nav.projects, icon: FolderKanban },
    { href: '/board', label: t.nav.board, icon: Kanban },
    { href: '/recurring', label: t.nav.recurring, icon: CalendarClock },
    { href: '/notifications', label: t.nav.notifications, icon: Bell },
    { href: '/archive', label: t.nav.archive, icon: Archive },
    { href: '/settings', label: t.nav.settings, icon: Settings },
  ];

  const activeProjects = projects.filter((p) => !p.isArchived);

  const [bellOpen, setBellOpen] = useState(false);
  const bellContainerRef = useRef<HTMLDivElement | null>(null);

  useEscapeLayer('notifications-bell', bellOpen, ESCAPE_PRIORITY.POPOVER, () => setBellOpen(false));

  useEffect(() => {
    if (!bellOpen) return;
    function handlePointerDown(e: MouseEvent) {
      if (
        bellContainerRef.current &&
        e.target instanceof Node &&
        !bellContainerRef.current.contains(e.target)
      ) {
        setBellOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [bellOpen]);

  async function handleSignOut() {
    if (!isSupabaseClientConfigured()) return;
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  async function handleNotificationClick(item: NotificationDto) {
    setBellOpen(false);
    if (!item.isRead) {
      await markNotificationsRead([item.id]);
    }
    if (item.taskId) {
      openTask(item.taskId);
      return;
    }
    if (item.deepLink) {
      router.push(item.deepLink);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--wl-bg)] md:flex-row">
      <aside className="flex w-full flex-col border-b border-[var(--wl-border)] bg-[var(--wl-surface)] md:w-56 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex items-center justify-between px-4 py-3.5 md:border-b md:border-[var(--wl-border)]">
          <Link href="/today" className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="size-4" />
            </span>
            <span className="text-sm font-semibold tracking-tight text-[var(--wl-text)]">
              Workloop
            </span>
          </Link>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={t.common.switchLanguage}
              title={t.common.switchLanguage}
              className="mono-num rounded-md border border-[var(--wl-border)] px-1.5 py-1 text-[10px] font-semibold uppercase text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              {locale.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t.nav.toggleThemeLabel}
              className="rounded-md border border-[var(--wl-border)] p-1.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              {resolvedTheme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
            </button>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-none md:flex-col md:py-3">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            const showUnreadBadge = item.href === '/notifications' && unreadNotificationsCount > 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'inline-flex shrink-0 items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition',
                  active
                    ? 'bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                    : 'text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]',
                )}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="size-4 shrink-0" />
                  {item.label}
                </span>
                {showUnreadBadge && (
                  <span className="mono-num rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden border-t border-[var(--wl-border)] px-3 py-3 md:flex md:flex-1 md:flex-col">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--wl-muted)]">
              {t.common.projects}
            </span>
            <button
              type="button"
              onClick={openNewProject}
              aria-label={t.nav.newProjectTitle}
              title={singleKeyEnabled ? `${t.nav.newProjectTitle} (P)` : t.nav.newProjectTitle}
              className="rounded p-0.5 text-[var(--wl-muted)] transition hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <Plus className="size-3.5" />
            </button>
          </div>

          {activeProjects.length === 0 ? (
            <button
              type="button"
              onClick={openNewProject}
              className="rounded-lg border border-dashed border-[var(--wl-border)] px-2.5 py-2 text-left text-[11px] font-medium text-[var(--wl-muted)] transition hover:border-indigo-500/50 hover:text-[var(--wl-text)]"
            >
              {t.nav.createProject}
            </button>
          ) : (
            <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
              {activeProjects.map((project) => {
                const active = pathname === `/projects/${project.id}`;
                const openCount = tasks.filter(
                  (taskItem) => taskItem.projectId === project.id && taskItem.status !== 'done',
                ).length;
                return (
                  <Link
                    key={project.id}
                    href={`/projects/${project.id}`}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition',
                      active
                        ? 'bg-indigo-600/10 font-medium text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                        : 'text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: project.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{project.name}</span>
                    </span>
                    <span className="mono-num shrink-0 text-[10px] opacity-75">{openCount}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="hidden border-t border-[var(--wl-border)] p-3 md:block">
          <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate text-[var(--wl-muted)]" title={userEmail ?? undefined}>
              {userDisplayName || userEmail || t.nav.localSession}
            </span>
            <span
              className={cn(
                'rounded px-1.5 py-0.5 font-medium uppercase',
                mode === 'live'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
              )}
            >
              {mode}
            </span>
          </div>
          {mode === 'live' && (
            <button
              type="button"
              onClick={handleSignOut}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <LogOut className="size-3.5" />
              {t.nav.signOut}
            </button>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-[var(--wl-border)] bg-[var(--wl-surface)] px-4 py-3 sm:px-6">
          <p className="text-xs text-[var(--wl-muted)]">
            {mode === 'preview' ? t.nav.previewBanner : t.nav.personalWorkspace}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openCommandPalette}
              aria-label={t.shortcuts.paletteTitle}
              title={`${t.shortcuts.paletteTitle} (${modKeyLabel}+K)`}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-muted)] transition hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <Search className="size-3.5 shrink-0" />
              <span className="hidden md:inline">{t.shortcuts.openPalette}</span>
              <kbd className="mono-num hidden rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1 py-0.5 text-[10px] font-medium text-[var(--wl-muted)] sm:inline-block">
                {modKeyLabel} K
              </kbd>
            </button>

            <button
              type="button"
              onClick={openShortcutsHelp}
              aria-label={t.shortcuts.helpButtonAria}
              title={t.shortcuts.helpButtonAria}
              className="inline-flex items-center justify-center rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-2 text-[var(--wl-muted)] transition hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <Keyboard className="size-4" />
            </button>

            <div ref={bellContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((prev) => !prev)}
                aria-label={t.nav.notificationsBellLabel}
                className="relative inline-flex items-center justify-center rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] p-2 text-[var(--wl-muted)] transition hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
              >
                <Bell className="size-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="mono-num absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute top-11 right-0 z-40 w-80 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-3 shadow-xl sm:w-96">
                  <div className="mb-2 flex items-center justify-between border-b border-[var(--wl-border)] pb-2">
                    <span className="text-xs font-semibold text-[var(--wl-text)]">
                      {t.nav.notificationsCount(unreadNotificationsCount)}
                    </span>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markNotificationsRead()}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        <CheckCheck className="size-3" />
                        {t.nav.markAllRead}
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--wl-muted)]">
                      {t.nav.noNotificationsYet}
                    </p>
                  ) : (
                    <div className="max-h-72 space-y-1.5 overflow-y-auto">
                      {notifications.slice(0, 6).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void handleNotificationClick(item)}
                          className={cn(
                            'block w-full rounded-lg border px-3 py-2 text-left text-xs transition',
                            item.isRead
                              ? 'border-[var(--wl-border)] bg-[var(--wl-bg)] opacity-75 hover:opacity-100'
                              : 'border-indigo-500/30 bg-indigo-500/5 hover:border-indigo-500/60',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[var(--wl-text)]">{item.title}</span>
                            {!item.isRead && (
                              <span className="size-1.5 shrink-0 rounded-full bg-indigo-600" />
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--wl-muted)]">
                            {item.body}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="mt-2 border-t border-[var(--wl-border)] pt-2 text-right">
                    <Link
                      href="/notifications"
                      onClick={() => setBellOpen(false)}
                      className="text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      {t.nav.viewAllNotifications}
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => openAiDrawer()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-500/20 dark:text-indigo-300"
              title={`${t.nav.aiTooltip} (${modKeyLabel}+J)`}
            >
              <Sparkles className="size-3.5" />
              <span className="hidden sm:inline">Workloop AI</span>
            </button>

            <button
              type="button"
              onClick={() => openNewTask()}
              title={singleKeyEnabled ? `${t.nav.newTask} (N)` : t.nav.newTask}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700"
            >
              <Plus className="size-3.5" />
              <span>{t.nav.newTask}</span>
              {singleKeyEnabled && (
                <kbd className="mono-num hidden rounded border border-white/25 bg-white/15 px-1 py-0.5 text-[10px] font-medium text-white sm:inline-block">
                  N
                </kbd>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>

      <NewTaskModal />
      <ProjectModal />
      <TaskDetailDrawer />
      <AiDrawer />
      <CommandPalette />
      <ShortcutsHelpModal />
    </div>
  );
}
