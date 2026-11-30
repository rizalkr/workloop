import 'server-only';

import type {
  AiByokPreset,
  AiChatMessageRole,
  AiConnectionTestResultDto,
  AiHealthDto,
  AiProviderSource,
  AiToolCall,
} from '@workloop/shared';
import { WORKLOOP_TOOL_SCHEMAS } from './prompts';
import {
  createToolCallSuppressionFilter,
  parseSSEFrames,
  parseToolCalls,
  stripToolCallBlocks,
} from './stream-utils';

export type LLMProviderType = 'openai-compatible' | 'custom-fastapi';

export interface ResolvedLlmConfig {
  source: AiProviderSource;
  provider: LLMProviderType;
  providerLabel: string;
  preset?: AiByokPreset;
  baseUrl: string;
  apiKey: string;
  modelName: string;
  skipHealthProbe: boolean;
}

export interface LlmWireMessage {
  role: AiChatMessageRole;
  content: string;
  name?: string;
  tool_call_id?: string;
  tool_calls?: AiToolCall[];
}

export type RemoteLLMEvent =
  | { event: 'token'; data: { delta: string } }
  | { event: 'tool_call'; data: { tool_calls: AiToolCall[]; raw_output?: string } }
  | { event: 'done'; data: { finish_reason: string; content?: string; latency_sec?: number } }
  | { event: 'error'; data: { detail: string } };

export function getLLMServiceUrl(): string {
  return (process.env.LLM_SERVICE_URL || '').trim().replace(/\/+$/, '');
}

export function getLLMApiKey(): string {
  return (process.env.LLM_API_KEY || process.env.AI_API_KEY || '').trim();
}

export function getLLMProvider(): LLMProviderType {
  const raw = (process.env.LLM_PROVIDER || 'openai-compatible').trim().toLowerCase();
  if (raw === 'custom-fastapi' || raw === 'colab-fastapi' || raw === 'fastapi') {
    return 'custom-fastapi';
  }
  return 'openai-compatible';
}

export function getLLMModelName(): string {
  return (process.env.LLM_MODEL_NAME || 'workloop').trim();
}

export function shouldSkipLLMHealthProbe(): boolean {
  const raw = (process.env.LLM_SKIP_HEALTH_PROBE || '').trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes';
}

export function getServerDefaultLlmConfig(): ResolvedLlmConfig | null {
  const baseUrl = getLLMServiceUrl();
  if (!baseUrl) {
    return null;
  }
  return {
    source: 'server',
    provider: getLLMProvider(),
    providerLabel: 'Workloop Server',
    baseUrl,
    apiKey: getLLMApiKey(),
    modelName: getLLMModelName(),
    skipHealthProbe: shouldSkipLLMHealthProbe(),
  };
}

/**
 * Resolves OpenAI-compatible `/chat/completions` and `/models` endpoints across root URLs,
 * `/v1`, `/api/v1`, `/openai/v1`, and Gemini's `/v1beta/openai` base paths.
 */
export function resolveOpenAICompatibleEndpoint(
  baseUrl: string,
  path: 'chat/completions' | 'models',
): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (!clean) {
    return `/${path}`;
  }

  if (clean.endsWith('/chat/completions')) {
    return path === 'chat/completions'
      ? clean
      : `${clean.slice(0, -'/chat/completions'.length)}/models`;
  }

  const versionedOrOpenAiBase = /\/(?:v\d+[a-z0-9]*(?:\/openai)?|openai)$/i;
  if (versionedOrOpenAiBase.test(clean)) {
    return `${clean}/${path}`;
  }

  return `${clean}/v1/${path}`;
}

function buildLLMHeaders(
  config?: Pick<ResolvedLlmConfig, 'provider' | 'apiKey'> | null,
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream, application/json',
  };
  const apiKey = (config?.apiKey ?? getLLMApiKey()).trim();
  const provider = config?.provider ?? getLLMProvider();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
    if (provider === 'custom-fastapi') {
      headers['X-API-Key'] = apiKey;
    }
  }
  return headers;
}

