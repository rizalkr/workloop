import { z } from 'zod';
import {
  DEVICE_PLATFORMS,
  NOTIFICATION_TYPES,
  REMINDER_KINDS,
  REVISION_DECISIONS,
  TASK_PRIORITIES,
  TASK_SOURCES,
  TASK_STATUSES,
} from '../constants';
import type {
  AttachmentDto,
  DeviceTokenDto,
  NotificationDto,
  ProjectDto,
  RevisionItemDto,
  RevisionRoundDto,
  TagDto,
  TaskDetailDto,
  TaskDto,
  TaskReminderDto,
} from '../types';

const idSchema = z.string().min(1);

export const deletedIdResponseSchema = z.object({
  deletedId: idSchema,
});

export const revokedIdResponseSchema = z.object({
  revokedId: idSchema,
});

export const tagDtoSchema: z.ZodType<TagDto> = z.object({
  id: idSchema,
  name: z.string(),
  color: z.string(),
});

export const projectDtoSchema: z.ZodType<ProjectDto> = z.object({
  id: idSchema,
  name: z.string(),
  slug: z.string(),
  category: z.string(),
  color: z.string(),
  isArchived: z.boolean(),
});

export const attachmentDtoSchema: z.ZodType<AttachmentDto> = z.object({
  id: idSchema,
  taskId: idSchema,
  revisionRoundId: idSchema.nullable(),
  uploadedBy: z.enum(['owner', 'stakeholder']),
  originalFilename: z.string(),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  uploadStatus: z.enum(['pending', 'ready', 'deleted']),
  createdAt: z.string(),
});

export const taskReminderDtoSchema: z.ZodType<TaskReminderDto> = z.object({
  id: idSchema,
  taskId: idSchema,
  kind: z.enum(REMINDER_KINDS),
  remindAt: z.string(),
  channelPush: z.boolean(),
  channelEmail: z.boolean(),
  sentAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  createdAt: z.string(),
});

export const revisionItemDtoSchema: z.ZodType<RevisionItemDto> = z.object({
  id: idSchema,
  revisionRoundId: idSchema,
  taskId: idSchema,
  content: z.string(),
  sourceNote: z.string().nullable(),
  isResolved: z.boolean(),
  resolvedAt: z.string().nullable(),
  position: z.number(),
  createdBy: z.enum(['owner', 'stakeholder', 'ai_draft']),
  createdAt: z.string(),
});

export const revisionRoundSummaryDtoSchema = z.object({
  id: idSchema,
  taskId: idSchema,
  versionNumber: z.number().int(),
  previewUrl: z.string().nullable(),
  summaryChangelog: z.string().nullable(),
  decision: z.enum(REVISION_DECISIONS),
  decidedBy: z.enum(['owner', 'stakeholder']).nullable(),
  decidedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});

export const revisionRoundDtoSchema: z.ZodType<RevisionRoundDto> = z.object({
  id: idSchema,
  taskId: idSchema,
  versionNumber: z.number().int(),
  previewUrl: z.string().nullable(),
  summaryChangelog: z.string().nullable(),
  decision: z.enum(REVISION_DECISIONS),
  decidedBy: z.enum(['owner', 'stakeholder']).nullable(),
  decidedAt: z.string().nullable(),
  createdAt: z.string(),
  items: z.array(revisionItemDtoSchema),
  attachments: z.array(attachmentDtoSchema),
});

export const createdRevisionRoundResponseSchema = z.object({
  id: idSchema,
  taskId: idSchema,
  versionNumber: z.number().int(),
  previewUrl: z.string().nullable(),
  summaryChangelog: z.string().nullable(),
  decision: z.enum(REVISION_DECISIONS),
  decidedBy: z.enum(['owner', 'stakeholder']).nullable(),
  decidedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
  items: z.array(revisionItemDtoSchema),
  attachments: z.array(attachmentDtoSchema),
  taskStatus: z.enum(TASK_STATUSES),
});

