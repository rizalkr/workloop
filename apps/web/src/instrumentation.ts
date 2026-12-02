import { reportError } from '@/lib/observability';

export async function register() {
  // Instrumentation hook reserved for Next.js server runtime initialization.
}

export async function onRequestError(
  error: unknown,
  request: {
    path: string;
    method: string;
    headers: Record<string, string | string[] | undefined>;
  },
  context: {
    routerKind: string;
    routePath: string;
    routeType: string;
    renderSource?: string;
    revalidateReason?: string;
    renderType?: string;
  },
) {
  await reportError(error, {
    source: 'next.onRequestError',
    tags: {
      method: request.method,
      routerKind: context.routerKind,
      routeType: context.routeType,
      routePath: context.routePath,
    },
    metadata: {
      path: request.path,
      renderSource: context.renderSource,
      renderType: context.renderType,
      revalidateReason: context.revalidateReason,
    },
  });
}
