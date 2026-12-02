import { z } from 'zod';

export class WorkloopApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'WorkloopApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isWorkloopApiError(error: unknown): error is WorkloopApiError {
  return error instanceof WorkloopApiError;
}

export interface WorkloopClientOptions {
  baseUrl?: string;
  accessToken?: string;
  getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>;
  credentials?: RequestCredentials;
  headers?: Record<string, string>;
  fetch?: typeof fetch;
  validateResponses?: boolean;
}

export type QueryParams = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions<TResponse = unknown> {
  query?: QueryParams;
  body?: unknown;
  inputSchema?: z.ZodTypeAny;
  responseSchema?: z.ZodType<TResponse>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface SseEventFrame {
  event: string;
  data: unknown;
}

const errorEnvelopeSchema = z.object({
  ok: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

const successEnvelopeSchema = z.object({
  ok: z.literal(true),
  data: z.unknown(),
});

function buildUrl(baseUrl: string, path: string, query?: QueryParams): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const urlBase = `${normalizedBase}${normalizedPath}`;

  if (!query) {
    return urlBase;
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }

  const qs = params.toString();
  return qs ? `${urlBase}?${qs}` : urlBase;
}

function hasHeader(headers: Record<string, string>, targetName: string): boolean {
  const lower = targetName.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === lower);
}

async function resolveHeaders(
  options: WorkloopClientOptions,
  reqHeaders: Record<string, string> | undefined,
  hasBody: boolean,
  acceptHeader?: string,
): Promise<Record<string, string>> {
  const merged: Record<string, string> = {
    ...(options.headers ?? {}),
    ...(reqHeaders ?? {}),
  };

  if (!hasHeader(merged, 'authorization')) {
    const dynamicToken = options.getAccessToken ? await options.getAccessToken() : undefined;
    const token = dynamicToken?.trim() || options.accessToken?.trim();
    if (token) {
      merged.Authorization = `Bearer ${token}`;
    }
  }

  if (hasBody && !hasHeader(merged, 'content-type')) {
    merged['Content-Type'] = 'application/json';
  }

  if (acceptHeader && !hasHeader(merged, 'accept')) {
    merged.Accept = acceptHeader;
  }

  return merged;
}

function validateInputBody(body: unknown, inputSchema?: z.ZodTypeAny): unknown {
  if (!inputSchema) return body;
  const parsed = inputSchema.safeParse(body);
  if (!parsed.success) {
    throw new WorkloopApiError(
      400,
      'VALIDATION_ERROR',
      'Request validation failed',
      parsed.error.flatten(),
    );
  }
  return parsed.data;
}

async function parseErrorResponse(response: Response): Promise<WorkloopApiError> {
  const rawText = await response.text().catch(() => '');
  if (rawText) {
    try {
      const json: unknown = JSON.parse(rawText);
      const parsedError = errorEnvelopeSchema.safeParse(json);
      if (parsedError.success) {
        return new WorkloopApiError(
          response.status,
          parsedError.data.error.code,
          parsedError.data.error.message,
          parsedError.data.error.details,
        );
      }
    } catch {
      // Fall back to generic HTTP error when body is not JSON.
    }
  }

  return new WorkloopApiError(
    response.status,
    'HTTP_ERROR',
    response.statusText || `HTTP ${response.status}`,
  );
}

function parseSseBlock(block: string): SseEventFrame | null {
  if (!block.trim()) return null;

  let eventName = 'message';
  const dataLines: string[] = [];

  for (const line of block.split('\n')) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      eventName = line.slice('event:'.length).trim() || 'message';
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trimStart());
    }
  }

  if (dataLines.length === 0) return null;

  const rawData = dataLines.join('\n');
  let parsedData: unknown = rawData;
  try {
    parsedData = JSON.parse(rawData);
  } catch {
    // Keep raw string when SSE data is not JSON.
  }

  return { event: eventName, data: parsedData };
}

