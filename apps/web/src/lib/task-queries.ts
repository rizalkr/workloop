import 'server-only';

import {
  DEFAULT_TAG_PRESETS,
  type AttachmentDto,
  type ReminderKind,
  type RevisionItemDto,
  type RevisionRoundDto,
  type TagDto,
  type TaskDetailDto,
  type TaskDto,
  type TaskPriority,
  type TaskReminderDto,
  type TaskSource,
  type TaskStatus,
} from '@workloop/shared';
import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import type { WorkloopDb } from '@/db';
import {
  attachments,
  projects,
  revisionItems,
  revisionRounds,
  tags,
  taskReminders,
  taskTags,
  tasks,
} from '@/db/schema';

export async function ensureDefaultTags(db: WorkloopDb, ownerId: string): Promise<TagDto[]> {
  const existing = await db
    .select({ id: tags.id, name: tags.name, color: tags.color })
    .from(tags)
    .where(eq(tags.ownerId, ownerId))
    .orderBy(asc(tags.createdAt));

  if (existing.length > 0) {
    return existing;
  }

  const inserted = await db
    .insert(tags)
    .values(
      DEFAULT_TAG_PRESETS.map((preset) => ({
        ownerId,
        name: preset.name,
        color: preset.color,
      })),
    )
    .onConflictDoNothing()
    .returning({ id: tags.id, name: tags.name, color: tags.color });

  if (inserted.length > 0) {
    return inserted;
  }

  return db
    .select({ id: tags.id, name: tags.name, color: tags.color })
    .from(tags)
    .where(eq(tags.ownerId, ownerId))
    .orderBy(asc(tags.createdAt));
}

export interface ListTasksFilter {
  status?: string | null;
  projectId?: string | null;
  tagId?: string | null;
  priority?: string | null;
  archived?: boolean;
  query?: string | null;
}

export async function listTasksForOwner(
  db: WorkloopDb,
  ownerId: string,
  filters: ListTasksFilter = {},
): Promise<TaskDto[]> {
  const conditions = [eq(tasks.ownerId, ownerId)];

  if (filters.archived) {
    conditions.push(isNotNull(tasks.archivedAt));
  } else {
    conditions.push(isNull(tasks.archivedAt));
  }

  if (filters.status) {
    conditions.push(eq(tasks.status, filters.status));
  }
  if (filters.projectId) {
    conditions.push(eq(tasks.projectId, filters.projectId));
  }
  if (filters.priority) {
    conditions.push(eq(tasks.priority, filters.priority));
  }
  if (filters.query?.trim()) {
    const q = `%${filters.query.trim()}%`;
    conditions.push(or(ilike(tasks.title, q), ilike(tasks.description, q))!);
  }

  if (filters.tagId) {
    const taggedRows = await db
      .select({ taskId: taskTags.taskId })
      .from(taskTags)
      .where(eq(taskTags.tagId, filters.tagId));
    const taggedIds = taggedRows.map((r) => r.taskId);
    if (taggedIds.length === 0) return [];
    conditions.push(inArray(tasks.id, taggedIds));
  }

  const taskRows = await db
    .select({
      id: tasks.id,
      projectId: tasks.projectId,
      projectName: projects.name,
      title: tasks.title,
      description: tasks.description,
      status: tasks.status,
      priority: tasks.priority,
      position: tasks.position,
      dueAt: tasks.dueAt,
      completedAt: tasks.completedAt,
      archivedAt: tasks.archivedAt,
      source: tasks.source,
      requesterName: tasks.requesterName,
      currentRoundNumber: tasks.currentRoundNumber,
      createdAt: tasks.createdAt,
      updatedAt: tasks.updatedAt,
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(...conditions))
    .orderBy(asc(tasks.position), desc(tasks.createdAt));

  if (taskRows.length === 0) return [];

  const taskIds = taskRows.map((row) => row.id);
  const [tagLinks, openItemRows] = await Promise.all([
    db
      .select({
        taskId: taskTags.taskId,
        id: tags.id,
        name: tags.name,
        color: tags.color,
      })
      .from(taskTags)
      .innerJoin(tags, eq(taskTags.tagId, tags.id))
      .where(inArray(taskTags.taskId, taskIds)),
    db
      .select({
        taskId: revisionItems.taskId,
      })
      .from(revisionItems)
      .where(and(inArray(revisionItems.taskId, taskIds), eq(revisionItems.isResolved, false))),
  ]);

  const tagsByTask = new Map<string, TagDto[]>();
  for (const row of tagLinks) {
    const list = tagsByTask.get(row.taskId) ?? [];
    list.push({ id: row.id, name: row.name, color: row.color });
    tagsByTask.set(row.taskId, list);
  }

  const openCountByTask = new Map<string, number>();
  for (const row of openItemRows) {
    openCountByTask.set(row.taskId, (openCountByTask.get(row.taskId) ?? 0) + 1);
  }

  return taskRows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    projectName: row.projectName,
    title: row.title,
    description: row.description,
    status: row.status as TaskStatus,
    priority: row.priority as TaskPriority,
    position: row.position,
    dueAt: row.dueAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    source: row.source as TaskSource,
    requesterName: row.requesterName,
    currentRoundNumber: row.currentRoundNumber,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    tags: tagsByTask.get(row.id) ?? [],
    openRevisionItemsCount: openCountByTask.get(row.id) ?? 0,
  }));
}

