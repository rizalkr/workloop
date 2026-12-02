import {
  AI_BYOK_PRESETS,
  AI_DRAFT_CARD_KINDS,
  AI_FEEDBACK_RATINGS,
  AI_PROVIDER_SOURCES,
  AI_READ_TOOLS,
  AI_REVIEW_CHANNELS,
  ALLOWED_ATTACHMENT_MIME_TYPES,
  API_KEY_SCOPES,
  DEVICE_PLATFORMS,
  NOTIFICATION_TYPES,
  RECURRING_CADENCES,
  REMINDER_KINDS,
  REVISION_DECISIONS,
  SHARE_LINK_SCOPES,
  TASK_PRIORITIES,
  TASK_SOURCES,
  TASK_STATUSES,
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
  testAiSettingsSchema,
  updateAccountProfileSchema,
  updateProjectSchema,
  updateRecurringRuleSchema,
  updateRevisionDecisionSchema,
  updateRevisionItemSchema,
  updateTagSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
  upsertAiSettingsSchema,
  verifySharePinSchema,
  type ApiKeyScope,
} from '@workloop/shared';
import type { ZodTypeAny } from 'zod';

export type JsonSchema = Record<string, unknown>;

export interface OpenApiDocument {
  openapi: '3.1.0';
  jsonSchemaDialect: string;
  info: {
    title: string;
    version: string;
    description: string;
    contact: {
      name: string;
      url: string;
    };
  };
  servers: Array<{
    url: string;
    description: string;
  }>;
  tags: Array<{
    name: string;
    description: string;
  }>;
  'x-api-key-scopes': Record<ApiKeyScope, string>;
  components: {
    securitySchemes: Record<string, JsonSchema>;
    schemas: Record<string, JsonSchema>;
    responses: Record<string, JsonSchema>;
  };
  paths: Record<string, Record<string, JsonSchema>>;
}

const API_KEY_SCOPE_DESCRIPTIONS: Record<ApiKeyScope, string> = {
  'tasks:read':
    'Read projects, tags, tasks, reminders, recurring rules, and presign attachment downloads.',
  'tasks:write':
    'Create, update, and delete projects, tags, tasks, reminders, and recurring rules (including run-now).',
  'revisions:read': 'Read versioned task revision rounds.',
  'revisions:write':
    'Create revision rounds, record revision decisions, and manage revision checklist items.',
  'attachments:write': 'Presign attachment uploads, confirm uploads, and delete attachments.',
  'notifications:read': 'List notifications, mark notifications read, and list registered device tokens.',
  all: 'Full access to all Personal API Key compatible endpoints.',
};

interface ZodCheck {
  kind: string;
  value?: number;
  inclusive?: boolean;
  regex?: RegExp;
}

interface ZodDefLike {
  typeName: string;
  checks?: ZodCheck[];
  values?: readonly string[];
  value?: unknown;
  type?: ZodTypeAny;
  valueType?: ZodTypeAny;
  innerType?: ZodTypeAny;
  schema?: ZodTypeAny;
  shape?: (() => Record<string, ZodTypeAny>) | Record<string, ZodTypeAny>;
  defaultValue?: () => unknown;
  minLength?: { value: number } | null;
  maxLength?: { value: number } | null;
  exactLength?: { value: number } | null;
}

function getZodDef(schema: ZodTypeAny): ZodDefLike {
  return (schema as unknown as { _def: ZodDefLike })._def;
}

function isFieldOptional(schema: ZodTypeAny): boolean {
  const def = getZodDef(schema);
  if (def.typeName === 'ZodOptional' || def.typeName === 'ZodDefault') {
    return true;
  }
  if (def.typeName === 'ZodEffects' && def.schema) {
    return isFieldOptional(def.schema);
  }
  return false;
}

function makeNullableSchema(inner: JsonSchema): JsonSchema {
  if (typeof inner.type === 'string') {
    return { ...inner, type: [inner.type, 'null'] };
  }
  if (Array.isArray(inner.type)) {
    const types = inner.type.includes('null') ? inner.type : [...inner.type, 'null'];
    return { ...inner, type: types };
  }
  if (Object.keys(inner).length === 0) {
    return {};
  }
  return { anyOf: [inner, { type: 'null' }] };
}

/**
 * Convert a Zod v3 schema from `@workloop/shared` into an OpenAPI 3.1 / JSON Schema 2020-12 object.
 */
export function zodToOpenApiSchema(schema: ZodTypeAny): JsonSchema {
  const def = getZodDef(schema);

  switch (def.typeName) {
    case 'ZodOptional': {
      return zodToOpenApiSchema(def.innerType!);
    }

    case 'ZodDefault': {
      const inner = zodToOpenApiSchema(def.innerType!);
      return { ...inner, default: def.defaultValue!() };
    }

    case 'ZodNullable': {
      return makeNullableSchema(zodToOpenApiSchema(def.innerType!));
    }

    case 'ZodEffects': {
      return zodToOpenApiSchema(def.schema!);
    }

    case 'ZodString': {
      const result: JsonSchema = { type: 'string' };
      for (const check of def.checks ?? []) {
        if (check.kind === 'min' && typeof check.value === 'number') {
          result.minLength = check.value;
        } else if (check.kind === 'max' && typeof check.value === 'number') {
          result.maxLength = check.value;
        } else if (check.kind === 'uuid') {
          result.format = 'uuid';
        } else if (check.kind === 'url') {
          result.format = 'uri';
        } else if (check.kind === 'datetime') {
          result.format = 'date-time';
        } else if (check.kind === 'regex' && check.regex) {
          result.pattern = check.regex.source;
        }
      }
      return result;
    }

    case 'ZodNumber': {
      const checks = def.checks ?? [];
      const isInt = checks.some((c) => c.kind === 'int');
      const result: JsonSchema = { type: isInt ? 'integer' : 'number' };

      for (const check of checks) {
        if (check.kind === 'min' && typeof check.value === 'number') {
          if (check.inclusive === false) {
            result.exclusiveMinimum = check.value;
          } else {
            result.minimum = check.value;
          }
        } else if (check.kind === 'max' && typeof check.value === 'number') {
          if (check.inclusive === false) {
            result.exclusiveMaximum = check.value;
          } else {
            result.maximum = check.value;
          }
        }
      }
      return result;
    }

    case 'ZodBoolean': {
      return { type: 'boolean' };
    }

    case 'ZodEnum': {
      return { type: 'string', enum: [...(def.values ?? [])] };
    }

    case 'ZodLiteral': {
      return {
        type: typeof def.value,
        const: def.value,
      };
    }

    case 'ZodArray': {
      const result: JsonSchema = {
        type: 'array',
        items: zodToOpenApiSchema(def.type!),
      };
      if (def.exactLength) {
        result.minItems = def.exactLength.value;
        result.maxItems = def.exactLength.value;
      } else {
        if (def.minLength) result.minItems = def.minLength.value;
        if (def.maxLength) result.maxItems = def.maxLength.value;
      }
      return result;
    }

    case 'ZodRecord': {
      return {
        type: 'object',
        additionalProperties: zodToOpenApiSchema(def.valueType!),
      };
    }

    case 'ZodObject': {
      const rawShape = typeof def.shape === 'function' ? def.shape() : (def.shape ?? {});
      const properties: Record<string, JsonSchema> = {};
      const required: string[] = [];

      for (const [key, fieldSchema] of Object.entries(rawShape)) {
        properties[key] = zodToOpenApiSchema(fieldSchema);
        if (!isFieldOptional(fieldSchema)) {
          required.push(key);
        }
      }

      return {
        type: 'object',
        properties,
        ...(required.length > 0 ? { required } : {}),
        additionalProperties: false,
      };
    }

    case 'ZodUnknown': {
      return {};
    }

    default:
      throw new Error(`Unsupported Zod type in OpenAPI generator: ${def.typeName}`);
  }
}

const ref = (name: string): JsonSchema => ({ $ref: `#/components/schemas/${name}` });
const errRef = (name: string): JsonSchema => ({ $ref: `#/components/responses/${name}` });
const nullable = (schema: JsonSchema): JsonSchema => makeNullableSchema(schema);
const isoDateTime = (nullableFlag = false): JsonSchema =>
  nullableFlag
    ? { type: ['string', 'null'], format: 'date-time' }
    : { type: 'string', format: 'date-time' };
const uuidField = (nullableFlag = false): JsonSchema =>
  nullableFlag ? { type: ['string', 'null'], format: 'uuid' } : { type: 'string', format: 'uuid' };

function okEnvelope(dataSchema: JsonSchema): JsonSchema {
  return {
    type: 'object',
    required: ['ok', 'data'],
    properties: {
      ok: { type: 'boolean', const: true },
      data: dataSchema,
    },
  };
}

function jsonContent(schema: JsonSchema): JsonSchema {
  return {
    'application/json': { schema },
  };
}

function jsonOk(dataSchema: JsonSchema, description = 'Successful response'): JsonSchema {
  return {
    description,
    content: jsonContent(okEnvelope(dataSchema)),
  };
}

function jsonBody(schemaRef: string, required = true): JsonSchema {
  return {
    required,
    content: jsonContent(ref(schemaRef)),
  };
}

function pathParam(name: string, description: string, format: 'uuid' | 'string' = 'uuid'): JsonSchema {
  return {
    name,
    in: 'path',
    required: true,
    description,
    schema: format === 'uuid' ? { type: 'string', format: 'uuid' } : { type: 'string' },
  };
}

function queryParam(name: string, description: string, schema: JsonSchema): JsonSchema {
  return {
    name,
    in: 'query',
    required: false,
    description,
    schema,
  };
}

const API_KEY_AUTH_SECURITY: JsonSchema[] = [
  { PersonalApiKey: [] },
  { SupabaseJwt: [] },
  { SupabaseCookie: [] },
];

const ANY_AUTH_SECURITY: JsonSchema[] = API_KEY_AUTH_SECURITY;

