'use client';

import {
  Archive,
  Bell,
  CalendarClock,
  CheckSquare,
  FolderKanban,
  Kanban,
  Keyboard,
  Languages,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { ESCAPE_PRIORITY, useEscapeLayer, useKeyboard } from './keyboard-provider';
import { useLocale } from './locale-provider';
import { PriorityText, StatusBadge } from './task-badges';
import { useTheme } from './theme-provider';
import { useWorkspace } from './workspace-context';

interface PaletteItem {
  id: string;
  group: 'actions' | 'pages' | 'projects' | 'tasks';
  label: string;
  subtitle?: string;
  searchText: string;
  shortcut?: string;
  icon: ReactNode;
  trailing?: ReactNode;
  onSelect: () => void;
}

export function CommandPalette() {
  const router = useRouter();
  const { t, locale, toggleLocale } = useLocale();
  const { resolvedTheme, toggleTheme } = useTheme();
  const {
    isCommandPaletteOpen,
    closeCommandPalette,
    openShortcutsHelp,
    modKeyLabel,
  } = useKeyboard();
  const {
    projects,
    tasks,
    openNewTask,
    openNewProject,
    openAiDrawer,
    openTask,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const backdropMouseDownRef = useRef(false);

  useEscapeLayer(
    'command-palette',
    isCommandPaletteOpen,
    ESCAPE_PRIORITY.COMMAND_PALETTE,
    closeCommandPalette,
  );

  useEffect(() => {
    if (!isCommandPaletteOpen) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [isCommandPaletteOpen]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const actionItems: PaletteItem[] = [
      {
        id: 'action-new-task',
        group: 'actions',
        label: t.shortcuts.actionNewTask,
        searchText: `${t.shortcuts.actionNewTask} new task tambah tugas`,
        shortcut: 'N',
        icon: <Plus className="size-4 text-indigo-500" />,
        onSelect: () => openNewTask(),
      },
      {
        id: 'action-new-project',
        group: 'actions',
        label: t.shortcuts.actionNewProject,
        searchText: `${t.shortcuts.actionNewProject} new project tambah proyek`,
        shortcut: 'P',
        icon: <FolderKanban className="size-4 text-indigo-500" />,
        onSelect: () => openNewProject(),
      },
      {
        id: 'action-toggle-ai',
        group: 'actions',
        label: t.shortcuts.actionToggleAi,
        searchText: `${t.shortcuts.actionToggleAi} workloop ai assistant`,
        shortcut: `${modKeyLabel} J`,
        icon: <Sparkles className="size-4 text-indigo-500" />,
        onSelect: () => openAiDrawer(),
      },
      {
        id: 'action-toggle-theme',
        group: 'actions',
        label: t.shortcuts.actionToggleTheme,
        searchText: `${t.shortcuts.actionToggleTheme} dark light mode tema`,
        icon:
          resolvedTheme === 'dark' ? (
            <Sun className="size-4 text-amber-500" />
          ) : (
            <Moon className="size-4 text-indigo-500" />
          ),
        onSelect: () => toggleTheme(),
      },
      {
        id: 'action-switch-locale',
        group: 'actions',
        label: t.shortcuts.actionSwitchLanguage,
        subtitle: locale.toUpperCase(),
        searchText: `${t.shortcuts.actionSwitchLanguage} language bahasa indonesia english id en`,
        icon: <Languages className="size-4 text-indigo-500" />,
        onSelect: () => toggleLocale(),
      },
      {
        id: 'action-show-shortcuts',
        group: 'actions',
        label: t.shortcuts.actionShowShortcuts,
        searchText: `${t.shortcuts.actionShowShortcuts} keyboard shortcuts bantuan pintasan`,
        shortcut: '?',
        icon: <Keyboard className="size-4 text-[var(--wl-muted)]" />,
        onSelect: () => openShortcutsHelp(),
      },
    ];

    const pageItems: PaletteItem[] = [
      {
        id: 'page-today',
        group: 'pages',
        label: t.nav.today,
        subtitle: '/today',
        searchText: `${t.nav.today} today hari ini`,
        icon: <CheckSquare className="size-4 text-[var(--wl-muted)]" />,
        onSelect: () => router.push('/today'),
      },
      {
        id: 'page-projects',
        group: 'pages',
        label: t.nav.projects,
        subtitle: '/projects',
        searchText: `${t.nav.projects} projects proyek`,
        icon: <FolderKanban className="size-4 text-[var(--wl-muted)]" />,
        onSelect: () => router.push('/projects'),
      },
      {
        id: 'page-board',
        group: 'pages',
        label: t.nav.board,
        subtitle: '/board',
        searchText: `${t.nav.board} board kanban papan`,
        icon: <Kanban className="size-4 text-[var(--wl-muted)]" />,
        onSelect: () => router.push('/board'),
      },
      {
        id: 'page-recurring',
        group: 'pages',
        label: t.nav.recurring,
        subtitle: '/recurring',
        searchText: `${t.nav.recurring} recurring schedule jadwal berulang`,
        icon: <CalendarClock className="size-4 text-[var(--wl-muted)]" />,
        onSelect: () => router.push('/recurring'),
      },
      {
        id: 'page-notifications',
        group: 'pages',
        label: t.nav.notifications,
        subtitle: '/notifications',
        searchText: `${t.nav.notifications} notifications notifikasi`,
        icon: <Bell className="size-4 text-[var(--wl-muted)]" />,
        onSelect: () => router.push('/notifications'),
      },
      {
        id: 'page-archive',
        group: 'pages',
        label: t.nav.archive,
        subtitle: '/archive',
        searchText: `${t.nav.archive} archive arsip`,
        icon: <Archive className="size-4 text-[var(--wl-muted)]" />,
        onSelect: () => router.push('/archive'),
      },
      {
        id: 'page-settings',
        group: 'pages',
        label: t.nav.settings,
        subtitle: '/settings',
        searchText: `${t.nav.settings} settings pengaturan`,
        icon: <Settings className="size-4 text-[var(--wl-muted)]" />,
        onSelect: () => router.push('/settings'),
      },
    ];

    const projectItems: PaletteItem[] = projects
      .filter((p) => !p.isArchived)
      .map((project) => ({
        id: `project-${project.id}`,
        group: 'projects' as const,
        label: project.name,
        subtitle: project.category,
        searchText: `${project.name} ${project.category}`,
        icon: (
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: project.color }}
            aria-hidden="true"
          />
        ),
        onSelect: () => router.push(`/projects/${project.id}`),
      }));

    const taskItems: PaletteItem[] = tasks
      .filter((task) => !task.archivedAt)
      .map((task) => ({
        id: `task-${task.id}`,
        group: 'tasks' as const,
        label: task.title,
        subtitle: task.projectName ?? t.common.personalNone,
        searchText: `${task.title} ${task.description ?? ''} ${task.projectName ?? ''}`,
        icon: <StatusBadge status={task.status} />,
        trailing: <PriorityText priority={task.priority} />,
        onSelect: () => openTask(task.id),
      }));

    if (!q) {
      return [
        ...actionItems,
        ...pageItems,
        ...projectItems.slice(0, 6),
        ...taskItems.slice(0, 6),
      ];
    }

    const matches = (item: PaletteItem) => item.searchText.toLowerCase().includes(q);
    return [
      ...actionItems.filter(matches),
      ...pageItems.filter(matches),
      ...projectItems.filter(matches),
      ...taskItems.filter(matches).slice(0, 12),
    ];
  }, [
    query,
    t,
    locale,
    modKeyLabel,
    resolvedTheme,
    projects,
    tasks,
    openNewTask,
    openNewProject,
    openAiDrawer,
    toggleTheme,
    toggleLocale,
    openShortcutsHelp,
    router,
    openTask,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isCommandPaletteOpen) return;
    if (activeIndex >= items.length) {
      setActiveIndex(Math.max(0, items.length - 1));
    }
  }, [items.length, activeIndex, isCommandPaletteOpen]);

  useEffect(() => {
    const el = itemRefs.current[activeIndex];
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  if (!isCommandPaletteOpen) return null;

  const groupLabels: Record<PaletteItem['group'], string> = {
    actions: t.shortcuts.groupActions,
    pages: t.shortcuts.groupPages,
    projects: t.shortcuts.groupProjects,
    tasks: t.shortcuts.groupTasks,
  };

  function runItem(item: PaletteItem) {
    closeCommandPalette();
    item.onSelect();
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % items.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(items.length - 1);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const targetItem = items[activeIndex];
      if (targetItem) runItem(targetItem);
    }
  }

  const groupOrder: PaletteItem['group'][] = ['actions', 'pages', 'projects', 'tasks'];
  let flatIndex = -1;

  return (
    <div
      className="fixed inset-0 z-[65] flex items-start justify-center bg-slate-950/60 px-4 pt-[12vh] backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={t.shortcuts.paletteTitle}
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) {
          closeCommandPalette();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-[var(--wl-border)] px-4 py-3">
          <Search className="size-4 shrink-0 text-[var(--wl-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={t.shortcuts.palettePlaceholder}
            aria-label={t.shortcuts.paletteTitle}
            className="w-full bg-transparent text-sm text-[var(--wl-text)] placeholder:text-[var(--wl-muted)] outline-none"
          />
          <kbd className="mono-num shrink-0 rounded border border-[var(--wl-border)] bg-[var(--wl-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--wl-muted)]">
            Esc
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--wl-muted)]">
              {t.shortcuts.paletteEmpty}
            </p>
          ) : (
            groupOrder.map((group) => {
              const groupItems = items.filter((item) => item.group === group);
              if (groupItems.length === 0) return null;
              return (
                <div key={group} className="mb-2 last:mb-0">
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--wl-muted)]">
                    {groupLabels[group]}
                  </p>
                  <div className="space-y-0.5">
                    {groupItems.map((item) => {
                      flatIndex += 1;
                      const currentIdx = flatIndex;
                      const isActive = currentIdx === activeIndex;
                      return (
                        <button
                          key={item.id}
                          ref={(el) => {
                            itemRefs.current[currentIdx] = el;
                          }}
                          type="button"
                          onMouseEnter={() => setActiveIndex(currentIdx)}
                          onClick={() => runItem(item)}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition',
                            isActive
                              ? 'bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                              : 'text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]',
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex shrink-0 items-center">{item.icon}</span>
                            <span className="truncate font-medium">{item.label}</span>
                            {item.subtitle && (
                              <span className="truncate text-[11px] text-[var(--wl-muted)]">
                                {item.subtitle}
                              </span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {item.trailing}
                            {item.shortcut && (
                              <kbd className="mono-num rounded border border-[var(--wl-border)] bg-[var(--wl-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--wl-muted)]">
                                {item.shortcut}
                              </kbd>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--wl-border)] bg-[var(--wl-bg)] px-4 py-2 text-[11px] text-[var(--wl-muted)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="mono-num rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1 py-0.5 text-[10px]">
                ↑↓
              </kbd>
              {t.shortcuts.footerNavigate}
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="mono-num rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1 py-0.5 text-[10px]">
                Enter
              </kbd>
              {t.shortcuts.footerSelect}
            </span>
          </div>
          <span className="inline-flex items-center gap-1">
            <kbd className="mono-num rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1 py-0.5 text-[10px]">
              Esc
            </kbd>
            {t.shortcuts.footerClose}
          </span>
        </div>
      </div>
    </div>
  );
}
