import { createTaskSchema } from '@workloop/shared';
import { and, eq, inArray } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { projects, tags, taskTags, tasks } from '@/db/schema';
import { created, fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { getTaskDetailForOwner, listTasksForOwner } from '@/lib/task-queries';

export async function GET(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:read');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const sp = request.nextUrl.searchParams;
    const db = getDb();
    const list = await listTasksForOwner(db, ownerId, {
      status: sp.get('status'),
      projectId: sp.get('projectId'),
      tagId: sp.get('tagId'),
      priority: sp.get('priority'),
      archived: sp.get('archived') === 'true',
      query: sp.get('q'),
    });

    return ok(list);
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await resolveApiAuth(request, 'tasks:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const body = await request.json().catch(() => null);
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const input = parsed.data;

    if (input.projectId) {
      const [project] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, input.projectId), eq(projects.ownerId, auth.ownerId)))
        .limit(1);
      if (!project) {
        return fail('PROJECT_NOT_FOUND', 'Referenced project does not exist', 404);
      }
    }

    const taskId = await db.transaction(async (tx) => {
      const now = new Date();
      const [inserted] = await tx
        .insert(tasks)
        .values({
          ownerId: auth.ownerId,
          projectId: input.projectId ?? null,
          title: input.title,
          description: input.description ?? null,
          status: input.status,
          priority: input.priority,
          dueAt: input.dueAt ? new Date(input.dueAt) : null,
          completedAt: input.status === 'done' ? now : null,
          source: auth.authType === 'api_key' ? 'api_key' : (input.source ?? 'manual'),
          requesterName: input.requesterName ?? null,
        })
        .returning({ id: tasks.id });

      if (input.tagIds && input.tagIds.length > 0) {
        const ownedTags = await tx
          .select({ id: tags.id })
          .from(tags)
          .where(and(eq(tags.ownerId, auth.ownerId), inArray(tags.id, input.tagIds)));

        if (ownedTags.length > 0) {
          await tx
            .insert(taskTags)
            .values(ownedTags.map((tag) => ({ taskId: inserted.id, tagId: tag.id })))
            .onConflictDoNothing();
        }
      }

      return inserted.id;
    });

    const detail = await getTaskDetailForOwner(db, auth.ownerId, taskId);
    return created(detail);
  } catch (error) {
    return authErrorResponse(error);
  }
}
