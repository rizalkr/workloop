import { z } from 'zod';
import {
  AI_BYOK_PRESETS,
  AI_FEEDBACK_RATINGS,
  AI_PROVIDER_SOURCES,
  ALLOWED_ATTACHMENT_MIME_TYPES,
  API_KEY_SCOPES,
  DEVICE_PLATFORMS,
  MAX_ATTACHMENT_SIZE_BYTES,
  RECURRING_CADENCES,
  REVISION_DECISIONS,
  SHARE_LINK_SCOPES,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from './constants';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code');

/**
 * Restrict preview URLs to http/https to block javascript: and data: vectors.
 */
export const httpUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'URL must start with http:// or https://');

const optionalDateTimeSchema = z
  .string()
  .datetime({ offset: true })
  .nullable()
  .optional();

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(40).default('General'),
  color: hexColorSchema.default('#4F46E5'),
});

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    category: z.string().trim().min(1).max(40).optional(),
    color: hexColorSchema.optional(),
    isArchived: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const createTagSchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: hexColorSchema.default('#4F46E5'),
});

export const updateTagSchema = z
  .object({
    name: z.string().trim().min(1).max(40).optional(),
    color: hexColorSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(10000).nullable().optional(),
  projectId: z.string().uuid().nullable().optional(),
  status: z.enum(TASK_STATUSES).default('backlog'),
  priority: z.enum(TASK_PRIORITIES).default('medium'),
  dueAt: optionalDateTimeSchema,
  requesterName: z.string().trim().max(120).nullable().optional(),
  tagIds: z.array(z.string().uuid()).max(20).optional(),
  source: z.enum(['manual', 'ai_draft']).optional(),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(10000).nullable().optional(),
    projectId: z.string().uuid().nullable().optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    dueAt: optionalDateTimeSchema,
    requesterName: z.string().trim().max(120).nullable().optional(),
    position: z.number().finite().optional(),
    tagIds: z.array(z.string().uuid()).max(20).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const updateTaskStatusSchema = z.object({
  status: z.enum(TASK_STATUSES),
  position: z.number().finite().optional(),
  archived: z.boolean().optional(),
  rebalance: z
    .array(
      z.object({
        id: z.string().uuid(),
        position: z.number().finite(),
      }),
    )
    .max(200)
    .optional(),
});

export const createRevisionRoundSchema = z.object({
  previewUrl: httpUrlSchema.nullable().optional(),
  summaryChangelog: z.string().trim().max(4000).nullable().optional(),
  createdBy: z.enum(['owner', 'ai_draft']).optional(),
  items: z
    .array(
      z.object({
        content: z.string().trim().min(1).max(500),
        sourceNote: z.string().trim().max(4000).nullable().optional(),
      }),
    )
    .max(50)
    .optional(),
});

export const createRevisionItemSchema = z.object({
  content: z.string().trim().min(1).max(500),
  sourceNote: z.string().trim().max(4000).nullable().optional(),
  createdBy: z.enum(['owner', 'ai_draft']).optional(),
});

export const updateRevisionItemSchema = z
  .object({
    content: z.string().trim().min(1).max(500).optional(),
    sourceNote: z.string().trim().max(4000).nullable().optional(),
    isResolved: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const presignUploadSchema = z.object({
  taskId: z.string().uuid(),
  revisionRoundId: z.string().uuid().nullable().optional(),
  filename: z.string().trim().min(1).max(255),
  mimeType: z.enum(ALLOWED_ATTACHMENT_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_ATTACHMENT_SIZE_BYTES),
});

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1).max(80),
  scopes: z.array(z.enum(API_KEY_SCOPES)).min(1),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
});

const revisionItemDraftSchema = z.object({
  content: z.string().trim().min(1).max(500),
  sourceNote: z.string().trim().max(4000).nullable().optional(),
});

export const updateRevisionDecisionSchema = z.object({
  decision: z.enum(REVISION_DECISIONS),
  markDone: z.boolean().optional(),
  createdBy: z.enum(['owner', 'ai_draft']).optional(),
  items: z.array(revisionItemDraftSchema).max(50).optional(),
});

export const pinCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{4,8}$/, 'PIN must be 4 to 8 digits');

export const createShareLinkSchema = z
  .object({
    scope: z.enum(SHARE_LINK_SCOPES),
    projectId: z.string().uuid().nullable().optional(),
    taskId: z.string().uuid().nullable().optional(),
    label: z.string().trim().max(120).nullable().optional(),
    pin: pinCodeSchema.nullable().optional(),
    canCreateRequest: z.boolean().default(false),
    canSubmitRevision: z.boolean().default(true),
    expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
  })
  .refine(
    (data) =>
      (data.scope === 'project' && Boolean(data.projectId) && !data.taskId) ||
      (data.scope === 'task' && Boolean(data.taskId) && !data.projectId),
    {
      message: 'Project share links require projectId; task share links require taskId',
    },
  );

export const verifySharePinSchema = z.object({
  token: z.string().trim().min(8).max(128),
  pin: pinCodeSchema,
});

