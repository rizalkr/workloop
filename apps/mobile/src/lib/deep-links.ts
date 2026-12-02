export type MobileDeepLinkTarget =
  | {
      kind: 'task';
      taskId: string;
      roundId?: string;
      section?: 'revisions';
      notificationId?: string;
    }
  | {
      kind: 'today';
      notificationId?: string;
    };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'workloop:']);
const REVISION_SECTION_KEYWORDS = new Set(['revisions', 'revision', 'checklist']);
const REVISION_NOTIFICATION_TYPES = new Set(['stakeholder_revision', 'stakeholder_approved']);

function asValidUuid(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return UUID_REGEX.test(trimmed) ? trimmed : undefined;
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function wantsRevisionSection(value: unknown): boolean {
  const normalized = asNonEmptyString(value)?.toLowerCase();
  return Boolean(normalized && REVISION_SECTION_KEYWORDS.has(normalized));
}

function parseUrlParts(rawUrl: string): { segments: string[]; searchParams: URLSearchParams } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/')) {
    // Reject protocol-relative URLs such as //evil.example.
    if (trimmed.startsWith('//')) return null;
    try {
      const parsed = new URL(trimmed, 'https://workloop.local');
      const segments = parsed.pathname.split('/').filter(Boolean);
      return { segments, searchParams: parsed.searchParams };
    } catch {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
    return null;
  }

  const segments =
    parsed.protocol.toLowerCase() === 'workloop:'
      ? [parsed.hostname, ...parsed.pathname.split('/')].filter(Boolean)
      : parsed.pathname.split('/').filter(Boolean);

  return { segments, searchParams: parsed.searchParams };
}

export function parseDeepLinkUrl(rawUrl: string | null | undefined): MobileDeepLinkTarget | null {
  if (!rawUrl) return null;
  const parts = parseUrlParts(rawUrl);
  if (!parts) return null;

  const { segments, searchParams } = parts;
  const queryTaskId = asValidUuid(searchParams.get('task') ?? searchParams.get('taskId'));
  const roundId = asValidUuid(
    searchParams.get('round') ??
      searchParams.get('roundId') ??
      searchParams.get('revisionRoundId'),
  );
  const queryWantsRevisions =
    wantsRevisionSection(searchParams.get('section')) ||
    wantsRevisionSection(searchParams.get('tab')) ||
    wantsRevisionSection(searchParams.get('focus'));

  const head = segments[0]?.toLowerCase() ?? '';
  if (head === 'task' || head === 'tasks') {
    const pathTaskId = asValidUuid(segments[1]);
    if (!pathTaskId) {
      return null;
    }

    const pathWantsRevisions = wantsRevisionSection(segments[2]);
    const section = pathWantsRevisions || queryWantsRevisions || roundId ? 'revisions' : undefined;

    return {
      kind: 'task',
      taskId: pathTaskId,
      ...(roundId ? { roundId } : {}),
      ...(section ? { section } : {}),
    };
  }

  if (queryTaskId) {
    const section = queryWantsRevisions || roundId ? 'revisions' : undefined;
    return {
      kind: 'task',
      taskId: queryTaskId,
      ...(roundId ? { roundId } : {}),
      ...(section ? { section } : {}),
    };
  }

  if (segments.length === 0 || head === 'today' || head === 'board') {
    return { kind: 'today' };
  }

  return null;
}

export function resolveNotificationDeepLink(
  data: Record<string, unknown> | null | undefined,
): MobileDeepLinkTarget | null {
  if (!data) return null;

  const notificationId = asValidUuid(data.notificationId);
  const rawLink = asNonEmptyString(data.deepLink) ?? asNonEmptyString(data.url);
  const parsedFromUrl = rawLink ? parseDeepLinkUrl(rawLink) : null;

  const dataTaskId = asValidUuid(data.taskId ?? data.task);
  const dataRoundId = asValidUuid(data.revisionRoundId ?? data.roundId ?? data.round);
  const dataType = asNonEmptyString(data.type)?.toLowerCase();
  const dataWantsRevisions =
    wantsRevisionSection(data.section) ||
    wantsRevisionSection(data.tab) ||
    wantsRevisionSection(data.focus) ||
    Boolean(dataType && REVISION_NOTIFICATION_TYPES.has(dataType));

  if (parsedFromUrl?.kind === 'task') {
    const roundId = dataRoundId ?? parsedFromUrl.roundId;
    const section =
      parsedFromUrl.section === 'revisions' || dataWantsRevisions || roundId
        ? 'revisions'
        : undefined;

    return {
      kind: 'task',
      taskId: parsedFromUrl.taskId,
      ...(roundId ? { roundId } : {}),
      ...(section ? { section } : {}),
      ...(notificationId ? { notificationId } : {}),
    };
  }

  if (dataTaskId) {
    const section = dataWantsRevisions || dataRoundId ? 'revisions' : undefined;
    return {
      kind: 'task',
      taskId: dataTaskId,
      ...(dataRoundId ? { roundId: dataRoundId } : {}),
      ...(section ? { section } : {}),
      ...(notificationId ? { notificationId } : {}),
    };
  }

  if (parsedFromUrl?.kind === 'today') {
    return {
      kind: 'today',
      ...(notificationId ? { notificationId } : {}),
    };
  }

  return null;
}

export function buildExpoRouterHref(target: MobileDeepLinkTarget): string {
  if (target.kind === 'today') {
    return '/';
  }

  const params = new URLSearchParams();
  if (target.section) {
    params.set('section', target.section);
  }
  if (target.roundId) {
    params.set('roundId', target.roundId);
  }

  const query = params.toString();
  const basePath = `/task/${encodeURIComponent(target.taskId)}`;
  return query ? `${basePath}?${query}` : basePath;
}
