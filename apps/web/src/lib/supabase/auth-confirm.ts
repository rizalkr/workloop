import type { EmailOtpType } from '@supabase/supabase-js';

export const DEFAULT_AUTH_REDIRECT = '/today';
export const RECOVERY_AUTH_REDIRECT = '/reset-password';

export type AuthConfirmErrorCode = 'expired' | 'invalid_link' | 'confirm_failed';

const EMAIL_OTP_TYPES: ReadonlySet<EmailOtpType> = new Set([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;

export function parseEmailOtpType(raw: string | null): EmailOtpType | null {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return null;
  }
  return EMAIL_OTP_TYPES.has(trimmed as EmailOtpType) ? (trimmed as EmailOtpType) : null;
}

export function sanitizeNextPath(raw: string | null, fallback = DEFAULT_AUTH_REDIRECT): string {
  const trimmed = raw?.trim();
  if (
    !trimmed ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    CONTROL_CHAR_PATTERN.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, 'https://workloop.local');
    if (parsed.origin !== 'https://workloop.local' || !parsed.pathname.startsWith('/')) {
      return fallback;
    }

    if (parsed.pathname === '/auth/confirm' || parsed.pathname.startsWith('/auth/confirm/')) {
      return fallback;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function resolveAuthConfirmRedirect(
  nextRaw: string | null,
  type: EmailOtpType | null,
): string {
  if (type === 'recovery') {
    return RECOVERY_AUTH_REDIRECT;
  }
  return sanitizeNextPath(nextRaw, DEFAULT_AUTH_REDIRECT);
}

export function classifyAuthConfirmError(
  code?: string | null,
  message?: string | null,
): AuthConfirmErrorCode {
  const normalizedCode = code?.trim().toLowerCase() ?? '';
  const normalizedMessage = message?.trim().toLowerCase() ?? '';

  if (normalizedCode === 'otp_expired' || normalizedMessage.includes('expired')) {
    return 'expired';
  }

  return 'confirm_failed';
}

export function buildLoginErrorPath(code: AuthConfirmErrorCode): string {
  return `/login?auth_error=${code}`;
}
