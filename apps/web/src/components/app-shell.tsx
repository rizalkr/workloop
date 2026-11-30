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
  Layers,
  LogOut,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { createBrowserSupabaseClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import { AiDrawer } from './ai-drawer';
import { NewTaskModal } from './new-task-modal';
import { ProjectModal } from './project-modal';
import { TaskDetailDrawer } from './task-detail-drawer';
import { useTheme } from './theme-provider';
import { useWorkspace } from './workspace-context';

const NAV_ITEMS = [
  { href: '/today', label: 'Today', icon: CheckSquare },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/board', label: 'Board', icon: Kanban },
  { href: '/recurring', label: 'Recurring', icon: CalendarClock },
  { href: '/notifications', label: 'Notifications', icon: Bell },
  { href: '/archive', label: 'Archive', icon: Archive },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const {
    mode,
    userEmail,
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

  const activeProjects = projects.filter((p) => !p.isArchived);

  const [bellOpen, setBellOpen] = useState(false);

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

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="rounded-md border border-[var(--wl-border)] p-1.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
          >
            {resolvedTheme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
          </button>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-none md:flex-col md:py-3">
          {NAV_ITEMS.map((item) => {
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
              Projects
            </span>
            <button
              type="button"
              onClick={openNewProject}
              aria-label="New project"
              title="New project"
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
              + Create project
            </button>
          ) : (
            <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
              {activeProjects.map((project) => {
                const active = pathname === `/projects/${project.id}`;
                const openCount = tasks.filter(
                  (t) => t.projectId === project.id && t.status !== 'done',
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
            <span className="truncate text-[var(--wl-muted)]">{userEmail ?? 'Local session'}</span>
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
              Sign out
            </button>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-[var(--wl-border)] bg-[var(--wl-surface)] px-4 py-3 sm:px-6">
          <p className="text-xs text-[var(--wl-muted)]">
            {mode === 'preview'
              ? 'Preview Mode — configure .env to connect Supabase PostgreSQL and Cloudflare R2'
              : 'Personal Workspace'}
          </p>

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBellOpen((prev) => !prev)}
              aria-label="Open notifications popover"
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
                    Notifications ({unreadNotificationsCount} unread)
                  </span>
                  {unreadNotificationsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markNotificationsRead()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      <CheckCheck className="size-3" />
                      Mark all read
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--wl-muted)]">
                    No notifications yet.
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
                    View all notifications
                  </Link>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => openAiDrawer()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-500/20 dark:text-indigo-300"
              title="Open Workloop AI (Ctrl/Cmd + J)"
            >
              <Sparkles className="size-3.5" />
              <span className="hidden sm:inline">Workloop AI</span>
            </button>

            <button
              type="button"
              onClick={() => openNewTask()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700"
            >
              <Plus className="size-3.5" />
              New Task
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>

      <NewTaskModal />
      <ProjectModal />
      <TaskDetailDrawer />
      <AiDrawer />
    </div>
  );
}