const INTERACTIVE_SECURITY: JsonSchema[] = [{ SupabaseJwt: [] }, { SupabaseCookie: [] }];
const COOKIE_ONLY_SECURITY: JsonSchema[] = [{ SupabaseCookie: [] }];
const SHARE_PIN_SECURITY: JsonSchema[] = [{}, { SharePinCookie: [] }];
const CRON_SECURITY: JsonSchema[] = [{ CronSecret: [] }];

function buildServers(appUrl?: string): Array<{ url: string; description: string }> {
  const servers: Array<{ url: string; description: string }> = [];
  const seen = new Set<string>();

  const addServer = (rawUrl: string | undefined, description: string) => {
    if (!rawUrl) return;
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
      const origin = parsed.origin;
      if (seen.has(origin)) return;
      seen.add(origin);
      servers.push({ url: origin, description });
    } catch {
      // Ignore malformed URLs from env.
    }
  };

  addServer(appUrl ?? process.env.NEXT_PUBLIC_APP_URL, 'Configured application server');
  addServer('https://www.workloop.my.id', 'Workloop Production');
  addServer('http://localhost:3000', 'Local development');

  return servers;
}

function buildErrorResponses(): Record<string, JsonSchema> {
  const errResponse = (description: string) => ({
    description,
    content: jsonContent(ref('ApiErrorResponse')),
  });

  return {
    ValidationError: errResponse('Validation failed or invalid input (400).'),
    UnauthorizedError: errResponse('Missing or invalid credentials / cron secret (401).'),
    ForbiddenError: errResponse('Action forbidden for this credential or share link setting (403).'),
    ForbiddenScopeError: errResponse('Personal API key lacks the required scope (403).'),
    PinRequiredError: errResponse('Valid PIN cookie required before accessing share link (403).'),
    NotFoundError: errResponse('Resource not found, revoked, or expired (404).'),
    ConflictError: errResponse('Resource conflict, e.g. duplicate tag name (409).'),
    RateLimitedError: errResponse('Too many failed PIN attempts; check Retry-After header (429).'),
    BadGatewayError: errResponse('Upstream LLM provider error (502).'),
    ServiceUnavailableError: errResponse('Required backend integration is unconfigured (503).'),
  };
}

function scopedErrors(
  options: {
    validation?: boolean;
    notFound?: boolean;
    conflict?: boolean;
    scope?: boolean;
    interactiveOnly?: boolean;
  } = {},
): Record<string, JsonSchema> {
  const responses: Record<string, JsonSchema> = {
    '401': errRef('UnauthorizedError'),
    '503': errRef('ServiceUnavailableError'),
  };
  if (options.validation) responses['400'] = errRef('ValidationError');
  if (options.scope) responses['403'] = errRef('ForbiddenScopeError');
  if (options.interactiveOnly) responses['403'] = errRef('ForbiddenError');
  if (options.notFound) responses['404'] = errRef('NotFoundError');
  if (options.conflict) responses['409'] = errRef('ConflictError');
  return responses;
}

