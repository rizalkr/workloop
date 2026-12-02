import { createShareLinkSchema, type ShareLinkDto, type ShareLinkScope } from '@workloop/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { projects, shareLinks, tasks } from '@/db/schema';
import { created, fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, requireInteractiveUser } from '@/lib/auth';
import {
  buildSharePath,
  encryptShareToken,
  generateShareToken,
  hashPin,
  isShareCookieSecretConfigured,
  resolveSharePathFromEncrypted,
} from '@/lib/share-links';

export async function GET(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(request);
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const sp = request.nextUrl.searchParams;
    const taskId = sp.get('taskId');
    const projectId = sp.get('projectId');

    const conditions = [eq(shareLinks.ownerId, ownerId)];
    if (taskId) conditions.push(eq(shareLinks.taskId, taskId));
    if (projectId) conditions.push(eq(shareLinks.projectId, projectId));

    const db = getDb();
    const rows = await db
      .select({
        id: shareLinks.id,
        scope: shareLinks.scope,
        projectId: shareLinks.projectId,
        projectName: projects.name,
        taskId: shareLinks.taskId,
        taskTitle: tasks.title,
        label: shareLinks.label,
        tokenEncrypted: shareLinks.tokenEncrypted,
        pinHash: shareLinks.pinHash,
        canCreateRequest: shareLinks.canCreateRequest,
        canSubmitRevision: shareLinks.canSubmitRevision,
        expiresAt: shareLinks.expiresAt,
        revokedAt: shareLinks.revokedAt,
        lastAccessedAt: shareLinks.lastAccessedAt,
        createdAt: shareLinks.createdAt,
      })
      .from(shareLinks)
      .leftJoin(projects, eq(shareLinks.projectId, projects.id))
      .leftJoin(tasks, eq(shareLinks.taskId, tasks.id))
      .where(and(...conditions))
      .orderBy(desc(shareLinks.createdAt));

    const mapped: ShareLinkDto[] = rows.map((row) => ({
      id: row.id,
      scope: row.scope as ShareLinkScope,
      projectId: row.projectId,
      projectName: row.projectName,
      taskId: row.taskId,
      taskTitle: row.taskTitle,
      label: row.label,
      sharePath: resolveSharePathFromEncrypted(
        row.scope as ShareLinkScope,
        row.tokenEncrypted,
        Boolean(row.revokedAt),
      ),
      hasPin: Boolean(row.pinHash),
      canCreateRequest: row.canCreateRequest,
      canSubmitRevision: row.canSubmitRevision,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      lastAccessedAt: row.lastAccessedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));

    return ok(mapped);
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { ownerId } = await requireInteractiveUser(request);
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const body = await request.json().catch(() => null);
    const parsed = createShareLinkSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    if (parsed.data.pin && !isShareCookieSecretConfigured()) {
      return fail(
        'SHARE_SECRET_UNCONFIGURED',
        'SHARE_COOKIE_SECRET must be configured before creating PIN-protected share links',
        503,
      );
    }

    const db = getDb();
    const input = parsed.data;
    let projectName: string | null = null;
    let taskTitle: string | null = null;

    if (input.scope === 'project' && input.projectId) {
      const [project] = await db
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(and(eq(projects.id, input.projectId), eq(projects.ownerId, ownerId)))
        .limit(1);
      if (!project) {
        return fail('NOT_FOUND', 'Project not found', 404);
      }
      projectName = project.name;
    }

    if (input.scope === 'task' && input.taskId) {
      const [task] = await db
        .select({ id: tasks.id, title: tasks.title })
        .from(tasks)
        .where(and(eq(tasks.id, input.taskId), eq(tasks.ownerId, ownerId)))
        .limit(1);
      if (!task) {
        return fail('NOT_FOUND', 'Task not found', 404);
      }
      taskTitle = task.title;
    }

    const { plaintext, tokenHash } = generateShareToken();
    const tokenEncrypted = encryptShareToken(plaintext);
    const pinHash = input.pin ? hashPin(input.pin) : null;
    const expiresAt = input.expiresInDays
      ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
      : null;

    const inserted = await db.transaction(async (tx) => {
      if (input.scope === 'task' && input.taskId) {
        await tx
          .update(shareLinks)
          .set({ revokedAt: new Date(), tokenEncrypted: null })
          .where(
            and(
              eq(shareLinks.ownerId, ownerId),
              eq(shareLinks.scope, 'task'),
              eq(shareLinks.taskId, input.taskId),
              isNull(shareLinks.revokedAt),
            ),
          );
      }

      const [row] = await tx
        .insert(shareLinks)
        .values({
          ownerId,
          scope: input.scope,
          projectId: input.scope === 'project' ? input.projectId! : null,
          taskId: input.scope === 'task' ? input.taskId! : null,
          label: input.label ?? null,
          tokenHash,
          tokenEncrypted,
          pinHash,
          canCreateRequest: input.scope === 'project' ? input.canCreateRequest : false,
          canSubmitRevision: input.scope === 'task' ? input.canSubmitRevision : false,
          expiresAt,
        })
        .returning();
      return row;
    });

    const sharePath = buildSharePath(input.scope, plaintext);
    const dto: ShareLinkDto = {
      id: inserted.id,
      scope: inserted.scope as ShareLinkScope,
      projectId: inserted.projectId,
      projectName,
      taskId: inserted.taskId,
      taskTitle,
      label: inserted.label,
      sharePath,
      hasPin: Boolean(inserted.pinHash),
      canCreateRequest: inserted.canCreateRequest,
      canSubmitRevision: inserted.canSubmitRevision,
      expiresAt: inserted.expiresAt?.toISOString() ?? null,
      revokedAt: inserted.revokedAt?.toISOString() ?? null,
      lastAccessedAt: inserted.lastAccessedAt?.toISOString() ?? null,
      createdAt: inserted.createdAt.toISOString(),
    };

    return created({
      shareLink: dto,
      plaintextToken: plaintext,
      sharePath,
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
