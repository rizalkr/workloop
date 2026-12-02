import type { z } from 'zod';
import type {
  AiByokPreset,
  AiDraftCardKind,
  AiFeedbackRating,
  AiProviderSource,
  AiReadToolName,
  AiReviewChannel,
  ApiKeyScope,
  DevicePlatform,
  NotificationType,
  RecurringCadence,
  ReminderKind,
  RevisionDecision,
  ShareLinkScope,
  TaskPriority,
  TaskSource,
  TaskStatus,
} from './constants';
import type {
  aiChatRequestSchema,
  aiFeedbackSchema,
  changePasswordSchema,
  createApiKeySchema,
  createProjectSchema,
  createRecurringRuleSchema,
  createRevisionItemSchema,
  createRevisionRoundSchema,
  createShareLinkSchema,
  createTagSchema,
  createTaskReminderSchema,
  createTaskSchema,
  deleteAccountSchema,
  exportAiFeedbackSchema,
  markNotificationsSchema,
  presignUploadSchema,
  publicPresignUploadSchema,
  publicProjectRequestSchema,
  publicReviewActionSchema,
  registerDeviceTokenSchema,
  updateAccountProfileSchema,
  updateProjectSchema,
  updateRecurringRuleSchema,
  updateRevisionDecisionSchema,
  updateRevisionItemSchema,
  updateTagSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
  verifySharePinSchema,
} from './schemas';

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateTagInput = z.infer<typeof createTagSchema>;
export type UpdateTagInput = z.infer<typeof updateTagSchema>;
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
export type AiChatRequestInput = z.infer<typeof aiChatRequestSchema>;
export type AiFeedbackInput = z.infer<typeof aiFeedbackSchema>;
export type ExportAiFeedbackInput = z.infer<typeof exportAiFeedbackSchema>;
export type UpdateAccountProfileInput = z.infer<typeof updateAccountProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

export interface TagDto {
  id: string;
  name: string;
  color: string;
}

export interface ProjectDto {
  id: string;
  name: string;
  slug: string;
  category: string;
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
  sharePath?: string | null;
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

export type AiChatMessageRole = 'system' | 'user' | 'assistant' | 'tool';

export interface AiToolCall {
  id?: string;
  type: 'function';
  function: {
    name: string;
    arguments: Record<string, unknown>;
  };
  extra_content?: Record<string, unknown>;
}

export interface AiHealthDto {
  status: 'online' | 'offline' | 'unconfigured' | 'standby';
  provider: 'openai-compatible' | 'custom-fastapi';
  model: string | null;
  adapter: string | null;
  availableAdapters: string[];
  device: string | null;
  dtype: string | null;
  latencyMs: number | null;
  source?: AiProviderSource;
  activeSource?: AiProviderSource;
  byokConfigured?: boolean;
  byokPreset?: AiByokPreset | null;
  byokModel?: string | null;
  serverConfigured?: boolean;
  serverModel?: string | null;
}

export interface AiUserSettingsDto {
  activeSource: AiProviderSource;
  providerPreset: AiByokPreset;
  baseUrl: string | null;
  modelName: string;
  hasApiKey: boolean;
  apiKeyHint: string | null;
  serverDefaultConfigured: boolean;
  serverDefaultModel: string | null;
  encryptionConfigured: boolean;
  updatedAt: string | null;
}

export interface AiConnectionTestResultDto {
  ok: boolean;
  latencyMs: number;
  model: string;
  message: string;
}

export interface AiReadCitationDto {
  tool: AiReadToolName;
  summary: string;
  count?: number;
  taskIds?: string[];
}

export interface AiTaskBriefDraftCard {
  kind: Extract<AiDraftCardKind, 'task_brief'>;
  toolName: 'proposeTaskFromBrief';
  rawToolCall: AiToolCall;
  proposal: {
    title: string;
    projectId: string | null;
    projectName: string | null;
    description: string | null;
    tags: string[];
    tagIds: string[];
    priority: TaskPriority;
    dueAt: string | null;
    reminderAt: string | null;
    requesterName: string | null;
    recurringCadence: RecurringCadence | null;
  };
}

export interface AiRevisionItemsDraftCard {
  kind: Extract<AiDraftCardKind, 'revision_items'>;
  toolName: 'proposeRevisionItems';
  rawToolCall: AiToolCall;
  proposal: {
    taskId: string | null;
    taskTitle: string | null;
    activeRoundId: string | null;
    activeVersionNumber: number | null;
    targetStatus: 'revision_needed' | 'in_progress';
    roundNote: string | null;
    items: Array<{
      content: string;
      sourceNote: string | null;
    }>;
  };
}

export interface AiReviewMessageDraftCard {
  kind: Extract<AiDraftCardKind, 'review_message'>;
  toolName: 'draftReviewMessage';
  rawToolCall: AiToolCall;
  proposal: {
    taskId: string | null;
    taskTitle: string | null;
    channel: AiReviewChannel;
    versionNumber: number | null;
    previewUrl: string | null;
    includeShareLink: boolean;
    hasActiveShareLink: boolean;
    subject: string | null;
    messageBody: string;
  };
}

export type AiDraftCardDto =
  | AiTaskBriefDraftCard
  | AiRevisionItemsDraftCard
  | AiReviewMessageDraftCard;

export interface AiChatDonePayload {
  conversationId: string;
  messageId: string;
  content: string;
  draftCards: AiDraftCardDto[];
  citations: AiReadCitationDto[];
  toolsUsed: string[];
}

export interface AiFeedbackResultDto {
  id: string;
  messageId: string;
  rating: AiFeedbackRating | null;
  hasCorrection: boolean;
  createdAt: string;
}

export interface AiSftV2ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface AiSftV2Message {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  tool_call_id?: string;
  tool_calls?: AiSftV2ToolCall[];
}

export interface AiSftV2Record {
  messages: AiSftV2Message[];
  tools: ReadonlyArray<Record<string, unknown>>;
  metadata: {
    feedback_id: string;
    message_id: string;
    rating: AiFeedbackRating | null;
    has_correction: boolean;
    trainable: boolean;
    notes: string | null;
    created_at: string;
  };
}

export interface AiSftExportResultDto {
  exportedCount: number;
  markedExported: boolean;
  exportedAt: string | null;
  records: AiSftV2Record[];
}

export interface AiConversationSummaryDto {
  id: string;
  title: string;
  messageCount: number;
  lastMessagePreview: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiConversationMessageDto {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  draftCards: AiDraftCardDto[];
  rating: AiFeedbackRating | null;
  createdAt: string;
}

export interface AiConversationDetailDto {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AiConversationMessageDto[];
}
