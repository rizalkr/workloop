import 'server-only';

import type { AiChatMessageRole, AiHealthDto, AiToolCall } from '@workloop/shared';
import { WORKLOOP_TOOL_SCHEMAS } from './prompts';
import {
  createToolCallSuppressionFilter,
  parseSSEFrames,
  parseToolCalls,
  stripToolCallBlocks,
} from './stream-utils';

export type LLMProviderType = 'openai-compatible' | 'custom-fastapi';

export interface LlmWireMessage {
  role: AiChatMessageRole;
  content: string;
  name?: string;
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

function buildLLMHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream, application/json',
  };
  const apiKey = getLLMApiKey();
  if (apiKey) {
    headers['X-API-Key'] = apiKey;
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

export async function checkLLMHealth(): Promise<AiHealthDto> {
  const baseUrl = getLLMServiceUrl();
  const provider = getLLMProvider();
  const targetModel = getLLMModelName();

  if (!baseUrl) {
    return {
      status: 'unconfigured',
      provider,
      model: null,
      adapter: null,
      availableAdapters: [],
      device: null,
      dtype: null,
      latencyMs: null,
    };
  }

  if (shouldSkipLLMHealthProbe()) {
    return {
      status: 'standby',
      provider,
      model: targetModel,
      adapter: targetModel,
      availableAdapters: [targetModel],
      device: 'serverless',
      dtype: null,
      latencyMs: 0,
    };
  }

  const headers = buildLLMHeaders();
  const started = Date.now();

  try {
    if (provider === 'openai-compatible') {
      const normalizedBase = baseUrl.replace(/\/v1$/, '');
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(`${normalizedBase}/v1/models`, {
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
        const matchedAdapter = availableAdapters.includes(targetModel)
          ? targetModel
          : (availableAdapters[0] ?? targetModel);

        return {
          status: 'online',
          provider,
          model: matchedAdapter,
          adapter: matchedAdapter,
          availableAdapters,
          device: 'vllm-openai',
          dtype: null,
          latencyMs,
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
    };
  }
}

function formatOpenAICompatibleMessages(
  messages: LlmWireMessage[],
): Array<Record<string, unknown>> {
  const formatted: Array<Record<string, unknown>> = [];
  let lastToolCallId = 'call_1';

  for (const msg of messages) {
    if (msg.role === 'assistant' && msg.tool_calls && msg.tool_calls.length > 0) {
      const normalizedToolCalls = msg.tool_calls.map((tc, idx) => {
        const callId = tc.id || `call_${idx + 1}`;
        lastToolCallId = callId;
        const args = tc.function.arguments;
        return {
          id: callId,
          type: 'function',
          function: {
            name: tc.function.name,
            arguments: typeof args === 'string' ? args : JSON.stringify(args ?? {}),
          },
        };
      });
      formatted.push({
        role: 'assistant',
        content: msg.content || '',
        tool_calls: normalizedToolCalls,
      });
    } else if (msg.role === 'tool') {
      formatted.push({
        role: 'tool',
        name: msg.name,
        tool_call_id: lastToolCallId,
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

async function* streamOpenAICompatibleChat(
  baseUrl: string,
  messages: LlmWireMessage[],
  options: { maxNewTokens?: number; temperature?: number; signal?: AbortSignal },
): AsyncGenerator<RemoteLLMEvent, void, unknown> {
  const endpoint = baseUrl.endsWith('/v1')
    ? `${baseUrl}/chat/completions`
    : `${baseUrl}/v1/chat/completions`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: buildLLMHeaders(),
    body: JSON.stringify({
      model: getLLMModelName(),
      messages: formatOpenAICompatibleMessages(messages),
      tools: WORKLOOP_TOOL_SCHEMAS,
      tool_choice: 'auto',
      stream: true,
      max_tokens: options.maxNewTokens ?? 768,
      temperature: options.temperature ?? 0.0,
    }),
    signal: options.signal,
    cache: 'no-store',
  });

  if (!response.ok) {
    const detailText = await response.text().catch(() => '');
    throw new Error(`OpenAI-compatible LLM error (${response.status}): ${detailText.slice(0, 300)}`);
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
    { id: string; name: string; argumentsText: string }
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
  options: { maxNewTokens?: number; temperature?: number; signal?: AbortSignal } = {},
): AsyncGenerator<RemoteLLMEvent, void, unknown> {
  const baseUrl = getLLMServiceUrl();
  if (!baseUrl) {
    throw new Error('LLM_SERVICE_URL is not configured');
  }

  if (getLLMProvider() === 'openai-compatible') {
    yield* streamOpenAICompatibleChat(baseUrl, messages, options);
    return;
  }

  const modelName = getLLMModelName();
  const response = await fetch(`${baseUrl}/chat`, {
    method: 'POST',
    headers: buildLLMHeaders(),
    body: JSON.stringify({
      adapter: modelName,
      model: modelName,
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
