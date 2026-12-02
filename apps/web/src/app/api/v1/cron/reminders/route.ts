import type { ReminderKind } from '@workloop/shared';
import { and, eq, isNull, lte, ne } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { taskReminders, tasks } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { verifyCronRequest } from '@/lib/cron-auth';
import { dispatchNotification } from '@/lib/notifications';
import { emitOpsAlert, reportError } from '@/lib/observability';
import { formatLocalDateKey } from '@/lib/recurring';

const REMINDER_PREFIX: Record<ReminderKind, string> = {
  custom: 'Task Reminder',
  h_minus_1: 'Due Tomorrow (H-1)',
  h_zero: 'Due Today (H-0)',
  overdue: 'Overdue Task',
};

export async function POST(request: NextRequest) {
  const authFailure = verifyCronRequest(request);
  if (authFailure) return authFailure;

  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }

  const db = getDb();
  const now = new Date();
  const jakartaDate = formatLocalDateKey(now, 'Asia/Jakarta');

  try {
    const dueReminders = await db
      .select({
        reminder: taskReminders,
        taskTitle: tasks.title,
        taskStatus: tasks.status,
        taskArchivedAt: tasks.archivedAt,
      })
      .from(taskReminders)
      .innerJoin(tasks, eq(taskReminders.taskId, tasks.id))
      .where(
        and(
          lte(taskReminders.remindAt, now),
          isNull(taskReminders.sentAt),
          isNull(taskReminders.cancelledAt),
        ),
      )
      .limit(100);

    let sentReminders = 0;
    let cancelledReminders = 0;

    for (const row of dueReminders) {
      if (row.taskStatus === 'done' || row.taskArchivedAt !== null) {
        await db
          .update(taskReminders)
          .set({ cancelledAt: now })
          .where(eq(taskReminders.id, row.reminder.id));
        cancelledReminders += 1;
        continue;
      }

      const kind = row.reminder.kind as ReminderKind;
      await dispatchNotification(db, {
        ownerId: row.reminder.ownerId,
        taskId: row.reminder.taskId,
        type: kind === 'overdue' ? 'overdue' : 'reminder',
        title: REMINDER_PREFIX[kind] ?? 'Task Reminder',
        body: row.taskTitle,
        deepLink: `/today?task=${row.reminder.taskId}`,
        dedupeKey: `rem:${row.reminder.id}`,
        sendPush: row.reminder.channelPush,
        sendEmail: row.reminder.channelEmail || kind === 'overdue',
      });

      await db
        .update(taskReminders)
        .set({ sentAt: now })
        .where(eq(taskReminders.id, row.reminder.id));
      sentReminders += 1;
    }

    const overdueTasks = await db
      .select({
        id: tasks.id,
        ownerId: tasks.ownerId,
        title: tasks.title,
      })
      .from(tasks)
      .where(
        and(
          lte(tasks.dueAt, now),
          ne(tasks.status, 'done'),
          isNull(tasks.archivedAt),
        ),
      )
      .limit(200);

    let overdueNotified = 0;
    for (const task of overdueTasks) {
      const res = await dispatchNotification(db, {
        ownerId: task.ownerId,
        taskId: task.id,
        type: 'overdue',
        title: 'Overdue Task Alert',
        body: task.title,
        deepLink: `/today?task=${task.id}`,
        dedupeKey: `overdue:${task.id}:${jakartaDate}`,
        sendPush: true,
        sendEmail: true,
      });
      if (res.created) overdueNotified += 1;
    }

    return ok({
      processedAt: now.toISOString(),
      sentReminders,
      cancelledReminders,
      overdueNotified,
    });
  } catch (error) {
    await reportError(error, { source: 'cron.reminders' });
    await emitOpsAlert({
      channel: 'cron',
      key: 'reminders',
      severity: 'critical',
      title: 'Cron Job Failed: reminders',
      message: error instanceof Error ? error.message : 'Reminders cron execution failed',
    });
    return fail('CRON_EXECUTION_ERROR', 'Cron job execution failed', 500);
  }
}
