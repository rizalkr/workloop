import { isDatabaseConfigured } from '@/db';
import { ok } from '@/lib/api-response';
import { isLocalDevAuthEnabled } from '@/lib/auth';
import { isR2Configured } from '@/lib/r2';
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
      aiGateway: Boolean(process.env.LLM_SERVICE_URL?.trim()),
    },
  });
}
