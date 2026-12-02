export interface NextHeaderEntry {
  key: string;
  value: string;
}

export interface NextHeaderRule {
  source: string;
  headers: NextHeaderEntry[];
}

/**
 * Build a baseline Content-Security-Policy compatible with Next.js inline hydration/theme scripts,
 * Supabase, Cloudflare R2 presigned uploads, and Firebase Cloud Messaging.
 */
export function buildContentSecurityPolicy(isDev: boolean): string {
  const scriptSrc = isDev ? "'self' 'unsafe-inline' 'unsafe-eval'" : "'self' 'unsafe-inline'";
  const connectSrc = isDev
    ? "'self' https: wss: http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*"
    : "'self' https: wss:";

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${connectSrc}`,
    "worker-src 'self'",
    "manifest-src 'self'",
  ].join('; ');
}

export function getGlobalSecurityHeaders(isDev: boolean): NextHeaderEntry[] {
  return [
    { key: 'Content-Security-Policy', value: buildContentSecurityPolicy(isDev) },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
    },
    {
      key: 'Strict-Transport-Security',
      value: 'max-age=63072000; includeSubDomains; preload',
    },
  ];
}

export function getNextHeaderRules(isDev: boolean): NextHeaderRule[] {
  const swHeaders: NextHeaderEntry[] = [
    { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
    { key: 'Service-Worker-Allowed', value: '/' },
  ];

  return [
    {
      source: '/(.*)',
      headers: getGlobalSecurityHeaders(isDev),
    },
    {
      source: '/firebase-messaging-sw.js',
      headers: swHeaders,
    },
    {
      source: '/sw.js',
      headers: swHeaders,
    },
    {
      source: '/manifest.json',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=3600' }],
    },
  ];
}
