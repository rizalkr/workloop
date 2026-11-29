import type { z } from 'zod';
import type {
  ApiKeyScope,
  DevicePlatform,
  NotificationType,
  ProjectCategory,
  RecurringCadence,
  ReminderKind,
  RevisionDecision,
  ShareLinkScope,
  TaskPriority,
  TaskSource,
  TaskStatus,
} from './constants';
import type {
  createApiKeySchema,
  createProjectSchema,
  createRecurringRuleSchema,
  createRevisionItemSchema,
  createRevisionRoundSchema,
  createShareLinkSchema,
  createTagSchema,
  createTaskReminderSchema,
  createTaskSchema,
  markNotificationsSchema,
  presignUploadSchema,
  publicPresignUploadSchema,
  publicProjectRequestSchema,
  publicReviewActionSchema,
  registerDeviceTokenSchema,
  updateRecurringRuleSchema,
  updateRevisionDecisionSchema,
  updateRevisionItemSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
  verifySharePinSchema,
} from './schemas';

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type CreateTagInput = z.infer<typeof createTagSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type UpdateTaskStatusInput = z.infer<typeof updateTaskStatusSchema>;
export type CreateRevisionRoundInput = z.infer<typeof createRevisionRoundSchema>;
export type UpdateRevisionDecisionInput = z.infer<typeof updateRevisionDecisionSchema>;
export type CreateRevisionItemInput = z.infer<typeof createRevisionItemSchema>;
export type UpdateRevisionItemInput = z.infer<typeof updateRevisionItemSchema>;
export type PresignUploadInput = z.infer<typeof presignUploadSchema>;
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;
export type CreateShareLinkInput = z.infer<typeof createShareLinkSchema>;
export type VerifySharePinInput = z.infer<typeof verifySharePinSchema>;
export type PublicProjectRequestInput = z.infer<typeof publicProjectRequestSchema>;
export type PublicReviewActionInput = z.infer<typeof publicReviewActionSchema>;
export type PublicPresignUploadInput = z.infer<typeof publicPresignUploadSchema>;
export type CreateRecurringRuleInput = z.infer<typeof createRecurringRuleSchema>;
export type UpdateRecurringRuleInput = z.infer<typeof updateRecurringRuleSchema>;
export type CreateTaskReminderInput = z.infer<typeof createTaskReminderSchema>;
export type MarkNotificationsInput = z.infer<typeof markNotificationsSchema>;
export type RegisterDeviceTokenInput = z.infer<typeof registerDeviceTokenSchema>;

export interface TagDto {
  id: string;
  name: string;
  color: string;
}

export interface ProjectDto {
  id: string;
  name: string;
  slug: string;
  category: ProjectCategory;
  color: string;
  isArchived: boolean;
}

export interface AttachmentDto {
  id: string;
  taskId: string;
  revisionRoundId: string | null;
  uploadedBy: 'owner' | 'stakeholder';
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  uploadStatus: 'pending' | 'ready' | 'deleted';
  createdAt: string;
}

export interface RevisionItemDto {
  id: string;
  revisionRoundId: string;
  taskId: string;
  content: string;
  sourceNote: string | null;
  isResolved: boolean;
  resolvedAt: string | null;
  position: number;
  createdBy: 'owner' | 'stakeholder' | 'ai_draft';
  createdAt: string;
}

export interface RevisionRoundDto {
  id: string;
  taskId: string;
  versionNumber: number;
  previewUrl: string | null;
  summaryChangelog: string | null;
  decision: RevisionDecision;
  decidedBy: 'owner' | 'stakeholder' | null;
  decidedAt: string | null;
  createdAt: string;
  items: RevisionItemDto[];
  attachments: AttachmentDto[];
}

export interface TaskDto {
  id: string;
  projectId: string | null;
  projectName?: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  position: number;
  dueAt: string | null;
  completedAt: string | null;
  archivedAt: string | null;
  source: TaskSource;
  requesterName: string | null;
  currentRoundNumber: number;
  createdAt: string;
  updatedAt: string;
  tags: TagDto[];
  openRevisionItemsCount?: number;
}

export interface TaskDetailDto extends TaskDto {
  revisionRounds: RevisionRoundDto[];
  attachments: AttachmentDto[];
  reminders: TaskReminderDto[];
}

export interface ShareLinkDto {
  id: string;
  scope: ShareLinkScope;
  projectId: string | null;
  projectName?: string | null;
  taskId: string | null;
  taskTitle?: string | null;
  label: string | null;
  hasPin: boolean;
  canCreateRequest: boolean;
  canSubmitRevision: boolean;
  expiresAt: string | null;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
}

export interface RecurringRuleDto {
  id: string;
  projectId: string | null;
  projectName?: string | null;
  titleTemplate: string;
  descriptionTemplate: string | null;
  priority: TaskPriority;
  defaultTagIds: string[];
  cadence: RecurringCadence;
  intervalValue: number;
  daysOfWeek: number[] | null;
  dayOfMonth: number | null;
  timeOfDay: string;
  timezone: string;
  nextRunAt: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskReminderDto {
  id: string;
  taskId: string;
  kind: ReminderKind;
  remindAt: string;
  channelPush: boolean;
  channelEmail: boolean;
  sentAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  taskId: string | null;
  type: NotificationType;
  title: string;
  body: string;
  deepLink: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface DeviceTokenDto {
  id: string;
  platform: DevicePlatform;
  deviceLabel: string | null;
  tokenPreview: string;
  lastSeenAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface ApiKeyDto {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: ApiKeyScope[];
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface ApiSuccessResponse<T> {
  ok: true;
  data: T;
}

export interface ApiErrorResponse {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