export interface CheckLLMHealthOptions {
  config?: ResolvedLlmConfig | null;
  forceProbe?: boolean;
  meta?: Partial<AiHealthDto>;
}

export async function checkLLMHealth(options?: CheckLLMHealthOptions): Promise<AiHealthDto> {
  const config =
    options && 'config' in options ? (options.config ?? null) : getServerDefaultLlmConfig();
  const meta = options?.meta ?? {};
  const provider = config?.provider ?? getLLMProvider();

  if (!config || !config.baseUrl) {
    return {
      status: 'unconfigured',
      provider,
      model: null,
      adapter: null,
      availableAdapters: [],
      device: null,
      dtype: null,
      latencyMs: null,
      source: config?.source ?? 'server',
      ...meta,
    };
  }

  const baseUrl = config.baseUrl;
  const targetModel = config.modelName;

  if (config.skipHealthProbe && !options?.forceProbe) {
    return {
      status: 'standby',
      provider,
      model: targetModel,
      adapter: config.source === 'byok' ? config.providerLabel : targetModel,
      availableAdapters: [targetModel],
      device: config.source === 'byok' ? (config.preset ?? 'byok') : 'serverless',
      dtype: null,
      latencyMs: 0,
      source: config.source,
      ...meta,
    };
  }

  const headers = buildLLMHeaders(config);
  const started = Date.now();

  try {
    if (provider === 'openai-compatible') {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(resolveOpenAICompatibleEndpoint(baseUrl, 'models'), {
        method: 'GET',
        headers: { ...headers, Accept: 'application/json' },
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const latencyMs = Date.now() - started;
        const data = (await response.json().catch(() => ({}))) as {
          data?: Array<{ id?: string }>;
        };
        const availableAdapters = (data.data ?? [])
          .map((item) => item.id)
          .filter((id): id is string => typeof id === 'string' && id.length > 0);
        const matchedAdapter =
          config.source === 'byok'
            ? config.providerLabel
            : availableAdapters.includes(targetModel)
              ? targetModel
              : (availableAdapters[0] ?? targetModel);

        return {
          status: 'online',
          provider,
          model: targetModel,
          adapter: matchedAdapter,
          availableAdapters:
            config.source === 'byok' ? [targetModel] : availableAdapters,
          device: config.source === 'byok' ? (config.preset ?? 'byok') : 'vllm-openai',
          dtype: null,
          latencyMs,
          source: config.source,
          ...meta,
        };
      }
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      headers: { ...headers, Accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timeoutId);

    const latencyMs = Date.now() - started;
    if (!response.ok) {
      return {
        status: 'offline',
        provider,
        model: null,
        adapter: null,
        availableAdapters: [],
        device: null,
        dtype: null,
        latencyMs,
        source: config.source,
        ...meta,
      };
    }

    const data = (await response.json().catch(() => ({}))) as {
      status?: string;
      model?: string;
      adapter?: string | null;
      adapters?: string[];
      loaded_adapters?: string[];
      device?: string | null;
      dtype?: string | null;
    };

    const availableAdapters = Array.isArray(data.adapters)
      ? data.adapters
      : Array.isArray(data.loaded_adapters)
        ? data.loaded_adapters
        : data.adapter
          ? [data.adapter]
          : [];

    const isOnline =
      data.status === 'ok' || (provider === 'openai-compatible' && response.status === 200);

    return {
      status: isOnline ? 'online' : 'offline',
      provider,
      model: data.model ?? targetModel,
      adapter: data.adapter ?? (availableAdapters.includes(targetModel) ? targetModel : null),
      availableAdapters,
      device: data.device ?? null,
      dtype: data.dtype ?? null,
      latencyMs,
      source: config.source,
      ...meta,
    };
  } catch {
    return {
      status: 'offline',
      provider,
      model: null,
      adapter: null,
      availableAdapters: [],
      device: null,
      dtype: null,
      latencyMs: Date.now() - started,
      source: config.source,
      ...meta,
    };
  }
}

export function isGoogleGeminiEndpoint(
  config: Pick<ResolvedLlmConfig, 'preset' | 'baseUrl'>,
): boolean {
  if (config.preset === 'gemini') {
    return true;
  }
  try {
    const parsed = new URL(config.baseUrl.trim());
    return parsed.hostname.toLowerCase() === 'generativelanguage.googleapis.com';
  } catch {
    return false;
  }
}

async function extractSafeErrorDetail(res: Response): Promise<string | null> {
  const raw = await res.text().catch(() => '');
  if (!raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as {
      error?: { message?: unknown } | string;
      message?: unknown;
    };
    const candidate =
      typeof parsed.error === 'string'
        ? parsed.error
        : parsed.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string'
          ? parsed.error.message
          : typeof parsed.message === 'string'
            ? parsed.message
            : raw;
    return candidate.replace(/\s+/g, ' ').trim().slice(0, 160) || null;
  } catch {
    return raw.replace(/\s+/g, ' ').trim().slice(0, 160) || null;
  }
}

/**
 * Tests connectivity and API key authentication against an OpenAI-compatible provider
 * without ever including credentials in returned messages.
 */
export async function testLlmConnection(
  config: ResolvedLlmConfig,
): Promise<AiConnectionTestResultDto> {
  const started = Date.now();
  const headers = buildLLMHeaders(config);

  const runFetch = async (url: string, init: RequestInit): Promise<Response> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    try {
      return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
    } finally {
      clearTimeout(timeoutId);
    }
  };

  try {
    const modelsRes = await runFetch(resolveOpenAICompatibleEndpoint(config.baseUrl, 'models'), {
      method: 'GET',
      headers: { ...headers, Accept: 'application/json' },
    });

    let shouldProbeCompletions = modelsRes.status === 404 || modelsRes.status === 405;

    if (modelsRes.ok) {
      const modelsPayload = (await modelsRes.json().catch(() => null)) as {
        data?: Array<{ id?: string }>;
      } | null;
      const catalog = Array.isArray(modelsPayload?.data) ? modelsPayload.data : [];
      if (catalog.length === 0) {
        return {
          ok: true,
          latencyMs: Date.now() - started,
          model: config.modelName,
          message: 'Connected successfully',
        };
      }
      const hasModel = catalog.some(
        (item) => item.id === config.modelName || item.id === `models/${config.modelName}`,
      );
      if (hasModel) {
        return {
          ok: true,
          latencyMs: Date.now() - started,
          model: config.modelName,
          message: 'Connected successfully',
        };
      }
      shouldProbeCompletions = true;
    }

    if (modelsRes.status === 401 || modelsRes.status === 403) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        model: config.modelName,
        message: 'Authentication failed (invalid API key)',
      };
    }

    if (shouldProbeCompletions) {
      const chatRes = await runFetch(
        resolveOpenAICompatibleEndpoint(config.baseUrl, 'chat/completions'),
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: config.modelName,
            messages: [{ role: 'user', content: 'Reply OK' }],
            max_tokens: 16,
            stream: false,
          }),
        },
      );

      if (chatRes.ok) {
        return {
          ok: true,
          latencyMs: Date.now() - started,
          model: config.modelName,
          message: 'Connected successfully',
        };
      }
      if (chatRes.status === 401 || chatRes.status === 403) {
        return {
          ok: false,
          latencyMs: Date.now() - started,
          model: config.modelName,
          message: 'Authentication failed (invalid API key)',
        };
      }
      const detail = await extractSafeErrorDetail(chatRes);
      return {
        ok: false,
        latencyMs: Date.now() - started,
        model: config.modelName,
        message: detail
          ? `Connection failed (${chatRes.status}): ${detail}`
          : `Connection failed (${chatRes.status})`,
      };
    }

    const detail = await extractSafeErrorDetail(modelsRes);
    return {
      ok: false,
      latencyMs: Date.now() - started,
      model: config.modelName,
      message: detail
        ? `Connection failed (${modelsRes.status}): ${detail}`
        : `Connection failed (${modelsRes.status})`,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      latencyMs: Date.now() - started,
      model: config.modelName,
      message: isAbort
        ? 'Connection timed out (10s)'
        : 'Unable to reach provider endpoint',
    };
  }
}

