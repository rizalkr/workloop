import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { fail, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { getConfiguredEmailProvider, sendTransactionalEmailWithResult } from '@/lib/mailer';
import { resolveOwnerEmail } from '@/lib/notifications';

export async function POST(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request);
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const provider = getConfiguredEmailProvider();
    if (!provider) {
      return fail(
        'EMAIL_UNCONFIGURED',
        'Transactional email provider (RESEND_API_KEY or BREVO_API_KEY) is not configured',
        503,
      );
    }

    const ownerEmail = await resolveOwnerEmail(getDb(), ownerId);
    if (!ownerEmail) {
      return fail(
        'NO_OWNER_EMAIL',
        'No owner email address found. Set WORKLOOP_OWNER_EMAIL or sign in with an email account.',
        400,
      );
    }

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000').replace(/\/$/, '');
    const result = await sendTransactionalEmailWithResult({
      to: ownerEmail,
      subject: '[Workloop] Test Email Notification',
      heading: 'Workloop Test Email',
      body: 'Transactional email notifications are configured and working on your Workloop workspace.',
      ctaLabel: 'Open Settings',
      ctaUrl: `${baseUrl}/settings`,
    });

    if (!result.ok) {
      return fail('EMAIL_SEND_FAILED', result.error || 'Email provider rejected the test message', 502);
    }

    return ok({ provider, to: ownerEmail });
  } catch (error) {
    return authErrorResponse(error);
  }
}
