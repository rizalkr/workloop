import {
  markNotificationsSchema,
  type NotificationDto,
  type NotificationType,
} from '@workloop/shared';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { notifications } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'notifications:read');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const sp = request.nextUrl.searchParams;
    const unreadOnly = sp.get('unreadOnly') === 'true';
    const rawLimit = Number(sp.get('limit') || '50');
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 50;

    const db = getDb();
    const conditions = [eq(notifications.ownerId, ownerId)];
    if (unreadOnly) conditions.push(eq(notifications.isRead, false));

    const [rows, unreadRows] = await Promise.all([
      db
        .select()
        .from(notifications)
        .where(and(...conditions))
        .orderBy(desc(notifications.createdAt))
        .limit(limit),
      db
        .select({ total: count() })
        .from(notifications)
        .where(and(eq(notifications.ownerId, ownerId), eq(notifications.isRead, false))),
    ]);

    const items: NotificationDto[] = rows.map((row) => ({
      id: row.id,
      taskId: row.taskId,
      type: row.type as NotificationType,
      title: row.title,
      body: row.body,
      deepLink: row.deepLink,
      isRead: row.isRead,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));

    return ok({
      items,
      unreadCount: Number(unreadRows[0]?.total ?? 0),
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'notifications:read');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const body = await request.json().catch(() => null);
    const parsed = markNotificationsSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const now = new Date();
    const conditions = [eq(notifications.ownerId, ownerId), eq(notifications.isRead, false)];

    if (!parsed.data.markAll && parsed.data.ids) {
      conditions.push(inArray(notifications.id, parsed.data.ids));
    }

    await db
      .update(notifications)
      .set({ isRead: true, readAt: now })
      .where(and(...conditions));

    const [unreadRow] = await db
      .select({ total: count() })
      .from(notifications)
      .where(and(eq(notifications.ownerId, ownerId), eq(notifications.isRead, false)));

    return ok({
      unreadCount: Number(unreadRow?.total ?? 0),
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
