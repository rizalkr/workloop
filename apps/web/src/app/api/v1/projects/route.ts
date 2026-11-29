import { createProjectSchema } from '@workloop/shared';
import { asc, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { projects } from '@/db/schema';
import { created, fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

function toSlug(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `project-${Date.now().toString(36)}`;
}

export async function GET(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:read');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const db = getDb();
    const rows = await db
      .select({
        id: projects.id,
        name: projects.name,
        slug: projects.slug,
        category: projects.category,
        color: projects.color,
        isArchived: projects.isArchived,
      })
      .from(projects)
      .where(eq(projects.ownerId, ownerId))
      .orderBy(asc(projects.name));

    return ok(rows);
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:write');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const body = await request.json().catch(() => null);
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const slug = `${toSlug(parsed.data.name)}-${Math.random().toString(36).slice(2, 6)}`;
    const [inserted] = await db
      .insert(projects)
      .values({
        ownerId,
        name: parsed.data.name,
        slug,
        category: parsed.data.category,
        color: parsed.data.color,
      })
      .returning({
        id: projects.id,
        name: projects.name,
        slug: projects.slug,
        category: projects.category,
        color: projects.color,
        isArchived: projects.isArchived,
      });

    return created(inserted);
  } catch (error) {
    return authErrorResponse(error);
  }
}
