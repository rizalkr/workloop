import 'server-only';

import {
  AI_DRAFT_TOOLS,
  AI_READ_TOOLS,
  RECURRING_CADENCES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type AiDraftCardDto,
  type AiDraftToolName,
  type AiReadCitationDto,
  type AiReadToolName,
  type AiReviewChannel,
  type AiToolCall,
  type RecurringCadence,
  type TaskPriority,
} from '@workloop/shared';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { WorkloopDb } from '@/db';
import {
  projects,
  recurringRules,
  revisionRounds,
  shareLinks,
  tags,
  tasks,
} from '@/db/schema';
import { getTaskDetailForOwner, listTasksForOwner } from '@/lib/task-queries';
import { getJakartaNowContext } from './prompts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): boolean {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isReadTool(name: string): name is AiReadToolName {
  return (AI_READ_TOOLS as readonly string[]).includes(name);
}

export function isDraftTool(name: string): name is AiDraftToolName {
  return (AI_DRAFT_TOOLS as readonly string[]).includes(name);
}

function toOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toOptionalIsoDate(value: unknown): string | null {
  const str = toOptionalString(value);
  if (!str) return null;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return str;
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }
  if (typeof value === 'string' && value.trim()) {
    return value
      .split(/[,;\n]+/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }
  return [];
}

function toPriority(value: unknown): TaskPriority {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if ((TASK_PRIORITIES as readonly string[]).includes(lower)) {
      return lower as TaskPriority;
    }
  }
  return 'medium';
}

function toCadence(value: unknown): RecurringCadence | null {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if ((RECURRING_CADENCES as readonly string[]).includes(lower)) {
      return lower as RecurringCadence;
    }
  }
  return null;
}

export interface ReadToolExecutionResult {
  toolName: AiReadToolName;
  llmPayload: Record<string, unknown>;
  citation: AiReadCitationDto;
}

