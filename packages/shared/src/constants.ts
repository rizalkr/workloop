export const TASK_STATUSES = [
  'backlog',
  'in_progress',
  'ready_for_review',
  'revision_needed',
  'approved',
  'done',
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  backlog: 'Backlog',
  in_progress: 'In Progress',
  ready_for_review: 'Ready for Review',
  revision_needed: 'Revision Needed',
  approved: 'Approved',
  done: 'Done',
};

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

export const TASK_SOURCES = [
  'manual',
  'ai_draft',
  'stakeholder_link',
  'recurring',
  'api_key',
] as const;
export type TaskSource = (typeof TASK_SOURCES)[number];

export const PROJECT_CATEGORY_SUGGESTIONS = [
  'General',
  'Work',
  'Client',
  'Personal',
  'Operations',
] as const;

const LEGACY_CATEGORY_LABELS: Record<string, string> = {
  web_dev: 'Web Dev',
  bi: 'BI',
  general: 'General',
};

/** Normalize legacy slug categories into human-readable labels while keeping custom text intact. */
export function formatProjectCategory(category: string | null | undefined): string {
  const trimmed = category?.trim();
  if (!trimmed) return 'General';
  return LEGACY_CATEGORY_LABELS[trimmed.toLowerCase()] ?? trimmed;
}

export const REVISION_DECISIONS = ['pending', 'revision_requested', 'approved'] as const;
export type RevisionDecision = (typeof REVISION_DECISIONS)[number];

export const SHARE_LINK_SCOPES = ['project', 'task'] as const;
export type ShareLinkScope = (typeof SHARE_LINK_SCOPES)[number];

export const RECURRING_CADENCES = ['daily', 'weekly', 'monthly'] as const;
export type RecurringCadence = (typeof RECURRING_CADENCES)[number];

export const REMINDER_KINDS = ['custom', 'h_minus_1', 'h_zero', 'overdue'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export const NOTIFICATION_TYPES = [
  'reminder',
  'overdue',
  'recurring_spawned',
  'stakeholder_request',
  'stakeholder_revision',
  'stakeholder_approved',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const DEVICE_PLATFORMS = ['web_fcm', 'android_fcm', 'ios_fcm'] as const;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

export const API_KEY_SCOPES = [
  'tasks:read',
  'tasks:write',
  'revisions:read',
  'revisions:write',
  'attachments:write',
  'notifications:read',
  'all',
] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

export const MAX_ATTACHMENT_SIZE_BYTES = 15 * 1024 * 1024;

export const DEFAULT_TAG_PRESETS = [
  { name: 'Priority', color: '#DC2626' },
  { name: 'Follow-up', color: '#4F46E5' },
  { name: 'Blocked', color: '#D97706' },
  { name: 'Routine', color: '#0D9488' },
  { name: 'Ad-hoc', color: '#0284C7' },
] as const;

export const AI_FEEDBACK_RATINGS = ['up', 'down'] as const;
export type AiFeedbackRating = (typeof AI_FEEDBACK_RATINGS)[number];

export const AI_DRAFT_CARD_KINDS = ['task_brief', 'revision_items', 'review_message'] as const;
export type AiDraftCardKind = (typeof AI_DRAFT_CARD_KINDS)[number];

export const AI_READ_TOOLS = [
  'listTasks',
  'getTaskRevisionHistory',
  'getWorkloadSummary',
] as const;
export type AiReadToolName = (typeof AI_READ_TOOLS)[number];

export const AI_DRAFT_TOOLS = [
  'proposeTaskFromBrief',
  'proposeRevisionItems',
  'draftReviewMessage',
] as const;
export type AiDraftToolName = (typeof AI_DRAFT_TOOLS)[number];

export const AI_ALL_TOOLS = [...AI_READ_TOOLS, ...AI_DRAFT_TOOLS] as const;
export type AiToolName = (typeof AI_ALL_TOOLS)[number];

export const AI_DUE_RANGES = ['today', 'overdue', 'this_week', 'all'] as const;
export type AiDueRange = (typeof AI_DUE_RANGES)[number];

export const AI_WORKLOAD_RANGES = ['today', 'this_week', 'this_month'] as const;
export type AiWorkloadRange = (typeof AI_WORKLOAD_RANGES)[number];

export const AI_REVIEW_CHANNELS = ['whatsapp', 'email'] as const;
export type AiReviewChannel = (typeof AI_REVIEW_CHANNELS)[number];

export const SUPPORTED_LOCALES = ['id', 'en'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'id';

export const AI_PROVIDER_SOURCES = ['server', 'byok'] as const;
export type AiProviderSource = (typeof AI_PROVIDER_SOURCES)[number];

export const AI_BYOK_PRESETS = ['gemini', 'groq', 'openrouter', 'custom'] as const;
export type AiByokPreset = (typeof AI_BYOK_PRESETS)[number];

export interface AiByokPresetMeta {
  label: string;
  baseUrl: string;
  defaultModel: string;
  suggestedModels: readonly string[];
  docsUrl: string;
}

export const AI_BYOK_PRESET_META: Record<AiByokPreset, AiByokPresetMeta> = {
  gemini: {
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-4-hydrogen',
    suggestedModels: ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    docsUrl: 'https://aistudio.google.com/apikey',
  },
  groq: {
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    suggestedModels: ['llama-3.3-70b-versatile', 'qwen/qwen3-32b', 'openai/gpt-oss-20b'],
    docsUrl: 'https://console.groq.com/keys',
  },
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    suggestedModels: [
      'google/gemini-2.5-flash',
      'qwen/qwen3-32b',
      'deepseek/deepseek-chat-v3-0324',
    ],
    docsUrl: 'https://openrouter.ai/keys',
  },
  custom: {
    label: 'Custom OpenAI-Compatible',
    baseUrl: '',
    defaultModel: '',
    suggestedModels: [],
    docsUrl: '',
  },
};
