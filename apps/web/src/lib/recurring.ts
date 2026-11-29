import 'server-only';

import type { RecurringCadence, TaskPriority } from '@workloop/shared';
import { and, eq, inArray } from 'drizzle-orm';
import type { WorkloopDb } from '@/db';
import { recurringRules, tags, taskTags, tasks } from '@/db/schema';
import { dispatchNotification } from './notifications';

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0 = Sun ... 6 = Sat
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getZonedParts(date: Date, timeZone = 'Asia/Jakarta'): ZonedParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';

  const rawHour = Number(get('hour'));
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(get('minute')),
    second: Number(get('second')),
    weekday: WEEKDAY_INDEX[get('weekday')] ?? 0,
  };
}

export function formatLocalDateKey(date: Date, timeZone = 'Asia/Jakarta'): string {
  const p = getZonedParts(date, timeZone);
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function zonedDateTimeToUtc(
  target: { year: number; month: number; day: number; hour: number; minute: number; second?: number },
  timeZone = 'Asia/Jakarta',
): Date {
  const utcGuess = Date.UTC(
    target.year,
    target.month - 1,
    target.day,
    target.hour,
    target.minute,
    target.second ?? 0,
  );
  const guessParts = getZonedParts(new Date(utcGuess), timeZone);
  const guessAsUtc = Date.UTC(
    guessParts.year,
    guessParts.month - 1,
    guessParts.day,
    guessParts.hour,
    guessParts.minute,
    guessParts.second,
  );
  const offsetMs = guessAsUtc - utcGuess;
  return new Date(utcGuess - offsetMs);
}

export function addLocalDays(
  dateParts: { year: number; month: number; day: number },
  days: number,
): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day + days));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function parseTimeOfDay(timeOfDay: string): { hour: number; minute: number; second: number } {
  const [h = '8', m = '0', s = '0'] = timeOfDay.split(':');
  return {
    hour: Number(h) || 0,
    minute: Number(m) || 0,
    second: Number(s) || 0,
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function computeNextRunAt(
  rule: {
    cadence: RecurringCadence;
    intervalValue: number;
    daysOfWeek?: number[] | null;
    dayOfMonth?: number | null;
    timeOfDay: string;
    timezone: string;
  },
  afterDate = new Date(),
): Date {
  const tz = rule.timezone || 'Asia/Jakarta';
  const interval = Math.max(1, rule.intervalValue || 1);
  const { hour, minute, second } = parseTimeOfDay(rule.timeOfDay);
  const nowLocal = getZonedParts(afterDate, tz);

  if (rule.cadence === 'daily') {
    const todaySlot = zonedDateTimeToUtc(
      { year: nowLocal.year, month: nowLocal.month, day: nowLocal.day, hour, minute, second },
      tz,
    );
    if (todaySlot.getTime() > afterDate.getTime()) {
      return todaySlot;
    }
    const nextDay = addLocalDays(nowLocal, interval);
    return zonedDateTimeToUtc({ ...nextDay, hour, minute, second }, tz);
  }

  if (rule.cadence === 'weekly') {
    const allowedDays =
      rule.daysOfWeek && rule.daysOfWeek.length > 0
        ? Array.from(new Set(rule.daysOfWeek)).sort((a, b) => a - b)
        : [nowLocal.weekday];

    // Scan remaining days in current week first, then jump by intervalValue weeks.
    for (let offset = 0; offset <= 7 * interval + 7; offset++) {
      const candidateDay = addLocalDays(nowLocal, offset);
      const weekday = (nowLocal.weekday + offset) % 7;
      if (!allowedDays.includes(weekday)) continue;

      const weeksAhead = Math.floor((nowLocal.weekday + offset) / 7);
      if (weeksAhead > 0 && weeksAhead % interval !== 0) continue;

      const slot = zonedDateTimeToUtc({ ...candidateDay, hour, minute, second }, tz);
      if (slot.getTime() > afterDate.getTime()) {
        return slot;
      }
    }

    const fallbackDay = addLocalDays(nowLocal, 7 * interval);
    return zonedDateTimeToUtc({ ...fallbackDay, hour, minute, second }, tz);
  }

  // Monthly cadence
  const desiredDay = Math.min(31, Math.max(1, rule.dayOfMonth ?? 1));
  let year = nowLocal.year;
  let month = nowLocal.month;

  for (let i = 0; i < 36; i++) {
    const clampedDay = Math.min(desiredDay, daysInMonth(year, month));
    const slot = zonedDateTimeToUtc({ year, month, day: clampedDay, hour, minute, second }, tz);
    if (slot.getTime() > afterDate.getTime()) {
      return slot;
    }
    month += interval;
    while (month > 12) {
      month -= 12;
      year += 1;
    }
  }

  return zonedDateTimeToUtc({ year: year + 1, month: 1, day: 1, hour, minute, second }, tz);
}

export function renderRecurringTemplate(
  template: string,
  date = new Date(),
  timeZone = 'Asia/Jakarta',
): string {
  const dateKey = formatLocalDateKey(date, timeZone);
  const monthKey = dateKey.slice(0, 7);
  return template.replaceAll('{{date}}', dateKey).replaceAll('{{month}}', monthKey);
}

export async function spawnTaskFromRecurringRule(
  db: WorkloopDb,
  rule: typeof recurringRules.$inferSelect,
  options?: { triggerDate?: Date; manual?: boolean },
): Promise<{ taskId: string; nextRunAt: Date }> {
  const now = options?.triggerDate ?? new Date();
  const tz = rule.timezone || 'Asia/Jakarta';
  const title = renderRecurringTemplate(rule.titleTemplate, now, tz);
  const description = rule.descriptionTemplate
    ? renderRecurringTemplate(rule.descriptionTemplate, now, tz)
    : null;

  const localNow = getZonedParts(now, tz);
  let dueAt = zonedDateTimeToUtc(
    { year: localNow.year, month: localNow.month, day: localNow.day, hour: 17, minute: 0, second: 0 },
    tz,
  );
  if (dueAt.getTime() <= now.getTime()) {
    dueAt = new Date(now.getTime() + 4 * 60 * 60 * 1000);
  }

  const nextRunAt =
    options?.manual && rule.nextRunAt.getTime() > now.getTime()
      ? rule.nextRunAt
      : computeNextRunAt(
          {
            cadence: rule.cadence as RecurringCadence,
            intervalValue: rule.intervalValue,
            daysOfWeek: rule.daysOfWeek,
            dayOfMonth: rule.dayOfMonth,
            timeOfDay: rule.timeOfDay,
            timezone: tz,
          },
          now,
        );

  const taskId = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(tasks)
      .values({
        ownerId: rule.ownerId,
        projectId: rule.projectId,
        recurringRuleId: rule.id,
        title,
        description,
        priority: rule.priority as TaskPriority,
        status: 'backlog',
        source: 'recurring',
        dueAt,
      })
      .returning({ id: tasks.id });

    if (rule.defaultTagIds.length > 0) {
      const ownedTags = await tx
        .select({ id: tags.id })
        .from(tags)
        .where(and(eq(tags.ownerId, rule.ownerId), inArray(tags.id, rule.defaultTagIds)));

      if (ownedTags.length > 0) {
        await tx
          .insert(taskTags)
          .values(ownedTags.map((tag) => ({ taskId: inserted.id, tagId: tag.id })))
          .onConflictDoNothing();
      }
    }

    await tx
      .update(recurringRules)
      .set({ nextRunAt, updatedAt: now })
      .where(eq(recurringRules.id, rule.id));

    return inserted.id;
  });

  const dateKey = formatLocalDateKey(now, tz);
  await dispatchNotification(db, {
    ownerId: rule.ownerId,
    taskId,
    type: 'recurring_spawned',
    title: 'Recurring BI Task Spawned',
    body: title,
    deepLink: `/today?task=${taskId}`,
    dedupeKey: options?.manual ? `recurring-manual:${taskId}` : `recurring:${rule.id}:${dateKey}`,
    sendPush: true,
    sendEmail: false,
  });

  return { taskId, nextRunAt };
}
