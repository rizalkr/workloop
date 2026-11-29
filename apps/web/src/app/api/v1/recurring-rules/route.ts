import {
  createRecurringRuleSchema,
  type RecurringCadence,
  type RecurringRuleDto,
  type TaskPriority,
} from '@workloop/shared';
import { and, asc, eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { projects, recurringRules } from '@/db/schema';
import { created, fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { computeNextRunAt } from '@/lib/recurring';

function mapRuleDto(
  row: typeof recurringRules.$inferSelect,
  projectName?: string | null,
): RecurringRuleDto {
  return {
    id: row.id,
    projectId: row.projectId,
    projectName: projectName ?? null,
    titleTemplate: row.titleTemplate,
    descriptionTemplate: row.descriptionTemplate,
    priority: row.priority as TaskPriority,
    defaultTagIds: row.defaultTagIds,
    cadence: row.cadence as RecurringCadence,
    intervalValue: row.intervalValue,
    daysOfWeek: row.daysOfWeek,
    dayOfMonth: row.dayOfMonth,
    timeOfDay: row.timeOfDay,
    timezone: row.timezone,
    nextRunAt: row.nextRunAt.toISOString(),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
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
        rule: recurringRules,
        projectName: projects.name,
      })
      .from(recurringRules)
      .leftJoin(projects, eq(recurringRules.projectId, projects.id))
      .where(eq(recurringRules.ownerId, ownerId))
      .orderBy(asc(recurringRules.nextRunAt));

    return ok(rows.map((r) => mapRuleDto(r.rule, r.projectName)));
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
    const parsed = createRecurringRuleSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const input = parsed.data;
    let projectName: string | null = null;

    if (input.projectId) {
      const [project] = await db
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(and(eq(projects.id, input.projectId), eq(projects.ownerId, ownerId)))
        .limit(1);
      if (!project) {
        return fail('PROJECT_NOT_FOUND', 'Referenced project does not exist', 404);
      }
      projectName = project.name;
    }

    const normalizedTime = input.timeOfDay.length === 5 ? `${input.timeOfDay}:00` : input.timeOfDay;
    const nextRunAt = computeNextRunAt({
      cadence: input.cadence,
      intervalValue: input.intervalValue,
      daysOfWeek: input.daysOfWeek ?? null,
      dayOfMonth: input.dayOfMonth ?? null,
      timeOfDay: normalizedTime,
      timezone: input.timezone,
    });

    const [inserted] = await db
      .insert(recurringRules)
      .values({
        ownerId,
        projectId: input.projectId ?? null,
        titleTemplate: input.titleTemplate,
        descriptionTemplate: input.descriptionTemplate ?? null,
        priority: input.priority,
        defaultTagIds: input.defaultTagIds,
        cadence: input.cadence,
        intervalValue: input.intervalValue,
        daysOfWeek: input.daysOfWeek ?? null,
        dayOfMonth: input.dayOfMonth ?? null,
        timeOfDay: normalizedTime,
        timezone: input.timezone,
        nextRunAt,
        isActive: input.isActive,
      })
      .returning();

    return created(mapRuleDto(inserted, projectName));
  } catch (error) {
    return authErrorResponse(error);
  }
}
