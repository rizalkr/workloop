import { createHash } from 'node:crypto';
import { buildOpenApiSpec } from '@/lib/openapi';

const CACHE_CONTROL = 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400';

let cachedPayload: { body: string; etag: string } | null = null;

function getCachedOpenApiPayload(): { body: string; etag: string } {
  if (cachedPayload) {
    return cachedPayload;
  }

  const body = JSON.stringify(buildOpenApiSpec(), null, 2);
  const digest = createHash('sha256').update(body).digest('hex').slice(0, 16);
  cachedPayload = {
    body,
    etag: `"${digest}"`,
  };
  return cachedPayload;
}

function isIfNoneMatchHit(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  const trimmed = ifNoneMatch.trim();
  if (trimmed === '*') return true;

  return trimmed
    .split(',')
    .map((part) => part.trim().replace(/^W\//, ''))
    .includes(etag);
}

export async function GET(request: Request) {
  const { body, etag } = getCachedOpenApiPayload();

  const baseHeaders = {
    'Cache-Control': CACHE_CONTROL,
    ETag: etag,
    'Access-Control-Allow-Origin': '*',
  };

  if (isIfNoneMatchHit(request.headers.get('if-none-match'), etag)) {
    return new Response(null, { status: 304, headers: baseHeaders });
  }

  return new Response(body, {
    status: 200,
    headers: {
      ...baseHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}