export async function executeReadTool(
  db: WorkloopDb,
  ownerId: string,
  toolCall: AiToolCall,
): Promise<ReadToolExecutionResult> {
  const toolName = toolCall.function.name;
  const args = toolCall.function.arguments ?? {};
  const jakarta = getJakartaNowContext();

  if (toolName === 'listTasks') {
    const rawStatus = toOptionalString(args.status);
    const status =
      rawStatus && (TASK_STATUSES as readonly string[]).includes(rawStatus) ? rawStatus : null;
    const rawProjectId = toOptionalString(args.projectId);
    const projectId = rawProjectId && isUuid(rawProjectId) ? rawProjectId.trim() : null;
    const rawPriority = toOptionalString(args.priority);
    const priority =
      rawPriority && (TASK_PRIORITIES as readonly string[]).includes(rawPriority)
        ? rawPriority
        : null;
    const query = toOptionalString(args.query);
    const filterTags = toStringArray(args.tags).map((t) => t.toLowerCase());
    const dueRange = toOptionalString(args.dueRange) ?? 'all';
    const rawLimit = typeof args.limit === 'number' ? Math.round(args.limit) : 15;
    const limit = Math.max(1, Math.min(30, rawLimit));

    let rows = await listTasksForOwner(db, ownerId, {
      status,
      projectId,
      priority,
      query,
      archived: false,
    });

    if (filterTags.length > 0) {
      rows = rows.filter((task) =>
        task.tags.some((tag) => filterTags.includes(tag.name.toLowerCase())),
      );
    }

    const nowMs = Date.now();
    if (dueRange === 'overdue') {
      rows = rows.filter(
        (task) =>
          task.status !== 'done' &&
          task.dueAt !== null &&
          new Date(task.dueAt).getTime() < nowMs,
      );
    } else if (dueRange === 'today') {
      rows = rows.filter((task) => {
        if (!task.dueAt) return false;
        const ms = new Date(task.dueAt).getTime();
        return ms >= jakarta.todayStart.getTime() && ms <= jakarta.todayEnd.getTime();
      });
    } else if (dueRange === 'this_week') {
      rows = rows.filter((task) => {
        if (!task.dueAt) return false;
        const ms = new Date(task.dueAt).getTime();
        return ms >= jakarta.weekStart.getTime() && ms <= jakarta.weekEnd.getTime();
      });
    }

    const total = rows.length;
    const sliced = rows.slice(0, limit);

    return {
      toolName: 'listTasks',
      llmPayload: {
        total,
        returned: sliced.length,
        timezone: 'Asia/Jakarta',
        results: sliced.map((t) => ({
          taskId: t.id,
          title: t.title,
          projectId: t.projectId,
          projectName: t.projectName ?? null,
          status: t.status,
          priority: t.priority,
          dueAt: t.dueAt,
          tags: t.tags.map((tag) => tag.name),
          currentRoundNumber: t.currentRoundNumber,
          openRevisionItemsCount: t.openRevisionItemsCount ?? 0,
          requesterName: t.requesterName,
        })),
      },
      citation: {
        tool: 'listTasks',
        count: total,
        taskIds: sliced.map((t) => t.id),
        summary: `listTasks (${total} match${total === 1 ? '' : 'es'})`,
      },
    };
  }

  if (toolName === 'getTaskRevisionHistory') {
    const taskId = toOptionalString(args.taskId);
    const includeResolved = args.includeResolved !== false;

    if (!taskId || !isUuid(taskId)) {
      return {
        toolName: 'getTaskRevisionHistory',
        llmPayload: {
          found: false,
          error: 'Invalid or missing taskId UUID',
        },
        citation: {
          tool: 'getTaskRevisionHistory',
          summary: 'getTaskRevisionHistory (missing taskId)',
        },
      };
    }

    const detail = await getTaskDetailForOwner(db, ownerId, taskId.trim());
    if (!detail) {
      return {
        toolName: 'getTaskRevisionHistory',
        llmPayload: {
          found: false,
          taskId,
        },
        citation: {
          tool: 'getTaskRevisionHistory',
          summary: 'getTaskRevisionHistory (not found)',
        },
      };
    }

    const rounds = detail.revisionRounds.map((round) => ({
      roundId: round.id,
      versionNumber: round.versionNumber,
      previewUrl: round.previewUrl,
      summaryChangelog: round.summaryChangelog,
      decision: round.decision,
      decidedBy: round.decidedBy,
      decidedAt: round.decidedAt,
      createdAt: round.createdAt,
      items: round.items
        .filter((item) => includeResolved || !item.isResolved)
        .map((item) => ({
          itemId: item.id,
          content: item.content,
          sourceNote: item.sourceNote,
          isResolved: item.isResolved,
          createdBy: item.createdBy,
        })),
    }));

    return {
      toolName: 'getTaskRevisionHistory',
      llmPayload: {
        found: true,
        taskId: detail.id,
        title: detail.title,
        status: detail.status,
        currentRoundNumber: detail.currentRoundNumber,
        openRevisionItemsCount: detail.openRevisionItemsCount ?? 0,
        rounds,
      },
      citation: {
        tool: 'getTaskRevisionHistory',
        count: rounds.length,
        taskIds: [detail.id],
        summary: `getTaskRevisionHistory (${detail.title}, ${rounds.length} round${rounds.length === 1 ? '' : 's'})`,
      },
    };
  }

  // getWorkloadSummary
  const rawDateRange = toOptionalString(args.dateRange);
  const dateRange =
    rawDateRange && ['today', 'this_week', 'this_month'].includes(rawDateRange)
      ? rawDateRange
      : 'today';
  const rawProjectId = toOptionalString(args.projectId);
  const projectId = rawProjectId && isUuid(rawProjectId) ? rawProjectId.trim() : null;

  const [allTasks, ownerProjects, rules] = await Promise.all([
    listTasksForOwner(db, ownerId, { projectId, archived: false }),
    db
      .select({ id: projects.id, name: projects.name, category: projects.category })
      .from(projects)
      .where(eq(projects.ownerId, ownerId)),
    db
      .select({
        id: recurringRules.id,
        titleTemplate: recurringRules.titleTemplate,
        cadence: recurringRules.cadence,
        nextRunAt: recurringRules.nextRunAt,
        isActive: recurringRules.isActive,
      })
      .from(recurringRules)
      .where(and(eq(recurringRules.ownerId, ownerId), eq(recurringRules.isActive, true))),
  ]);

  const categoryByProjectId = new Map(ownerProjects.map((p) => [p.id, p.category]));
  const windowStart =
    dateRange === 'this_month'
      ? jakarta.monthStart
      : dateRange === 'this_week'
        ? jakarta.weekStart
        : jakarta.todayStart;
  const windowEnd =
    dateRange === 'this_month'
      ? jakarta.monthEnd
      : dateRange === 'this_week'
        ? jakarta.weekEnd
        : jakarta.todayEnd;
  const nowMs = Date.now();

  let overdueCount = 0;
  let dueInRangeCount = 0;
  let inProgressCount = 0;
  let readyForReviewCount = 0;
  let revisionNeededCount = 0;
  let completedInRangeCount = 0;
  let openRevisionItems = 0;
  const byStream = { web_dev: 0, bi: 0, general: 0 };
  const byPriority = { low: 0, medium: 0, high: 0, urgent: 0 };

  for (const task of allTasks) {
    if (task.status !== 'done') {
      byPriority[task.priority] += 1;
      const projCategory = task.projectId ? categoryByProjectId.get(task.projectId) : null;
      const tagNames = task.tags.map((t) => t.name.toLowerCase());
      if (projCategory === 'bi' || tagNames.some((n) => n === 'bi' || n === 'dashboard')) {
        byStream.bi += 1;
      } else if (
        projCategory === 'web_dev' ||
        tagNames.some((n) => n === 'web dev' || n === 'bug')
      ) {
        byStream.web_dev += 1;
      } else {
        byStream.general += 1;
      }
    }

    if (task.status === 'in_progress') inProgressCount += 1;
    if (task.status === 'ready_for_review') readyForReviewCount += 1;
    if (task.status === 'revision_needed') revisionNeededCount += 1;
    openRevisionItems += task.openRevisionItemsCount ?? 0;

    if (task.dueAt) {
      const dueMs = new Date(task.dueAt).getTime();
      if (task.status !== 'done' && dueMs < nowMs) overdueCount += 1;
      if (task.status !== 'done' && dueMs >= windowStart.getTime() && dueMs <= windowEnd.getTime()) {
        dueInRangeCount += 1;
      }
    }
    if (task.completedAt) {
      const compMs = new Date(task.completedAt).getTime();
      if (compMs >= windowStart.getTime() && compMs <= windowEnd.getTime()) {
        completedInRangeCount += 1;
      }
    }
  }

  const recurringDueInRange = rules
    .filter((r) => {
      const ms = r.nextRunAt.getTime();
      return ms >= windowStart.getTime() && ms <= windowEnd.getTime();
    })
    .map((r) => ({
      ruleId: r.id,
      titleTemplate: r.titleTemplate,
      cadence: r.cadence,
      nextRunAt: r.nextRunAt.toISOString(),
    }));

  return {
    toolName: 'getWorkloadSummary',
    llmPayload: {
      dateRange,
      timezone: 'Asia/Jakarta',
      totalActiveTasks: allTasks.filter((t) => t.status !== 'done').length,
      overdueCount,
      dueInRangeCount,
      inProgressCount,
      readyForReviewCount,
      revisionNeededCount,
      completedInRangeCount,
      openRevisionItems,
      byStream,
      byPriority,
      recurringDueInRange,
    },
    citation: {
      tool: 'getWorkloadSummary',
      count: allTasks.length,
      summary: `getWorkloadSummary (${dateRange}, ${overdueCount} overdue, ${dueInRangeCount} due)`,
    },
  };
}