export const updateRevisionDecisionResponseSchema = z.object({
  round: revisionRoundSummaryDtoSchema,
  taskStatus: z.enum(TASK_STATUSES),
  addedItems: z.array(revisionItemDtoSchema),
});

export const taskDtoSchema: z.ZodType<TaskDto> = z.object({
  id: idSchema,
  projectId: idSchema.nullable(),
  projectName: z.string().nullable().optional(),
  title: z.string(),
  description: z.string().nullable(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  position: z.number(),
  dueAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
  source: z.enum(TASK_SOURCES),
  requesterName: z.string().nullable(),
  currentRoundNumber: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
  tags: z.array(tagDtoSchema),
  openRevisionItemsCount: z.number().int().nonnegative().optional(),
});

export const taskDetailDtoSchema: z.ZodType<TaskDetailDto> = z.object({
  id: idSchema,
  projectId: idSchema.nullable(),
  projectName: z.string().nullable().optional(),
  title: z.string(),
  description: z.string().nullable(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  position: z.number(),
  dueAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
  source: z.enum(TASK_SOURCES),
  requesterName: z.string().nullable(),
  currentRoundNumber: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
  tags: z.array(tagDtoSchema),
  openRevisionItemsCount: z.number().int().nonnegative().optional(),
  revisionRounds: z.array(revisionRoundDtoSchema),
  attachments: z.array(attachmentDtoSchema),
  reminders: z.array(taskReminderDtoSchema),
});

export const updateTaskStatusResponseSchema = z.object({
  id: idSchema,
  status: z.enum(TASK_STATUSES),
  position: z.number(),
  completedAt: z.string().nullable(),
  archivedAt: z.string().nullable(),
  updatedAt: z.string(),
});

export const presignUploadResponseSchema = z.object({
  attachmentId: idSchema,
  uploadUrl: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
});

export const presignDownloadResponseSchema = z.object({
  id: idSchema,
  downloadUrl: z.string().url(),
  fileDownloadUrl: z.string().url().optional(),
  expiresInSeconds: z.number().int().positive(),
});

export const notificationDtoSchema: z.ZodType<NotificationDto> = z.object({
  id: idSchema,
  taskId: idSchema.nullable(),
  type: z.enum(NOTIFICATION_TYPES),
  title: z.string(),
  body: z.string(),
  deepLink: z.string().nullable(),
  isRead: z.boolean(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});

export const notificationsListResponseSchema = z.object({
  items: z.array(notificationDtoSchema),
  unreadCount: z.number().int().nonnegative(),
});

export const markNotificationsResponseSchema = z.object({
  unreadCount: z.number().int().nonnegative(),
});

export const deviceTokenDtoSchema: z.ZodType<DeviceTokenDto> = z.object({
  id: idSchema,
  platform: z.enum(DEVICE_PLATFORMS),
  deviceLabel: z.string().nullable(),
  tokenPreview: z.string(),
  lastSeenAt: z.string(),
  revokedAt: z.string().nullable(),
  createdAt: z.string(),
});

export type DeletedIdResult = z.infer<typeof deletedIdResponseSchema>;
export type RevokedIdResult = z.infer<typeof revokedIdResponseSchema>;
export type RevisionRoundSummaryDto = z.infer<typeof revisionRoundSummaryDtoSchema>;
export type CreatedRevisionRoundResult = z.infer<typeof createdRevisionRoundResponseSchema>;
export type UpdateRevisionDecisionResult = z.infer<typeof updateRevisionDecisionResponseSchema>;
export type UpdateTaskStatusResult = z.infer<typeof updateTaskStatusResponseSchema>;
export type PresignUploadResult = z.infer<typeof presignUploadResponseSchema>;
export type PresignDownloadResult = z.infer<typeof presignDownloadResponseSchema>;
export type NotificationsListResult = z.infer<typeof notificationsListResponseSchema>;
export type MarkNotificationsResult = z.infer<typeof markNotificationsResponseSchema>;
