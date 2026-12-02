'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled route error:', {
      message: error.message,
      digest: error.digest ?? null,
    });
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--wl-bg)] px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-6 text-center">
        <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-lg bg-red-500/15 text-red-600 dark:text-red-400">
          <AlertTriangle className="size-5" />
        </div>
        <h1 className="text-base font-semibold text-[var(--wl-text)]">
          Something went wrong
        </h1>
        <p className="mt-1.5 text-xs text-[var(--wl-muted)]">
          An unexpected error occurred while rendering this view. Please retry or return to Today.
        </p>
        {error.digest && (
          <p className="mono-num mt-2 text-[11px] text-[var(--wl-muted)]">
            Digest: {error.digest}
          </p>
        )}
        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <RotateCcw className="size-3.5" />
            Try again
          </button>
          <Link
            href="/today"
            className="inline-flex items-center rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3.5 py-2 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]"
          >
            Back to Today
          </Link>
        </div>
      </div>
    </main>
  );
}