export function createHttpTransport(options: WorkloopClientOptions = {}) {
  const baseUrl = options.baseUrl ?? '';
  const validateResponses = options.validateResponses ?? true;

  function getFetch(): typeof fetch {
    const fn = options.fetch ?? globalThis.fetch;
    if (!fn) {
      throw new WorkloopApiError(500, 'FETCH_UNAVAILABLE', 'Global fetch is unavailable');
    }
    return fn;
  }

  async function request<T>(
    method: string,
    path: string,
    reqOptions: RequestOptions<T> = {},
  ): Promise<T> {
    const hasBody = reqOptions.body !== undefined;
    const validatedBody = hasBody ? validateInputBody(reqOptions.body, reqOptions.inputSchema) : undefined;
    const url = buildUrl(baseUrl, path, reqOptions.query);
    const headers = await resolveHeaders(options, reqOptions.headers, hasBody, 'application/json');

    const response = await getFetch()(url, {
      method,
      headers,
      body: hasBody ? JSON.stringify(validatedBody) : undefined,
      credentials: options.credentials,
      signal: reqOptions.signal,
    });

    if (!response.ok) {
      throw await parseErrorResponse(response);
    }

    const rawText = await response.text().catch(() => '');
    let parsedJson: unknown;
    try {
      parsedJson = rawText ? JSON.parse(rawText) : null;
    } catch {
      throw new WorkloopApiError(
        response.status,
        'INVALID_RESPONSE',
        'Failed to parse JSON response',
      );
    }

    const errorEnvelope = errorEnvelopeSchema.safeParse(parsedJson);
    if (errorEnvelope.success) {
      throw new WorkloopApiError(
        response.status,
        errorEnvelope.data.error.code,
        errorEnvelope.data.error.message,
        errorEnvelope.data.error.details,
      );
    }

    const successEnvelope = successEnvelopeSchema.safeParse(parsedJson);
    if (!successEnvelope.success) {
      throw new WorkloopApiError(
        response.status,
        'INVALID_RESPONSE',
        'Response did not match Workloop API envelope',
      );
    }

    const data = successEnvelope.data.data;
    if (validateResponses && reqOptions.responseSchema) {
      const validated = reqOptions.responseSchema.safeParse(data);
      if (!validated.success) {
        throw new WorkloopApiError(
          response.status,
          'INVALID_RESPONSE',
          'Response validation failed',
          validated.error.flatten(),
        );
      }
      return validated.data;
    }

    return data as T;
  }

  async function* streamSSE(
    method: string,
    path: string,
    reqOptions: Omit<RequestOptions<never>, 'responseSchema'> = {},
  ): AsyncGenerator<SseEventFrame, void, undefined> {
    const hasBody = reqOptions.body !== undefined;
    const validatedBody = hasBody ? validateInputBody(reqOptions.body, reqOptions.inputSchema) : undefined;
    const url = buildUrl(baseUrl, path, reqOptions.query);
    const headers = await resolveHeaders(options, reqOptions.headers, hasBody, 'text/event-stream');

    const response = await getFetch()(url, {
      method,
      headers,
      body: hasBody ? JSON.stringify(validatedBody) : undefined,
      credentials: options.credentials,
      signal: reqOptions.signal,
    });

    if (!response.ok) {
      throw await parseErrorResponse(response);
    }

    if (!response.body) {
      throw new WorkloopApiError(response.status, 'INVALID_RESPONSE', 'SSE response body is empty');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

        let boundary = buffer.indexOf('\n\n');
        while (boundary !== -1) {
          const block = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const frame = parseSseBlock(block);
          if (frame) yield frame;
          boundary = buffer.indexOf('\n\n');
        }
      }

      buffer += decoder.decode().replace(/\r\n/g, '\n');
      for (const trailing of buffer.split('\n\n')) {
        const frame = parseSseBlock(trailing);
        if (frame) yield frame;
      }
    } finally {
      reader.releaseLock();
    }
  }

  return {
    request,
    streamSSE,
  };
}
