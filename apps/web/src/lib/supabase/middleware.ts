import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabasePublicConfig } from './env';

const BYPASS_PREFIXES = ['/api/v1/', '/auth/confirm/', '/p/', '/r/'];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const { pathname } = request.nextUrl;
  const isBypassPath =
    pathname === '/api/v1' ||
    pathname === '/auth/confirm' ||
    pathname === '/p' ||
    pathname === '/r' ||
    BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isBypassPath) {
    return response;
  }

  const config = getSupabasePublicConfig();

  // Allow local UI preview mode before Supabase env vars are configured.
  if (!config) {
    return response;
  }

  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-'));

  if (!hasSupabaseCookie) {
    if (pathname === '/' || pathname === '/login' || pathname === '/reset-password') {
      return response;
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    return NextResponse.redirect(loginUrl);
  }

  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && pathname !== '/' && pathname !== '/login' && pathname !== '/reset-password') {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    return NextResponse.redirect(loginUrl);
  }

  if (user && (pathname === '/' || pathname === '/login')) {
    const todayUrl = request.nextUrl.clone();
    todayUrl.pathname = '/today';
    return NextResponse.redirect(todayUrl);
  }

  return response;
}
