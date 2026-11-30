'use client';

import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  isEditableTarget,
  isMacPlatform,
  SINGLE_KEY_SHORTCUTS_STORAGE_KEY,
  triggerFormSubmitOnModEnter,
} from '@/lib/keyboard';
import { useWorkspace } from './workspace-context';

export const ESCAPE_PRIORITY = {
  HELP_MODAL: 90,
  COMMAND_PALETTE: 80,
  MODAL_SUBPANEL: 72,
  MODAL: 70,
  AI_DRAWER: 60,
  DRAWER_SUBPANEL_HIGH: 54,
  DRAWER_SUBPANEL_MED: 53,
  DRAWER_SUBPANEL_LOW: 52,
  DRAWER_SHARE_PANEL: 51,
  TASK_DRAWER: 50,
  PAGE_PANEL: 30,
  POPOVER: 20,
} as const;

interface EscapeLayerEntry {
  priority: number;
  onEscape: () => void;
}

interface KeyboardContextValue {
  singleKeyEnabled: boolean;
  setSingleKeyEnabled: (enabled: boolean) => void;
  isCommandPaletteOpen: boolean;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  toggleCommandPalette: () => void;
  isShortcutsHelpOpen: boolean;
  openShortcutsHelp: () => void;
  closeShortcutsHelp: () => void;
  toggleShortcutsHelp: () => void;
  modKeyLabel: '⌘' | 'Ctrl';
  registerEscapeLayer: (id: string, priority: number, onEscape: () => void) => void;
  unregisterEscapeLayer: (id: string) => void;
}

const KeyboardContext = createContext<KeyboardContextValue | null>(null);

