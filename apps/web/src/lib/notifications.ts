import 'server-only';

import type { NotificationDto, NotificationType } from '@workloop/shared';
import { sql } from 'drizzle-orm';
import type { WorkloopDb } from '@/db';
import { notifications } from '@/db/schema';
import { sendFcmPushToOwner } from './fcm';
import { isMailerConfigured, sendTransactionalEmail } from './mailer';
import { reportError } from './observability';

const EMAIL_ENABLED_TYPES = new Set<NotificationType>([
  'stakeholder_request',
  'stakeholder_revision',
  'stakeholder_approved',
  'overdue',
]);

async function resolveOwnerEmail(db: WorkloopDb, ownerId: string): Promise<string | null> {
  try {
    const rows = await db.execute(
      sql`select email from auth.users where id = ${ownerId}::uuid limit 1`,
    );
    const first = rows[0] as { email?: unknown } | undefined;
    if (typeof first?.email === 'string' && first.email.trim()) {
      return first.email.trim();
    }
  } catch {
    // Restricted DB roles may not have read access to auth.users.
  }

  return process.env.WORKLOOP_OWNER_EMAIL?.trim() || null;
}

export async function dispatchNotification(
  db: WorkloopDb,
  params: {
    ownerId: string;
    taskId?: string | null;
    type: NotificationType;
    title: string;
    body: string;
    deepLink?: string | null;
    dedupeKey?: string | null;
    sendPush?: boolean;
    sendEmail?: boolean;
  },
): Promise<{ created: boolean; notification: NotificationDto | null }> {
  const [inserted] = await db
    .insert(notifications)
    .values({
      ownerId: params.ownerId,
      taskId: params.taskId ?? null,
      type: params.type,
      title: params.title,
      body: params.body,
      deepLink: params.deepLink ?? null,
      dedupeKey: params.dedupeKey ?? null,
    })
    .onConflictDoNothing({ target: notifications.dedupeKey })
    .returning();

  if (!inserted) {
    return { created: false, notification: null };
  }

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000').replace(/\/$/, '');
  const relativeLink = params.deepLink?.trim() || '/today';
  const absoluteUrl = relativeLink.startsWith('http') ? relativeLink : `${baseUrl}${relativeLink}`;

  const sideEffects: Promise<unknown>[] = [];

  if (params.sendPush !== false) {
    sideEffects.push(
      sendFcmPushToOwner(db, {
        ownerId: params.ownerId,
        title: params.title,
        body: params.body,
        deepLink: relativeLink,
        data: {
          notificationId: inserted.id,
          type: params.type,
          ...(params.taskId ? { taskId: params.taskId } : {}),
        },
      }),
    );
  }

  const shouldEmail = params.sendEmail === true || EMAIL_ENABLED_TYPES.has(params.type);
  if (shouldEmail && isMailerConfigured()) {
    sideEffects.push(
      (async () => {
        const ownerEmail = await resolveOwnerEmail(db, params.ownerId);
        if (!ownerEmail) return;
        await sendTransactionalEmail({
          to: ownerEmail,
          subject: `[Workloop] ${params.title}`,
          heading: params.title,
          body: params.body,
          ctaLabel: 'Open Task in Workloop',
          ctaUrl: absoluteUrl,
        });
      })(),
    );
  }

  const results = await Promise.allSettled(sideEffects);
  for (const result of results) {
    if (result.status === 'rejected') {
      void reportError(result.reason, {
        source: 'notifications.dispatch',
        metadata: { type: params.type, notificationId: inserted.id },
      });
    }
  }

  return {
    created: true,
    notification: {
      id: inserted.id,
      taskId: inserted.taskId,
      type: inserted.type as NotificationType,
      title: inserted.title,
      body: inserted.body,
      deepLink: inserted.deepLink,
      isRead: inserted.isRead,
      readAt: inserted.readAt?.toISOString() ?? null,
      createdAt: inserted.createdAt.toISOString(),
    },
  };
}
