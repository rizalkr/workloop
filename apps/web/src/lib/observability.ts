export type OpsAlertChannel = 'cron' | 'fcm' | 'email' | 'r2' | 'app';
export type OpsAlertSeverity = 'warning' | 'error' | 'critical';

export interface ParsedSentryDsn {
  dsn: string;
  publicKey: string;
  projectId: string;
  envelopeUrl: string;
}

export interface ReportErrorContext {
  source: string;
  tags?: Record<string, string>;
  metadata?: Record<string, unknown>;
  level?: 'error' | 'warning' | 'fatal';
}

export interface EmitOpsAlertInput {
  channel: OpsAlertChannel;
  key: string;
  severity?: OpsAlertSeverity;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}

export interface EmitOpsAlertResult {
  delivered: boolean;
  throttled: boolean;
  webhookOk: boolean | null;
  emailOk: boolean | null;
}

const REDACTED_KEY_PATTERN = /pass|secret|token|key|auth|cookie|credential/i;
const DEFAULT_COOLDOWN_MS = 15 * 60 * 1000;
const MAX_COOLDOWN_ENTRIES = 500;
const MAX_STRING_LEN = 500;

const alertCooldowns = new Map<string, number>();

export function resetAlertCooldownsForTest(): void {
  alertCooldowns.clear();
}

export function parseSentryDsn(rawDsn: string | undefined | null): ParsedSentryDsn | null {
  const trimmed = rawDsn?.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.username) return null;

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length === 0) return null;

    const projectId = segments[segments.length - 1];
    if (!/^[A-Za-z0-9_-]+$/.test(projectId)) return null;

    const prefixSegments = segments.slice(0, -1);
    const prefixPath = prefixSegments.length > 0 ? `/${prefixSegments.join('/')}` : '';
    const envelopeUrl = `${parsed.origin}${prefixPath}/api/${projectId}/envelope/`;

    return {
      dsn: trimmed,
      publicKey: parsed.username,
      projectId,
      envelopeUrl,
    };
  } catch {
    return null;
  }
}

export function parseOpsWebhookUrl(rawUrl: string | undefined | null): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    const isLocalHost =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1';
    if (process.env.NODE_ENV !== 'production' && parsed.protocol === 'http:' && isLocalHost) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isErrorTrackingConfigured(): boolean {
  return Boolean(parseSentryDsn(process.env.SENTRY_DSN));
}

export function isOpsAlertingConfigured(): boolean {
  return Boolean(
    parseOpsWebhookUrl(process.env.OPS_ALERT_WEBHOOK_URL) || process.env.OPS_ALERT_EMAIL?.trim(),
  );
}

function sanitizeValue(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LEN ? `${value.slice(0, MAX_STRING_LEN)}...` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message.slice(0, MAX_STRING_LEN),
    };
  }
  if (depth >= 4) return '[Truncated]';

  if (typeof value === 'object') {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);

    if (Array.isArray(value)) {
      return value.slice(0, 50).map((item) => sanitizeValue(item, depth + 1, seen));
    }

    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (REDACTED_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeValue(v, depth + 1, seen);
      }
    }
    return out;
  }

  return String(value).slice(0, MAX_STRING_LEN);
}

export function sanitizeMetadata(
  meta: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  return sanitizeValue(meta, 0) as Record<string, unknown>;
}

function normalizeError(error: unknown): { name: string; message: string; stack?: string } {
  if (error instanceof Error) {
    return {
      name: error.name || 'Error',
      message: (error.message || 'Unknown error').slice(0, 1000),
      ...(error.stack ? { stack: error.stack.slice(0, 4000) } : {}),
    };
  }
  if (typeof error === 'string') {
    return { name: 'Error', message: error.slice(0, 1000) };
  }
  return { name: 'Error', message: 'Non-Error rejection' };
}

export function buildSentryEnvelope(
  dsn: ParsedSentryDsn,
  params: {
    errorInfo: { name: string; message: string; stack?: string };
    source: string;
    level: 'error' | 'warning' | 'fatal';
    tags?: Record<string, string>;
    metadata?: Record<string, unknown>;
  },
): string {
  const eventId = globalThis.crypto.randomUUID().replaceAll('-', '');
  const sentAt = new Date().toISOString();

  const header = JSON.stringify({
    event_id: eventId,
    sent_at: sentAt,
    dsn: dsn.dsn,
  });

  const itemHeader = JSON.stringify({ type: 'event' });
  const eventPayload = JSON.stringify({
    event_id: eventId,
    timestamp: Math.floor(Date.now() / 1000),
    platform: 'node',
    level: params.level,
    logger: params.source,
    environment: process.env.SENTRY_ENVIRONMENT?.trim() || process.env.NODE_ENV || 'development',
    ...(process.env.SENTRY_RELEASE?.trim() ? { release: process.env.SENTRY_RELEASE.trim() } : {}),
    exception: {
      values: [
        {
          type: params.errorInfo.name,
          value: params.errorInfo.message,
        },
      ],
    },
    tags: {
      service: 'workloop-web',
      source: params.source,
      ...(params.tags ?? {}),
    },
    ...(params.metadata ? { extra: params.metadata } : {}),
  });

  return `${header}\n${itemHeader}\n${eventPayload}`;
}

