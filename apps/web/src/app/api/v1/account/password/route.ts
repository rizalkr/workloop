import { createClient } from '@supabase/supabase-js';
import { changePasswordSchema } from '@workloop/shared';
import type { NextRequest } from 'next/server';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { AuthHttpError, authErrorResponse, requireInteractiveUser } from '@/lib/auth';
import { getSupabasePublicConfig } from '@/lib/supabase/env';
import { createServerSupabaseClient, isSupabaseServerConfigured } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireInteractiveUser(
      request,
      'Personal API keys cannot change account password; use an interactive session',
    );
    if (auth.authType !== 'session') {
      return fail('FORBIDDEN', 'Interactive cookie session required to change password', 403);
    }

    const body = await request.json().catch(() => null);
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return fail(
        'PASSWORD_UNCHANGED',
        'New password must be different from your current password',
        400,
      );
    }

    if (!isSupabaseServerConfigured()) {
      return fail('AUTH_UNCONFIGURED', 'Supabase auth is not configured', 503);
    }

    const config = getSupabasePublicConfig();
    if (!config) {
      return fail('AUTH_UNCONFIGURED', 'Supabase auth is not configured', 503);
    }

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user || !user.email || user.id !== auth.ownerId) {
      return fail('UNAUTHORIZED', 'Authentication required', 401);
    }

    const verifier = createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: verifyError } = await verifier.auth.signInWithPassword({
      email: user.email,
      password: parsed.data.currentPassword,
    });
    await verifier.auth.signOut().catch(() => {});

    if (verifyError) {
      return fail('INVALID_CURRENT_PASSWORD', 'Current password is incorrect', 400);
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: parsed.data.newPassword,
    });

    if (updateError) {
      return fail('PASSWORD_UPDATE_FAILED', updateError.message, 400);
    }

    return ok({ updated: true });
  } catch (error) {
    if (error instanceof AuthHttpError) {
      return authErrorResponse(error);
    }
    console.error('[POST /api/v1/account/password] Error:', error);
    return fail('INTERNAL_ERROR', 'Failed to change password', 500);
  }
}
