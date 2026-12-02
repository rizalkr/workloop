import 'server-only';

import { emitOpsAlert, reportError } from './observability';

export type EmailProvider = 'resend' | 'brevo';

export interface EmailSendResult {
  ok: boolean;
  provider: EmailProvider | null;
  error?: string;
}

function extractProviderError(status: number, bodyText: string): string {
  const fallback = `Email provider returned HTTP ${status}`;
  if (!bodyText.trim()) return fallback;
  try {
    const parsed = JSON.parse(bodyText) as { message?: unknown; error?: unknown };
    const rawMsg =
      typeof parsed.message === 'string'
        ? parsed.message
        : typeof parsed.error === 'string'
          ? parsed.error
          : bodyText;
    return `${fallback}: ${rawMsg.trim()}`.slice(0, 240);
  } catch {
    return `${fallback}: ${bodyText.trim()}`.slice(0, 240);
  }
}

export function getConfiguredEmailProvider(): EmailProvider | null {
  const preferred = process.env.EMAIL_PROVIDER?.trim().toLowerCase();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const brevoKey = process.env.BREVO_API_KEY?.trim();

  if (preferred === 'resend' && resendKey) return 'resend';
  if (preferred === 'brevo' && brevoKey) return 'brevo';
  if (resendKey) return 'resend';
  if (brevoKey) return 'brevo';
  return null;
}

export function isMailerConfigured(): boolean {
  return Boolean(getConfiguredEmailProvider());
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildEmailHtml(params: {
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string | null;
}): string {
  const heading = escapeHtml(params.heading);
  const body = escapeHtml(params.body).replaceAll('\n', '<br />');
  const safeUrl =
    params.ctaUrl && /^https?:\/\//i.test(params.ctaUrl) ? escapeHtml(params.ctaUrl) : null;
  const ctaLabel = escapeHtml(params.ctaLabel || 'Open in Workloop');

  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#F8FAFC;font-family:Inter,system-ui,-apple-system,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;">
    <tr>
      <td style="padding:24px;">
        <p style="margin:0 0 12px;font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#4F46E5;">Workloop Notification</p>
        <h1 style="margin:0 0 12px;font-size:18px;line-height:1.4;font-weight:600;color:#0F172A;">${heading}</h1>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">${body}</p>
        ${
          safeUrl
            ? `<a href="${safeUrl}" style="display:inline-block;padding:10px 16px;border-radius:8px;background-color:#4F46E5;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;">${ctaLabel}</a>`
            : ''
        }
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendTransactionalEmailWithResult(params: {
  to: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string | null;
}): Promise<EmailSendResult> {
  const provider = getConfiguredEmailProvider();
  if (!provider) {
    return { ok: false, provider: null, error: 'Email mailer is not configured' };
  }

  const fromEmail = process.env.EMAIL_FROM?.trim() || 'notifications@workloop.local';
  const fromName = process.env.EMAIL_FROM_NAME?.trim() || 'Workloop';
  const html = buildEmailHtml(params);
  const text = params.ctaUrl ? `${params.heading}\n\n${params.body}\n\n${params.ctaUrl}` : `${params.heading}\n\n${params.body}`;

  try {
    if (provider === 'resend') {
      const apiKey = process.env.RESEND_API_KEY!.trim();
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${fromName} <${fromEmail}>`,
          to: [params.to],
          subject: params.subject,
          html,
          text,
        }),
      });
      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        const errMsg = extractProviderError(res.status, bodyText);
        void reportError(new Error(errMsg), {
          source: `mailer.${provider}`,
          metadata: { provider },
        });
        void emitOpsAlert({
          channel: 'email',
          key: provider,
          severity: 'error',
          title: `Transactional Email Failed (${provider})`,
          message: errMsg,
          metadata: { provider },
        });
        return { ok: false, provider, error: errMsg };
      }
      return { ok: true, provider };
    }

    const brevoKey = process.env.BREVO_API_KEY!.trim();
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: fromName, email: fromEmail },
        to: [{ email: params.to }],
        subject: params.subject,
        htmlContent: html,
        textContent: text,
      }),
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      const errMsg = extractProviderError(res.status, bodyText);
      void reportError(new Error(errMsg), {
        source: `mailer.${provider}`,
        metadata: { provider },
      });
      void emitOpsAlert({
        channel: 'email',
        key: provider,
        severity: 'error',
        title: `Transactional Email Failed (${provider})`,
        message: errMsg,
        metadata: { provider },
      });
      return { ok: false, provider, error: errMsg };
    }
    return { ok: true, provider };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message.slice(0, 240) : 'Unknown transport error';
    void reportError(error, {
      source: `mailer.${provider}`,
      metadata: { provider },
    });
    void emitOpsAlert({
      channel: 'email',
      key: provider,
      severity: 'error',
      title: `Transactional Email Failed (${provider})`,
      message: errMsg,
      metadata: { provider },
    });
    return { ok: false, provider, error: errMsg };
  }
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string | null;
}): Promise<boolean> {
  const result = await sendTransactionalEmailWithResult(params);
  return result.ok;
}
