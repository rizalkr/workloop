'use client';

import {
  AI_BYOK_PRESET_META,
  type AiChatDonePayload,
  type AiConversationDetailDto,
  type AiConversationSummaryDto,
  type AiDraftCardDto,
  type AiFeedbackRating,
  type AiHealthDto,
  type AiProviderSource,
  type AiReadCitationDto,
} from '@workloop/shared';
import {
  AlertTriangle,
  Cpu,
  Database,
  History,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
  Settings2,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { parseSSEFrames } from '@/lib/ai/stream-utils';
import { cn } from '@/lib/cn';
import { AiDraftCardList } from './ai-draft-cards';
import { ChatMarkdown } from './chat-markdown';
import { ESCAPE_PRIORITY, useEscapeLayer } from './keyboard-provider';
import { useLocale } from './locale-provider';
import { useWorkspace } from './workspace-context';

interface DrawerMessage {
  localId: string;
  role: 'user' | 'assistant';
  content: string;
  messageId: string | null;
  citations: AiReadCitationDto[];
  draftCards: AiDraftCardDto[];
  rating: AiFeedbackRating | null;
  feedbackOpen?: boolean;
  feedbackNote?: string;
  feedbackSent?: boolean;
}

const ACTIVE_CONVERSATION_STORAGE_KEY = 'workloop:ai:active-conversation-id';

function readSavedConversationId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(ACTIVE_CONVERSATION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeSavedConversationId(id: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_CONVERSATION_STORAGE_KEY, id);
    } else {
      window.localStorage.removeItem(ACTIVE_CONVERSATION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures in restricted browsing contexts.
  }
}

function formatConversationTimestamp(iso: string, dateLocale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(dateLocale, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function AiDrawer() {
  const { t, dateLocale } = useLocale();
  const {
    mode,
    isAiDrawerOpen,
    closeAiDrawer,
    aiDraftPrompt,
    consumeAiDraftPrompt,
  } = useWorkspace();

  const [health, setHealth] = useState<AiHealthDto | null>(null);
  const [selectedSource, setSelectedSource] = useState<AiProviderSource | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DrawerMessage[]>([]);
  const [conversations, setConversations] = useState<AiConversationSummaryDto[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [loadingConversationId, setLoadingConversationId] = useState<string | null>(null);
  const [deletingConversationId, setDeletingConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const backdropMouseDownRef = useRef(false);
  const hasAutoRestoredRef = useRef(false);
  const loadRequestIdRef = useRef(0);
  const conversationIdRef = useRef(conversationId);
  const messagesLengthRef = useRef(messages.length);
  const streamingRef = useRef(streaming);
  const aiDraftPromptRef = useRef(aiDraftPrompt);
  const loadingConversationIdRef = useRef(loadingConversationId);

  conversationIdRef.current = conversationId;
  messagesLengthRef.current = messages.length;
  streamingRef.current = streaming;
  aiDraftPromptRef.current = aiDraftPrompt;
  loadingConversationIdRef.current = loadingConversationId;

  useEscapeLayer('ai-drawer', isAiDrawerOpen, ESCAPE_PRIORITY.AI_DRAWER, closeAiDrawer);

  const fetchHealth = useCallback(
    async (sourceOverride?: AiProviderSource | null, probe = false) => {
      setHealthLoading(true);
      try {
        const params = new URLSearchParams();
        if (sourceOverride) {
          params.set('source', sourceOverride);
        }
        if (probe) {
          params.set('probe', '1');
        }
        const qs = params.toString();
        const res = await fetch(`/api/v1/ai/health${qs ? `?${qs}` : ''}`, {
          cache: 'no-store',
        });
        const json = await res.json();
        if (json?.ok) {
          const nextHealth = json.data as AiHealthDto;
          setHealth(nextHealth);
          if (!sourceOverride && nextHealth.activeSource) {
            setSelectedSource((prev) => prev ?? nextHealth.activeSource ?? 'server');
          }
        }
      } catch {
        setHealth({
          status: 'offline',
          provider: 'openai-compatible',
          model: null,
          adapter: null,
          availableAdapters: [],
          device: null,
          dtype: null,
          latencyMs: null,
        });
      } finally {
        setHealthLoading(false);
      }
    },
    [],
  );

  const fetchConversations = useCallback(async (): Promise<AiConversationSummaryDto[] | null> => {
    if (mode === 'preview') {
      setConversations([]);
      setHistoryError(null);
      return [];
    }

    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await fetch('/api/v1/ai/conversations?limit=30', { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message ?? t.ai.errLoadHistory);
      }
      const list = json.data as AiConversationSummaryDto[];
      setConversations(list);
      return list;
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : t.ai.errLoadHistory);
      return null;
    } finally {
      setHistoryLoading(false);
    }
  }, [mode, t.ai.errLoadHistory]);

  const loadConversation = useCallback(
    async (id: string) => {
      if (mode === 'preview') return;

      abortRef.current?.abort();
      abortRef.current = null;
      setStreaming(false);
      setStatusLabel(null);
      setError(null);

      const reqId = ++loadRequestIdRef.current;
      setLoadingConversationId(id);

      try {
        const res = await fetch(`/api/v1/ai/conversations/${encodeURIComponent(id)}`, {
          cache: 'no-store',
        });
        const json = await res.json().catch(() => null);
        if (reqId !== loadRequestIdRef.current) return;

        if (!res.ok || !json?.ok) {
          if (res.status === 404 && readSavedConversationId() === id) {
            writeSavedConversationId(null);
          }
          throw new Error(json?.error?.message ?? t.ai.errLoadConversation);
        }

        const detail = json.data as AiConversationDetailDto;
        const hydrated: DrawerMessage[] = detail.messages.map((m) => ({
          localId: m.id,
          role: m.role,
          content: m.content,
          messageId: m.id,
          citations: [],
          draftCards: m.draftCards ?? [],
          rating: m.rating ?? null,
          feedbackSent: m.rating !== null,
        }));

        setConversationId(detail.id);
        setMessages(hydrated);
        writeSavedConversationId(detail.id);
        setHistoryOpen(false);
      } catch (err) {
        if (reqId === loadRequestIdRef.current) {
          setError(err instanceof Error ? err.message : t.ai.errLoadConversation);
        }
      } finally {
        if (reqId === loadRequestIdRef.current) {
          setLoadingConversationId(null);
        }
      }
    },
    [mode, t.ai.errLoadConversation],
  );

  const handleDeleteConversation = useCallback(
    async (id: string) => {
      if (mode === 'preview') return;
      setDeletingConversationId(id);
      setHistoryError(null);
      try {
        const res = await fetch(`/api/v1/ai/conversations/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) {
          throw new Error(json?.error?.message ?? t.ai.errDeleteConversation);
        }

        setConversations((prev) => prev.filter((item) => item.id !== id));
        const isCurrent = conversationIdRef.current === id;
        const isLoadingTarget = loadingConversationIdRef.current === id;
        if (isCurrent || isLoadingTarget) {
          loadRequestIdRef.current += 1;
          setLoadingConversationId(null);
        }
        if (isCurrent) {
          abortRef.current?.abort();
          abortRef.current = null;
          setStreaming(false);
          setStatusLabel(null);
          setConversationId(null);
          setMessages([]);
          writeSavedConversationId(null);
        } else if (readSavedConversationId() === id) {
          writeSavedConversationId(null);
        }
      } catch (err) {
        setHistoryError(err instanceof Error ? err.message : t.ai.errDeleteConversation);
      } finally {
        setDeletingConversationId(null);
      }
    },
    [mode, t.ai.errDeleteConversation],
  );

  useEffect(() => {
    if (!isAiDrawerOpen) return;
    void fetchHealth(selectedSource, false);
  }, [isAiDrawerOpen, selectedSource, fetchHealth]);

  useEffect(() => {
    if (!isAiDrawerOpen || mode === 'preview') return;

    let cancelled = false;
    void fetchConversations().then((list) => {
      if (cancelled || list === null || hasAutoRestoredRef.current) return;
      hasAutoRestoredRef.current = true;

      if (
        aiDraftPromptRef.current ||
        conversationIdRef.current ||
        messagesLengthRef.current > 0 ||
        streamingRef.current
      ) {
        return;
      }

      const savedId = readSavedConversationId();
      if (!savedId) return;

      if (list.some((item) => item.id === savedId)) {
        void loadConversation(savedId);
      } else {
        writeSavedConversationId(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isAiDrawerOpen, mode, fetchConversations, loadConversation]);

  useEffect(() => {
    if (isAiDrawerOpen && aiDraftPrompt) {
      hasAutoRestoredRef.current = true;
      setInput(aiDraftPrompt);
      consumeAiDraftPrompt();
    }
  }, [isAiDrawerOpen, aiDraftPrompt, consumeAiDraftPrompt]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, statusLabel]);

  if (!isAiDrawerOpen) return null;

  function handleResetChat() {
    loadRequestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setLoadingConversationId(null);
    setStatusLabel(null);
    setError(null);
    setConversationId(null);
    setMessages([]);
    setHistoryOpen(false);
    writeSavedConversationId(null);
  }

  function handleStop() {
    abortRef.current?.abort();
    setStreaming(false);
    setStatusLabel(null);
  }

  async function sendPrompt(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || streaming || loadingConversationId) return;

    if (mode === 'preview') {
      setError(t.ai.previewModeError);
      return;
    }

    setError(null);
    setInput('');
    const userLocalId = crypto.randomUUID();
    const assistantLocalId = crypto.randomUUID();

    const sanitizedPrior = messages
      .filter((m) => m.content.trim().length > 0)
      .slice(-29)
      .map((m) => ({ role: m.role, content: m.content.trim() }));

    const historyForApi = [
      ...sanitizedPrior,
      { role: 'user' as const, content: trimmed },
    ];

    setMessages((prev) => [
      ...prev,
      {
        localId: userLocalId,
        role: 'user',
        content: trimmed,
        messageId: null,
        citations: [],
        draftCards: [],
        rating: null,
      },
      {
        localId: assistantLocalId,
        role: 'assistant',
        content: '',
        messageId: null,
        citations: [],
        draftCards: [],
        rating: null,
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    setStatusLabel(t.ai.contactingStatus);

    try {
      const response = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          messages: historyForApi,
          stream: true,
          source: selectedSource ?? undefined,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => null);
        throw new Error(errJson?.error?.message ?? t.ai.errRequestFailed(response.status));
      }

      if (!response.body) {
        throw new Error(t.ai.errEmptyStream);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let sseBuffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const { events, remaining } = parseSSEFrames(sseBuffer);
        sseBuffer = remaining;

        for (const evt of events) {
          if (controller.signal.aborted) break;
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(evt.data) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (evt.event === 'status' && typeof payload.message === 'string') {
            setStatusLabel(payload.message);
          } else if (evt.event === 'token' && typeof payload.delta === 'string') {
            setMessages((prev) =>
              prev.map((m) =>
                m.localId === assistantLocalId
                  ? { ...m, content: m.content + String(payload.delta) }
                  : m,
              ),
            );
          } else if (evt.event === 'citation') {
            const citation = payload as unknown as AiReadCitationDto;
            setMessages((prev) =>
              prev.map((m) =>
                m.localId === assistantLocalId
                  ? { ...m, citations: [...m.citations, citation] }
                  : m,
              ),
            );
          } else if (evt.event === 'draft_card') {
            const card = payload as unknown as AiDraftCardDto;
            setMessages((prev) =>
              prev.map((m) =>
                m.localId === assistantLocalId
                  ? { ...m, draftCards: [...m.draftCards, card] }
                  : m,
              ),
            );
          } else if (evt.event === 'done') {
            const doneData = payload as unknown as AiChatDonePayload;
            if (doneData.conversationId) {
              setConversationId(doneData.conversationId);
              writeSavedConversationId(doneData.conversationId);
              void fetchConversations();
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.localId === assistantLocalId
                  ? {
                      ...m,
                      messageId: doneData.messageId ?? m.messageId,
                      content: m.content || doneData.content || '',
                      draftCards:
                        doneData.draftCards && doneData.draftCards.length > 0
                          ? doneData.draftCards
                          : m.draftCards,
                      citations:
                        doneData.citations && doneData.citations.length > 0
                          ? doneData.citations
                          : m.citations,
                    }
                  : m,
              ),
            );
          } else if (evt.event === 'error') {
            throw new Error(
              typeof payload.detail === 'string' ? payload.detail : t.ai.errCommunicate,
            );
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : t.ai.errCommunicate;
        setError(msg);
      }
    } finally {
      setMessages((prev) =>
        prev.filter(
          (m) =>
            m.localId !== assistantLocalId ||
            m.content.trim().length > 0 ||
            m.draftCards.length > 0 ||
            m.citations.length > 0,
        ),
      );
      if (abortRef.current === controller) {
        setStreaming(false);
        setStatusLabel(null);
        abortRef.current = null;
      }
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await sendPrompt(input);
  }

  async function handleFeedbackRating(localId: string, rating: AiFeedbackRating) {
    const target = messages.find((m) => m.localId === localId);
    if (!target?.messageId) return;

    setMessages((prev) =>
      prev.map((m) =>
        m.localId === localId
          ? {
              ...m,
              rating,
              feedbackOpen: rating === 'down',
              feedbackSent: rating === 'up',
            }
          : m,
      ),
    );

    if (rating === 'up') {
      await fetch('/api/v1/ai/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: target.messageId, rating: 'up' }),
      }).catch(() => {});
    }
  }

  async function handleSubmitDownNote(localId: string) {
    const target = messages.find((m) => m.localId === localId);
    if (!target?.messageId) return;

    await fetch('/api/v1/ai/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messageId: target.messageId,
        rating: 'down',
        notes: target.feedbackNote?.trim() || null,
      }),
    }).catch(() => {});

    setMessages((prev) =>
      prev.map((m) =>
        m.localId === localId ? { ...m, feedbackOpen: false, feedbackSent: true } : m,
      ),
    );
  }

  const isOffline = health?.status === 'offline' || health?.status === 'unconfigured';

  return (
    <div
      className="fixed inset-0 z-[55] flex justify-end bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={t.ai.drawerAria}
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) {
          closeAiDrawer();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[var(--wl-border)] bg-[var(--wl-surface)] shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--wl-border)] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-indigo-600/15 text-indigo-600 dark:text-indigo-300">
              <Sparkles className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--wl-text)]">Workloop AI</h2>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--wl-muted)]">
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    health?.status === 'online'
                      ? 'bg-emerald-500'
                      : health?.status === 'standby'
                        ? 'bg-indigo-500'
                        : 'bg-amber-500',
                  )}
                />
                <span className="mono-num">
                  {healthLoading
                    ? t.ai.checkingGpu
                    : health?.status === 'online'
                      ? `Online · ${health.adapter || health.model || 'workloop'}`
                      : health?.status === 'standby'
                        ? `Standby · ${health.adapter || 'workloop'}`
                        : health?.status === 'unconfigured'
                          ? t.ai.unconfigured
                          : t.ai.offline}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href="/settings"
              onClick={closeAiDrawer}
              aria-label={t.ai.openAiSettingsAria}
              title={t.ai.openAiSettingsAria}
              className="rounded-lg border border-[var(--wl-border)] p-1.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <Settings2 className="size-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => void fetchHealth(selectedSource, true)}
              aria-label={t.ai.refreshAria}
              className="rounded-lg border border-[var(--wl-border)] p-1.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <RefreshCw className={cn('size-3.5', healthLoading && 'animate-spin')} />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !historyOpen;
                setHistoryOpen(next);
                if (next && mode !== 'preview') {
                  void fetchConversations();
                }
              }}
              aria-expanded={historyOpen}
              aria-label={t.ai.historyAria}
              title={t.ai.historyAria}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition',
                historyOpen
                  ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                  : 'border-[var(--wl-border)] text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]',
              )}
            >
              <History className="size-3.5" />
              <span className="hidden sm:inline">{t.ai.history}</span>
            </button>
            <button
              type="button"
              onClick={handleResetChat}
              title={t.ai.newChatTitle}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--wl-border)] px-2 py-1 text-[11px] font-medium text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <RotateCcw className="size-3" />
              {t.ai.newChat}
            </button>
            <button
              type="button"
              onClick={closeAiDrawer}
              aria-label={t.ai.closeAria}
              title={`${t.ai.closeAria} (Esc)`}
              className="rounded-lg border border-[var(--wl-border)] p-1.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {health?.byokConfigured && (
          <div
            role="group"
            aria-label={t.ai.engineSwitcherAria}
            className="flex flex-wrap items-center gap-1.5 border-b border-[var(--wl-border)] bg-[var(--wl-bg)] px-4 py-2"
          >
            <button
              type="button"
              disabled={streaming}
              onClick={() => {
                setSelectedSource('byok');
                void fetchHealth('byok', false);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50',
                (selectedSource ?? health.activeSource ?? 'server') === 'byok'
                  ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                  : 'border-[var(--wl-border)] bg-[var(--wl-surface)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
              )}
            >
              <Zap className="size-3 text-indigo-500" />
              <span className="mono-num truncate max-w-[240px]">
                {health.byokPreset
                  ? AI_BYOK_PRESET_META[health.byokPreset].label
                  : t.ai.engineFastByok}
                {health.byokModel ? ` · ${health.byokModel}` : ''}
              </span>
            </button>

            {health.serverConfigured && (
              <button
                type="button"
                disabled={streaming}
                onClick={() => {
                  setSelectedSource('server');
                  void fetchHealth('server', false);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50',
                  (selectedSource ?? health.activeSource ?? 'server') === 'server'
                    ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                    : 'border-[var(--wl-border)] bg-[var(--wl-surface)] text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                )}
              >
                <Cpu className="size-3 text-indigo-500" />
                <span>{t.ai.engineWorkloopLora}</span>
              </button>
            )}
          </div>
        )}

        {isOffline && (
          <div className="flex items-start gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">
                {health?.status === 'unconfigured' ? t.ai.unconfiguredNotice : t.ai.offlineNotice}
              </p>
              <p className="mt-0.5 text-[11px] opacity-90">{t.ai.manualFeaturesNotice}</p>
            </div>
          </div>
        )}

        {historyOpen && (
          <div className="max-h-64 overflow-y-auto border-b border-[var(--wl-border)] bg-[var(--wl-bg)] px-4 py-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--wl-muted)]">
                  {t.ai.historyHeading}
                </span>
                {conversations.length > 0 && (
                  <span className="mono-num rounded bg-[var(--wl-surface)] px-1.5 py-0.5 text-[10px] text-[var(--wl-muted)]">
                    {conversations.length}
                  </span>
                )}
              </div>
              {mode !== 'preview' && (
                <button
                  type="button"
                  onClick={() => void fetchConversations()}
                  disabled={historyLoading}
                  aria-label={t.ai.refreshAria}
                  className="rounded border border-[var(--wl-border)] p-1 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)] disabled:opacity-50"
                >
                  <RefreshCw className={cn('size-3', historyLoading && 'animate-spin')} />
                </button>
              )}
            </div>

            {mode === 'preview' ? (
              <p className="text-xs text-[var(--wl-muted)]">{t.ai.historyPreviewNotice}</p>
            ) : historyLoading && conversations.length === 0 ? (
              <p className="text-xs text-[var(--wl-muted)]">{t.ai.historyLoading}</p>
            ) : historyError ? (
              <p className="text-xs text-red-600 dark:text-red-400">{historyError}</p>
            ) : conversations.length === 0 ? (
              <p className="text-xs text-[var(--wl-muted)]">{t.ai.historyEmpty}</p>
            ) : (
              <div className="space-y-1.5">
                {conversations.map((conv) => {
                  const isActive = conv.id === conversationId;
                  const isDeleting = deletingConversationId === conv.id;
                  return (
                    <div
                      key={conv.id}
                      className={cn(
                        'flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 transition',
                        isActive
                          ? 'border-indigo-500 bg-indigo-500/10'
                          : 'border-[var(--wl-border)] bg-[var(--wl-surface)] hover:border-indigo-500/40',
                      )}
                    >
                      <button
                        type="button"
                        disabled={loadingConversationId === conv.id || isDeleting}
                        onClick={() => void loadConversation(conv.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <MessageSquare className="size-3 shrink-0 text-indigo-500" />
                          <span className="truncate text-xs font-medium text-[var(--wl-text)]">
                            {conv.title}
                          </span>
                        </div>
                        {conv.lastMessagePreview && (
                          <p className="mt-0.5 truncate text-[11px] text-[var(--wl-muted)]">
                            {conv.lastMessagePreview}
                          </p>
                        )}
                        <p className="mono-num mt-0.5 text-[10px] text-[var(--wl-muted)]">
                          {t.ai.messageCount(conv.messageCount)} ·{' '}
                          {formatConversationTimestamp(conv.updatedAt, dateLocale)}
                        </p>
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting || loadingConversationId === conv.id}
                        onClick={() => void handleDeleteConversation(conv.id)}
                        aria-label={t.ai.deleteConversationAria}
                        title={t.ai.deleteConversationAria}
                        className="shrink-0 rounded p-1 text-[var(--wl-muted)] hover:bg-red-500/10 hover:text-red-600 disabled:opacity-50 dark:hover:text-red-400"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {loadingConversationId ? (
            <div className="py-10 text-center text-xs text-[var(--wl-muted)]">
              {t.ai.loadingConversation}
            </div>
          ) : messages.length === 0 ? (
            <div className="space-y-4 py-6">
              <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-bg)] p-4">
                <p className="text-xs font-semibold text-[var(--wl-text)]">{t.ai.welcomeTitle}</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--wl-muted)]">
                  {t.ai.welcomeDesc}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
                  {t.ai.quickPromptsHeading}
                </p>
                {t.ai.quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setInput(prompt)}
                    className="block w-full rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-left text-xs text-[var(--wl-text)] transition hover:border-indigo-500/50 hover:bg-[var(--wl-elevated)]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              {mode !== 'preview' && conversations.length > 0 && !historyOpen && (
                <div className="space-y-2">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
                    {t.ai.historyHeading}
                  </p>
                  {conversations.slice(0, 3).map((conv) => (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => void loadConversation(conv.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-left transition hover:border-indigo-500/50 hover:bg-[var(--wl-elevated)]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-[var(--wl-text)]">
                          {conv.title}
                        </p>
                        {conv.lastMessagePreview && (
                          <p className="truncate text-[11px] text-[var(--wl-muted)]">
                            {conv.lastMessagePreview}
                          </p>
                        )}
                      </div>
                      <span className="mono-num shrink-0 text-[10px] text-[var(--wl-muted)]">
                        {t.ai.messageCount(conv.messageCount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((msg, msgIdx) => {
              const isActiveStreaming =
                streaming && msg.role === 'assistant' && msgIdx === messages.length - 1;
              return (
                <div
                  key={msg.localId}
                  className={cn('flex flex-col', msg.role === 'user' ? 'items-end' : 'items-start')}
                >
                  <div
                    className={cn(
                      'max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed',
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white'
                        : 'border border-[var(--wl-border)] bg-[var(--wl-bg)] text-[var(--wl-text)]',
                    )}
                  >
                    {msg.citations.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {msg.citations.map((cit, idx) => (
                          <span
                            key={`${cit.tool}-${idx}`}
                            className="mono-num inline-flex items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1.5 py-0.5 text-[10px] text-[var(--wl-muted)]"
                          >
                            <Database className="size-2.5 text-indigo-500" />
                            {cit.summary}
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.content ? (
                      msg.role === 'assistant' ? (
                        <ChatMarkdown content={msg.content} isStreaming={isActiveStreaming} />
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      )
                    ) : (
                      msg.role === 'assistant' &&
                      streaming && <span className="text-[var(--wl-muted)]">{t.ai.thinking}</span>
                    )}
                  </div>

                {msg.role === 'assistant' && msg.draftCards.length > 0 && (
                  <div className="w-full max-w-[95%]">
                    <AiDraftCardList
                      cards={msg.draftCards}
                      messageId={msg.messageId}
                      onCloseDrawer={closeAiDrawer}
                    />
                  </div>
                )}

                {msg.role === 'assistant' && msg.messageId && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 px-1">
                    <button
                      type="button"
                      onClick={() => void handleFeedbackRating(msg.localId, 'up')}
                      aria-label={t.ai.thumbsUpAria}
                      className={cn(
                        'rounded p-1 transition',
                        msg.rating === 'up'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                      )}
                    >
                      <ThumbsUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleFeedbackRating(msg.localId, 'down')}
                      aria-label={t.ai.thumbsDownAria}
                      className={cn(
                        'rounded p-1 transition',
                        msg.rating === 'down'
                          ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                          : 'text-[var(--wl-muted)] hover:text-[var(--wl-text)]',
                      )}
                    >
                      <ThumbsDown className="size-3.5" />
                    </button>
                    {msg.feedbackSent && (
                      <span className="text-[10px] text-[var(--wl-muted)]">
                        {t.ai.feedbackLogged}
                      </span>
                    )}
                  </div>
                )}

                {msg.role === 'assistant' && msg.feedbackOpen && (
                  <div className="mt-1.5 flex w-full max-w-[90%] items-center gap-1.5">
                    <input
                      type="text"
                      value={msg.feedbackNote ?? ''}
                      onChange={(e) =>
                        setMessages((prev) =>
                          prev.map((m) =>
                            m.localId === msg.localId ? { ...m, feedbackNote: e.target.value } : m,
                          ),
                        )
                      }
                      placeholder={t.ai.feedbackPlaceholder}
                      className="flex-1 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-2.5 py-1 text-xs text-[var(--wl-text)]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSubmitDownNote(msg.localId)}
                      className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      {t.common.send}
                    </button>
                  </div>
                )}
              </div>
              );
            })
          )}

          {statusLabel && (
            <p className="mono-num text-[11px] text-indigo-600 dark:text-indigo-300">
              {statusLabel}
            </p>
          )}
          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <div ref={scrollEndRef} />
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="border-t border-[var(--wl-border)] bg-[var(--wl-bg)] p-3"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendPrompt(input);
                }
              }}
              placeholder={t.ai.inputPlaceholder}
              className="flex-1 resize-none rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-2 text-xs text-[var(--wl-text)] outline-none focus:border-indigo-500"
            />
            {streaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                <Square className="size-3.5" />
                {t.common.stop}
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || Boolean(loadingConversationId)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="size-3.5" />
                {t.common.send}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
