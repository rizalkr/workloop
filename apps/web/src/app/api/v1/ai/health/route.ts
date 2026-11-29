import type { NextRequest } from 'next/server';
import { ok } from '@/lib/api-response';
import { checkLLMHealth } from '@/lib/ai/llm-client';
import { authErrorResponse, requireInteractiveUser } from '@/lib/auth';
import { isSupabaseServerConfigured } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    if (isSupabaseServerConfigured()) {
      await requireInteractiveUser(
        request,
        'Personal API keys cannot access AI health; use an interactive session',
      );
    }

    const health = await checkLLMHealth();
    return ok(health);
  } catch (error) {
    return authErrorResponse(error);
  }
}