function buildSchemas(): Record<string, JsonSchema> {
  const obj = (
    properties: Record<string, JsonSchema>,
    required?: string[],
  ): JsonSchema => ({
    type: 'object',
    properties,
    required: required ?? Object.keys(properties),
  });

  return {
    // Shared Enum Schemas
    TaskStatus: { type: 'string', enum: [...TASK_STATUSES] },
    TaskPriority: { type: 'string', enum: [...TASK_PRIORITIES] },
    TaskSource: { type: 'string', enum: [...TASK_SOURCES] },
    RevisionDecision: { type: 'string', enum: [...REVISION_DECISIONS] },
    ShareLinkScope: { type: 'string', enum: [...SHARE_LINK_SCOPES] },
    RecurringCadence: { type: 'string', enum: [...RECURRING_CADENCES] },
    ReminderKind: { type: 'string', enum: [...REMINDER_KINDS] },
    NotificationType: { type: 'string', enum: [...NOTIFICATION_TYPES] },
    DevicePlatform: { type: 'string', enum: [...DEVICE_PLATFORMS] },
    ApiKeyScope: { type: 'string', enum: [...API_KEY_SCOPES] },
    AllowedAttachmentMimeType: { type: 'string', enum: [...ALLOWED_ATTACHMENT_MIME_TYPES] },
    AiProviderSource: { type: 'string', enum: [...AI_PROVIDER_SOURCES] },
    AiByokPreset: { type: 'string', enum: [...AI_BYOK_PRESETS] },
    AiFeedbackRating: { type: 'string', enum: [...AI_FEEDBACK_RATINGS] },
    AiDraftCardKind: { type: 'string', enum: [...AI_DRAFT_CARD_KINDS] },
    AiReadToolName: { type: 'string', enum: [...AI_READ_TOOLS] },
    AiReviewChannel: { type: 'string', enum: [...AI_REVIEW_CHANNELS] },

    // Error Envelope
    ApiErrorDetail: obj(
      {
        code: { type: 'string' },
        message: { type: 'string' },
        details: {},
      },
      ['code', 'message'],
    ),
    ApiErrorResponse: obj({
      ok: { type: 'boolean', const: false },
      error: ref('ApiErrorDetail'),
    }),

    // Request Schemas (generated directly from @workloop/shared Zod schemas)
    CreateProjectInput: zodToOpenApiSchema(createProjectSchema),
    UpdateProjectInput: zodToOpenApiSchema(updateProjectSchema),
    CreateTagInput: zodToOpenApiSchema(createTagSchema),
    UpdateTagInput: zodToOpenApiSchema(updateTagSchema),
    CreateTaskInput: zodToOpenApiSchema(createTaskSchema),
    UpdateTaskInput: zodToOpenApiSchema(updateTaskSchema),
    UpdateTaskStatusInput: zodToOpenApiSchema(updateTaskStatusSchema),
    CreateRevisionRoundInput: zodToOpenApiSchema(createRevisionRoundSchema),
    UpdateRevisionDecisionInput: zodToOpenApiSchema(updateRevisionDecisionSchema),
    CreateRevisionItemInput: zodToOpenApiSchema(createRevisionItemSchema),
    UpdateRevisionItemInput: zodToOpenApiSchema(updateRevisionItemSchema),
    PresignUploadInput: zodToOpenApiSchema(presignUploadSchema),
    CreateApiKeyInput: zodToOpenApiSchema(createApiKeySchema),
    CreateShareLinkInput: zodToOpenApiSchema(createShareLinkSchema),
    VerifySharePinInput: zodToOpenApiSchema(verifySharePinSchema),
    PublicProjectRequestInput: zodToOpenApiSchema(publicProjectRequestSchema),
    PublicReviewActionInput: zodToOpenApiSchema(publicReviewActionSchema),
    PublicPresignUploadInput: zodToOpenApiSchema(publicPresignUploadSchema),
    CreateRecurringRuleInput: zodToOpenApiSchema(createRecurringRuleSchema),
    UpdateRecurringRuleInput: zodToOpenApiSchema(updateRecurringRuleSchema),
    CreateTaskReminderInput: zodToOpenApiSchema(createTaskReminderSchema),
    MarkNotificationsInput: zodToOpenApiSchema(markNotificationsSchema),
    RegisterDeviceTokenInput: zodToOpenApiSchema(registerDeviceTokenSchema),
    AiChatRequestInput: zodToOpenApiSchema(aiChatRequestSchema),
    UpsertAiSettingsInput: zodToOpenApiSchema(upsertAiSettingsSchema),
    TestAiSettingsInput: zodToOpenApiSchema(testAiSettingsSchema),
    AiFeedbackInput: zodToOpenApiSchema(aiFeedbackSchema),
    ExportAiFeedbackInput: zodToOpenApiSchema(exportAiFeedbackSchema),
    UpdateAccountProfileInput: zodToOpenApiSchema(updateAccountProfileSchema),
    ChangePasswordInput: zodToOpenApiSchema(changePasswordSchema),
    DeleteAccountInput: zodToOpenApiSchema(deleteAccountSchema),

    // DTOs & Response Schemas
    HealthStatus: obj({
      service: { type: 'string' },
      status: { type: 'string' },
      timestamp: isoDateTime(),
      integrations: obj({
        database: { type: 'boolean' },
        supabaseAuth: { type: 'boolean' },
        localDevAuth: { type: 'boolean' },
        cloudflareR2: { type: 'boolean' },
        fcmServer: { type: 'boolean' },
        emailMailer: nullable({ type: 'string' }),
        cronSecret: { type: 'boolean' },
        shareCookieSecret: { type: 'boolean' },
        distributedRateLimit: { type: 'boolean' },
        aiGateway: { type: 'boolean' },
        errorTracking: { type: 'boolean' },
        opsAlerting: { type: 'boolean' },
      }),
    }),
    TagDto: obj({
      id: uuidField(),
      name: { type: 'string' },
      color: { type: 'string', pattern: '^#[0-9A-Fa-f]{6}$' },
    }),
    ProjectDto: obj({
      id: uuidField(),
      name: { type: 'string' },
      slug: { type: 'string' },
      category: { type: 'string' },
      color: { type: 'string', pattern: '^#[0-9A-Fa-f]{6}$' },
      isArchived: { type: 'boolean' },
    }),
    AttachmentDto: obj({
      id: uuidField(),
      taskId: uuidField(),
      revisionRoundId: uuidField(true),
      uploadedBy: { type: 'string', enum: ['owner', 'stakeholder'] },
      originalFilename: { type: 'string' },
      mimeType: ref('AllowedAttachmentMimeType'),
      sizeBytes: { type: 'integer' },
      uploadStatus: { type: 'string', enum: ['pending', 'ready', 'deleted'] },
      createdAt: isoDateTime(),
    }),
    RevisionItemDto: obj({
      id: uuidField(),
      revisionRoundId: uuidField(),
      taskId: uuidField(),
      content: { type: 'string' },
      sourceNote: nullable({ type: 'string' }),
      isResolved: { type: 'boolean' },
      resolvedAt: isoDateTime(true),
      position: { type: 'integer' },
      createdBy: { type: 'string', enum: ['owner', 'stakeholder', 'ai_draft'] },
      createdAt: isoDateTime(),
    }),
    RevisionRoundDto: obj({
      id: uuidField(),
      taskId: uuidField(),
      versionNumber: { type: 'integer' },
      previewUrl: nullable({ type: 'string', format: 'uri' }),
      summaryChangelog: nullable({ type: 'string' }),
      decision: ref('RevisionDecision'),
      decidedBy: nullable({ type: 'string', enum: ['owner', 'stakeholder'] }),
      decidedAt: isoDateTime(true),
      createdAt: isoDateTime(),
      items: { type: 'array', items: ref('RevisionItemDto') },
      attachments: { type: 'array', items: ref('AttachmentDto') },
    }),
    RevisionRoundRecord: obj({
      id: uuidField(),
      ownerId: uuidField(),
      taskId: uuidField(),
      versionNumber: { type: 'integer' },
      previewUrl: nullable({ type: 'string', format: 'uri' }),
      summaryChangelog: nullable({ type: 'string' }),
      decision: ref('RevisionDecision'),
      decidedBy: nullable({ type: 'string', enum: ['owner', 'stakeholder'] }),
      decidedAt: isoDateTime(true),
      createdAt: isoDateTime(),
      updatedAt: isoDateTime(),
    }),
    TaskReminderDto: obj({
      id: uuidField(),
      taskId: uuidField(),
      kind: ref('ReminderKind'),
      remindAt: isoDateTime(),
      channelPush: { type: 'boolean' },
      channelEmail: { type: 'boolean' },
      sentAt: isoDateTime(true),
      cancelledAt: isoDateTime(true),
      createdAt: isoDateTime(),
    }),
    TaskDto: obj(
      {
        id: uuidField(),
        projectId: uuidField(true),
        projectName: nullable({ type: 'string' }),
        title: { type: 'string' },
        description: nullable({ type: 'string' }),
        status: ref('TaskStatus'),
        priority: ref('TaskPriority'),
        position: { type: 'number' },
        dueAt: isoDateTime(true),
        completedAt: isoDateTime(true),
        archivedAt: isoDateTime(true),
        source: ref('TaskSource'),
        requesterName: nullable({ type: 'string' }),
        currentRoundNumber: { type: 'integer' },
        createdAt: isoDateTime(),
        updatedAt: isoDateTime(),
        tags: { type: 'array', items: ref('TagDto') },
        openRevisionItemsCount: { type: 'integer' },
      },
      [
        'id',
        'projectId',
        'title',
        'description',
        'status',
        'priority',
        'position',
        'dueAt',
        'completedAt',
        'archivedAt',
        'source',
        'requesterName',
        'currentRoundNumber',
        'createdAt',
        'updatedAt',
        'tags',
      ],
    ),
    TaskDetailDto: {
      allOf: [
        ref('TaskDto'),
        obj({
          revisionRounds: { type: 'array', items: ref('RevisionRoundDto') },
          attachments: { type: 'array', items: ref('AttachmentDto') },
          reminders: { type: 'array', items: ref('TaskReminderDto') },
        }),
      ],
    },
    TaskStatusUpdateResult: obj({
      id: uuidField(),
      status: ref('TaskStatus'),
      position: { type: 'number' },
      completedAt: isoDateTime(true),
      archivedAt: isoDateTime(true),
      updatedAt: isoDateTime(),
    }),
    PresignUploadResult: obj({
      attachmentId: uuidField(),
      uploadUrl: { type: 'string', format: 'uri' },
      expiresInSeconds: { type: 'integer' },
    }),
    PresignDownloadResult: obj({
      id: uuidField(),
      downloadUrl: { type: 'string', format: 'uri' },
      expiresInSeconds: { type: 'integer' },
    }),
    RecurringRuleDto: obj(
      {
        id: uuidField(),
        projectId: uuidField(true),
        projectName: nullable({ type: 'string' }),
        titleTemplate: { type: 'string' },
        descriptionTemplate: nullable({ type: 'string' }),
        priority: ref('TaskPriority'),
        defaultTagIds: { type: 'array', items: uuidField() },
        cadence: ref('RecurringCadence'),
        intervalValue: { type: 'integer' },
        daysOfWeek: nullable({ type: 'array', items: { type: 'integer' } }),
        dayOfMonth: { type: ['integer', 'null'] },
        timeOfDay: { type: 'string' },
        timezone: { type: 'string' },
        nextRunAt: isoDateTime(),
        isActive: { type: 'boolean' },
        createdAt: isoDateTime(),
        updatedAt: isoDateTime(),
      },
      [
        'id',
        'projectId',
        'titleTemplate',
        'descriptionTemplate',
        'priority',
        'defaultTagIds',
        'cadence',
        'intervalValue',
        'daysOfWeek',
        'dayOfMonth',
        'timeOfDay',
        'timezone',
        'nextRunAt',
        'isActive',
        'createdAt',
        'updatedAt',
      ],
    ),
    RecurringRuleRunResult: obj({
      task: nullable(ref('TaskDetailDto')),
      nextRunAt: isoDateTime(),
    }),
    NotificationDto: obj({
      id: uuidField(),
      taskId: uuidField(true),
      type: ref('NotificationType'),
      title: { type: 'string' },
      body: { type: 'string' },
      deepLink: nullable({ type: 'string' }),
      isRead: { type: 'boolean' },
      readAt: isoDateTime(true),
      createdAt: isoDateTime(),
    }),
    NotificationsListResult: obj({
      items: { type: 'array', items: ref('NotificationDto') },
      unreadCount: { type: 'integer' },
    }),
    DeviceTokenDto: obj({
      id: uuidField(),
      platform: ref('DevicePlatform'),
      deviceLabel: nullable({ type: 'string' }),
      tokenPreview: { type: 'string' },
      lastSeenAt: isoDateTime(),
      revokedAt: isoDateTime(true),
      createdAt: isoDateTime(),
    }),
    ApiKeyDto: obj({
      id: uuidField(),
      name: { type: 'string' },
      keyPrefix: { type: 'string' },
      scopes: { type: 'array', items: ref('ApiKeyScope') },
      lastUsedAt: isoDateTime(true),
      expiresAt: isoDateTime(true),
      revokedAt: isoDateTime(true),
      createdAt: isoDateTime(),
    }),
    CreateApiKeyResult: obj({
      apiKey: ref('ApiKeyDto'),
      plaintextToken: { type: 'string' },
    }),
    ShareLinkDto: obj(
      {
        id: uuidField(),
        scope: ref('ShareLinkScope'),
        projectId: uuidField(true),
        projectName: nullable({ type: 'string' }),
        taskId: uuidField(true),
        taskTitle: nullable({ type: 'string' }),
        label: nullable({ type: 'string' }),
        sharePath: nullable({ type: 'string' }),
        hasPin: { type: 'boolean' },
        canCreateRequest: { type: 'boolean' },
        canSubmitRevision: { type: 'boolean' },
        expiresAt: isoDateTime(true),
        revokedAt: isoDateTime(true),
        lastAccessedAt: isoDateTime(true),
        createdAt: isoDateTime(),
      },
      [
        'id',
        'scope',
        'projectId',
        'taskId',
        'label',
        'hasPin',
        'canCreateRequest',
        'canSubmitRevision',
        'expiresAt',
        'revokedAt',
        'lastAccessedAt',
        'createdAt',
      ],
    ),
    CreateShareLinkResult: obj({
      shareLink: ref('ShareLinkDto'),
      plaintextToken: { type: 'string' },
      sharePath: { type: 'string' },
    }),
    PublicProjectRequestSummary: obj({
      id: uuidField(),
      title: { type: 'string' },
      status: ref('TaskStatus'),
      priority: ref('TaskPriority'),
      requesterName: nullable({ type: 'string' }),
      createdAt: isoDateTime(),
    }),
    PublicProjectPortalData: {
      oneOf: [
        obj({
          pinRequired: { type: 'boolean', const: true },
          label: nullable({ type: 'string' }),
        }),
        obj({
          pinRequired: { type: 'boolean', const: false },
          label: nullable({ type: 'string' }),
          canCreateRequest: { type: 'boolean' },
          r2Enabled: { type: 'boolean' },
          project: obj({
            id: uuidField(),
            name: { type: 'string' },
            category: { type: 'string' },
            color: { type: 'string' },
          }),
          recentRequests: { type: 'array', items: ref('PublicProjectRequestSummary') },
        }),
      ],
    },
    PublicReviewPortalUnlocked: obj({
      pinRequired: { type: 'boolean', const: false },
      label: nullable({ type: 'string' }),
      canSubmitRevision: { type: 'boolean' },
      r2Enabled: { type: 'boolean' },
      task: obj({
        id: uuidField(),
        projectName: nullable({ type: 'string' }),
        title: { type: 'string' },
        description: nullable({ type: 'string' }),
        status: ref('TaskStatus'),
        priority: ref('TaskPriority'),
        dueAt: isoDateTime(true),
        currentRoundNumber: { type: 'integer' },
        revisionRounds: { type: 'array', items: ref('RevisionRoundDto') },
        attachments: { type: 'array', items: ref('AttachmentDto') },
      }),
    }),
    PublicReviewPortalData: {
      oneOf: [
        obj({
          pinRequired: { type: 'boolean', const: true },
          label: nullable({ type: 'string' }),
        }),
        ref('PublicReviewPortalUnlocked'),
      ],
    },
    AiToolCall: obj(
      {
        id: { type: 'string' },
        type: { type: 'string', const: 'function' },
        function: obj({
          name: { type: 'string' },
          arguments: { type: 'object', additionalProperties: true },
        }),
        extra_content: { type: 'object', additionalProperties: true },
      },
      ['type', 'function'],
    ),
    AiHealthDto: obj(
      {
        status: { type: 'string', enum: ['online', 'offline', 'unconfigured', 'standby'] },
        provider: { type: 'string', enum: ['openai-compatible', 'custom-fastapi'] },
        model: nullable({ type: 'string' }),
        adapter: nullable({ type: 'string' }),
        availableAdapters: { type: 'array', items: { type: 'string' } },
        device: nullable({ type: 'string' }),
        dtype: nullable({ type: 'string' }),
        latencyMs: { type: ['number', 'null'] },
        source: ref('AiProviderSource'),
        activeSource: ref('AiProviderSource'),
        byokConfigured: { type: 'boolean' },
        byokPreset: nullable(ref('AiByokPreset')),
        byokModel: nullable({ type: 'string' }),
        serverConfigured: { type: 'boolean' },
        serverModel: nullable({ type: 'string' }),
      },
      [
        'status',
        'provider',
        'model',
        'adapter',
        'availableAdapters',
        'device',
        'dtype',
        'latencyMs',
      ],
    ),
    AiUserSettingsDto: obj({
      activeSource: ref('AiProviderSource'),
      providerPreset: ref('AiByokPreset'),
      baseUrl: nullable({ type: 'string' }),
      modelName: { type: 'string' },
      hasApiKey: { type: 'boolean' },
      apiKeyHint: nullable({ type: 'string' }),
      serverDefaultConfigured: { type: 'boolean' },
      serverDefaultModel: nullable({ type: 'string' }),
      encryptionConfigured: { type: 'boolean' },
      updatedAt: isoDateTime(true),
    }),
    AiConnectionTestResultDto: obj({
      ok: { type: 'boolean' },
      latencyMs: { type: 'number' },
      model: { type: 'string' },
      message: { type: 'string' },
    }),
    AiReadCitationDto: obj(
      {
        tool: ref('AiReadToolName'),
        summary: { type: 'string' },
        count: { type: 'integer' },
        taskIds: { type: 'array', items: uuidField() },
      },
      ['tool', 'summary'],
    ),
    AiDraftCardDto: {
      oneOf: [
        obj({
          kind: { type: 'string', const: 'task_brief' },
          toolName: { type: 'string', const: 'proposeTaskFromBrief' },
          rawToolCall: ref('AiToolCall'),
          proposal: obj({
            title: { type: 'string' },
            projectId: uuidField(true),
            projectName: nullable({ type: 'string' }),
            description: nullable({ type: 'string' }),
            tags: { type: 'array', items: { type: 'string' } },
            tagIds: { type: 'array', items: uuidField() },
            priority: ref('TaskPriority'),
            dueAt: isoDateTime(true),
            reminderAt: isoDateTime(true),
            requesterName: nullable({ type: 'string' }),
            recurringCadence: nullable(ref('RecurringCadence')),
          }),
        }),
        obj({
          kind: { type: 'string', const: 'revision_items' },
          toolName: { type: 'string', const: 'proposeRevisionItems' },
          rawToolCall: ref('AiToolCall'),
          proposal: obj({
            taskId: uuidField(true),
            taskTitle: nullable({ type: 'string' }),
            activeRoundId: uuidField(true),
            activeVersionNumber: { type: ['integer', 'null'] },
            targetStatus: { type: 'string', enum: ['revision_needed', 'in_progress'] },
            roundNote: nullable({ type: 'string' }),
            items: {
              type: 'array',
              items: obj({
                content: { type: 'string' },
                sourceNote: nullable({ type: 'string' }),
              }),
            },
          }),
        }),
        obj({
          kind: { type: 'string', const: 'review_message' },
          toolName: { type: 'string', const: 'draftReviewMessage' },
          rawToolCall: ref('AiToolCall'),
          proposal: obj({
            taskId: uuidField(true),
            taskTitle: nullable({ type: 'string' }),
            channel: ref('AiReviewChannel'),
            versionNumber: { type: ['integer', 'null'] },
            previewUrl: nullable({ type: 'string' }),
            includeShareLink: { type: 'boolean' },
            hasActiveShareLink: { type: 'boolean' },
            subject: nullable({ type: 'string' }),
            messageBody: { type: 'string' },
          }),
        }),
      ],
    },
    AiChatDonePayload: obj({
      conversationId: uuidField(),
      messageId: uuidField(),
      content: { type: 'string' },
      draftCards: { type: 'array', items: ref('AiDraftCardDto') },
      citations: { type: 'array', items: ref('AiReadCitationDto') },
      toolsUsed: { type: 'array', items: { type: 'string' } },
    }),
    AiFeedbackResultDto: obj({
      id: uuidField(),
      messageId: uuidField(),
      rating: nullable(ref('AiFeedbackRating')),
      hasCorrection: { type: 'boolean' },
      createdAt: isoDateTime(),
    }),
    AiSftV2Record: obj({
      messages: {
        type: 'array',
        items: { type: 'object', additionalProperties: true },
      },
      tools: {
        type: 'array',
        items: { type: 'object', additionalProperties: true },
      },
      metadata: obj({
        feedback_id: uuidField(),
        message_id: uuidField(),
        rating: nullable(ref('AiFeedbackRating')),
        has_correction: { type: 'boolean' },
        trainable: { type: 'boolean' },
        notes: nullable({ type: 'string' }),
        created_at: isoDateTime(),
      }),
    }),
    AiSftExportResultDto: obj({
      exportedCount: { type: 'integer' },
      markedExported: { type: 'boolean' },
      exportedAt: isoDateTime(true),
      records: { type: 'array', items: ref('AiSftV2Record') },
    }),
    AiConversationSummaryDto: obj({
      id: uuidField(),
      title: { type: 'string' },
      messageCount: { type: 'integer' },
      lastMessagePreview: nullable({ type: 'string' }),
      createdAt: isoDateTime(),
      updatedAt: isoDateTime(),
    }),
    AiConversationMessageDto: obj({
      id: uuidField(),
      role: { type: 'string', enum: ['user', 'assistant'] },
      content: { type: 'string' },
      draftCards: { type: 'array', items: ref('AiDraftCardDto') },
      rating: nullable(ref('AiFeedbackRating')),
      createdAt: isoDateTime(),
    }),
    AiConversationDetailDto: obj({
      id: uuidField(),
      title: { type: 'string' },
      createdAt: isoDateTime(),
      updatedAt: isoDateTime(),
      messages: { type: 'array', items: ref('AiConversationMessageDto') },
    }),
    AccountProfileResult: obj({
      email: nullable({ type: 'string' }),
      displayName: nullable({ type: 'string' }),
    }),
    DeletedIdResult: obj({ deletedId: uuidField() }),
    CancelledIdResult: obj({ cancelledId: uuidField() }),
    RevokedIdResult: obj({ revokedId: uuidField() }),
  };
}

