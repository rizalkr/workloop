import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    category: text('category').notNull().default('general'),
    color: text('color').notNull().default('#4F46E5'),
    isArchived: boolean('is_archived').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('projects_owner_idx').on(t.ownerId),
    uniqueIndex('projects_owner_slug_uq').on(t.ownerId, t.slug),
  ],
);

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    name: text('name').notNull(),
    color: text('color').notNull().default('#4F46E5'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('tags_owner_idx').on(t.ownerId),
    uniqueIndex('tags_owner_lower_name_uq').on(t.ownerId, sql`lower(${t.name})`),
  ],
);

export const recurringRules = pgTable(
  'recurring_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    titleTemplate: text('title_template').notNull(),
    descriptionTemplate: text('description_template'),
    priority: text('priority').notNull().default('medium'),
    defaultTagIds: uuid('default_tag_ids')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    cadence: text('cadence').notNull(),
    intervalValue: integer('interval_value').notNull().default(1),
    daysOfWeek: integer('days_of_week').array(),
    dayOfMonth: integer('day_of_month'),
    timeOfDay: time('time_of_day').notNull().default('08:00:00'),
    timezone: text('timezone').notNull().default('Asia/Jakarta'),
    nextRunAt: timestamp('next_run_at', { withTimezone: true }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('recurring_rules_owner_idx').on(t.ownerId),
    index('recurring_rules_next_run_idx').on(t.isActive, t.nextRunAt),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    recurringRuleId: uuid('recurring_rule_id').references(() => recurringRules.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    description: text('description'),
    status: text('status').notNull().default('backlog'),
    priority: text('priority').notNull().default('medium'),
    position: doublePrecision('position').notNull().default(0),
    dueAt: timestamp('due_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    source: text('source').notNull().default('manual'),
    requesterName: text('requester_name'),
    currentRoundNumber: integer('current_round_number').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('tasks_owner_status_archived_idx').on(t.ownerId, t.status, t.archivedAt),
    index('tasks_owner_due_idx').on(t.ownerId, t.dueAt),
    index('tasks_project_status_idx').on(t.projectId, t.status),
  ],
);

export const taskTags = pgTable(
  'task_tags',
  {
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.tagId] }), index('task_tags_tag_idx').on(t.tagId)],
);

export const revisionRounds = pgTable(
  'revision_rounds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    previewUrl: text('preview_url'),
    summaryChangelog: text('summary_changelog'),
    decision: text('decision').notNull().default('pending'),
    decidedBy: text('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('revision_rounds_owner_idx').on(t.ownerId),
    uniqueIndex('revision_rounds_task_version_uq').on(t.taskId, t.versionNumber),
  ],
);

export const revisionItems = pgTable(
  'revision_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    revisionRoundId: uuid('revision_round_id')
      .notNull()
      .references(() => revisionRounds.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    sourceNote: text('source_note'),
    isResolved: boolean('is_resolved').notNull().default(false),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    position: integer('position').notNull().default(0),
    createdBy: text('created_by').notNull().default('owner'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('revision_items_round_idx').on(t.revisionRoundId),
    index('revision_items_task_resolved_idx').on(t.taskId, t.isResolved),
  ],
);

export const attachments = pgTable(
  'attachments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    revisionRoundId: uuid('revision_round_id').references(() => revisionRounds.id, {
      onDelete: 'set null',
    }),
    uploadedBy: text('uploaded_by').notNull().default('owner'),
    r2Bucket: text('r2_bucket').notNull().default('workloop-attachments'),
    r2Key: text('r2_key').notNull(),
    originalFilename: text('original_filename').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    uploadStatus: text('upload_status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  },
  (t) => [
    index('attachments_task_idx').on(t.taskId, t.uploadStatus),
    uniqueIndex('attachments_r2_key_uq').on(t.r2Key),
    index('attachments_pending_cleanup_idx').on(t.uploadStatus, t.createdAt),
  ],
);

export const shareLinks = pgTable(
  'share_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    scope: text('scope').notNull(),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'cascade' }),
    label: text('label'),
    tokenHash: text('token_hash').notNull(),
    tokenEncrypted: text('token_encrypted'),
    pinHash: text('pin_hash'),
    canCreateRequest: boolean('can_create_request').notNull().default(false),
    canSubmitRevision: boolean('can_submit_revision').notNull().default(true),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastAccessedAt: timestamp('last_accessed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('share_links_owner_idx').on(t.ownerId),
    uniqueIndex('share_links_token_hash_uq').on(t.tokenHash),
    check(
      'share_links_scope_target_chk',
      sql`(${t.scope} = 'project' AND ${t.projectId} IS NOT NULL AND ${t.taskId} IS NULL) OR (${t.scope} = 'task' AND ${t.taskId} IS NOT NULL)`,
    ),
  ],
);

export const taskReminders = pgTable(
  'task_reminders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull().default('custom'),
    remindAt: timestamp('remind_at', { withTimezone: true }).notNull(),
    channelPush: boolean('channel_push').notNull().default(true),
    channelEmail: boolean('channel_email').notNull().default(false),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('task_reminders_due_idx').on(t.remindAt, t.sentAt, t.cancelledAt)],
);

export const deviceTokens = pgTable(
  'device_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    platform: text('platform').notNull(),
    token: text('token').notNull(),
    deviceLabel: text('device_label'),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('device_tokens_owner_idx').on(t.ownerId), uniqueIndex('device_tokens_token_uq').on(t.token)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    deepLink: text('deep_link'),
    dedupeKey: text('dedupe_key'),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('notifications_owner_unread_idx').on(t.ownerId, t.isRead, t.createdAt),
    uniqueIndex('notifications_dedupe_uq').on(t.dedupeKey),
  ],
);

export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    name: text('name').notNull(),
    keyPrefix: text('key_prefix').notNull(),
    keyHash: text('key_hash').notNull(),
    scopes: text('scopes').array().notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    lastUsedIp: inet('last_used_ip'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('api_keys_owner_idx').on(t.ownerId), uniqueIndex('api_keys_hash_uq').on(t.keyHash)],
);

export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    title: text('title').notNull().default('New Conversation'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_conversations_owner_idx').on(t.ownerId, t.updatedAt)],
);

export const aiMessages = pgTable(
  'ai_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => aiConversations.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    content: text('content').notNull(),
    toolCallsJson: jsonb('tool_calls_json'),
    draftCardJson: jsonb('draft_card_json'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_messages_conv_idx').on(t.conversationId, t.createdAt)],
);

export const aiFeedback = pgTable(
  'ai_feedback',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    messageId: uuid('message_id')
      .notNull()
      .references(() => aiMessages.id, { onDelete: 'cascade' }),
    promptMessagesJson: jsonb('prompt_messages_json').notNull(),
    rawToolCallsJson: jsonb('raw_tool_calls_json'),
    correctedToolCallsJson: jsonb('corrected_tool_calls_json'),
    rating: text('rating'),
    notes: text('notes'),
    exportedToSftAt: timestamp('exported_to_sft_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_feedback_owner_idx').on(t.ownerId, t.createdAt)],
);

export const userAiSettings = pgTable('user_ai_settings', {
  ownerId: uuid('owner_id').primaryKey(),
  activeSource: text('active_source').notNull().default('server'),
  providerPreset: text('provider_preset').notNull().default('gemini'),
  baseUrl: text('base_url'),
  modelName: text('model_name').notNull().default('gemini-4-hydrogen'),
  apiKeyEncrypted: text('api_key_encrypted'),
  apiKeyHint: text('api_key_hint'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
