'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled global error:', {
      message: error.message,
      digest: error.digest ?? null,
    });
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 font-sans text-[#0F172A] antialiased">
        <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 text-center">
          <h1 className="text-base font-semibold">Application Error</h1>
          <p className="mt-1.5 text-xs text-[#475569]">
            Workloop encountered an unexpected error. Try reloading the application or returning to Today.
          </p>
          {error.digest && (
            <p className="mt-2 font-mono text-[11px] text-[#475569]">Digest: {error.digest}</p>
          )}
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-lg bg-[#4F46E5] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#4338CA]"
            >
              Try again
            </button>
            <a
              href="/today"
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              Back to Today
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