export function formatOpenAICompatibleMessages(
  messages: LlmWireMessage[],
): Array<Record<string, unknown>> {
  const formatted: Array<Record<string, unknown>> = [];
  const pendingToolCallIds: string[] = [];

  for (const msg of messages) {
    if (msg.role === 'assistant' && msg.tool_calls && msg.tool_calls.length > 0) {
      pendingToolCallIds.length = 0;
      const normalizedToolCalls = msg.tool_calls.map((tc, idx) => {
        const callId = tc.id || `call_${idx + 1}`;
        pendingToolCallIds.push(callId);
        const args = tc.function.arguments;
        return {
          id: callId,
          type: 'function',
          function: {
            name: tc.function.name,
            arguments: typeof args === 'string' ? args : JSON.stringify(args ?? {}),
          },
          ...(tc.extra_content && typeof tc.extra_content === 'object'
            ? { extra_content: tc.extra_content }
            : {}),
        };
      });
      formatted.push({
        role: 'assistant',
        content: msg.content || '',
        tool_calls: normalizedToolCalls,
      });
    } else if (msg.role === 'tool') {
      const callId = msg.tool_call_id || pendingToolCallIds.shift() || 'call_1';
      formatted.push({
        role: 'tool',
        name: msg.name,
        tool_call_id: callId,
        content: msg.content,
      });
    } else {
      formatted.push({
        role: msg.role,
        content: msg.content,
      });
    }
  }

  return formatted;
}

