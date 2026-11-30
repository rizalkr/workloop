'use client';

import { Keyboard, X } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { ESCAPE_PRIORITY, useEscapeLayer, useKeyboard } from './keyboard-provider';
import { useLocale } from './locale-provider';

interface ShortcutRow {
  keys: string[];
  description: string;
}

export function ShortcutsHelpModal() {
  const { t } = useLocale();
  const {
    isShortcutsHelpOpen,
    closeShortcutsHelp,
    modKeyLabel,
    singleKeyEnabled,
  } = useKeyboard();
  const backdropMouseDownRef = useRef(false);

  useEscapeLayer(
    'shortcuts-help',
    isShortcutsHelpOpen,
    ESCAPE_PRIORITY.HELP_MODAL,
    closeShortcutsHelp,
  );

  if (!isShortcutsHelpOpen) return null;

  const sections: Array<{ title: string; rows: ShortcutRow[] }> = [
    {
      title: t.shortcuts.categoryNavSearch,
      rows: [
        { keys: [modKeyLabel, 'K'], description: t.shortcuts.descCommandPalette },
        { keys: ['/'], description: t.shortcuts.descFocusSearch },
        { keys: ['?'], description: t.shortcuts.descToggleHelp },
      ],
    },
    {
      title: t.shortcuts.categoryQuickActions,
      rows: [
        { keys: ['N'], description: t.shortcuts.descNewTask },
        { keys: ['P'], description: t.shortcuts.descNewProject },
        { keys: [modKeyLabel, 'J'], description: t.shortcuts.descToggleAi },
      ],
    },
    {
      title: t.shortcuts.categoryOverlaysForms,
      rows: [
        { keys: ['Esc'], description: t.shortcuts.descEscapeLayered },
        { keys: [modKeyLabel, 'Enter'], description: t.shortcuts.descSubmitForm },
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-help-title"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) {
          closeShortcutsHelp();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-[var(--wl-border)] pb-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
              <Keyboard className="size-4" />
            </span>
            <div>
              <h2 id="shortcuts-help-title" className="text-base font-semibold text-[var(--wl-text)]">
                {t.shortcuts.helpTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--wl-muted)]">
                {t.shortcuts.helpSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeShortcutsHelp}
            aria-label={t.common.close}
            title={`${t.common.close} (Esc)`}
            className="rounded-md p-1 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
          >
            <X className="size-4" />
          </button>
        </div>

        {!singleKeyEnabled && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            <span>{t.shortcuts.singleKeyDisabledNotice}</span>
            <Link
              href="/settings"
              onClick={closeShortcutsHelp}
              className="font-semibold underline hover:no-underline"
            >
              {t.shortcuts.openSettings}
            </Link>
          </div>
        )}

        <div className="space-y-4">
          {sections.map((section) => (
            <div key={section.title}>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--wl-muted)]">
                {section.title}
              </h3>
              <div className="divide-y divide-[var(--wl-border)] rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)]">
                {section.rows.map((row) => (
                  <div
                    key={row.description}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <span className="text-[var(--wl-text)]">{row.description}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {row.keys.map((keyLabel) => (
                        <kbd
                          key={keyLabel}
                          className="mono-num rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--wl-text)] shadow-xs"
                        >
                          {keyLabel}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