export const publicProjectRequestSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(10000).nullable().optional(),
  requesterName: z.string().trim().min(1).max(120),
  priority: z.enum(TASK_PRIORITIES).default('medium'),
  dueAt: optionalDateTimeSchema,
});

export const publicReviewActionSchema = z
  .object({
    action: z.enum(['approve', 'request_revision']),
    reviewerName: z.string().trim().max(120).nullable().optional(),
    items: z.array(revisionItemDraftSchema).max(50).optional(),
  })
  .refine((data) => data.action !== 'request_revision' || (data.items && data.items.length > 0), {
    message: 'At least one revision checklist item is required when requesting a revision',
  });

export const publicPresignUploadSchema = z.object({
  taskId: z.string().uuid().optional(),
  revisionRoundId: z.string().uuid().nullable().optional(),
  filename: z.string().trim().min(1).max(255),
  mimeType: z.enum(ALLOWED_ATTACHMENT_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_ATTACHMENT_SIZE_BYTES),
});

export const timeOfDaySchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Time must be HH:MM or HH:MM:SS');

export const createRecurringRuleSchema = z.object({
  projectId: z.string().uuid().nullable().optional(),
  titleTemplate: z.string().trim().min(1).max(200),
  descriptionTemplate: z.string().trim().max(10000).nullable().optional(),
  priority: z.enum(TASK_PRIORITIES).default('medium'),
  defaultTagIds: z.array(z.string().uuid()).max(20).default([]),
  cadence: z.enum(RECURRING_CADENCES),
  intervalValue: z.number().int().min(1).max(365).default(1),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).nullable().optional(),
  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  timeOfDay: timeOfDaySchema.default('08:00:00'),
  timezone: z.string().trim().min(1).max(64).default('Asia/Jakarta'),
  isActive: z.boolean().default(true),
});

export const updateRecurringRuleSchema = createRecurringRuleSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const createTaskReminderSchema = z.object({
  remindAt: z.string().datetime({ offset: true }),
  channelPush: z.boolean().default(true),
  channelEmail: z.boolean().default(false),
});

export const markNotificationsSchema = z
  .object({
    ids: z.array(z.string().uuid()).max(100).optional(),
    markAll: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.markAll) || (data.ids && data.ids.length > 0), {
    message: 'Provide notification ids or markAll: true',
  });

export const registerDeviceTokenSchema = z.object({
  token: z.string().trim().min(10).max(4096),
  platform: z.enum(DEVICE_PLATFORMS),
  deviceLabel: z.string().trim().max(120).nullable().optional(),
});

export const aiToolCallSchema = z.object({
  id: z.string().trim().max(120).optional(),
  type: z.literal('function').default('function'),
  function: z.object({
    name: z.string().trim().min(1).max(80),
    arguments: z.record(z.unknown()).default({}),
  }),
});

export const aiChatRequestSchema = z.object({
  conversationId: z.string().uuid().nullable().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(6000),
      }),
    )
    .min(1)
    .max(30),
  stream: z.boolean().optional().default(true),
  maxNewTokens: z.number().int().min(64).max(2048).optional().default(768),
  source: z.enum(AI_PROVIDER_SOURCES).optional(),
});

export const upsertAiSettingsSchema = z.object({
  activeSource: z.enum(AI_PROVIDER_SOURCES),
  providerPreset: z.enum(AI_BYOK_PRESETS),
  baseUrl: z.string().trim().max(500).nullable().optional(),
  modelName: z.string().trim().min(1).max(160),
  apiKey: z.string().trim().max(512).optional(),
});

export const testAiSettingsSchema = z.object({
  providerPreset: z.enum(AI_BYOK_PRESETS),
  baseUrl: z.string().trim().max(500).nullable().optional(),
  modelName: z.string().trim().min(1).max(160),
  apiKey: z.string().trim().max(512).optional(),
});

export const aiFeedbackSchema = z
  .object({
    messageId: z.string().uuid(),
    rating: z.enum(AI_FEEDBACK_RATINGS).nullable().optional(),
    correctedToolCalls: z.array(aiToolCallSchema).max(10).nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .refine(
    (data) =>
      data.rating != null ||
      (data.correctedToolCalls != null && data.correctedToolCalls.length > 0) ||
      Boolean(data.notes && data.notes.length > 0),
    { message: 'Provide a rating, correctedToolCalls, or notes' },
  );

export const exportAiFeedbackSchema = z.object({
  limit: z.number().int().min(1).max(500).default(200),
  markExported: z.boolean().default(true),
  includeExported: z.boolean().default(false),
  includeNegativeOnly: z.boolean().default(false),
  format: z.enum(['jsonl', 'json']).default('jsonl'),
  ownerId: z.string().uuid().optional(),
});

export const aiConversationListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(25),
});

export const aiConversationIdParamSchema = z.object({
  id: z.string().uuid('Invalid conversation ID'),
});

export const updateAccountProfileSchema = z.object({
  displayName: z.string().trim().max(80),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const deleteAccountSchema = z.object({
  currentPassword: z.string().max(128).optional(),
  confirmation: z.literal('DELETE'),
});
