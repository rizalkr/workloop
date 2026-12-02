import { and, eq, inArray, isNotNull, isNull, lt, lte, ne } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { recurringRules, taskReminders, tasks } from '@/db/schema';
import { fail, ok } from '@/lib/api-response';
import { verifyCronRequest } from '@/lib/cron-auth';
import { dispatchNotification } from '@/lib/notifications';
import { emitOpsAlert, reportError } from '@/lib/observability';
import {
  addLocalDays,
  formatLocalDateKey,
  getZonedParts,
  spawnTaskFromRecurringRule,
  zonedDateTimeToUtc,
} from '@/lib/recurring';

const JAKARTA_TZ = 'Asia/Jakarta';

export async function POST(request: NextRequest) {
  const authFailure = verifyCronRequest(request);
  if (authFailure) return authFailure;

  if (!isDatabaseConfigured()) {
    return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
  }

  const db = getDb();
  const now = new Date();
  const jakartaDate = formatLocalDateKey(now, JAKARTA_TZ);

  try {
    // 1. Spawn due recurring rules
    const dueRules = await db
      .select()
      .from(recurringRules)
      .where(and(eq(recurringRules.isActive, true), lte(recurringRules.nextRunAt, now)));

    let spawnedRecurring = 0;
    for (const rule of dueRules) {
      await spawnTaskFromRecurringRule(db, rule, { triggerDate: now });
      spawnedRecurring += 1;
    }

    // 2. Auto-archive tasks done for more than 7 days
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const archivedRows = await db
      .update(tasks)
      .set({ archivedAt: now, updatedAt: now })
      .where(
        and(
          eq(tasks.status, 'done'),
          lt(tasks.completedAt, sevenDaysAgo),
          isNull(tasks.archivedAt),
        ),
      )
      .returning({ id: tasks.id });

    // 3. Create H-1 & H-0 reminders + morning digest per owner
    const localToday = getZonedParts(now, JAKARTA_TZ);
    const localTomorrow = addLocalDays(localToday, 1);
    const tomorrowKey = `${String(localTomorrow.year).padStart(4, '0')}-${String(localTomorrow.month).padStart(2, '0')}-${String(localTomorrow.day).padStart(2, '0')}`;

    const openDueTasks = await db
      .select({
        id: tasks.id,
        ownerId: tasks.ownerId,
        title: tasks.title,
        dueAt: tasks.dueAt,
      })
      .from(tasks)
      .where(
        and(
          isNotNull(tasks.dueAt),
          ne(tasks.status, 'done'),
          isNull(tasks.archivedAt),
        ),
      );

    const openTaskIds = openDueTasks.map((t) => t.id);
    const existingAutoReminders =
      openTaskIds.length > 0
        ? await db
            .select({ taskId: taskReminders.taskId, kind: taskReminders.kind })
            .from(taskReminders)
            .where(
              and(
                inArray(taskReminders.taskId, openTaskIds),
                inArray(taskReminders.kind, ['h_minus_1', 'h_zero']),
                isNull(taskReminders.cancelledAt),
              ),
            )
        : [];

    const existingReminderKeys = new Set(
      existingAutoReminders.map((r) => `${r.taskId}:${r.kind}`),
    );

    const remindersToInsert: Array<typeof taskReminders.$inferInsert> = [];
    const digestByOwner = new Map<string, { dueToday: number; overdue: number }>();

    const morningSlotUtc = zonedDateTimeToUtc(
      { year: localToday.year, month: localToday.month, day: localToday.day, hour: 8, minute: 0 },
      JAKARTA_TZ,
    );
    const remindTime = morningSlotUtc.getTime() > now.getTime() ? morningSlotUtc : now;

    for (const task of openDueTasks) {
      if (!task.dueAt) continue;
      const dueKey = formatLocalDateKey(task.dueAt, JAKARTA_TZ);

      if (task.dueAt.getTime() < now.getTime()) {
        const counts = digestByOwner.get(task.ownerId) ?? { dueToday: 0, overdue: 0 };
        counts.overdue += 1;
        digestByOwner.set(task.ownerId, counts);
      } else if (dueKey === jakartaDate) {
        const counts = digestByOwner.get(task.ownerId) ?? { dueToday: 0, overdue: 0 };
        counts.dueToday += 1;
        digestByOwner.set(task.ownerId, counts);

        if (!existingReminderKeys.has(`${task.id}:h_zero`)) {
          remindersToInsert.push({
            ownerId: task.ownerId,
            taskId: task.id,
            kind: 'h_zero',
            remindAt: remindTime,
            channelPush: true,
            channelEmail: false,
          });
        }
      } else if (dueKey === tomorrowKey) {
        if (!existingReminderKeys.has(`${task.id}:h_minus_1`)) {
          remindersToInsert.push({
            ownerId: task.ownerId,
            taskId: task.id,
            kind: 'h_minus_1',
            remindAt: remindTime,
            channelPush: true,
            channelEmail: false,
          });
        }
      }
    }

    if (remindersToInsert.length > 0) {
      await db.insert(taskReminders).values(remindersToInsert);
    }

    let digestsSent = 0;
    for (const [ownerId, counts] of digestByOwner.entries()) {
      const res = await dispatchNotification(db, {
        ownerId,
        type: 'reminder',
        title: `Morning Digest (${jakartaDate})`,
        body: `${counts.dueToday} due today, ${counts.overdue} overdue task(s) waiting in Today & Overdue.`,
        deepLink: '/today',
        dedupeKey: `digest:${ownerId}:${jakartaDate}`,
        sendPush: true,
        sendEmail: false,
      });
      if (res.created) digestsSent += 1;
    }

    return ok({
      processedAt: now.toISOString(),
      spawnedRecurring,
      autoArchivedCount: archivedRows.length,
      scheduledAutoReminders: remindersToInsert.length,
      digestsSent,
    });
  } catch (error) {
    await reportError(error, { source: 'cron.daily-digest' });
    await emitOpsAlert({
      channel: 'cron',
      key: 'daily-digest',
      severity: 'critical',
      title: 'Cron Job Failed: daily-digest',
      message: error instanceof Error ? error.message : 'Daily digest cron execution failed',
    });
    return fail('CRON_EXECUTION_ERROR', 'Cron job execution failed', 500);
  }
}