function mapRevisionRoundsAndAttachments(
  roundRows: Array<typeof revisionRounds.$inferSelect>,
  itemRows: Array<typeof revisionItems.$inferSelect>,
  attachmentRows: Array<typeof attachments.$inferSelect>,
): {
  mappedAttachments: AttachmentDto[];
  mappedRounds: RevisionRoundDto[];
  openCount: number;
} {
  const mappedAttachments: AttachmentDto[] = attachmentRows.map((att) => ({
    id: att.id,
    taskId: att.taskId,
    revisionRoundId: att.revisionRoundId,
    uploadedBy: att.uploadedBy as 'owner' | 'stakeholder',
    originalFilename: att.originalFilename,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    uploadStatus: att.uploadStatus as 'pending' | 'ready' | 'deleted',
    createdAt: att.createdAt.toISOString(),
  }));

  const attachmentsByRound = new Map<string, AttachmentDto[]>();
  for (const att of mappedAttachments) {
    if (!att.revisionRoundId) continue;
    const list = attachmentsByRound.get(att.revisionRoundId) ?? [];
    list.push(att);
    attachmentsByRound.set(att.revisionRoundId, list);
  }

  const itemsByRound = new Map<string, RevisionItemDto[]>();
  let openCount = 0;
  for (const item of itemRows) {
    if (!item.isResolved) openCount += 1;
    const list = itemsByRound.get(item.revisionRoundId) ?? [];
    list.push({
      id: item.id,
      revisionRoundId: item.revisionRoundId,
      taskId: item.taskId,
      content: item.content,
      sourceNote: item.sourceNote,
      isResolved: item.isResolved,
      resolvedAt: item.resolvedAt?.toISOString() ?? null,
      position: item.position,
      createdBy: item.createdBy as 'owner' | 'stakeholder' | 'ai_draft',
      createdAt: item.createdAt.toISOString(),
    });
    itemsByRound.set(item.revisionRoundId, list);
  }

  const mappedRounds: RevisionRoundDto[] = roundRows.map((round) => ({
    id: round.id,
    taskId: round.taskId,
    versionNumber: round.versionNumber,
    previewUrl: round.previewUrl,
    summaryChangelog: round.summaryChangelog,
    decision: round.decision as RevisionRoundDto['decision'],
    decidedBy: (round.decidedBy as 'owner' | 'stakeholder' | null) ?? null,
    decidedAt: round.decidedAt?.toISOString() ?? null,
    createdAt: round.createdAt.toISOString(),
    items: itemsByRound.get(round.id) ?? [],
    attachments: attachmentsByRound.get(round.id) ?? [],
  }));

  return { mappedAttachments, mappedRounds, openCount };
}