export async function reportError(error: unknown, context: ReportErrorContext): Promise<void> {
  const errorInfo = normalizeError(error);
  const level = context.level ?? 'error';
  const safeMetadata = sanitizeMetadata(context.metadata);

  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      service: 'workloop-web',
      source: context.source,
      error: errorInfo,
      ...(context.tags ? { tags: context.tags } : {}),
      ...(safeMetadata ? { metadata: safeMetadata } : {}),
    }),
  );

  const dsn = parseSentryDsn(process.env.SENTRY_DSN);
  if (!dsn) return;

  try {
    const envelope = buildSentryEnvelope(dsn, {
      errorInfo,
      source: context.source,
      level,
      tags: context.tags,
      metadata: safeMetadata,
    });

    await fetch(dsn.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=workloop/1.0, sentry_key=${dsn.publicKey}`,
      },
      body: envelope,
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Observability transport errors must never break application requests.
  }
}

function getAlertCooldownMs(): number {
  const raw = process.env.OPS_ALERT_COOLDOWN_MS?.trim();
  if (!raw) return DEFAULT_COOLDOWN_MS;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_COOLDOWN_MS;
}

function shouldThrottleAlert(cacheKey: string, nowMs: number, cooldownMs: number): boolean {
  if (cooldownMs <= 0) return false;
  const lastSentAt = alertCooldowns.get(cacheKey);
  if (lastSentAt !== undefined && nowMs - lastSentAt < cooldownMs) {
    return true;
  }

  if (alertCooldowns.size >= MAX_COOLDOWN_ENTRIES) {
    const oldestKey = alertCooldowns.keys().next().value;
    if (oldestKey !== undefined) {
      alertCooldowns.delete(oldestKey);
    }
  }
  alertCooldowns.set(cacheKey, nowMs);
  return false;
}

export async function emitOpsAlert(alert: EmitOpsAlertInput): Promise<EmitOpsAlertResult> {
  const severity: OpsAlertSeverity = alert.severity ?? 'error';
  const safeMetadata = sanitizeMetadata(alert.metadata);
  const timestamp = new Date().toISOString();
  const cacheKey = `${alert.channel}:${alert.key}`;
  const throttled = shouldThrottleAlert(cacheKey, Date.now(), getAlertCooldownMs());

  console.error(
    JSON.stringify({
      timestamp,
      kind: 'ops_alert',
      service: 'workloop-web',
      channel: alert.channel,
      key: alert.key,
      severity,
      title: alert.title,
      message: alert.message.slice(0, 1000),
      throttled,
      ...(safeMetadata ? { metadata: safeMetadata } : {}),
    }),
  );

  if (throttled) {
    return { delivered: false, throttled: true, webhookOk: null, emailOk: null };
  }

  let webhookOk: boolean | null = null;
  let emailOk: boolean | null = null;

  const webhookUrl = parseOpsWebhookUrl(process.env.OPS_ALERT_WEBHOOK_URL);
  if (webhookUrl) {
    const summaryLine = `[Workloop ${severity.toUpperCase()}] [${alert.channel}] ${alert.title}: ${alert.message.slice(0, 500)}`;
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: summaryLine,
          text: summaryLine,
          workloop: {
            service: 'workloop-web',
            channel: alert.channel,
            key: alert.key,
            severity,
            title: alert.title,
            message: alert.message.slice(0, 1000),
            metadata: safeMetadata ?? null,
            timestamp,
          },
        }),
        signal: AbortSignal.timeout(4000),
      });
      webhookOk = res.ok;
    } catch {
      webhookOk = false;
    }
  }

  const alertEmail = process.env.OPS_ALERT_EMAIL?.trim();
  // Never trigger transactional email alerts for email-channel outages to prevent recursion.
  if (alertEmail && alert.channel !== 'email') {
    try {
      const { isMailerConfigured, sendTransactionalEmailWithResult } = await import('./mailer');
      if (isMailerConfigured()) {
        const metaLines = safeMetadata ? `\n\nMetadata:\n${JSON.stringify(safeMetadata, null, 2)}` : '';
        const res = await sendTransactionalEmailWithResult({
          to: alertEmail,
          subject: `[Workloop Ops ${severity.toUpperCase()}] ${alert.title}`,
          heading: `${alert.title} (${alert.channel})`,
          body: `${alert.message}${metaLines}`,
          ctaLabel: 'Open Workloop Health',
          ctaUrl: process.env.NEXT_PUBLIC_APP_URL?.trim()
            ? `${process.env.NEXT_PUBLIC_APP_URL.trim().replace(/\/$/, '')}/api/v1/health`
            : null,
        });
        emailOk = res.ok;
      }
    } catch {
      emailOk = false;
    }
  }

  if (isErrorTrackingConfigured() && (severity === 'error' || severity === 'critical')) {
    await reportError(new Error(`${alert.title}: ${alert.message}`), {
      source: `ops_alert.${alert.channel}`,
      level: severity === 'critical' ? 'fatal' : 'error',
      tags: { channel: alert.channel, alertKey: alert.key, severity },
      metadata: safeMetadata,
    });
  }

  return {
    delivered: Boolean(webhookOk || emailOk),
    throttled: false,
    webhookOk,
    emailOk,
  };
}
