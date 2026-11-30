import { updateProjectSchema } from '@workloop/shared';
import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, isDatabaseConfigured } from '@/db';
import { projects } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

const uuidSchema = z.string().uuid();

const projectSelect = {
  id: projects.id,
  name: projects.name,
  slug: projects.slug,
  category: projects.category,
  color: projects.color,
  isArchived: projects.isArchived,
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:read');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    if (!uuidSchema.safeParse(id).success) {
      return fail('INVALID_ID', 'Invalid project ID', 400);
    }

    const db = getDb();
    const [row] = await db
      .select(projectSelect)
      .from(projects)
      .where(and(eq(projects.id, id), eq(projects.ownerId, ownerId)))
      .limit(1);

    if (!row) {
      return fail('NOT_FOUND', 'Project not found', 404);
    }

    return ok(row);
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    if (!uuidSchema.safeParse(id).success) {
      return fail('INVALID_ID', 'Invalid project ID', 400);
    }

    const body = await request.json().catch(() => null);
    const parsed = updateProjectSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const patch: Partial<typeof projects.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.category !== undefined) patch.category = parsed.data.category;
    if (parsed.data.color !== undefined) patch.color = parsed.data.color;
    if (parsed.data.isArchived !== undefined) patch.isArchived = parsed.data.isArchived;

    const db = getDb();
    const [updated] = await db
      .update(projects)
      .set(patch)
      .where(and(eq(projects.id, id), eq(projects.ownerId, ownerId)))
      .returning(projectSelect);

    if (!updated) {
      return fail('NOT_FOUND', 'Project not found', 404);
    }

    return ok(updated);
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const { id } = await params;
    if (!uuidSchema.safeParse(id).success) {
      return fail('INVALID_ID', 'Invalid project ID', 400);
    }

    const db = getDb();
    const [deleted] = await db
      .delete(projects)
      .where(and(eq(projects.id, id), eq(projects.ownerId, ownerId)))
      .returning({ id: projects.id });

    if (!deleted) {
      return fail('NOT_FOUND', 'Project not found', 404);
    }

    return ok({ deletedId: deleted.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