/**
 * Qwen2.5's Jinja template applies `| tojson`, so arguments MUST remain a plain object
 * (never a pre-serialized JSON string) when forwarding to custom-fastapi.
 */
function formatQwenFastApiMessages(messages: LlmWireMessage[]): Array<Record<string, unknown>> {
  return messages.map((msg) => {
    if (msg.role === 'assistant' && msg.tool_calls && msg.tool_calls.length > 0) {
      return {
        role: 'assistant',
        content: msg.content || '',
        tool_calls: msg.tool_calls.map((tc, idx) => ({
          id: tc.id || `call_${idx + 1}`,
          type: 'function',
          function: {
            name: tc.function.name,
            arguments:
              tc.function.arguments &&
              typeof tc.function.arguments === 'object' &&
              !Array.isArray(tc.function.arguments)
                ? tc.function.arguments
                : {},
          },
        })),
      };
    }

    if (msg.role === 'tool') {
      return {
        role: 'tool',
        name: msg.name,
        content: msg.content,
      };
    }

    return {
      role: msg.role,
      content: msg.content,
    };
  });
}

function createAbortError(): Error {
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function* streamOpenAICompatibleChat(
  config: ResolvedLlmConfig,
  messages: LlmWireMessage[],
  options: { maxNewTokens?: number; temperature?: number; signal?: AbortSignal },
): AsyncGenerator<RemoteLLMEvent, void, unknown> {
  const endpoint = resolveOpenAICompatibleEndpoint(config.baseUrl, 'chat/completions');
  const isGemini = isGoogleGeminiEndpoint(config);
  const requestBody: Record<string, unknown> = {
    model: config.modelName,
    messages: formatOpenAICompatibleMessages(messages),
    tools: WORKLOOP_TOOL_SCHEMAS,
    tool_choice: 'auto',
    stream: true,
    max_tokens: isGemini
      ? Math.max(options.maxNewTokens ?? 768, 2048)
      : (options.maxNewTokens ?? 768),
  };
  // Gemini 3.6+/4 deprecates temperature and supports reasoning_effort to bound thinking tokens.
  if (isGemini) {
    requestBody.reasoning_effort = 'low';
  } else {
    requestBody.temperature = options.temperature ?? 0.0;
  }

  const headers = buildLLMHeaders(config);
  const bodyJson = JSON.stringify(requestBody);
  const retryDelaysMs = [1000, 2500];
  let response: Response | null = null;

  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: bodyJson,
      signal: options.signal,
      cache: 'no-store',
    });

    if (response.status !== 503 || attempt === retryDelaysMs.length) {
      break;
    }

    await response.body?.cancel().catch(() => {});
    await waitWithAbort(retryDelaysMs[attempt], options.signal);
  }

  if (!response) {
    throw new Error('OpenAI-compatible LLM request failed without a response');
  }

  if (!response.ok) {
    const detailText = await extractSafeErrorDetail(response);
    throw new Error(
      detailText
        ? `OpenAI-compatible LLM error (${response.status}): ${detailText}`
        : `OpenAI-compatible LLM error (${response.status})`,
    );
  }

  if (!response.body) {
    throw new Error('OpenAI-compatible LLM returned an empty stream body');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let sseBuffer = '';
  let rawText = '';
  const suppression = createToolCallSuppressionFilter();

  const toolCallAccumulators = new Map<
    number,
    {
      id: string;
      name: string;
      argumentsText: string;
      extraContent?: Record<string, unknown>;
    }
  >();

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      sseBuffer += decoder.decode(value, { stream: true });
      const { events, remaining } = parseSSEFrames(sseBuffer);
      sseBuffer = remaining;

      for (const evt of events) {
        const trimmedData = evt.data.trim();
        if (!trimmedData || trimmedData === '[DONE]') {
          continue;
        }

        let chunk: {
          error?: { message?: string };
          choices?: Array<{
            delta?: {
              content?: string | null;
              tool_calls?: Array<{
                index?: number;
                id?: string;
                function?: { name?: string; arguments?: string };
                extra_content?: Record<string, unknown>;
              }>;
            };
            finish_reason?: string | null;
          }>;
        };
        try {
          chunk = JSON.parse(trimmedData) as typeof chunk;
        } catch {
          continue;
        }

        if (chunk.error?.message) {
          yield { event: 'error', data: { detail: chunk.error.message } };
          return;
        }

        const choice = chunk.choices?.[0];
        if (!choice) continue;

        const deltaToolCalls = choice.delta?.tool_calls;
        if (Array.isArray(deltaToolCalls) && deltaToolCalls.length > 0) {
          for (const tcDelta of deltaToolCalls) {
            const idx = typeof tcDelta.index === 'number' ? tcDelta.index : 0;
            const existing = toolCallAccumulators.get(idx) ?? {
              id: tcDelta.id || `call_${idx + 1}`,
              name: '',
              argumentsText: '',
            };
            if (tcDelta.id) existing.id = tcDelta.id;
            if (tcDelta.function?.name) existing.name += tcDelta.function.name;
            if (tcDelta.function?.arguments) {
              existing.argumentsText += tcDelta.function.arguments;
            }
            if (tcDelta.extra_content && typeof tcDelta.extra_content === 'object') {
              existing.extraContent = tcDelta.extra_content;
            }
            toolCallAccumulators.set(idx, existing);
          }
        }

        const deltaContent = choice.delta?.content;
        if (typeof deltaContent === 'string' && deltaContent.length > 0) {
          rawText += deltaContent;
          const safeDelta = suppression.push(deltaContent);
          if (safeDelta) {
            yield { event: 'token', data: { delta: safeDelta } };
          }
        }
      }
    }

    const tail = suppression.flush();
    if (tail && toolCallAccumulators.size === 0) {
      yield { event: 'token', data: { delta: tail } };
    }

    const structuredToolCalls: AiToolCall[] = [];
    for (const acc of toolCallAccumulators.values()) {
      if (!acc.name.trim()) continue;
      let parsedArgs: Record<string, unknown> = {};
      if (acc.argumentsText.trim()) {
        try {
          const decoded = JSON.parse(acc.argumentsText) as unknown;
          if (decoded && typeof decoded === 'object' && !Array.isArray(decoded)) {
            parsedArgs = decoded as Record<string, unknown>;
          }
        } catch {
          parsedArgs = {};
        }
      }
      structuredToolCalls.push({
        id: acc.id,
        type: 'function',
        function: {
          name: acc.name.trim(),
          arguments: parsedArgs,
        },
        ...(acc.extraContent ? { extra_content: acc.extraContent } : {}),
      });
    }

    const xmlToolCalls = structuredToolCalls.length === 0 ? parseToolCalls(rawText) : [];
    const finalToolCalls = structuredToolCalls.length > 0 ? structuredToolCalls : xmlToolCalls;

    if (finalToolCalls.length > 0) {
      yield {
        event: 'tool_call',
        data: {
          tool_calls: finalToolCalls,
          raw_output: rawText.trim() || undefined,
        },
      };
      yield {
        event: 'done',
        data: {
          finish_reason: 'tool_calls',
          content: stripToolCallBlocks(rawText),
        },
      };
    } else {
      yield {
        event: 'done',
        data: {
          finish_reason: 'stop',
          content: rawText.trim(),
        },
      };
    }
  } finally {
    reader.releaseLock();
  }
}