export function KeyboardProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    selectedTaskId,
    isNewTaskOpen,
    isProjectModalOpen,
    isAiDrawerOpen,
    openNewTask,
    openNewProject,
    openAiDrawer,
    closeAiDrawer,
  } = useWorkspace();

  const [singleKeyEnabled, setSingleKeyEnabledState] = useState(true);
  const [isCommandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [isShortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);
  const [modKeyLabel, setModKeyLabel] = useState<'⌘' | 'Ctrl'>('Ctrl');

  const layersRef = useRef<Map<string, EscapeLayerEntry>>(new Map());

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SINGLE_KEY_SHORTCUTS_STORAGE_KEY);
      if (saved === 'false') {
        setSingleKeyEnabledState(false);
      }
    } catch {
      // Ignore storage failures
    }
    if (isMacPlatform()) {
      setModKeyLabel('⌘');
    }
  }, []);

  const setSingleKeyEnabled = useCallback((enabled: boolean) => {
    setSingleKeyEnabledState(enabled);
    try {
      window.localStorage.setItem(SINGLE_KEY_SHORTCUTS_STORAGE_KEY, String(enabled));
    } catch {
      // Ignore storage failures
    }
  }, []);

  const openCommandPalette = useCallback(() => {
    setShortcutsHelpOpen(false);
    setCommandPaletteOpen(true);
  }, []);

  const closeCommandPalette = useCallback(() => {
    setCommandPaletteOpen(false);
  }, []);

  const toggleCommandPalette = useCallback(() => {
    setShortcutsHelpOpen(false);
    setCommandPaletteOpen((prev) => !prev);
  }, []);

  const openShortcutsHelp = useCallback(() => {
    setCommandPaletteOpen(false);
    setShortcutsHelpOpen(true);
  }, []);

  const closeShortcutsHelp = useCallback(() => {
    setShortcutsHelpOpen(false);
  }, []);

  const toggleShortcutsHelp = useCallback(() => {
    setCommandPaletteOpen(false);
    setShortcutsHelpOpen((prev) => !prev);
  }, []);

  const registerEscapeLayer = useCallback(
    (id: string, priority: number, onEscape: () => void) => {
      layersRef.current.set(id, { priority, onEscape });
    },
    [],
  );

  const unregisterEscapeLayer = useCallback((id: string) => {
    layersRef.current.delete(id);
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.isComposing || e.keyCode === 229) return;

      if (e.key === 'Escape') {
        let topEntry: EscapeLayerEntry | null = null;
        for (const entry of layersRef.current.values()) {
          if (!topEntry || entry.priority > topEntry.priority) {
            topEntry = entry;
          }
        }
        if (topEntry) {
          e.preventDefault();
          topEntry.onEscape();
          return;
        }
        if (document.activeElement instanceof HTMLElement && isEditableTarget(document.activeElement)) {
          document.activeElement.blur();
          return;
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'k') {
          e.preventDefault();
          setShortcutsHelpOpen(false);
          setCommandPaletteOpen((prev) => !prev);
          return;
        }
        if (lower === 'j') {
          e.preventDefault();
          setCommandPaletteOpen(false);
          setShortcutsHelpOpen(false);
          if (isAiDrawerOpen) closeAiDrawer();
          else openAiDrawer();
          return;
        }
      }

      if (triggerFormSubmitOnModEnter(e)) return;

      if (
        !singleKeyEnabled ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target)
      ) {
        return;
      }

      if (e.key === '?' && !isCommandPaletteOpen) {
        e.preventDefault();
        setShortcutsHelpOpen((prev) => !prev);
        return;
      }

      const hasBlockingOverlay =
        isCommandPaletteOpen ||
        isShortcutsHelpOpen ||
        isNewTaskOpen ||
        isProjectModalOpen ||
        Boolean(selectedTaskId) ||
        isAiDrawerOpen;

      if (hasBlockingOverlay || e.shiftKey) return;

      const key = e.key.toLowerCase();
      if (key === 'n') {
        e.preventDefault();
        const match = pathname.match(/^\/projects\/([^/]+)$/);
        openNewTask(match ? { projectId: match[1] } : undefined);
        return;
      }

      if (key === 'p') {
        e.preventDefault();
        openNewProject();
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        const searchInput = document.querySelector<HTMLInputElement>('main input[type="search"]');
        if (searchInput && searchInput.offsetParent !== null) {
          searchInput.focus();
          searchInput.select();
        } else {
          openCommandPalette();
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    singleKeyEnabled,
    isCommandPaletteOpen,
    isShortcutsHelpOpen,
    isNewTaskOpen,
    isProjectModalOpen,
    selectedTaskId,
    isAiDrawerOpen,
    pathname,
    openNewTask,
    openNewProject,
    openAiDrawer,
    closeAiDrawer,
    openCommandPalette,
  ]);

  const value = useMemo<KeyboardContextValue>(
    () => ({
      singleKeyEnabled,
      setSingleKeyEnabled,
      isCommandPaletteOpen,
      openCommandPalette,
      closeCommandPalette,
      toggleCommandPalette,
      isShortcutsHelpOpen,
      openShortcutsHelp,
      closeShortcutsHelp,
      toggleShortcutsHelp,
      modKeyLabel,
      registerEscapeLayer,
      unregisterEscapeLayer,
    }),
    [
      singleKeyEnabled,
      setSingleKeyEnabled,
      isCommandPaletteOpen,
      openCommandPalette,
      closeCommandPalette,
      toggleCommandPalette,
      isShortcutsHelpOpen,
      openShortcutsHelp,
      closeShortcutsHelp,
      toggleShortcutsHelp,
      modKeyLabel,
      registerEscapeLayer,
      unregisterEscapeLayer,
    ],
  );

  return <KeyboardContext.Provider value={value}>{children}</KeyboardContext.Provider>;
}

export function useKeyboard() {
  const ctx = useContext(KeyboardContext);
  if (!ctx) {
    throw new Error('useKeyboard must be used inside KeyboardProvider');
  }
  return ctx;
}

export function useEscapeLayer(
  id: string,
  active: boolean,
  priority: number,
  onEscape: () => void,
) {
  const { registerEscapeLayer, unregisterEscapeLayer } = useKeyboard();
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!active) {
      unregisterEscapeLayer(id);
      return;
    }
    registerEscapeLayer(id, priority, () => onEscapeRef.current());
    return () => {
      unregisterEscapeLayer(id);
    };
  }, [id, active, priority, registerEscapeLayer, unregisterEscapeLayer]);
}
