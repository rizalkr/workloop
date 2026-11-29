'use client';

import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  type TaskPriority,
  type TaskStatus,
} from '@workloop/shared';
import { CheckCircle2, Layers, Lock, Send, Upload } from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { StatusBadge } from './task-badges';

interface ProjectShareState {
  pinRequired: boolean;
  label: string | null;
  canCreateRequest?: boolean;
  r2Enabled?: boolean;
  project?: {
    id: string;
    name: string;
    category: string;
    color: string;
  };
  recentRequests?: Array<{
    id: string;
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
    requesterName: string | null;
    createdAt: string;
  }>;
}

export function PublicProjectShare({ token }: { token: string }) {
  const [data, setData] = useState<ProjectShareState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [pin, setPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  const [requesterName, setRequesterName] = useState('');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueLocal, setDueLocal] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadShare = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/public/p/${encodeURIComponent(token)}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message ?? 'This share link is invalid or expired.');
        setData(null);
        return;
      }
      setData(json.data as ProjectShareState);
    } catch {
      setError('Failed to load project portal.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadShare();
  }, [loadShare]);

  async function handleVerifyPin(e: FormEvent) {
    e.preventDefault();
    if (!pin.trim()) return;
    setPinBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/public/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, pin: pin.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message ?? 'Incorrect PIN');
        return;
      }
      setPin('');
      await loadShare();
    } catch {
      setError('PIN verification failed.');
    } finally {
      setPinBusy(false);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length > 0) {
      setFiles((prev) => [...prev, ...selected].slice(0, 5));
    }
    e.target.value = '';
  }

  async function handleSubmitRequest(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !requesterName.trim()) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(`/api/v1/public/p/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          requesterName: requesterName.trim(),
          priority,
          dueAt: dueLocal ? new Date(dueLocal).toISOString() : null,
          description: description.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? 'Could not submit request');
      }

      const createdTask = json.data as { id: string; title: string };

      for (const file of files) {
        const presignRes = await fetch(`/api/v1/public/p/${encodeURIComponent(token)}/presign-upload`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            taskId: createdTask.id,
            filename: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
          }),
        });
        const presignJson = await presignRes.json();
        if (presignRes.ok && presignJson.ok) {
          const putRes = await fetch(presignJson.data.uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': file.type || 'application/octet-stream' },
            body: file,
          });
          if (putRes.ok) {
            await fetch(
              `/api/v1/public/p/${encodeURIComponent(token)}/attachments/${presignJson.data.attachmentId}/confirm`,
              { method: 'POST' },
            );
          }
        }
      }

      setTitle('');
      setDescription('');
      setDueLocal('');
      setFiles([]);
      setSuccessMsg(`Request "${createdTask.title}" was submitted to Workloop.`);
      await loadShare();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request submission failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--wl-bg)] px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex items-center justify-between rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="size-4" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                Workloop Stakeholder Portal
              </p>
              <h1 className="text-sm font-semibold text-[var(--wl-text)]">
                {data?.project?.name || data?.label || 'Project Request Link'}
              </h1>
            </div>
          </div>
        </header>

        {loading ? (
          <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-8 text-center text-xs text-[var(--wl-muted)]">
            Loading portal...
          </div>
        ) : error && !data ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        ) : data?.pinRequired ? (
          <form
            onSubmit={handleVerifyPin}
            className="mx-auto max-w-sm space-y-4 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-6"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--wl-text)]">
              <Lock className="size-4 text-indigo-500" />
              PIN Required
            </div>
            <p className="text-xs text-[var(--wl-muted)]">
              Enter the 4–8 digit PIN shared with you to access {data.label || 'this project'}.
            </p>
            <input
              type="password"
              inputMode="numeric"
              required
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter PIN..."
              className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-sm text-[var(--wl-text)] outline-none focus:border-indigo-500"
            />
            {error && (
              <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
            )}
            <button
              type="submit"
              disabled={pinBusy}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {pinBusy ? 'Verifying...' : 'Unlock Portal'}
            </button>
          </form>
        ) : data ? (
          <>
            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            {successMsg && (
              <p className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-4 shrink-0" />
                {successMsg}
              </p>
            )}

            {data.canCreateRequest && (
              <form
                onSubmit={handleSubmitRequest}
                className="space-y-4 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5"
              >
                <h2 className="text-sm font-semibold text-[var(--wl-text)]">
                  Submit a New Task or BI Request
                </h2>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      value={requesterName}
                      onChange={(e) => setRequesterName(e.target.value)}
                      placeholder="e.g., Head of Finance"
                      className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                      Priority
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TaskPriority)}
                      className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-2 text-xs text-[var(--wl-text)]"
                    >
                      {TASK_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {TASK_PRIORITY_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                      Request Title
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Brief summary of the bug, feature, or BI report..."
                      className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                      Target Date (optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={dueLocal}
                      onChange={(e) => setDueLocal(e.target.value)}
                      className="mono-num w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1.5 text-xs text-[var(--wl-text)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--wl-muted)]">
                    Details / Context
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Share context, metrics, links, or reproduction steps..."
                    className="w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
                  />
                </div>

                {data.r2Enabled && (
                  <div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-1.5 text-xs font-medium text-[var(--wl-text)] hover:bg-[var(--wl-elevated)]">
                      <Upload className="size-3.5" />
                      Attach Screenshot / CSV / PDF ({files.length}/5)
                      <input type="file" multiple className="hidden" onChange={handleFileChange} />
                    </label>
                    {files.length > 0 && (
                      <p className="mt-1.5 text-[11px] text-[var(--wl-muted)]">
                        {files.map((f) => f.name).join(', ')}
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Send className="size-3.5" />
                  {submitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </form>
            )}

            <section className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5">
              <h2 className="mb-3 text-sm font-semibold text-[var(--wl-text)]">
                Recent Stakeholder Requests
              </h2>
              {!data.recentRequests || data.recentRequests.length === 0 ? (
                <p className="text-xs text-[var(--wl-muted)]">No stakeholder requests yet.</p>
              ) : (
                <div className="space-y-2">
                  {data.recentRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium text-[var(--wl-text)]">{req.title}</p>
                        <p className="mono-num mt-0.5 text-[11px] text-[var(--wl-muted)]">
                          {req.requesterName ? `${req.requesterName} | ` : ''}
                          {new Date(req.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <StatusBadge status={req.status} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