function buildPaths(): Record<string, Record<string, JsonSchema>> {
  const idParam = (description = 'Resource UUID') => pathParam('id', description);
  const tokenParam = pathParam('token', 'Plaintext share link token', 'string');
  const attachmentIdParam = pathParam('attachmentId', 'Attachment UUID');

  return {
    '/api/v1/health': {
      get: {
        tags: ['System'],
        operationId: 'getHealth',
        summary: 'Service & integration health',
        description:
          'Returns service liveness and boolean/provider flags indicating which backend integrations are configured. Public endpoint.',
        responses: {
          '200': jsonOk(ref('HealthStatus')),
        },
      },
    },
    '/api/v1/openapi.json': {
      get: {
        tags: ['System'],
        operationId: 'getOpenApiSpec',
        summary: 'OpenAPI 3.1 specification',
        description:
          'Returns the machine-readable OpenAPI 3.1.0 specification covering all /api/v1/* endpoints, authentication schemes, Personal API Key scopes, and schemas. Returns raw OpenAPI JSON (not wrapped in { ok, data }).',
        responses: {
          '200': {
            description: 'OpenAPI 3.1.0 JSON document',
            content: jsonContent({ type: 'object', additionalProperties: true }),
          },
          '304': {
            description: 'Not Modified (when If-None-Match matches current ETag)',
          },
        },
      },
    },

    // Projects
    '/api/v1/projects': {
      get: {
        tags: ['Projects'],
        operationId: 'listProjects',
        summary: 'List projects',
        description: 'Lists all projects owned by the caller, ordered by name ascending. Requires `tasks:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:read',
        responses: {
          '200': jsonOk({ type: 'array', items: ref('ProjectDto') }),
          ...scopedErrors({ scope: true }),
        },
      },
      post: {
        tags: ['Projects'],
        operationId: 'createProject',
        summary: 'Create a project',
        description: 'Creates a project with a generated unique slug. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        requestBody: jsonBody('CreateProjectInput'),
        responses: {
          '201': jsonOk(ref('ProjectDto'), 'Created project'),
          ...scopedErrors({ validation: true, scope: true }),
        },
      },
    },
    '/api/v1/projects/{id}': {
      get: {
        tags: ['Projects'],
        operationId: 'getProject',
        summary: 'Get a project',
        description: 'Retrieves a single project by UUID. Requires `tasks:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:read',
        parameters: [idParam('Project UUID')],
        responses: {
          '200': jsonOk(ref('ProjectDto')),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
      patch: {
        tags: ['Projects'],
        operationId: 'updateProject',
        summary: 'Update or archive a project',
        description: 'Updates project metadata or archive state. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Project UUID')],
        requestBody: jsonBody('UpdateProjectInput'),
        responses: {
          '200': jsonOk(ref('ProjectDto')),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
      delete: {
        tags: ['Projects'],
        operationId: 'deleteProject',
        summary: 'Delete a project',
        description: 'Permanently deletes a project. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Project UUID')],
        responses: {
          '200': jsonOk(ref('DeletedIdResult')),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },

    // Tags
    '/api/v1/tags': {
      get: {
        tags: ['Tags'],
        operationId: 'listTags',
        summary: 'List tags',
        description:
          'Lists owner tags ordered by creation time. Auto-seeds 5 default presets on first read. Requires `tasks:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:read',
        responses: {
          '200': jsonOk({ type: 'array', items: ref('TagDto') }),
          ...scopedErrors({ scope: true }),
        },
      },
      post: {
        tags: ['Tags'],
        operationId: 'createTag',
        summary: 'Create a tag',
        description: 'Creates a tag (names are unique case-insensitively per owner). Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        requestBody: jsonBody('CreateTagInput'),
        responses: {
          '201': jsonOk(ref('TagDto'), 'Created tag'),
          ...scopedErrors({ validation: true, scope: true, conflict: true }),
        },
      },
    },
    '/api/v1/tags/{id}': {
      patch: {
        tags: ['Tags'],
        operationId: 'updateTag',
        summary: 'Update a tag',
        description: 'Updates tag name or color. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Tag UUID')],
        requestBody: jsonBody('UpdateTagInput'),
        responses: {
          '200': jsonOk(ref('TagDto')),
          ...scopedErrors({ validation: true, scope: true, notFound: true, conflict: true }),
        },
      },
      delete: {
        tags: ['Tags'],
        operationId: 'deleteTag',
        summary: 'Delete a tag',
        description: 'Deletes a tag and its task associations. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Tag UUID')],
        responses: {
          '200': jsonOk(ref('DeletedIdResult')),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },

    // Tasks
    '/api/v1/tasks': {
      get: {
        tags: ['Tasks'],
        operationId: 'listTasks',
        summary: 'List & filter tasks',
        description: 'Lists tasks owned by the caller ordered by `position ASC, createdAt DESC`. Requires `tasks:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:read',
        parameters: [
          queryParam('status', 'Filter by task status', ref('TaskStatus')),
          queryParam('projectId', 'Filter by project UUID', uuidField()),
          queryParam('tagId', 'Filter by tag UUID', uuidField()),
          queryParam('priority', 'Filter by task priority', ref('TaskPriority')),
          queryParam('archived', 'Pass `"true"` to return archived tasks instead of active tasks', {
            type: 'string',
            enum: ['true', 'false'],
          }),
          queryParam('q', 'Case-insensitive substring search across title and description', {
            type: 'string',
          }),
        ],
        responses: {
          '200': jsonOk({ type: 'array', items: ref('TaskDto') }),
          ...scopedErrors({ scope: true }),
        },
      },
      post: {
        tags: ['Tasks'],
        operationId: 'createTask',
        summary: 'Create a task',
        description:
          'Creates a task and attaches owned tags. Automatically sets `source = "api_key"` when authenticated with a Personal API Key. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        requestBody: jsonBody('CreateTaskInput'),
        responses: {
          '201': jsonOk(ref('TaskDetailDto'), 'Created task detail'),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/tasks/{id}': {
      get: {
        tags: ['Tasks'],
        operationId: 'getTask',
        summary: 'Get task detail',
        description:
          'Retrieves full task detail including tags, versioned revision rounds, attachments, and active reminders. Requires `tasks:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:read',
        parameters: [idParam('Task UUID')],
        responses: {
          '200': jsonOk(ref('TaskDetailDto')),
          ...scopedErrors({ scope: true, notFound: true }),
        },
      },
      patch: {
        tags: ['Tasks'],
        operationId: 'updateTask',
        summary: 'Update task metadata & tags',
        description: 'Updates task fields and optionally replaces tag assignments. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Task UUID')],
        requestBody: jsonBody('UpdateTaskInput'),
        responses: {
          '200': jsonOk(ref('TaskDetailDto')),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
      delete: {
        tags: ['Tasks'],
        operationId: 'deleteTask',
        summary: 'Delete a task',
        description: 'Deletes a task and cascades its rounds, items, attachments, reminders, and share links. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Task UUID')],
        responses: {
          '200': jsonOk(ref('DeletedIdResult')),
          ...scopedErrors({ scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/tasks/{id}/status': {
      patch: {
        tags: ['Tasks'],
        operationId: 'updateTaskStatus',
        summary: 'Move task status, archive/restore, or reorder',
        description:
          'Updates task status, Kanban position, archive state, and optional peer task position rebalancing. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Task UUID')],
        requestBody: jsonBody('UpdateTaskStatusInput'),
        responses: {
          '200': jsonOk(ref('TaskStatusUpdateResult')),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },

    // Revisions
    '/api/v1/tasks/{id}/revisions': {
      get: {
        tags: ['Revisions'],
        operationId: 'listTaskRevisions',
        summary: 'List task revision rounds',
        description: 'Lists raw revision round records for a task ordered by `versionNumber DESC`. Requires `revisions:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'revisions:read',
        parameters: [idParam('Task UUID')],
        responses: {
          '200': jsonOk({ type: 'array', items: ref('RevisionRoundRecord') }),
          ...scopedErrors({ scope: true }),
        },
      },
      post: {
        tags: ['Revisions'],
        operationId: 'createTaskRevisionRound',
        summary: 'Submit a new deliverable revision round',
        description:
          'Creates the next versioned revision round (`v1`, `v2`, ...) with optional seeded checklist items. Requires `revisions:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'revisions:write',
        parameters: [idParam('Task UUID')],
        requestBody: jsonBody('CreateRevisionRoundInput', false),
        responses: {
          '201': jsonOk(ref('RevisionRoundRecord'), 'Created revision round'),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/revisions/{id}/decision': {
      patch: {
        tags: ['Revisions'],
        operationId: 'updateRevisionDecision',
        summary: 'Record revision round decision',
        description: 'Owner manual decision override (`pending`, `revision_requested`, `approved`). Requires `revisions:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'revisions:write',
        parameters: [idParam('Revision round UUID')],
        requestBody: jsonBody('UpdateRevisionDecisionInput'),
        responses: {
          '200': jsonOk({
            type: 'object',
            required: ['round', 'taskStatus'],
            properties: {
              round: ref('RevisionRoundRecord'),
              taskStatus: ref('TaskStatus'),
            },
          }),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/revisions/{id}/items': {
      post: {
        tags: ['Revisions'],
        operationId: 'createRevisionItem',
        summary: 'Add revision checklist item',
        description:
          'Appends a checklist item to an existing revision round and sets parent task status to `revision_needed`. Requires `revisions:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'revisions:write',
        parameters: [idParam('Revision round UUID')],
        requestBody: jsonBody('CreateRevisionItemInput'),
        responses: {
          '201': jsonOk(ref('RevisionItemDto'), 'Created revision item'),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/revisions/{id}/items/{itemId}': {
      patch: {
        tags: ['Revisions'],
        operationId: 'updateRevisionItem',
        summary: 'Update or resolve revision checklist item',
        description: 'Updates item content, source note, or `isResolved` state. Requires `revisions:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'revisions:write',
        parameters: [idParam('Revision round UUID'), pathParam('itemId', 'Revision item UUID')],
        requestBody: jsonBody('UpdateRevisionItemInput'),
        responses: {
          '200': jsonOk(ref('RevisionItemDto')),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
      delete: {
        tags: ['Revisions'],
        operationId: 'deleteRevisionItem',
        summary: 'Delete revision checklist item',
        description: 'Deletes a revision checklist item. Requires `revisions:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'revisions:write',
        parameters: [idParam('Revision round UUID'), pathParam('itemId', 'Revision item UUID')],
        responses: {
          '200': jsonOk(ref('DeletedIdResult')),
          ...scopedErrors({ scope: true, notFound: true }),
        },
      },
    },

    // Reminders
    '/api/v1/tasks/{id}/reminders': {
      get: {
        tags: ['Reminders'],
        operationId: 'listTaskReminders',
        summary: 'List task reminders',
        description: 'Lists active (non-cancelled) reminders for a task. Requires `tasks:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:read',
        parameters: [idParam('Task UUID')],
        responses: {
          '200': jsonOk({ type: 'array', items: ref('TaskReminderDto') }),
          ...scopedErrors({ scope: true }),
        },
      },
      post: {
        tags: ['Reminders'],
        operationId: 'createTaskReminder',
        summary: 'Schedule a custom task reminder',
        description: 'Schedules a custom push/email reminder on a task. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Task UUID')],
        requestBody: jsonBody('CreateTaskReminderInput'),
        responses: {
          '201': jsonOk(ref('TaskReminderDto'), 'Scheduled reminder'),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/tasks/{id}/reminders/{reminderId}': {
      delete: {
        tags: ['Reminders'],
        operationId: 'cancelTaskReminder',
        summary: 'Cancel a task reminder',
        description: 'Soft-cancels a task reminder. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Task UUID'), pathParam('reminderId', 'Reminder UUID')],
        responses: {
          '200': jsonOk(ref('CancelledIdResult')),
          ...scopedErrors({ scope: true, notFound: true }),
        },
      },
    },

    // Attachments
    '/api/v1/attachments/presign-upload': {
      post: {
        tags: ['Attachments'],
        operationId: 'presignAttachmentUpload',
        summary: 'Presign direct Cloudflare R2 upload',
        description:
          'Creates a pending attachment row and returns a 5-minute presigned PUT URL for direct-to-R2 upload. Requires `attachments:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'attachments:write',
        requestBody: jsonBody('PresignUploadInput'),
        responses: {
          '201': jsonOk(ref('PresignUploadResult'), 'Presigned upload URL'),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/attachments/{id}/confirm': {
      post: {
        tags: ['Attachments'],
        operationId: 'confirmAttachmentUpload',
        summary: 'Confirm Cloudflare R2 upload',
        description:
          'Verifies object existence and byte length in R2 via HeadObject and transitions status to `ready`. Requires `attachments:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'attachments:write',
        parameters: [idParam('Attachment UUID')],
        responses: {
          '200': jsonOk(ref('AttachmentDto')),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/attachments/{id}/presign-download': {
      get: {
        tags: ['Attachments'],
        operationId: 'presignAttachmentDownload',
        summary: 'Presign inline R2 download',
        description: 'Returns a 15-minute presigned GET URL for a confirmed attachment. Requires `tasks:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:read',
        parameters: [idParam('Attachment UUID')],
        responses: {
          '200': jsonOk(ref('PresignDownloadResult')),
          ...scopedErrors({ scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/attachments/{id}': {
      delete: {
        tags: ['Attachments'],
        operationId: 'deleteAttachment',
        summary: 'Delete an attachment',
        description: 'Deletes the object from Cloudflare R2 and marks the DB row `deleted`. Requires `attachments:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'attachments:write',
        parameters: [idParam('Attachment UUID')],
        responses: {
          '200': jsonOk(ref('DeletedIdResult')),
          ...scopedErrors({ scope: true, notFound: true }),
        },
      },
    },

    // Recurring Rules
    '/api/v1/recurring-rules': {
      get: {
        tags: ['Recurring Rules'],
        operationId: 'listRecurringRules',
        summary: 'List recurring rules',
        description: 'Lists recurring schedule rules ordered by `nextRunAt ASC`. Requires `tasks:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:read',
        responses: {
          '200': jsonOk({ type: 'array', items: ref('RecurringRuleDto') }),
          ...scopedErrors({ scope: true }),
        },
      },
      post: {
        tags: ['Recurring Rules'],
        operationId: 'createRecurringRule',
        summary: 'Create a recurring rule',
        description: 'Creates a recurring rule and computes its initial `nextRunAt`. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        requestBody: jsonBody('CreateRecurringRuleInput'),
        responses: {
          '201': jsonOk(ref('RecurringRuleDto'), 'Created recurring rule'),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/recurring-rules/{id}': {
      patch: {
        tags: ['Recurring Rules'],
        operationId: 'updateRecurringRule',
        summary: 'Update a recurring rule',
        description: 'Updates a recurring rule and recomputes `nextRunAt` when schedule fields change. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Recurring rule UUID')],
        requestBody: jsonBody('UpdateRecurringRuleInput'),
        responses: {
          '200': jsonOk(ref('RecurringRuleDto')),
          ...scopedErrors({ validation: true, scope: true, notFound: true }),
        },
      },
      delete: {
        tags: ['Recurring Rules'],
        operationId: 'deleteRecurringRule',
        summary: 'Delete a recurring rule',
        description: 'Deletes a recurring rule while preserving previously spawned tasks. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Recurring rule UUID')],
        responses: {
          '200': jsonOk(ref('DeletedIdResult')),
          ...scopedErrors({ scope: true, notFound: true }),
        },
      },
    },
    '/api/v1/recurring-rules/{id}/run-now': {
      post: {
        tags: ['Recurring Rules'],
        operationId: 'runRecurringRuleNow',
        summary: 'Spawn recurring task immediately',
        description: 'Spawns a task from the recurring rule immediately and advances `nextRunAt`. Requires `tasks:write` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'tasks:write',
        parameters: [idParam('Recurring rule UUID')],
        responses: {
          '201': jsonOk(ref('RecurringRuleRunResult'), 'Spawned task'),
          ...scopedErrors({ scope: true, notFound: true }),
        },
      },
    },

    // Notifications & Device Tokens
    '/api/v1/notifications': {
      get: {
        tags: ['Notifications'],
        operationId: 'listNotifications',
        summary: 'List notifications & unread count',
        description: 'Lists notifications ordered by `createdAt DESC` with total unread count. Requires `notifications:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'notifications:read',
        parameters: [
          queryParam('unreadOnly', 'Filter to unread notifications when `"true"`', {
            type: 'string',
            enum: ['true', 'false'],
          }),
          queryParam('limit', 'Max items returned (1..100, default 50)', {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: 50,
          }),
        ],
        responses: {
          '200': jsonOk(ref('NotificationsListResult')),
          ...scopedErrors({ scope: true }),
        },
      },
      patch: {
        tags: ['Notifications'],
        operationId: 'markNotificationsRead',
        summary: 'Mark notifications as read',
        description: 'Marks specific notifications or all unread notifications as read. Requires `notifications:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'notifications:read',
        requestBody: jsonBody('MarkNotificationsInput'),
        responses: {
          '200': jsonOk({
            type: 'object',
            required: ['unreadCount'],
            properties: { unreadCount: { type: 'integer' } },
          }),
          ...scopedErrors({ validation: true, scope: true }),
        },
      },
    },
    '/api/v1/device-tokens': {
      get: {
        tags: ['Device Tokens'],
        operationId: 'listDeviceTokens',
        summary: 'List active FCM device tokens',
        description: 'Lists active (non-revoked) registered FCM tokens with masked previews. Requires `notifications:read` scope.',
        security: API_KEY_AUTH_SECURITY,
        'x-required-scope': 'notifications:read',
        responses: {
          '200': jsonOk({ type: 'array', items: ref('DeviceTokenDto') }),
          ...scopedErrors({ scope: true }),
        },
      },
      post: {
        tags: ['Device Tokens'],
        operationId: 'registerDeviceToken',
        summary: 'Register or refresh FCM device token',
        description: 'Upserts a web, Android, or iOS FCM push token. Accepts any valid API key, JWT, or session.',
        security: ANY_AUTH_SECURITY,
        requestBody: jsonBody('RegisterDeviceTokenInput'),
        responses: {
          '201': jsonOk(ref('DeviceTokenDto'), 'Registered device token'),
          ...scopedErrors({ validation: true }),
        },
      },
      delete: {
        tags: ['Device Tokens'],
        operationId: 'revokeDeviceTokenByQueryOrBody',
        summary: 'Revoke FCM device token by query or body',
        description: 'Revokes a device token via `?id=`, `?token=`, or JSON `{ token }`. Accepts any valid credential.',
        security: ANY_AUTH_SECURITY,
        parameters: [
          queryParam('id', 'Device token UUID', uuidField()),
          queryParam('token', 'Raw FCM device token', { type: 'string' }),
        ],
        requestBody: {
          required: false,
          content: jsonContent({
            type: 'object',
            properties: { token: { type: 'string' } },
          }),
        },
        responses: {
          '200': jsonOk(ref('RevokedIdResult')),
          ...scopedErrors({ validation: true, notFound: true }),
        },
      },
    },
    '/api/v1/device-tokens/{id}': {
      delete: {
        tags: ['Device Tokens'],
        operationId: 'revokeDeviceTokenById',
        summary: 'Revoke FCM device token by ID',
        description: 'Revokes a registered device token by UUID. Accepts any valid credential.',
        security: ANY_AUTH_SECURITY,
        parameters: [idParam('Device token UUID')],
        responses: {
          '200': jsonOk(ref('RevokedIdResult')),
          ...scopedErrors({ notFound: true }),
        },
      },
    },

    // Personal API Keys (interactive only)
    '/api/v1/api-keys': {
      get: {
        tags: ['Personal API Keys'],
        operationId: 'listApiKeys',
        summary: 'List Personal API Keys',
        description: 'Lists Personal API Keys (metadata and prefix only). Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        responses: {
          '200': jsonOk({ type: 'array', items: ref('ApiKeyDto') }),
          ...scopedErrors({ interactiveOnly: true }),
        },
      },
      post: {
        tags: ['Personal API Keys'],
        operationId: 'createApiKey',
        summary: 'Create a Personal API Key',
        description: 'Generates a `wl_live_...` Personal API Key; `plaintextToken` is returned once. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        requestBody: jsonBody('CreateApiKeyInput'),
        responses: {
          '201': jsonOk(ref('CreateApiKeyResult'), 'Created Personal API Key'),
          ...scopedErrors({ validation: true, interactiveOnly: true }),
        },
      },
    },
    '/api/v1/api-keys/{id}': {
      delete: {
        tags: ['Personal API Keys'],
        operationId: 'revokeApiKey',
        summary: 'Revoke a Personal API Key',
        description: 'Revokes an active Personal API Key. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        parameters: [idParam('API key UUID')],
        responses: {
          '200': jsonOk({
            type: 'object',
            required: ['id', 'revokedAt'],
            properties: {
              id: uuidField(),
              revokedAt: isoDateTime(),
            },
          }),
          ...scopedErrors({ interactiveOnly: true, notFound: true }),
        },
      },
    },

    // Share Links (interactive only)
    '/api/v1/share-links': {
      get: {
        tags: ['Share Links'],
        operationId: 'listShareLinks',
        summary: 'List share links',
        description: 'Lists share links owned by the caller, optionally filtered by `taskId` or `projectId`. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        parameters: [
          queryParam('taskId', 'Filter by task UUID', uuidField()),
          queryParam('projectId', 'Filter by project UUID', uuidField()),
        ],
        responses: {
          '200': jsonOk({ type: 'array', items: ref('ShareLinkDto') }),
          ...scopedErrors({ interactiveOnly: true }),
        },
      },
      post: {
        tags: ['Share Links'],
        operationId: 'createShareLink',
        summary: 'Create a stakeholder share link',
        description: 'Creates a `/p/{token}` or `/r/{token}` share link. `plaintextToken` is returned once. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        requestBody: jsonBody('CreateShareLinkInput'),
        responses: {
          '201': jsonOk(ref('CreateShareLinkResult'), 'Created share link'),
          ...scopedErrors({ validation: true, interactiveOnly: true, notFound: true }),
        },
      },
    },
    '/api/v1/share-links/{id}': {
      delete: {
        tags: ['Share Links'],
        operationId: 'revokeShareLink',
        summary: 'Revoke a share link',
        description: 'Immediately revokes a share link. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        parameters: [idParam('Share link UUID')],
        responses: {
          '200': jsonOk(ref('RevokedIdResult')),
          ...scopedErrors({ interactiveOnly: true, notFound: true }),
        },
      },
    },

    // Public Stakeholder Portals
    '/api/v1/public/verify-pin': {
      post: {
        tags: ['Public Portals'],
        operationId: 'verifySharePin',
        summary: 'Verify share link PIN',
        description: 'Verifies a share link PIN and sets an HttpOnly signed cookie. Rate-limited to 5 failed attempts per 15 minutes.',
        requestBody: jsonBody('VerifySharePinInput'),
        responses: {
          '200': jsonOk({
            type: 'object',
            required: ['verified'],
            properties: { verified: { type: 'boolean', const: true } },
          }),
          '400': errRef('ValidationError'),
          '401': errRef('UnauthorizedError'),
          '429': errRef('RateLimitedError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
    },
    '/api/v1/public/p/{token}': {
      get: {
        tags: ['Public Portals'],
        operationId: 'getPublicProjectPortal',
        summary: 'Load public project request portal',
        description: 'Returns project portal metadata and recent stakeholder requests, or `{ pinRequired: true }` when PIN-locked.',
        security: SHARE_PIN_SECURITY,
        parameters: [tokenParam],
        responses: {
          '200': jsonOk(ref('PublicProjectPortalData')),
          '404': errRef('NotFoundError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
      post: {
        tags: ['Public Portals'],
        operationId: 'submitPublicProjectRequest',
        summary: 'Submit stakeholder task request',
        description: 'Creates a backlog task via a public project portal (`source: "stakeholder_link"`).',
        security: SHARE_PIN_SECURITY,
        parameters: [tokenParam],
        requestBody: jsonBody('PublicProjectRequestInput'),
        responses: {
          '201': jsonOk(ref('PublicProjectRequestSummary'), 'Submitted request'),
          '400': errRef('ValidationError'),
          '403': errRef('PinRequiredError'),
          '404': errRef('NotFoundError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
    },
    '/api/v1/public/p/{token}/presign-upload': {
      post: {
        tags: ['Public Portals'],
        operationId: 'presignPublicProjectUpload',
        summary: 'Presign stakeholder request attachment upload',
        description: 'Presigns a 5-minute direct R2 PUT upload for a stakeholder-created task on the shared project.',
        security: SHARE_PIN_SECURITY,
        parameters: [tokenParam],
        requestBody: jsonBody('PublicPresignUploadInput'),
        responses: {
          '201': jsonOk(ref('PresignUploadResult'), 'Presigned upload URL'),
          '400': errRef('ValidationError'),
          '403': errRef('PinRequiredError'),
          '404': errRef('NotFoundError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
    },
    '/api/v1/public/p/{token}/attachments/{attachmentId}/confirm': {
      post: {
        tags: ['Public Portals'],
        operationId: 'confirmPublicProjectUpload',
        summary: 'Confirm stakeholder request attachment upload',
        description: 'Verifies uploaded R2 object size and marks attachment `ready`.',
        security: SHARE_PIN_SECURITY,
        parameters: [tokenParam, attachmentIdParam],
        responses: {
          '200': jsonOk({
            type: 'object',
            required: ['id', 'originalFilename', 'uploadStatus'],
            properties: {
              id: uuidField(),
              originalFilename: { type: 'string' },
              uploadStatus: { type: 'string', enum: ['pending', 'ready', 'deleted'] },
            },
          }),
          '400': errRef('ValidationError'),
          '403': errRef('PinRequiredError'),
          '404': errRef('NotFoundError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
    },
    '/api/v1/public/r/{token}': {
      get: {
        tags: ['Public Portals'],
        operationId: 'getPublicReviewPortal',
        summary: 'Load public deliverable review portal',
        description: 'Returns task deliverable review data, revision rounds, and ready attachments, or `{ pinRequired: true }` when locked.',
        security: SHARE_PIN_SECURITY,
        parameters: [tokenParam],
        responses: {
          '200': jsonOk(ref('PublicReviewPortalData')),
          '404': errRef('NotFoundError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
      post: {
        tags: ['Public Portals'],
        operationId: 'submitPublicReviewAction',
        summary: 'Approve deliverable or request revision',
        description: 'Records a stakeholder review decision (`approve` or `request_revision`) on the latest revision round.',
        security: SHARE_PIN_SECURITY,
        parameters: [tokenParam],
        requestBody: jsonBody('PublicReviewActionInput'),
        responses: {
          '200': jsonOk(ref('PublicReviewPortalUnlocked')),
          '400': errRef('ValidationError'),
          '403': errRef('PinRequiredError'),
          '404': errRef('NotFoundError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
    },
    '/api/v1/public/r/{token}/presign-upload': {
      post: {
        tags: ['Public Portals'],
        operationId: 'presignPublicReviewUpload',
        summary: 'Presign stakeholder review attachment upload',
        description: 'Presigns a 5-minute direct R2 PUT upload for revision reference attachments.',
        security: SHARE_PIN_SECURITY,
        parameters: [tokenParam],
        requestBody: jsonBody('PublicPresignUploadInput'),
        responses: {
          '201': jsonOk(ref('PresignUploadResult'), 'Presigned upload URL'),
          '400': errRef('ValidationError'),
          '403': errRef('PinRequiredError'),
          '404': errRef('NotFoundError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
    },
    '/api/v1/public/r/{token}/attachments/{attachmentId}/confirm': {
      post: {
        tags: ['Public Portals'],
        operationId: 'confirmPublicReviewUpload',
        summary: 'Confirm stakeholder review attachment upload',
        description: 'Verifies uploaded R2 object size and returns the confirmed `AttachmentDto`.',
        security: SHARE_PIN_SECURITY,
        parameters: [tokenParam, attachmentIdParam],
        responses: {
          '200': jsonOk(ref('AttachmentDto')),
          '400': errRef('ValidationError'),
          '403': errRef('PinRequiredError'),
          '404': errRef('NotFoundError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
    },
    '/api/v1/public/r/{token}/attachments/{attachmentId}/presign-download': {
      get: {
        tags: ['Public Portals'],
        operationId: 'presignPublicReviewDownload',
        summary: 'Presign public deliverable download',
        description: 'Generates a 15-minute presigned inline R2 download URL for a confirmed attachment.',
        security: SHARE_PIN_SECURITY,
        parameters: [tokenParam, attachmentIdParam],
        responses: {
          '200': jsonOk(ref('PresignDownloadResult')),
          '403': errRef('PinRequiredError'),
          '404': errRef('NotFoundError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
    },

    // AI Assistant & BYOK Settings
    '/api/v1/ai/chat': {
      post: {
        tags: ['AI Assistant'],
        operationId: 'aiChat',
        summary: 'Run agentic AI chat (SSE or JSON)',
        description:
          'Executes the Workloop AI assistant loop with read tools and draft-only write cards. Streams `text/event-stream` events (`status`, `token`, `citation`, `draft_card`, `done`, `error`) when `stream: true`. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        requestBody: jsonBody('AiChatRequestInput'),
        responses: {
          '200': {
            description: 'SSE stream (`stream: true`) or JSON envelope (`stream: false`)',
            content: {
              'text/event-stream': { schema: { type: 'string' } },
              ...jsonContent(okEnvelope(ref('AiChatDonePayload'))),
            },
          },
          '400': errRef('ValidationError'),
          '401': errRef('UnauthorizedError'),
          '403': errRef('ForbiddenError'),
          '404': errRef('NotFoundError'),
          '502': errRef('BadGatewayError'),
          '503': errRef('ServiceUnavailableError'),
        },
      },
    },
    '/api/v1/ai/feedback': {
      post: {
        tags: ['AI Assistant'],
        operationId: 'submitAiFeedback',
        summary: 'Submit AI rating or draft correction feedback',
        description: 'Captures thumbs up/down ratings, edited draft tool calls, and notes for SFT evaluation. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        requestBody: jsonBody('AiFeedbackInput'),
        responses: {
          '201': jsonOk(ref('AiFeedbackResultDto'), 'Recorded feedback'),
          ...scopedErrors({ validation: true, interactiveOnly: true, notFound: true }),
        },
      },
    },
    '/api/v1/ai/feedback/export': {
      post: {
        tags: ['AI Assistant'],
        operationId: 'exportAiFeedbackSft',
        summary: 'Export unexported AI feedback as SFT v2 JSONL/JSON',
        description:
          'Exports trainable `ai_feedback` rows (`exported_to_sft_at IS NULL`) in OpenAI SFT v2 format and stamps `exported_to_sft_at` unless `markExported: false`. Supports interactive session/JWT (owner-scoped) or `CRON_SECRET`.',
        security: [...INTERACTIVE_SECURITY, { CronSecret: [] }],
        requestBody: {
          required: false,
          content: jsonContent(ref('ExportAiFeedbackInput')),
        },
        responses: {
          '200': {
            description: 'SFT v2 JSONL stream (`application/x-ndjson`) or JSON envelope (`format: "json"`)',
            content: {
              'application/x-ndjson': {
                schema: { type: 'string' },
              },
              'application/json': {
                schema: okEnvelope(ref('AiSftExportResultDto')),
              },
            },
          },
          ...scopedErrors({ validation: true, interactiveOnly: true }),
        },
      },
    },
    '/api/v1/ai/health': {
      get: {
        tags: ['AI Assistant'],
        operationId: 'getAiHealth',
        summary: 'Probe AI gateway / BYOK health',
        description: 'Returns health and configuration status of the active AI source. Interactive session/JWT when auth is enabled; open in preview mode.',
        security: [{}, ...INTERACTIVE_SECURITY],
        parameters: [
          queryParam('source', 'Override source (`server` or `byok`)', ref('AiProviderSource')),
          queryParam('probe', 'Set `"1"` to force a live upstream probe', {
            type: 'string',
            enum: ['0', '1'],
          }),
        ],
        responses: {
          '200': jsonOk(ref('AiHealthDto')),
          '401': errRef('UnauthorizedError'),
          '403': errRef('ForbiddenError'),
        },
      },
    },
    '/api/v1/ai/settings': {
      get: {
        tags: ['AI Assistant'],
        operationId: 'getAiSettings',
        summary: 'Get BYOK AI settings',
        description: 'Returns user BYOK AI settings with masked key hint (`hasApiKey`, `apiKeyHint`). Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        responses: {
          '200': jsonOk(ref('AiUserSettingsDto')),
          ...scopedErrors({ interactiveOnly: true }),
        },
      },
      put: {
        tags: ['AI Assistant'],
        operationId: 'upsertAiSettings',
        summary: 'Save encrypted BYOK AI settings',
        description: 'Encrypts and stores personal AI provider settings using AES-256-GCM. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        requestBody: jsonBody('UpsertAiSettingsInput'),
        responses: {
          '200': jsonOk(ref('AiUserSettingsDto')),
          ...scopedErrors({ validation: true, interactiveOnly: true }),
        },
      },
      delete: {
        tags: ['AI Assistant'],
        operationId: 'resetAiSettings',
        summary: 'Reset BYOK AI settings',
        description: 'Deletes saved BYOK configuration and resets to server defaults. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        responses: {
          '200': jsonOk(ref('AiUserSettingsDto')),
          ...scopedErrors({ interactiveOnly: true }),
        },
      },
    },
    '/api/v1/ai/settings/test': {
      post: {
        tags: ['AI Assistant'],
        operationId: 'testAiSettings',
        summary: 'Test BYOK provider connection',
        description: 'Probes an OpenAI-compatible BYOK provider using the submitted or saved encrypted API key. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        requestBody: jsonBody('TestAiSettingsInput'),
        responses: {
          '200': jsonOk(ref('AiConnectionTestResultDto')),
          ...scopedErrors({ validation: true, interactiveOnly: true }),
        },
      },
    },
    '/api/v1/ai/conversations': {
      get: {
        tags: ['AI Assistant'],
        operationId: 'listAiConversations',
        summary: 'List AI conversations',
        description: 'Lists recent AI chat conversations ordered by `updatedAt DESC`. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        parameters: [
          queryParam('limit', 'Maximum conversations to return (1..50, default 25)', {
            type: 'integer',
            minimum: 1,
            maximum: 50,
            default: 25,
          }),
        ],
        responses: {
          '200': jsonOk({ type: 'array', items: ref('AiConversationSummaryDto') }),
          ...scopedErrors({ validation: true, interactiveOnly: true }),
        },
      },
    },
    '/api/v1/ai/conversations/{id}': {
      get: {
        tags: ['AI Assistant'],
        operationId: 'getAiConversation',
        summary: 'Get AI conversation history',
        description: 'Retrieves messages, draft cards, and feedback ratings for a conversation. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        parameters: [idParam('Conversation UUID')],
        responses: {
          '200': jsonOk(ref('AiConversationDetailDto')),
          ...scopedErrors({ validation: true, interactiveOnly: true, notFound: true }),
        },
      },
      delete: {
        tags: ['AI Assistant'],
        operationId: 'deleteAiConversation',
        summary: 'Delete an AI conversation',
        description: 'Deletes an AI conversation and its messages. Interactive session/JWT only.',
        security: INTERACTIVE_SECURITY,
        parameters: [idParam('Conversation UUID')],
        responses: {
          '200': jsonOk({
            type: 'object',
            required: ['id', 'deleted'],
            properties: {
              id: uuidField(),
              deleted: { type: 'boolean', const: true },
            },
          }),
          ...scopedErrors({ validation: true, interactiveOnly: true, notFound: true }),
        },
      },
    },

    // Account (cookie session only)
    '/api/v1/account': {
      patch: {
        tags: ['Account'],
        operationId: 'updateAccountProfile',
        summary: 'Update account display name',
        description: 'Updates the authenticated user display name. Interactive cookie session only.',
        security: COOKIE_ONLY_SECURITY,
        requestBody: jsonBody('UpdateAccountProfileInput'),
        responses: {
          '200': jsonOk(ref('AccountProfileResult')),
          ...scopedErrors({ validation: true, interactiveOnly: true }),
        },
      },
      delete: {
        tags: ['Account'],
        operationId: 'deleteAccount',
        summary: 'Permanently delete account and workspace data',
        description:
          'Verifies password (when Supabase is enabled), deletes all owner workspace data, deletes the Supabase Auth user via `SUPABASE_SERVICE_ROLE_KEY`, and purges R2 objects. Interactive cookie session only.',
        security: COOKIE_ONLY_SECURITY,
        requestBody: jsonBody('DeleteAccountInput'),
        responses: {
          '200': jsonOk({
            type: 'object',
            required: ['deleted'],
            properties: { deleted: { type: 'boolean', const: true } },
          }),
          ...scopedErrors({ validation: true, interactiveOnly: true }),
        },
      },
    },
    '/api/v1/account/password': {
      post: {
        tags: ['Account'],
        operationId: 'changeAccountPassword',
        summary: 'Change account password',
        description: 'Verifies current password and updates to a new password. Interactive cookie session only.',
        security: COOKIE_ONLY_SECURITY,
        requestBody: jsonBody('ChangePasswordInput'),
        responses: {
          '200': jsonOk({
            type: 'object',
            required: ['updated'],
            properties: { updated: { type: 'boolean', const: true } },
          }),
          ...scopedErrors({ validation: true, interactiveOnly: true }),
        },
      },
    },

    // Internal Cron Jobs
    '/api/v1/cron/reminders': {
      post: {
        tags: ['Cron'],
        operationId: 'runCronReminders',
        summary: 'Process due reminders & overdue alerts',
        description: 'Internal cron endpoint protected by `CRON_SECRET`. Dispatches due reminders and daily overdue alerts.',
        security: CRON_SECURITY,
        responses: {
          '200': jsonOk({
            type: 'object',
            required: ['processedAt', 'sentReminders', 'cancelledReminders', 'overdueNotified'],
            properties: {
              processedAt: isoDateTime(),
              sentReminders: { type: 'integer' },
              cancelledReminders: { type: 'integer' },
              overdueNotified: { type: 'integer' },
            },
          }),
          ...scopedErrors(),
        },
      },
    },
    '/api/v1/cron/daily-digest': {
      post: {
        tags: ['Cron'],
        operationId: 'runCronDailyDigest',
        summary: 'Spawn recurring tasks, auto-archive, & send morning digest',
        description: 'Internal cron endpoint protected by `CRON_SECRET`.',
        security: CRON_SECURITY,
        responses: {
          '200': jsonOk({
            type: 'object',
            required: [
              'processedAt',
              'spawnedRecurring',
              'autoArchivedCount',
              'scheduledAutoReminders',
              'digestsSent',
            ],
            properties: {
              processedAt: isoDateTime(),
              spawnedRecurring: { type: 'integer' },
              autoArchivedCount: { type: 'integer' },
              scheduledAutoReminders: { type: 'integer' },
              digestsSent: { type: 'integer' },
            },
          }),
          ...scopedErrors(),
        },
      },
    },
    '/api/v1/cron/cleanup-r2': {
      post: {
        tags: ['Cron'],
        operationId: 'runCronCleanupR2',
        summary: 'Clean up abandoned pending R2 uploads (>24h)',
        description: 'Internal cron endpoint protected by `CRON_SECRET`.',
        security: CRON_SECURITY,
        responses: {
          '200': jsonOk({
            type: 'object',
            required: ['cleanedCount'],
            properties: {
              cleanedCount: { type: 'integer' },
              failedCount: { type: 'integer' },
            },
          }),
          ...scopedErrors(),
        },
      },
    },
  };
}

/**
 * Build the complete OpenAPI 3.1.0 specification document for `/api/v1/*`.
 */
export function buildOpenApiSpec(options?: { appUrl?: string }): OpenApiDocument {
  return {
    openapi: '3.1.0',
    jsonSchemaDialect: 'https://spec.openapis.org/oas/3.1/dialect/base',
    info: {
      title: 'Workloop API',
      version: '1.1.0',
      description:
        'Workloop REST & SSE API (`/api/v1/*`). Authenticated workspace routes support Personal API Keys (`Authorization: Bearer wl_live_<64-hex>`), Supabase Bearer JWTs, and Supabase session cookies. Public stakeholder portals use unguessable tokens and optional signed PIN cookies. Successful responses wrap payloads in `{ "ok": true, "data": ... }` (except `GET /api/v1/openapi.json` and SSE streams).',
      contact: {
        name: 'Workloop',
        url: 'https://www.workloop.my.id',
      },
    },
    servers: buildServers(options?.appUrl),
    tags: [
      { name: 'System', description: 'Service health and machine-readable API specification.' },
      { name: 'Projects', description: 'Project workspace containers and archiving.' },
      { name: 'Tags', description: 'Owner-scoped task labels with default presets.' },
      { name: 'Tasks', description: 'Task CRUD, filtering, Kanban ordering, and status transitions.' },
      { name: 'Revisions', description: 'Versioned deliverable rounds (`v1`, `v2`, ...) and revision checklists.' },
      { name: 'Reminders', description: 'Custom and automated task reminders.' },
      { name: 'Attachments', description: 'Direct-to-Cloudflare-R2 presigned uploads and downloads.' },
      { name: 'Recurring Rules', description: 'Timezone-aware recurring task schedules.' },
      { name: 'Notifications', description: 'In-app notification feed and unread tracking.' },
      { name: 'Device Tokens', description: 'Web, Android, and iOS FCM push token registration.' },
      { name: 'Personal API Keys', description: 'Scoped `wl_live_...` API key management (interactive only).' },
      { name: 'Share Links', description: 'Stakeholder `/p/` and `/r/` share link management (interactive only).' },
      { name: 'Public Portals', description: 'No-login stakeholder request and deliverable review portals.' },
      { name: 'AI Assistant', description: 'Agentic SSE chat, conversation history, SFT feedback, and BYOK settings.' },
      { name: 'Account', description: 'Profile display name, password, and account deletion (cookie session only).' },
      { name: 'Cron', description: 'Internal scheduled jobs protected by `CRON_SECRET`.' },
    ],
    'x-api-key-scopes': API_KEY_SCOPE_DESCRIPTIONS,
    components: {
      securitySchemes: {
        PersonalApiKey: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'wl_live_<64-hex>',
          description:
            'Scoped Personal API Key generated in Settings -> Developer (`Authorization: Bearer wl_live_...`). Check each operation `x-required-scope`.',
        },
        SupabaseJwt: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Supabase access token JWT (`Authorization: Bearer <jwt>`). Grants full owner access.',
        },
        SupabaseCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'sb-access-token',
          description: 'Interactive Supabase SSR session cookie managed by browser login.',
        },
        SharePinCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'wl_share_pin_<tokenHash16>',
          description: 'HMAC-signed HttpOnly cookie issued by `POST /api/v1/public/verify-pin` for PIN-protected portals.',
        },
        CronSecret: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'CRON_SECRET',
          description: 'Internal cron secret (`Authorization: Bearer <CRON_SECRET>`).',
        },
      },
      schemas: buildSchemas(),
      responses: buildErrorResponses(),
    },
    paths: buildPaths(),
  };
}