export async function getTaskDetailForOwner(
  db: WorkloopDb,
  ownerId: string,
  taskId: string,
): Promise<TaskDetailDto | null> {
  const [taskRow] = await db
    .select({
      id: tasks.id,
      projectId: tasks.projectId,
      projectName: projects.name,
      title: tasks.title,
      description: tasks.description,
      status: tasks.status,
      priority: tasks.priority,
      position: tasks.position,
      dueAt: tasks.dueAt,
      completedAt: tasks.completedAt,
      archivedAt: tasks.archivedAt,
      source: tasks.source,
      requesterName: tasks.requesterName,
      currentRoundNumber: tasks.currentRoundNumber,
      createdAt: tasks.createdAt,
      updatedAt: tasks.updatedAt,
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(eq(tasks.id, taskId), eq(tasks.ownerId, ownerId)))
    .limit(1);

  if (!taskRow) return null;

  const [taskTagRows, roundRows, itemRows, attachmentRows, reminderRows] = await Promise.all([
    db
      .select({ id: tags.id, name: tags.name, color: tags.color })
      .from(taskTags)
      .innerJoin(tags, eq(taskTags.tagId, tags.id))
      .where(eq(taskTags.taskId, taskId)),
    db
      .select()
      .from(revisionRounds)
      .where(and(eq(revisionRounds.taskId, taskId), eq(revisionRounds.ownerId, ownerId)))
      .orderBy(desc(revisionRounds.versionNumber)),
    db
      .select()
      .from(revisionItems)
      .where(and(eq(revisionItems.taskId, taskId), eq(revisionItems.ownerId, ownerId)))
      .orderBy(asc(revisionItems.position), asc(revisionItems.createdAt)),
    db
      .select()
      .from(attachments)
      .where(
        and(
          eq(attachments.taskId, taskId),
          eq(attachments.ownerId, ownerId),
          eq(attachments.uploadStatus, 'ready'),
        ),
      )
      .orderBy(desc(attachments.createdAt)),
    db
      .select()
      .from(taskReminders)
      .where(
        and(
          eq(taskReminders.taskId, taskId),
          eq(taskReminders.ownerId, ownerId),
          isNull(taskReminders.cancelledAt),
        ),
      )
      .orderBy(asc(taskReminders.remindAt)),
  ]);

  const { mappedAttachments, mappedRounds, openCount } = mapRevisionRoundsAndAttachments(
    roundRows,
    itemRows,
    attachmentRows,
  );

  const mappedReminders: TaskReminderDto[] = reminderRows.map((rem) => ({
    id: rem.id,
    taskId: rem.taskId,
    kind: rem.kind as ReminderKind,
    remindAt: rem.remindAt.toISOString(),
    channelPush: rem.channelPush,
    channelEmail: rem.channelEmail,
    sentAt: rem.sentAt?.toISOString() ?? null,
    cancelledAt: rem.cancelledAt?.toISOString() ?? null,
    createdAt: rem.createdAt.toISOString(),
  }));

  return {
    id: taskRow.id,
    projectId: taskRow.projectId,
    projectName: taskRow.projectName,
    title: taskRow.title,
    description: taskRow.description,
    status: taskRow.status as TaskStatus,
    priority: taskRow.priority as TaskPriority,
    position: taskRow.position,
    dueAt: taskRow.dueAt?.toISOString() ?? null,
    completedAt: taskRow.completedAt?.toISOString() ?? null,
    archivedAt: taskRow.archivedAt?.toISOString() ?? null,
    source: taskRow.source as TaskSource,
    requesterName: taskRow.requesterName,
    currentRoundNumber: taskRow.currentRoundNumber,
    createdAt: taskRow.createdAt.toISOString(),
    updatedAt: taskRow.updatedAt.toISOString(),
    tags: taskTagRows,
    openRevisionItemsCount: openCount,
    revisionRounds: mappedRounds,
    attachments: mappedAttachments,
    reminders: mappedReminders,
  };
}

export interface PublicReviewTaskDetail {
  id: string;
  projectName: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueAt: string | null;
  currentRoundNumber: number;
  revisionRounds: RevisionRoundDto[];
  attachments: AttachmentDto[];
}

export async function getPublicReviewTaskDetail(
  db: WorkloopDb,
  ownerId: string,
  taskId: string,
): Promise<PublicReviewTaskDetail | null> {
  const [taskRows, roundRows, itemRows, attachmentRows] = await Promise.all([
    db
      .select({
        id: tasks.id,
        projectName: projects.name,
        title: tasks.title,
        description: tasks.description,
        status: tasks.status,
        priority: tasks.priority,
        dueAt: tasks.dueAt,
        currentRoundNumber: tasks.currentRoundNumber,
      })
      .from(tasks)
      .leftJoin(projects, eq(tasks.projectId, projects.id))
      .where(and(eq(tasks.id, taskId), eq(tasks.ownerId, ownerId)))
      .limit(1),
    db
      .select()
      .from(revisionRounds)
      .where(and(eq(revisionRounds.taskId, taskId), eq(revisionRounds.ownerId, ownerId)))
      .orderBy(desc(revisionRounds.versionNumber)),
    db
      .select()
      .from(revisionItems)
      .where(and(eq(revisionItems.taskId, taskId), eq(revisionItems.ownerId, ownerId)))
      .orderBy(asc(revisionItems.position), asc(revisionItems.createdAt)),
    db
      .select()
      .from(attachments)
      .where(
        and(
          eq(attachments.taskId, taskId),
          eq(attachments.ownerId, ownerId),
          eq(attachments.uploadStatus, 'ready'),
        ),
      )
      .orderBy(desc(attachments.createdAt)),
  ]);

  const taskRow = taskRows[0];
  if (!taskRow) return null;

  const { mappedAttachments, mappedRounds } = mapRevisionRoundsAndAttachments(
    roundRows,
    itemRows,
    attachmentRows,
  );

  return {
    id: taskRow.id,
    projectName: taskRow.projectName,
    title: taskRow.title,
    description: taskRow.description,
    status: taskRow.status as TaskStatus,
    priority: taskRow.priority as TaskPriority,
    dueAt: taskRow.dueAt?.toISOString() ?? null,
    currentRoundNumber: taskRow.currentRoundNumber,
    revisionRounds: mappedRounds,
    attachments: mappedAttachments,
  };
}