export interface DraftToolResult {
  card: AiDraftCardDto;
  llmPayload: Record<string, unknown>;
}

export async function buildDraftCard(
  db: WorkloopDb,
  ownerId: string,
  toolCall: AiToolCall,
): Promise<DraftToolResult> {
  const toolName = toolCall.function.name;
  const args = toolCall.function.arguments ?? {};

  if (toolName === 'proposeTaskFromBrief') {
    const [ownerProjects, ownerTags] = await Promise.all([
      db
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(and(eq(projects.ownerId, ownerId), eq(projects.isArchived, false)))
        .orderBy(asc(projects.name)),
      db.select({ id: tags.id, name: tags.name }).from(tags).where(eq(tags.ownerId, ownerId)),
    ]);

    const rawProject = toOptionalString(args.projectId);
    let matchedProject: { id: string; name: string } | null = null;
    if (rawProject) {
      if (isUuid(rawProject)) {
        matchedProject = ownerProjects.find((p) => p.id === rawProject) ?? null;
      } else {
        matchedProject =
          ownerProjects.find((p) => p.name.toLowerCase() === rawProject.toLowerCase()) ?? null;
      }
    }

    const requestedTags = toStringArray(args.tags);
    const tagByLower = new Map(ownerTags.map((t) => [t.name.toLowerCase(), t]));
    const matchedTagIds: string[] = [];
    const matchedTagNames: string[] = [];
    for (const tagName of requestedTags) {
      const found = tagByLower.get(tagName.toLowerCase());
      if (found && !matchedTagIds.includes(found.id)) {
        matchedTagIds.push(found.id);
        matchedTagNames.push(found.name);
      }
    }

    const title = toOptionalString(args.title) ?? 'Untitled Draft Task';
    const description = toOptionalString(args.description);
    const priority = toPriority(args.priority);
    const dueAt = toOptionalIsoDate(args.dueAt);
    const reminderAt = toOptionalIsoDate(args.reminderAt);
    const requesterName = toOptionalString(args.requesterName);
    const recurringCadence = toCadence(args.recurringCadence);

    return {
      card: {
        kind: 'task_brief',
        toolName: 'proposeTaskFromBrief',
        rawToolCall: toolCall,
        proposal: {
          title,
          projectId: matchedProject?.id ?? null,
          projectName: matchedProject?.name ?? null,
          description,
          tags: matchedTagNames.length > 0 ? matchedTagNames : requestedTags,
          tagIds: matchedTagIds,
          priority,
          dueAt,
          reminderAt,
          requesterName,
          recurringCadence,
        },
      },
      llmPayload: {
        drafted: true,
        kind: 'task_brief',
        title,
        projectId: matchedProject?.id ?? null,
        priority,
        dueAt,
      },
    };
  }

  if (toolName === 'proposeRevisionItems') {
    const rawTaskId = toOptionalString(args.taskId);
    let taskRow: { id: string; title: string } | null = null;
    let activeRound: { id: string; versionNumber: number } | null = null;

    if (rawTaskId && isUuid(rawTaskId)) {
      const [found] = await db
        .select({ id: tasks.id, title: tasks.title })
        .from(tasks)
        .where(and(eq(tasks.id, rawTaskId.trim()), eq(tasks.ownerId, ownerId)))
        .limit(1);

      if (found) {
        taskRow = found;
        const [round] = await db
          .select({ id: revisionRounds.id, versionNumber: revisionRounds.versionNumber })
          .from(revisionRounds)
          .where(and(eq(revisionRounds.taskId, found.id), eq(revisionRounds.ownerId, ownerId)))
          .orderBy(desc(revisionRounds.versionNumber))
          .limit(1);
        activeRound = round ?? null;
      }
    }

    const rawItems = Array.isArray(args.items) ? args.items : [];
    const items = rawItems
      .map((item) => {
        if (typeof item === 'string') {
          const content = item.trim();
          return content ? { content, sourceNote: null } : null;
        }
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          const content = toOptionalString(rec.content);
          if (!content) return null;
          return { content, sourceNote: toOptionalString(rec.sourceNote) };
        }
        return null;
      })
      .filter((item): item is { content: string; sourceNote: string | null } => item !== null)
      .slice(0, 50);

    const targetStatus =
      args.targetStatus === 'in_progress' ? 'in_progress' : 'revision_needed';
    const roundNote = toOptionalString(args.roundNote);

    return {
      card: {
        kind: 'revision_items',
        toolName: 'proposeRevisionItems',
        rawToolCall: toolCall,
        proposal: {
          taskId: taskRow?.id ?? null,
          taskTitle: taskRow?.title ?? null,
          activeRoundId: activeRound?.id ?? null,
          activeVersionNumber: activeRound?.versionNumber ?? null,
          targetStatus,
          roundNote,
          items,
        },
      },
      llmPayload: {
        drafted: true,
        kind: 'revision_items',
        taskId: taskRow?.id ?? null,
        itemCount: items.length,
        activeVersionNumber: activeRound?.versionNumber ?? null,
      },
    };
  }

  // draftReviewMessage
  const rawTaskId = toOptionalString(args.taskId);
  const channel: AiReviewChannel = args.channel === 'email' ? 'email' : 'whatsapp';
  const includeShareLink = Boolean(args.includeShareLink);
  const requestedVersion =
    typeof args.versionNumber === 'number' && Number.isFinite(args.versionNumber)
      ? Math.round(args.versionNumber)
      : null;

  const detail =
    rawTaskId && isUuid(rawTaskId)
      ? await getTaskDetailForOwner(db, ownerId, rawTaskId.trim())
      : null;

  let hasActiveShareLink = false;
  if (detail) {
    const [activeLink] = await db
      .select({ id: shareLinks.id })
      .from(shareLinks)
      .where(
        and(
          eq(shareLinks.ownerId, ownerId),
          eq(shareLinks.taskId, detail.id),
          isNull(shareLinks.revokedAt),
        ),
      )
      .limit(1);
    hasActiveShareLink = Boolean(activeLink);
  }

  const targetRound = detail
    ? (requestedVersion
        ? detail.revisionRounds.find((r) => r.versionNumber === requestedVersion)
        : detail.revisionRounds[0]) ?? null
    : null;

  const versionNumber = targetRound?.versionNumber ?? (detail?.currentRoundNumber || null);
  const previewUrl = targetRound?.previewUrl ?? null;
  const changelog = targetRound?.summaryChangelog ?? null;
  const resolvedCount = targetRound?.items.filter((i) => i.isResolved).length ?? 0;

  const lines: string[] = [];
  if (detail) {
    const versionTag = versionNumber ? ` v${versionNumber}` : '';
    lines.push(`Halo${detail.requesterName ? ` ${detail.requesterName}` : ''},`);
    lines.push(`Update deliverable untuk *${detail.title}*${versionTag} sudah siap direview.`);
    if (changelog) {
      lines.push('');
      lines.push(`Ringkasan perubahan: ${changelog}`);
    }
    if (resolvedCount > 0) {
      lines.push(`(${resolvedCount} poin revisi pada checklist sudah diselesaikan.)`);
    }
    if (previewUrl) {
      lines.push('');
      lines.push(`Preview URL: ${previewUrl}`);
    }
    if (includeShareLink) {
      lines.push('');
      lines.push('[Gunakan tombol "Generate & Insert Share Link" di kartu ini untuk menyisipkan link /r/{token}]');
    }
    lines.push('');
    lines.push('Mohon infonya jika sudah sesuai atau ada penyesuaian lanjutan. Terima kasih!');
  } else {
    lines.push('Task tidak ditemukan di workspace Anda. Pilih task terlebih dahulu untuk menyusun pesan review.');
  }

  const subject =
    channel === 'email' && detail
      ? `[Review${versionNumber ? ` v${versionNumber}` : ''}] ${detail.title}`
      : null;

  return {
    card: {
      kind: 'review_message',
      toolName: 'draftReviewMessage',
      rawToolCall: toolCall,
      proposal: {
        taskId: detail?.id ?? null,
        taskTitle: detail?.title ?? null,
        channel,
        versionNumber,
        previewUrl,
        includeShareLink,
        hasActiveShareLink,
        subject,
        messageBody: lines.join('\n'),
      },
    },
    llmPayload: {
      drafted: true,
      kind: 'review_message',
      taskId: detail?.id ?? null,
      channel,
      versionNumber,
    },
  };
}