export async function* streamLLMChat(
  messages: LlmWireMessage[],
  options: {
    maxNewTokens?: number;
    temperature?: number;
    signal?: AbortSignal;
    config?: ResolvedLlmConfig;
  } = {},
): AsyncGenerator<RemoteLLMEvent, void, unknown> {
  const resolvedConfig = options.config ?? getServerDefaultLlmConfig();
  if (!resolvedConfig || !resolvedConfig.baseUrl) {
    throw new Error('LLM_SERVICE_URL is not configured');
  }

  if (resolvedConfig.provider === 'openai-compatible') {
    yield* streamOpenAICompatibleChat(resolvedConfig, messages, options);
    return;
  }

  const response = await fetch(`${resolvedConfig.baseUrl}/chat`, {
    method: 'POST',
    headers: buildLLMHeaders(resolvedConfig),
    body: JSON.stringify({
      adapter: resolvedConfig.modelName,
      model: resolvedConfig.modelName,
      messages: formatQwenFastApiMessages(messages),
      tools: WORKLOOP_TOOL_SCHEMAS,
      stream: true,
      max_new_tokens: options.maxNewTokens ?? 768,
      temperature: options.temperature ?? 0.0,
    }),
    signal: options.signal,
    cache: 'no-store',
  });

  if (!response.ok) {
    const detailText = await response.text().catch(() => '');
    throw new Error(`LLM service error (${response.status}): ${detailText.slice(0, 300)}`);
  }

  if (!response.body) {
    throw new Error('LLM service returned an empty stream body');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let rawText = '';
  let sawToolCallEvent = false;
  const suppression = createToolCallSuppressionFilter();

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const { events, remaining } = parseSSEFrames(buffer);
      buffer = remaining;

      for (const evt of events) {
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(evt.data) as Record<string, unknown>;
        } catch {
          continue;
        }

        if (evt.event === 'token' && typeof parsed.delta === 'string') {
          rawText += parsed.delta;
          const safeDelta = suppression.push(parsed.delta);
          if (safeDelta) {
            yield { event: 'token', data: { delta: safeDelta } };
          }
        } else if (evt.event === 'tool_call' && Array.isArray(parsed.tool_calls)) {
          sawToolCallEvent = true;
          yield {
            event: 'tool_call',
            data: {
              tool_calls: parsed.tool_calls as AiToolCall[],
              raw_output: typeof parsed.raw_output === 'string' ? parsed.raw_output : undefined,
            },
          };
        } else if (evt.event === 'done') {
          const tail = suppression.flush();
          if (tail && !sawToolCallEvent) {
            yield { event: 'token', data: { delta: tail } };
          }

          if (!sawToolCallEvent) {
            const fallbackCalls = parseToolCalls(rawText);
            if (fallbackCalls.length > 0) {
              sawToolCallEvent = true;
              yield {
                event: 'tool_call',
                data: { tool_calls: fallbackCalls, raw_output: rawText.trim() },
              };
            }
          }

          const rawContent = typeof parsed.content === 'string' ? parsed.content : rawText.trim();
          yield {
            event: 'done',
            data: {
              finish_reason:
                typeof parsed.finish_reason === 'string' ? parsed.finish_reason : 'stop',
              content: stripToolCallBlocks(rawContent),
              latency_sec:
                typeof parsed.latency_sec === 'number' ? parsed.latency_sec : undefined,
            },
          };
        } else if (evt.event === 'error') {
          yield {
            event: 'error',
            data: {
              detail:
                typeof parsed.detail === 'string' ? parsed.detail : 'Unknown LLM stream error',
            },
          };
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
