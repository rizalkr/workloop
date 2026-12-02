import { NextResponse, type NextRequest } from 'next/server';
import {
  buildLoginErrorPath,
  classifyAuthConfirmError,
  parseEmailOtpType,
  resolveAuthConfirmRedirect,
} from '@/lib/supabase/auth-confirm';
import { createServerSupabaseClient, isSupabaseServerConfigured } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function redirectNoStore(request: NextRequest, path: string): NextResponse {
  const target = new URL(path, request.nextUrl.origin);
  const response = NextResponse.redirect(target);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get('token_hash')?.trim() || null;
  const type = parseEmailOtpType(searchParams.get('type'));
  const code = searchParams.get('code')?.trim() || null;
  const nextPath = resolveAuthConfirmRedirect(searchParams.get('next'), type);
  const errorParam = searchParams.get('error');
  const errorCode = searchParams.get('error_code');
  const errorDescription = searchParams.get('error_description');

  // Match middleware behavior when Supabase env vars are not configured (local UI preview mode).
  if (!isSupabaseServerConfigured()) {
    return redirectNoStore(request, nextPath);
  }

  if (errorParam || errorCode) {
    return redirectNoStore(
      request,
      buildLoginErrorPath(classifyAuthConfirmError(errorCode ?? errorParam, errorDescription)),
    );
  }

  if (tokenHash) {
    if (!type) {
      return redirectNoStore(request, buildLoginErrorPath('invalid_link'));
    }

    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });

    if (error) {
      return redirectNoStore(
        request,
        buildLoginErrorPath(classifyAuthConfirmError(error.code, error.message)),
      );
    }

    return redirectNoStore(request, nextPath);
  }

  if (code) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return redirectNoStore(
        request,
        buildLoginErrorPath(classifyAuthConfirmError(error.code, error.message)),
      );
    }

    return redirectNoStore(request, nextPath);
  }

  return redirectNoStore(request, buildLoginErrorPath('invalid_link'));
}
