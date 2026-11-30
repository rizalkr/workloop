import { updateTagSchema } from '@workloop/shared';
import { and, eq, ne, sql } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, isDatabaseConfigured } from '@/db';
import { tags } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

const uuidSchema = z.string().uuid();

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
      return fail('INVALID_ID', 'Invalid tag ID', 400);
    }

    const body = await request.json().catch(() => null);
    const parsed = updateTagSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();

    if (parsed.data.name !== undefined) {
      const [collision] = await db
        .select({ id: tags.id })
        .from(tags)
        .where(
          and(
            eq(tags.ownerId, ownerId),
            ne(tags.id, id),
            sql`lower(${tags.name}) = lower(${parsed.data.name})`,
          ),
        )
        .limit(1);

      if (collision) {
        return fail('TAG_EXISTS', 'A tag with this name already exists', 409);
      }
    }

    const patch: Partial<typeof tags.$inferInsert> = {};
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.color !== undefined) patch.color = parsed.data.color;

    const [updated] = await db
      .update(tags)
      .set(patch)
      .where(and(eq(tags.id, id), eq(tags.ownerId, ownerId)))
      .returning({ id: tags.id, name: tags.name, color: tags.color });

    if (!updated) {
      return fail('NOT_FOUND', 'Tag not found', 404);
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
      return fail('INVALID_ID', 'Invalid tag ID', 400);
    }

    const db = getDb();
    const [deleted] = await db
      .delete(tags)
      .where(and(eq(tags.id, id), eq(tags.ownerId, ownerId)))
      .returning({ id: tags.id });

    if (!deleted) {
      return fail('NOT_FOUND', 'Tag not found', 404);
    }

    return ok({ deletedId: deleted.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
