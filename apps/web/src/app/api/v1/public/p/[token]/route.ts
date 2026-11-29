import { publicProjectRequestSchema } from '@workloop/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { projects, tasks } from '@/db/schema';
import { created, fail, fromZodError, ok } from '@/lib/api-response';
import { dispatchNotification } from '@/lib/notifications';
import { isR2Configured } from '@/lib/r2';
import { resolveShareLink } from '@/lib/share-links';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }

  const { token } = await params;
  const db = getDb();
  const resolved = await resolveShareLink(db, request, token, 'project');

  if (resolved.status === 'not_found') {
    return fail('NOT_FOUND', 'Share link is invalid, expired, or revoked', 404);
  }

  if (resolved.status === 'pin_required') {
    return ok({
      pinRequired: true,
      label: resolved.link.label,
    });
  }

  const { link } = resolved;
  const [project] = await db
    .select({
      id: projects.id,
      name: projects.name,
      category: projects.category,
      color: projects.color,
    })
    .from(projects)
    .where(and(eq(projects.id, link.projectId!), eq(projects.ownerId, link.ownerId)))
    .limit(1);

  if (!project) {
    return fail('NOT_FOUND', 'Project not found', 404);
  }

  const recentRequests = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      priority: tasks.priority,
      requesterName: tasks.requesterName,
      createdAt: tasks.createdAt,
    })
    .from(tasks)
    .where(
      and(
        eq(tasks.ownerId, link.ownerId),
        eq(tasks.projectId, project.id),
        eq(tasks.source, 'stakeholder_link'),
      ),
    )
    .orderBy(desc(tasks.createdAt))
    .limit(10);

  return ok({
    pinRequired: false,
    label: link.label,
    canCreateRequest: link.canCreateRequest,
    r2Enabled: isR2Configured(),
    project,
    recentRequests: recentRequests.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }

  const { token } = await params;
  const db = getDb();
  const resolved = await resolveShareLink(db, request, token, 'project');

  if (resolved.status === 'not_found') {
    return fail('NOT_FOUND', 'Share link is invalid, expired, or revoked', 404);
  }
  if (resolved.status === 'pin_required') {
    return fail('PIN_REQUIRED', 'PIN verification is required', 403);
  }
  if (!resolved.link.canCreateRequest) {
    return fail('FORBIDDEN', 'This share link does not allow creating requests', 403);
  }

  const body = await request.json().catch(() => null);
  const parsed = publicProjectRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { link } = resolved;
  const [inserted] = await db
    .insert(tasks)
    .values({
      ownerId: link.ownerId,
      projectId: link.projectId,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      status: 'backlog',
      priority: parsed.data.priority,
      dueAt: parsed.data.dueAt ? new Date(parsed.data.dueAt) : null,
      source: 'stakeholder_link',
      requesterName: parsed.data.requesterName,
    })
    .returning();

  await dispatchNotification(db, {
    ownerId: link.ownerId,
    taskId: inserted.id,
    type: 'stakeholder_request',
    title: `New Stakeholder Request from ${parsed.data.requesterName}`,
    body: inserted.title,
    deepLink: `/today?task=${inserted.id}`,
    dedupeKey: `stakeholder-req:${inserted.id}`,
    sendPush: true,
    sendEmail: true,
  });

  return created({
    id: inserted.id,
    title: inserted.title,
    status: inserted.status,
    priority: inserted.priority,
    requesterName: inserted.requesterName,
    createdAt: inserted.createdAt.toISOString(),
  });
}
