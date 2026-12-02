import type {
  ApiKeyDto,
  ApiKeyScope,
  CreateRecurringRuleInput,
  CreateShareLinkInput,
  CreateTaskInput,
  CreateTaskReminderInput,
  DeviceTokenDto,
  NotificationDto,
  ProjectDto,
  RecurringRuleDto,
  RegisterDeviceTokenInput,
  RevisionRoundDto,
  ShareLinkDto,
  TagDto,
  TaskDetailDto,
  TaskDto,
  TaskReminderDto,
  TaskStatus,
  UpdateProjectInput,
  UpdateRecurringRuleInput,
  UpdateRevisionDecisionInput,
  UpdateTagInput,
  UpdateTaskInput,
} from '@workloop/shared';
import type { EmailProvider } from '@/lib/mailer';

export type WorkspaceMode = 'live' | 'preview';

export type DetailsCacheUpdater = (
  updater: (prev: Record<string, TaskDetailDto>) => Record<string, TaskDetailDto>,
) => void;

export interface AttachmentPresignUrls {
  downloadUrl: string;
  fileDownloadUrl: string;
}

export interface WorkspaceContextValue {
  mode: WorkspaceMode;
  userEmail: string | null;
  userDisplayName: string | null;
  accountDeletionEnabled: boolean;
  setUserDisplayName: (name: string | null) => void;
  r2Enabled: boolean;
  fcmServerEnabled: boolean;
  mailerProvider: EmailProvider | null;
  projects: ProjectDto[];
  tags: TagDto[];
  tasks: TaskDto[];
  archivedTasks: TaskDto[];
  apiKeys: ApiKeyDto[];
  recurringRules: RecurringRuleDto[];
  notifications: NotificationDto[];
  unreadNotificationsCount: number;
  shareLinks: ShareLinkDto[];
  deviceTokens: DeviceTokenDto[];
  selectedTaskId: string | null;
  isNewTaskOpen: boolean;
  newTaskDefaultProjectId: string | null;
  isProjectModalOpen: boolean;
  editingProject: ProjectDto | null;
  isAiDrawerOpen: boolean;
  aiDraftPrompt: string | null;
  openTask: (taskId: string) => void;
  closeTask: () => void;
  openNewTask: (options?: { projectId?: string | null }) => void;
  closeNewTask: () => void;
  openNewProject: () => void;
  openEditProject: (project: ProjectDto) => void;
  closeProjectModal: () => void;
  openAiDrawer: (initialPrompt?: string) => void;
  closeAiDrawer: () => void;
  consumeAiDraftPrompt: () => void;
  getCachedTaskDetail: (taskId: string) => TaskDetailDto | null;
  loadTaskDetail: (taskId: string) => Promise<TaskDetailDto | null>;
  createTask: (input: CreateTaskInput) => Promise<TaskDto | null>;
  updateTask: (taskId: string, input: UpdateTaskInput) => Promise<TaskDetailDto | null>;
  updateTaskStatus: (
    taskId: string,
    status: TaskStatus,
    options?: {
      position?: number;
      archived?: boolean;
      rebalance?: Array<{ id: string; position: number }>;
    },
  ) => Promise<void>;
  restoreTask: (taskId: string, status?: TaskStatus) => Promise<void>;
  createTag: (name: string, color: string) => Promise<TagDto | null>;
  updateTag: (tagId: string, input: UpdateTagInput) => Promise<TagDto | null>;
  deleteTag: (tagId: string) => Promise<void>;
  createProject: (name: string, category: string, color: string) => Promise<ProjectDto | null>;
  updateProject: (projectId: string, input: UpdateProjectInput) => Promise<ProjectDto | null>;
  deleteProject: (projectId: string) => Promise<void>;
  submitRevisionRound: (
    taskId: string,
    payload: {
      previewUrl?: string | null;
      summaryChangelog?: string | null;
      items?: Array<{ content: string; sourceNote?: string | null }>;
      createdBy?: 'owner' | 'ai_draft';
    },
  ) => Promise<TaskDetailDto | null>;
  decideRevisionRound: (
    taskId: string,
    roundId: string,
    payload: UpdateRevisionDecisionInput,
  ) => Promise<TaskDetailDto | null>;
  addRevisionItem: (
    taskId: string,
    roundId: string,
    content: string,
    sourceNote?: string | null,
  ) => Promise<TaskDetailDto | null>;
  updateRevisionItem: (
    taskId: string,
    roundId: string,
    itemId: string,
    patch: { content?: string; sourceNote?: string | null },
  ) => Promise<TaskDetailDto | null>;
  toggleRevisionItem: (
    taskId: string,
    roundId: string,
    itemId: string,
    isResolved: boolean,
  ) => Promise<TaskDetailDto | null>;
  deleteRevisionItem: (
    taskId: string,
    roundId: string,
    itemId: string,
  ) => Promise<TaskDetailDto | null>;
  uploadTaskAttachment: (
    taskId: string,
    file: File,
    revisionRoundId?: string | null,
  ) => Promise<TaskDetailDto | null>;
  deleteAttachment: (taskId: string, attachmentId: string) => Promise<TaskDetailDto | null>;
  getAttachmentDownloadUrl: (attachmentId: string) => Promise<string | null>;
  getAttachmentPresign: (attachmentId: string) => Promise<AttachmentPresignUrls | null>;
  createTaskReminder: (taskId: string, input: CreateTaskReminderInput) => Promise<TaskReminderDto | null>;
  deleteTaskReminder: (taskId: string, reminderId: string) => Promise<TaskDetailDto | null>;
  createRecurringRule: (input: CreateRecurringRuleInput) => Promise<RecurringRuleDto | null>;
  updateRecurringRule: (id: string, input: UpdateRecurringRuleInput) => Promise<RecurringRuleDto | null>;
  deleteRecurringRule: (id: string) => Promise<void>;
  runRecurringRuleNow: (id: string) => Promise<TaskDetailDto | null>;
  refreshNotifications: () => Promise<void>;
  markNotificationsRead: (ids?: string[]) => Promise<void>;
  createShareLink: (
    input: CreateShareLinkInput,
  ) => Promise<{ shareLink: ShareLinkDto; plaintextToken: string; sharePath: string } | null>;
  revokeShareLink: (shareLinkId: string) => Promise<void>;
  registerDeviceToken: (input: RegisterDeviceTokenInput) => Promise<DeviceTokenDto | null>;
  revokeDeviceToken: (deviceId: string) => Promise<void>;
  createPersonalApiKey: (
    name: string,
    scopes: ApiKeyScope[],
    expiresInDays?: number | null,
  ) => Promise<{ apiKey: ApiKeyDto; plaintextToken: string } | null>;
  revokePersonalApiKey: (keyId: string) => Promise<void>;
}

export async function parseApiJson<T>(res: Response): Promise<T> {
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json?.error?.message ?? 'Request failed');
  }
  return json.data as T;
}

export async function requestJson<T>(
  url: string,
  options?: { method?: string; body?: unknown },
): Promise<T> {
  const res = await fetch(url, {
    ...(options?.method ? { method: options.method } : {}),
    ...(options?.body !== undefined
      ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(options.body),
        }
      : {}),
  });
  return parseApiJson<T>(res);
}

export function sortProjectsByName(list: ProjectDto[]): ProjectDto[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name));
}

export function countOpenRevisionItems(rounds: RevisionRoundDto[]): number {
  return rounds.reduce(
    (sum, round) => sum + round.items.filter((item) => !item.isResolved).length,
    0,
  );
}

export function findActiveTaskShareLink(
  shareLinks: ShareLinkDto[],
  taskId: string,
): ShareLinkDto | null {
  const now = Date.now();
  return (
    shareLinks.find(
      (link) =>
        link.scope === 'task' &&
        link.taskId === taskId &&
        !link.revokedAt &&
        (!link.expiresAt || new Date(link.expiresAt).getTime() > now),
    ) ?? null
  );
}
