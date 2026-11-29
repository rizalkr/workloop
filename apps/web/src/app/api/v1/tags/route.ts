import { createTagSchema } from '@workloop/shared';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { tags } from '@/db/schema';
import { created, fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { ensureDefaultTags } from '@/lib/task-queries';

export async function GET(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'tasks:read');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const db = getDb();
    const rows = await ensureDefaultTags(db, ownerId);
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
    const parsed = createTagSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const [inserted] = await db
      .insert(tags)
      .values({
        ownerId,
        name: parsed.data.name,
        color: parsed.data.color,
      })
      .onConflictDoNothing()
      .returning({ id: tags.id, name: tags.name, color: tags.color });

    if (!inserted) {
      return fail('TAG_EXISTS', 'A tag with this name already exists', 409);
    }

    return created(inserted);
  } catch (error) {
    return authErrorResponse(error);
  }
}
