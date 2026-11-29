import {
  updateRecurringRuleSchema,
  type RecurringCadence,
  type TaskPriority,
} from '@workloop/shared';
import { and, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { projects, recurringRules } from '@/db/schema';
import { fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { computeNextRunAt } from '@/lib/recurring';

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
    const body = await request.json().catch(() => null);
    const parsed = updateRecurringRuleSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const [existing] = await db
      .select()
      .from(recurringRules)
      .where(and(eq(recurringRules.id, id), eq(recurringRules.ownerId, ownerId)))
      .limit(1);

    if (!existing) {
      return fail('NOT_FOUND', 'Recurring rule not found', 404);
    }

    const input = parsed.data;
    if (input.projectId) {
      const [project] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, input.projectId), eq(projects.ownerId, ownerId)))
        .limit(1);
      if (!project) {
        return fail('PROJECT_NOT_FOUND', 'Referenced project does not exist', 404);
      }
    }

    const nextCadence = (input.cadence ?? existing.cadence) as RecurringCadence;
    const nextInterval = input.intervalValue ?? existing.intervalValue;
    const nextDaysOfWeek =
      input.daysOfWeek !== undefined ? input.daysOfWeek : existing.daysOfWeek;
    const nextDayOfMonth =
      input.dayOfMonth !== undefined ? input.dayOfMonth : existing.dayOfMonth;
    const nextTime = input.timeOfDay
      ? input.timeOfDay.length === 5
        ? `${input.timeOfDay}:00`
        : input.timeOfDay
      : existing.timeOfDay;
    const nextTimezone = input.timezone ?? existing.timezone;

    const scheduleChanged =
      input.cadence !== undefined ||
      input.intervalValue !== undefined ||
      input.daysOfWeek !== undefined ||
      input.dayOfMonth !== undefined ||
      input.timeOfDay !== undefined ||
      input.timezone !== undefined;

    const nextRunAt = scheduleChanged
      ? computeNextRunAt({
          cadence: nextCadence,
          intervalValue: nextInterval,
          daysOfWeek: nextDaysOfWeek,
          dayOfMonth: nextDayOfMonth,
          timeOfDay: nextTime,
          timezone: nextTimezone,
        })
      : existing.nextRunAt;

    const [updated] = await db
      .update(recurringRules)
      .set({
        ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
        ...(input.titleTemplate !== undefined ? { titleTemplate: input.titleTemplate } : {}),
        ...(input.descriptionTemplate !== undefined
          ? { descriptionTemplate: input.descriptionTemplate }
          : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.defaultTagIds !== undefined ? { defaultTagIds: input.defaultTagIds } : {}),
        cadence: nextCadence,
        intervalValue: nextInterval,
        daysOfWeek: nextDaysOfWeek,
        dayOfMonth: nextDayOfMonth,
        timeOfDay: nextTime,
        timezone: nextTimezone,
        nextRunAt,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(recurringRules.id, id), eq(recurringRules.ownerId, ownerId)))
      .returning();

    let projectName: string | null = null;
    if (updated.projectId) {
      const [proj] = await db
        .select({ name: projects.name })
        .from(projects)
        .where(eq(projects.id, updated.projectId))
        .limit(1);
      projectName = proj?.name ?? null;
    }

    return ok({
      id: updated.id,
      projectId: updated.projectId,
      projectName,
      titleTemplate: updated.titleTemplate,
      descriptionTemplate: updated.descriptionTemplate,
      priority: updated.priority as TaskPriority,
      defaultTagIds: updated.defaultTagIds,
      cadence: updated.cadence as RecurringCadence,
      intervalValue: updated.intervalValue,
      daysOfWeek: updated.daysOfWeek,
      dayOfMonth: updated.dayOfMonth,
      timeOfDay: updated.timeOfDay,
      timezone: updated.timezone,
      nextRunAt: updated.nextRunAt.toISOString(),
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    });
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
    const db = getDb();
    const [deleted] = await db
      .delete(recurringRules)
      .where(and(eq(recurringRules.id, id), eq(recurringRules.ownerId, ownerId)))
      .returning({ id: recurringRules.id });

    if (!deleted) {
      return fail('NOT_FOUND', 'Recurring rule not found', 404);
    }

    return ok({ deletedId: deleted.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
