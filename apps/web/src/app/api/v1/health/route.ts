import { isDatabaseConfigured } from '@/db';
import { ok } from '@/lib/api-response';
import { isLocalDevAuthEnabled } from '@/lib/auth';
import { isFcmServerConfigured } from '@/lib/fcm';
import { getConfiguredEmailProvider } from '@/lib/mailer';
import { isErrorTrackingConfigured, isOpsAlertingConfigured } from '@/lib/observability';
import { isR2Configured } from '@/lib/r2';
import {
  hasExplicitShareCookieSecret,
  isDistributedRateLimitConfigured,
} from '@/lib/share-links';
import { isSupabaseServerConfigured } from '@/lib/supabase/server';

export async function GET() {
  return ok({
    service: 'workloop-web',
    status: 'ok',
    timestamp: new Date().toISOString(),
    integrations: {
      database: isDatabaseConfigured(),
      supabaseAuth: isSupabaseServerConfigured(),
      localDevAuth: isLocalDevAuthEnabled(),
      cloudflareR2: isR2Configured(),
      fcmServer: isFcmServerConfigured(),
      emailMailer: getConfiguredEmailProvider(),
      cronSecret: Boolean(process.env.CRON_SECRET?.trim()),
      shareCookieSecret: hasExplicitShareCookieSecret(),
      distributedRateLimit: isDistributedRateLimitConfigured(),
      aiGateway: Boolean(process.env.LLM_SERVICE_URL?.trim()),
      errorTracking: isErrorTrackingConfigured(),
      opsAlerting: isOpsAlertingConfigured(),
    },
  });
}
