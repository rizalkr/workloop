'use client';

import type {
  ApiKeyDto,
  ApiKeyScope,
  AttachmentDto,
  CreateRecurringRuleInput,
  CreateShareLinkInput,
  CreateTaskInput,
  CreateTaskReminderInput,
  DeviceTokenDto,
  NotificationDto,
  ProjectDto,
  RecurringRuleDto,
  RegisterDeviceTokenInput,
  RevisionItemDto,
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
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { EmailProvider } from '@/lib/mailer';
import type { WorkspaceBootstrapData } from '@/lib/workspace-data';

interface WorkspaceContextValue {
  mode: 'live' | 'preview';
  userEmail: string | null;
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
  updateTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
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

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

async function parseApiJson<T>(res: Response): Promise<T> {
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json?.error?.message ?? 'Request failed');
  }
  return json.data as T;
}

function sortProjectsByName(list: ProjectDto[]): ProjectDto[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name));
}

function countOpenRevisionItems(rounds: RevisionRoundDto[]): number {
  return rounds.reduce(
    (sum, round) => sum + round.items.filter((item) => !item.isResolved).length,
    0,
  );
}

export function WorkspaceProvider({
  initial,
  children,
}: {
  initial: WorkspaceBootstrapData;
  children: ReactNode;
}) {
  const [projects, setProjects] = useState<ProjectDto[]>(initial.projects);
  const [tags, setTags] = useState<TagDto[]>(initial.tags);
  const [tasks, setTasks] = useState<TaskDto[]>(initial.tasks);
  const [archivedTasks, setArchivedTasks] = useState<TaskDto[]>(initial.archivedTasks);
  const [apiKeys, setApiKeys] = useState<ApiKeyDto[]>(initial.apiKeys);
  const [recurringRules, setRecurringRules] = useState<RecurringRuleDto[]>(initial.recurringRules);
  const [notifications, setNotifications] = useState<NotificationDto[]>(initial.notifications);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(
    initial.unreadNotificationsCount,
  );
  const [shareLinks, setShareLinks] = useState<ShareLinkDto[]>(initial.shareLinks);
  const [deviceTokens, setDeviceTokens] = useState<DeviceTokenDto[]>(initial.deviceTokens);
  const detailsCacheRef = useRef<Record<string, TaskDetailDto>>(initial.demoTaskDetails);
  const setDetailsCache = useCallback(
    (updater: (prev: Record<string, TaskDetailDto>) => Record<string, TaskDetailDto>) => {
      detailsCacheRef.current = updater(detailsCacheRef.current);
    },
    [],
  );
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isNewTaskOpen, setIsNewTaskOpen] = useState(false);
  const [newTaskDefaultProjectId, setNewTaskDefaultProjectId] = useState<string | null>(null);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectDto | null>(null);
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState(false);
  const [aiDraftPrompt, setAiDraftPrompt] = useState<string | null>(null);

  const openTask = useCallback((taskId: string) => setSelectedTaskId(taskId), []);
  const closeTask = useCallback(() => setSelectedTaskId(null), []);
  const openNewTask = useCallback((options?: { projectId?: string | null }) => {
    setNewTaskDefaultProjectId(options?.projectId ?? null);
    setIsNewTaskOpen(true);
  }, []);
  const closeNewTask = useCallback(() => {
    setIsNewTaskOpen(false);
    setNewTaskDefaultProjectId(null);
  }, []);
  const openNewProject = useCallback(() => {
    setEditingProject(null);
    setIsProjectModalOpen(true);
  }, []);
  const openEditProject = useCallback((project: ProjectDto) => {
    setEditingProject(project);
    setIsProjectModalOpen(true);
  }, []);
  const closeProjectModal = useCallback(() => {
    setIsProjectModalOpen(false);
    setEditingProject(null);
  }, []);
  const openAiDrawer = useCallback((initialPrompt?: string) => {
    if (initialPrompt && initialPrompt.trim()) {
      setAiDraftPrompt(initialPrompt);
    }
    setIsAiDrawerOpen(true);
  }, []);
  const closeAiDrawer = useCallback(() => setIsAiDrawerOpen(false), []);
  const consumeAiDraftPrompt = useCallback(() => setAiDraftPrompt(null), []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const linkedTaskId = params.get('task');
    if (linkedTaskId) {
      setSelectedTaskId(linkedTaskId);
    }

    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(() => {});
    }
  }, []);

  const getCachedTaskDetail = useCallback(
    (taskId: string): TaskDetailDto | null => detailsCacheRef.current[taskId] ?? null,
    [],
  );

  const loadTaskDetail = useCallback(
    async (taskId: string): Promise<TaskDetailDto | null> => {
      if (initial.mode === 'preview') {
        return detailsCacheRef.current[taskId] ?? null;
      }
      const res = await fetch(`/api/v1/tasks/${taskId}`);
      const detail = await parseApiJson<TaskDetailDto>(res);
      setDetailsCache((prev) => ({ ...prev, [taskId]: detail }));
      return detail;
    },
    [initial.mode, setDetailsCache],
  );

  const createTask = useCallback(
    async (input: CreateTaskInput): Promise<TaskDto | null> => {
      if (initial.mode === 'preview') {
        const id = crypto.randomUUID();
        const matchedTags = tags.filter((t) => input.tagIds?.includes(t.id));
        const project = projects.find((p) => p.id === input.projectId) ?? null;
        const nowIso = new Date().toISOString();
        const detail: TaskDetailDto = {
          id,
          projectId: project?.id ?? null,
          projectName: project?.name ?? null,
          title: input.title,
          description: input.description ?? null,
          status: input.status ?? 'backlog',
          priority: input.priority ?? 'medium',
          position: tasks.length,
          dueAt: input.dueAt ?? null,
          completedAt: input.status === 'done' ? nowIso : null,
          archivedAt: null,
          source: input.source ?? 'manual',
          requesterName: input.requesterName ?? null,
          currentRoundNumber: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
          tags: matchedTags,
          openRevisionItemsCount: 0,
          revisionRounds: [],
          attachments: [],
          reminders: [],
        };
        setTasks((prev) => [detail, ...prev]);
        setDetailsCache((prev) => ({ ...prev, [id]: detail }));
        return detail;
      }

      const res = await fetch('/api/v1/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const detail = await parseApiJson<TaskDetailDto>(res);
      setTasks((prev) => [detail, ...prev]);
      setDetailsCache((prev) => ({ ...prev, [detail.id]: detail }));
      return detail;
    },
    [initial.mode, projects, setDetailsCache, tags, tasks.length],
  );

  const updateTask = useCallback(
    async (taskId: string, input: UpdateTaskInput): Promise<TaskDetailDto | null> => {
      const nowIso = new Date().toISOString();
      const prevTask = tasks.find((t) => t.id === taskId) ?? null;
      const prevArchived = archivedTasks.find((t) => t.id === taskId) ?? null;
      const prevDetail = detailsCacheRef.current[taskId];
      const existingTask = prevTask ?? prevArchived ?? prevDetail ?? null;

      if (!existingTask) {
        if (initial.mode === 'preview') return null;
        const res = await fetch(`/api/v1/tasks/${taskId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const detail = await parseApiJson<TaskDetailDto>(res);
        setTasks((prev) => prev.map((t) => (t.id === taskId ? detail : t)));
        setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? detail : t)));
        setDetailsCache((prev) => ({ ...prev, [taskId]: detail }));
        return detail;
      }

      const nextProject =
        input.projectId !== undefined
          ? projects.find((p) => p.id === input.projectId) ?? null
          : null;
      const nextTags =
        input.tagIds !== undefined
          ? tags.filter((t) => input.tagIds?.includes(t.id))
          : existingTask.tags;

      const patchTask = <T extends TaskDto>(t: T): T => ({
        ...t,
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.projectId !== undefined
          ? {
              projectId: input.projectId,
              projectName: nextProject?.name ?? null,
            }
          : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.dueAt !== undefined ? { dueAt: input.dueAt } : {}),
        ...(input.requesterName !== undefined ? { requesterName: input.requesterName } : {}),
        ...(input.position !== undefined ? { position: input.position } : {}),
        tags: nextTags,
        updatedAt: nowIso,
      });

      setTasks((prev) => prev.map((t) => (t.id === taskId ? patchTask(t) : t)));
      setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? patchTask(t) : t)));

      const optimisticDetail: TaskDetailDto | null = prevDetail
        ? patchTask(prevDetail)
        : initial.mode === 'preview'
          ? {
              ...patchTask(existingTask),
              revisionRounds: [],
              attachments: [],
              reminders: [],
            }
          : null;

      if (optimisticDetail) {
        setDetailsCache((prev) => ({ ...prev, [taskId]: optimisticDetail }));
      }

      if (initial.mode === 'preview') {
        return optimisticDetail;
      }

      try {
        const res = await fetch(`/api/v1/tasks/${taskId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const detail = await parseApiJson<TaskDetailDto>(res);
        setTasks((prev) => prev.map((t) => (t.id === taskId ? detail : t)));
        setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? detail : t)));
        setDetailsCache((prev) => ({ ...prev, [taskId]: detail }));
        return detail;
      } catch (error) {
        if (prevTask) {
          setTasks((prev) => prev.map((t) => (t.id === taskId ? prevTask : t)));
        }
        if (prevArchived) {
          setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? prevArchived : t)));
        }
        setDetailsCache((prev) => {
          if (prevDetail) {
            return { ...prev, [taskId]: prevDetail };
          }
          const copy = { ...prev };
          delete copy[taskId];
          return copy;
        });
        throw error;
      }
    },
    [archivedTasks, initial.mode, projects, setDetailsCache, tags, tasks],
  );

  const updateTaskStatus = useCallback(
    async (taskId: string, status: TaskStatus) => {
      const prevTask = tasks.find((t) => t.id === taskId) ?? null;
      const prevArchived = archivedTasks.find((t) => t.id === taskId) ?? null;
      const prevDetail = detailsCacheRef.current[taskId];
      const nowIso = new Date().toISOString();
      const applyStatus = <T extends TaskDto>(t: T): T => ({
        ...t,
        status,
        completedAt: status === 'done' ? nowIso : null,
        updatedAt: nowIso,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? applyStatus(t) : t)));
      setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? applyStatus(t) : t)));
      setDetailsCache((prev) =>
        prev[taskId]
          ? {
              ...prev,
              [taskId]: applyStatus(prev[taskId]),
            }
          : prev,
      );

      if (initial.mode === 'live') {
        try {
          const res = await fetch(`/api/v1/tasks/${taskId}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status }),
          });
          await parseApiJson(res);
        } catch (error) {
          if (prevTask) {
            setTasks((prev) => prev.map((t) => (t.id === taskId ? prevTask : t)));
          }
          if (prevArchived) {
            setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? prevArchived : t)));
          }
          setDetailsCache((prev) =>
            prevDetail ? { ...prev, [taskId]: prevDetail } : prev,
          );
          throw error;
        }
      }
    },
    [archivedTasks, initial.mode, setDetailsCache, tasks],
  );

  const createTag = useCallback(
    async (name: string, color: string): Promise<TagDto | null> => {
      if (initial.mode === 'preview') {
        const created: TagDto = { id: crypto.randomUUID(), name, color };
        setTags((prev) => [...prev, created]);
        return created;
      }

      const res = await fetch('/api/v1/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, color }),
      });
      const created = await parseApiJson<TagDto>(res);
      setTags((prev) => [...prev, created]);
      return created;
    },
    [initial.mode],
  );

  const deleteTag = useCallback(
    async (tagId: string) => {
      setTags((prev) => prev.filter((t) => t.id !== tagId));
      setTasks((prev) =>
        prev.map((t) => ({ ...t, tags: t.tags.filter((tag) => tag.id !== tagId) })),
      );
      setDetailsCache((prev) => {
        const next: Record<string, TaskDetailDto> = {};
        for (const [taskId, detail] of Object.entries(prev)) {
          next[taskId] = { ...detail, tags: detail.tags.filter((tag) => tag.id !== tagId) };
        }
        return next;
      });
      if (initial.mode === 'live') {
        const res = await fetch(`/api/v1/tags/${tagId}`, { method: 'DELETE' });
        await parseApiJson(res);
      }
    },
    [initial.mode, setDetailsCache],
  );

  const updateTag = useCallback(
    async (tagId: string, input: UpdateTagInput): Promise<TagDto | null> => {
      let updated: TagDto | null = null;
      if (initial.mode === 'preview') {
        const existing = tags.find((t) => t.id === tagId);
        if (!existing) return null;
        updated = {
          id: existing.id,
          name: input.name ?? existing.name,
          color: input.color ?? existing.color,
        };
      } else {
        const res = await fetch(`/api/v1/tags/${tagId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        updated = await parseApiJson<TagDto>(res);
      }

      if (!updated) return null;
      const savedTag = updated;
      setTags((prev) => prev.map((t) => (t.id === tagId ? savedTag : t)));
      setTasks((prev) =>
        prev.map((t) => ({
          ...t,
          tags: t.tags.map((tag) => (tag.id === tagId ? savedTag : tag)),
        })),
      );
      setDetailsCache((prev) => {
        const next: Record<string, TaskDetailDto> = {};
        for (const [taskId, detail] of Object.entries(prev)) {
          next[taskId] = {
            ...detail,
            tags: detail.tags.map((tag) => (tag.id === tagId ? savedTag : tag)),
          };
        }
        return next;
      });
      return savedTag;
    },
    [initial.mode, setDetailsCache, tags],
  );

  const createProject = useCallback(
    async (
      name: string,
      category: string,
      color: string,
    ): Promise<ProjectDto | null> => {
      if (initial.mode === 'preview') {
        const created: ProjectDto = {
          id: crypto.randomUUID(),
          name,
          slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || `project-${Date.now().toString(36)}`,
          category,
          color,
          isArchived: false,
        };
        setProjects((prev) => sortProjectsByName([...prev, created]));
        return created;
      }
      const res = await fetch('/api/v1/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, category, color }),
      });
      const created = await parseApiJson<ProjectDto>(res);
      setProjects((prev) => sortProjectsByName([...prev, created]));
      return created;
    },
    [initial.mode],
  );

  const updateProject = useCallback(
    async (projectId: string, input: UpdateProjectInput): Promise<ProjectDto | null> => {
      let updated: ProjectDto | null = null;
      if (initial.mode === 'preview') {
        const existing = projects.find((p) => p.id === projectId);
        if (!existing) return null;
        updated = {
          ...existing,
          name: input.name ?? existing.name,
          category: input.category ?? existing.category,
          color: input.color ?? existing.color,
          isArchived: input.isArchived ?? existing.isArchived,
        };
      } else {
        const res = await fetch(`/api/v1/projects/${projectId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        updated = await parseApiJson<ProjectDto>(res);
      }

      if (!updated) return null;
      const saved = updated;
      setProjects((prev) => sortProjectsByName(prev.map((p) => (p.id === projectId ? saved : p))));

      if (input.name !== undefined) {
        setTasks((prev) =>
          prev.map((t) => (t.projectId === projectId ? { ...t, projectName: saved.name } : t)),
        );
        setDetailsCache((prev) => {
          const next: Record<string, TaskDetailDto> = {};
          for (const [taskId, detail] of Object.entries(prev)) {
            next[taskId] =
              detail.projectId === projectId ? { ...detail, projectName: saved.name } : detail;
          }
          return next;
        });
        setRecurringRules((prev) =>
          prev.map((r) => (r.projectId === projectId ? { ...r, projectName: saved.name } : r)),
        );
        setShareLinks((prev) =>
          prev.map((l) => (l.projectId === projectId ? { ...l, projectName: saved.name } : l)),
        );
      }

      return saved;
    },
    [initial.mode, projects, setDetailsCache],
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (initial.mode === 'live') {
        const res = await fetch(`/api/v1/projects/${projectId}`, { method: 'DELETE' });
        await parseApiJson(res);
      }

      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      setTasks((prev) =>
        prev.map((t) =>
          t.projectId === projectId ? { ...t, projectId: null, projectName: null } : t,
        ),
      );
      setDetailsCache((prev) => {
        const next: Record<string, TaskDetailDto> = {};
        for (const [taskId, detail] of Object.entries(prev)) {
          next[taskId] =
            detail.projectId === projectId
              ? { ...detail, projectId: null, projectName: null }
              : detail;
        }
        return next;
      });
      setRecurringRules((prev) =>
        prev.map((r) =>
          r.projectId === projectId ? { ...r, projectId: null, projectName: null } : r,
        ),
      );
      setShareLinks((prev) => prev.filter((l) => l.projectId !== projectId));
    },
    [initial.mode, setDetailsCache],
  );

  const submitRevisionRound = useCallback(
    async (
      taskId: string,
      payload: {
        previewUrl?: string | null;
        summaryChangelog?: string | null;
        items?: Array<{ content: string; sourceNote?: string | null }>;
        createdBy?: 'owner' | 'ai_draft';
      },
    ): Promise<TaskDetailDto | null> => {
      if (initial.mode === 'preview') {
        const existing = detailsCacheRef.current[taskId];
        if (!existing) return null;
        const nextVersion = existing.currentRoundNumber + 1;
        const nowIso = new Date().toISOString();
        const roundId = crypto.randomUUID();
        const mappedItems = (payload.items ?? []).map((item, idx) => ({
          id: crypto.randomUUID(),
          revisionRoundId: roundId,
          taskId,
          content: item.content,
          sourceNote: item.sourceNote ?? null,
          isResolved: false,
          resolvedAt: null,
          position: idx,
          createdBy: payload.createdBy ?? ('owner' as const),
          createdAt: nowIso,
        }));
        const nextStatus: TaskStatus =
          mappedItems.length > 0 ? 'revision_needed' : 'ready_for_review';
        const newRound = {
          id: roundId,
          taskId,
          versionNumber: nextVersion,
          previewUrl: payload.previewUrl ?? null,
          summaryChangelog: payload.summaryChangelog ?? null,
          decision: 'pending' as const,
          decidedBy: null,
          decidedAt: null,
          createdAt: nowIso,
          items: mappedItems,
          attachments: [],
        };
        const updatedDetail: TaskDetailDto = {
          ...existing,
          status: nextStatus,
          currentRoundNumber: nextVersion,
          updatedAt: nowIso,
          openRevisionItemsCount: (existing.openRevisionItemsCount ?? 0) + mappedItems.length,
          revisionRounds: [newRound, ...existing.revisionRounds],
        };
        setDetailsCache((prev) => ({ ...prev, [taskId]: updatedDetail }));
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: nextStatus,
                  currentRoundNumber: nextVersion,
                  updatedAt: nowIso,
                  openRevisionItemsCount: updatedDetail.openRevisionItemsCount,
                }
              : t,
          ),
        );
        return updatedDetail;
      }

      const res = await fetch(`/api/v1/tasks/${taskId}/revisions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const createdRound = await parseApiJson<
        RevisionRoundDto & { taskStatus?: TaskStatus }
      >(res);
      const nextStatus: TaskStatus =
        createdRound.taskStatus ??
        (createdRound.items.length > 0 ? 'revision_needed' : 'ready_for_review');
      const newRound: RevisionRoundDto = {
        id: createdRound.id,
        taskId: createdRound.taskId,
        versionNumber: createdRound.versionNumber,
        previewUrl: createdRound.previewUrl,
        summaryChangelog: createdRound.summaryChangelog,
        decision: createdRound.decision,
        decidedBy: createdRound.decidedBy,
        decidedAt: createdRound.decidedAt,
        createdAt: createdRound.createdAt,
        items: createdRound.items ?? [],
        attachments: createdRound.attachments ?? [],
      };
      const addedOpenCount = newRound.items.filter((item) => !item.isResolved).length;

      const existingDetail = detailsCacheRef.current[taskId];
      if (existingDetail) {
        const nextRounds = [newRound, ...existingDetail.revisionRounds];
        const nextDetail: TaskDetailDto = {
          ...existingDetail,
          status: nextStatus,
          completedAt: null,
          currentRoundNumber: newRound.versionNumber,
          updatedAt: newRound.createdAt,
          openRevisionItemsCount: countOpenRevisionItems(nextRounds),
          revisionRounds: nextRounds,
        };
        setDetailsCache((prev) => ({ ...prev, [taskId]: nextDetail }));
        setTasks((prev) => prev.map((t) => (t.id === taskId ? nextDetail : t)));
        setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? nextDetail : t)));
        return nextDetail;
      }

      const patchTaskSummary = <T extends TaskDto>(t: T): T => ({
        ...t,
        status: nextStatus,
        completedAt: null,
        currentRoundNumber: newRound.versionNumber,
        updatedAt: newRound.createdAt,
        openRevisionItemsCount: (t.openRevisionItemsCount ?? 0) + addedOpenCount,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? patchTaskSummary(t) : t)));
      setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? patchTaskSummary(t) : t)));

      const refreshed = await loadTaskDetail(taskId);
      if (refreshed) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? refreshed : t)));
        setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? refreshed : t)));
      }
      return refreshed;
    },
    [initial.mode, loadTaskDetail, setDetailsCache],
  );

  const decideRevisionRound = useCallback(
    async (
      taskId: string,
      roundId: string,
      payload: UpdateRevisionDecisionInput,
    ): Promise<TaskDetailDto | null> => {
      if (initial.mode === 'preview') {
        const existing = detailsCacheRef.current[taskId];
        if (!existing) return null;
        const nowIso = new Date().toISOString();
        let nextStatus: TaskStatus = 'ready_for_review';
        if (payload.decision === 'revision_requested') nextStatus = 'revision_needed';
        else if (payload.decision === 'approved') nextStatus = payload.markDone ? 'done' : 'approved';

        const addedItems =
          payload.decision === 'revision_requested' && payload.items
            ? payload.items.map((item, idx) => ({
                id: crypto.randomUUID(),
                revisionRoundId: roundId,
                taskId,
                content: item.content,
                sourceNote: item.sourceNote ?? null,
                isResolved: false,
                resolvedAt: null,
                position: idx,
                createdBy: 'owner' as const,
                createdAt: nowIso,
              }))
            : [];

        const updatedRounds = existing.revisionRounds.map((round) =>
          round.id === roundId
            ? {
                ...round,
                decision: payload.decision,
                decidedBy: payload.decision === 'pending' ? null : ('owner' as const),
                decidedAt: payload.decision === 'pending' ? null : nowIso,
                items: [...round.items, ...addedItems],
              }
            : round,
        );
        const updatedDetail: TaskDetailDto = {
          ...existing,
          status: nextStatus,
          completedAt: nextStatus === 'done' ? nowIso : null,
          updatedAt: nowIso,
          openRevisionItemsCount: countOpenRevisionItems(updatedRounds),
          revisionRounds: updatedRounds,
        };
        setDetailsCache((prev) => ({ ...prev, [taskId]: updatedDetail }));
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updatedDetail : t)));
        return updatedDetail;
      }

      const res = await fetch(`/api/v1/revisions/${roundId}/decision`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await parseApiJson<{
        round: {
          id: string;
          decision: RevisionRoundDto['decision'];
          decidedBy: 'owner' | 'stakeholder' | null;
          decidedAt: string | null;
          updatedAt?: string;
        };
        taskStatus: TaskStatus;
        addedItems?: RevisionItemDto[];
      }>(res);

      const nowIso = new Date().toISOString();
      const addedItems = data.addedItems ?? [];
      const nextUpdatedAt = data.round.updatedAt ?? data.round.decidedAt ?? nowIso;
      const nextCompletedAt =
        data.taskStatus === 'done' ? (data.round.decidedAt ?? nowIso) : null;

      const existingDetail = detailsCacheRef.current[taskId];
      if (existingDetail) {
        const updatedRounds = existingDetail.revisionRounds.map((round) =>
          round.id === roundId
            ? {
                ...round,
                decision: data.round.decision,
                decidedBy: data.round.decidedBy,
                decidedAt: data.round.decidedAt,
                items: [...round.items, ...addedItems],
              }
            : round,
        );
        const nextDetail: TaskDetailDto = {
          ...existingDetail,
          status: data.taskStatus,
          completedAt: nextCompletedAt,
          updatedAt: nextUpdatedAt,
          openRevisionItemsCount: countOpenRevisionItems(updatedRounds),
          revisionRounds: updatedRounds,
        };
        setDetailsCache((prev) => ({ ...prev, [taskId]: nextDetail }));
        setTasks((prev) => prev.map((t) => (t.id === taskId ? nextDetail : t)));
        setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? nextDetail : t)));
        return nextDetail;
      }

      const patchTaskSummary = <T extends TaskDto>(t: T): T => ({
        ...t,
        status: data.taskStatus,
        completedAt: nextCompletedAt,
        updatedAt: nextUpdatedAt,
        openRevisionItemsCount: (t.openRevisionItemsCount ?? 0) + addedItems.length,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? patchTaskSummary(t) : t)));
      setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? patchTaskSummary(t) : t)));

      const refreshed = await loadTaskDetail(taskId);
      if (refreshed) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? refreshed : t)));
        setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? refreshed : t)));
      }
      return refreshed;
    },
    [initial.mode, loadTaskDetail, setDetailsCache],
  );

  const addRevisionItem = useCallback(
    async (
      taskId: string,
      roundId: string,
      content: string,
      sourceNote?: string | null,
    ): Promise<TaskDetailDto | null> => {
      const cleanNote = sourceNote?.trim() || null;
      if (initial.mode === 'preview') {
        const nowIso = new Date().toISOString();
        let nextDetail: TaskDetailDto | null = null;
        setDetailsCache((prev) => {
          const detail = prev[taskId];
          if (!detail) return prev;
          const updatedRounds = detail.revisionRounds.map((round) =>
            round.id === roundId
              ? {
                  ...round,
                  items: [
                    ...round.items,
                    {
                      id: crypto.randomUUID(),
                      revisionRoundId: roundId,
                      taskId,
                      content,
                      sourceNote: cleanNote,
                      isResolved: false,
                      resolvedAt: null,
                      position: round.items.length,
                      createdBy: 'owner' as const,
                      createdAt: nowIso,
                    },
                  ],
                }
              : round,
          );
          nextDetail = {
            ...detail,
            status: 'revision_needed',
            openRevisionItemsCount: countOpenRevisionItems(updatedRounds),
            revisionRounds: updatedRounds,
          };
          return { ...prev, [taskId]: nextDetail };
        });
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: 'revision_needed',
                  openRevisionItemsCount: (t.openRevisionItemsCount ?? 0) + 1,
                }
              : t,
          ),
        );
        return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
      }

      const res = await fetch(`/api/v1/revisions/${roundId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, sourceNote: cleanNote }),
      });
      const createdItem = await parseApiJson<RevisionItemDto>(res);
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        const updatedRounds = detail.revisionRounds.map((round) =>
          round.id === roundId
            ? {
                ...round,
                items: [...round.items, createdItem],
              }
            : round,
        );
        nextDetail = {
          ...detail,
          status: 'revision_needed',
          updatedAt: createdItem.createdAt,
          openRevisionItemsCount: countOpenRevisionItems(updatedRounds),
          revisionRounds: updatedRounds,
        };
        return { ...prev, [taskId]: nextDetail };
      });
      const applyTaskUpdate = <T extends TaskDto>(t: T): T => ({
        ...t,
        status: 'revision_needed',
        updatedAt: createdItem.createdAt,
        openRevisionItemsCount:
          nextDetail?.openRevisionItemsCount ?? (t.openRevisionItemsCount ?? 0) + 1,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? applyTaskUpdate(t) : t)));
      setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? applyTaskUpdate(t) : t)));
      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [initial.mode, setDetailsCache],
  );

  const updateRevisionItem = useCallback(
    async (
      taskId: string,
      roundId: string,
      itemId: string,
      patch: { content?: string; sourceNote?: string | null },
    ): Promise<TaskDetailDto | null> => {
      const normalizedPatch: { content?: string; sourceNote?: string | null } = {};
      if (patch.content !== undefined) normalizedPatch.content = patch.content.trim();
      if (patch.sourceNote !== undefined) {
        normalizedPatch.sourceNote = patch.sourceNote?.trim() || null;
      }

      const prevDetail = detailsCacheRef.current[taskId];
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        nextDetail = {
          ...detail,
          revisionRounds: detail.revisionRounds.map((round) =>
            round.id === roundId
              ? {
                  ...round,
                  items: round.items.map((item) =>
                    item.id === itemId ? { ...item, ...normalizedPatch } : item,
                  ),
                }
              : round,
          ),
        };
        return { ...prev, [taskId]: nextDetail };
      });

      if (initial.mode === 'live') {
        try {
          const res = await fetch(`/api/v1/revisions/${roundId}/items/${itemId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(normalizedPatch),
          });
          const updatedItem = await parseApiJson<RevisionItemDto>(res);
          setDetailsCache((prev) => {
            const detail = prev[taskId];
            if (!detail) return prev;
            nextDetail = {
              ...detail,
              revisionRounds: detail.revisionRounds.map((round) =>
                round.id === roundId
                  ? {
                      ...round,
                      items: round.items.map((item) =>
                        item.id === itemId ? updatedItem : item,
                      ),
                    }
                  : round,
              ),
            };
            return { ...prev, [taskId]: nextDetail };
          });
        } catch (error) {
          if (prevDetail) {
            setDetailsCache((prev) => ({ ...prev, [taskId]: prevDetail }));
          }
          throw error;
        }
      }

      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [initial.mode, setDetailsCache],
  );

  const toggleRevisionItem = useCallback(
    async (
      taskId: string,
      roundId: string,
      itemId: string,
      isResolved: boolean,
    ): Promise<TaskDetailDto | null> => {
      const nowIso = new Date().toISOString();
      const prevDetail = detailsCacheRef.current[taskId];
      const prevTask = tasks.find((t) => t.id === taskId) ?? null;
      const prevArchived = archivedTasks.find((t) => t.id === taskId) ?? null;

      let nextOpenCount: number | null = null;
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        const updatedRounds = detail.revisionRounds.map((round) =>
          round.id === roundId
            ? {
                ...round,
                items: round.items.map((item) =>
                  item.id === itemId
                    ? { ...item, isResolved, resolvedAt: isResolved ? nowIso : null }
                    : item,
                ),
              }
            : round,
        );
        nextOpenCount = countOpenRevisionItems(updatedRounds);
        nextDetail = {
          ...detail,
          openRevisionItemsCount: nextOpenCount,
          revisionRounds: updatedRounds,
        };
        return { ...prev, [taskId]: nextDetail };
      });

      if (nextOpenCount !== null) {
        const updatedCount = nextOpenCount;
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, openRevisionItemsCount: updatedCount } : t,
          ),
        );
        setArchivedTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, openRevisionItemsCount: updatedCount } : t,
          ),
        );
      }

      if (initial.mode === 'live') {
        try {
          const res = await fetch(`/api/v1/revisions/${roundId}/items/${itemId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isResolved }),
          });
          const updatedItem = await parseApiJson<RevisionItemDto>(res);
          setDetailsCache((prev) => {
            const detail = prev[taskId];
            if (!detail) return prev;
            const updatedRounds = detail.revisionRounds.map((round) =>
              round.id === roundId
                ? {
                    ...round,
                    items: round.items.map((item) =>
                      item.id === itemId ? updatedItem : item,
                    ),
                  }
                : round,
            );
            nextDetail = {
              ...detail,
              openRevisionItemsCount: countOpenRevisionItems(updatedRounds),
              revisionRounds: updatedRounds,
            };
            return { ...prev, [taskId]: nextDetail };
          });
        } catch (error) {
          if (prevDetail) {
            setDetailsCache((prev) => ({ ...prev, [taskId]: prevDetail }));
          }
          if (prevTask) {
            setTasks((prev) => prev.map((t) => (t.id === taskId ? prevTask : t)));
          }
          if (prevArchived) {
            setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? prevArchived : t)));
          }
          throw error;
        }
      }

      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [archivedTasks, initial.mode, setDetailsCache, tasks],
  );

  const deleteRevisionItem = useCallback(
    async (taskId: string, roundId: string, itemId: string): Promise<TaskDetailDto | null> => {
      const prevDetail = detailsCacheRef.current[taskId];
      const prevTask = tasks.find((t) => t.id === taskId) ?? null;
      const prevArchived = archivedTasks.find((t) => t.id === taskId) ?? null;

      let nextOpenCount: number | null = null;
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        const updatedRounds = detail.revisionRounds.map((round) =>
          round.id === roundId
            ? { ...round, items: round.items.filter((item) => item.id !== itemId) }
            : round,
        );
        nextOpenCount = countOpenRevisionItems(updatedRounds);
        nextDetail = {
          ...detail,
          openRevisionItemsCount: nextOpenCount,
          revisionRounds: updatedRounds,
        };
        return { ...prev, [taskId]: nextDetail };
      });

      if (nextOpenCount !== null) {
        const updatedCount = nextOpenCount;
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, openRevisionItemsCount: updatedCount } : t,
          ),
        );
        setArchivedTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, openRevisionItemsCount: updatedCount } : t,
          ),
        );
      }

      if (initial.mode === 'live') {
        try {
          const res = await fetch(`/api/v1/revisions/${roundId}/items/${itemId}`, {
            method: 'DELETE',
          });
          await parseApiJson(res);
        } catch (error) {
          if (prevDetail) {
            setDetailsCache((prev) => ({ ...prev, [taskId]: prevDetail }));
          }
          if (prevTask) {
            setTasks((prev) => prev.map((t) => (t.id === taskId ? prevTask : t)));
          }
          if (prevArchived) {
            setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? prevArchived : t)));
          }
          throw error;
        }
      }

      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [archivedTasks, initial.mode, setDetailsCache, tasks],
  );

  const uploadTaskAttachment = useCallback(
    async (
      taskId: string,
      file: File,
      revisionRoundId?: string | null,
    ): Promise<TaskDetailDto | null> => {
      if (initial.mode === 'preview') {
        throw new Error('Configure Supabase and Cloudflare R2 in .env.local to upload files');
      }

      const presignRes = await fetch('/api/v1/attachments/presign-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskId,
          revisionRoundId: revisionRoundId ?? null,
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
        }),
      });
      const presign = await parseApiJson<{ attachmentId: string; uploadUrl: string }>(presignRes);

      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Direct upload to Cloudflare R2 failed (check bucket CORS settings)');
      }

      const confirmRes = await fetch(`/api/v1/attachments/${presign.attachmentId}/confirm`, {
        method: 'POST',
      });
      const uploaded = await parseApiJson<AttachmentDto>(confirmRes);
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        nextDetail = {
          ...detail,
          attachments: [
            uploaded,
            ...detail.attachments.filter((att) => att.id !== uploaded.id),
          ],
          revisionRounds: detail.revisionRounds.map((round) =>
            round.id === uploaded.revisionRoundId
              ? {
                  ...round,
                  attachments: [
                    uploaded,
                    ...round.attachments.filter((att) => att.id !== uploaded.id),
                  ],
                }
              : round,
          ),
        };
        return { ...prev, [taskId]: nextDetail };
      });
      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [initial.mode, setDetailsCache],
  );

  const deleteAttachment = useCallback(
    async (taskId: string, attachmentId: string): Promise<TaskDetailDto | null> => {
      const prevDetail = detailsCacheRef.current[taskId];
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        nextDetail = {
          ...detail,
          attachments: detail.attachments.filter((att) => att.id !== attachmentId),
          revisionRounds: detail.revisionRounds.map((round) => ({
            ...round,
            attachments: round.attachments.filter((att) => att.id !== attachmentId),
          })),
        };
        return { ...prev, [taskId]: nextDetail };
      });
      if (initial.mode === 'live') {
        try {
          const res = await fetch(`/api/v1/attachments/${attachmentId}`, { method: 'DELETE' });
          await parseApiJson(res);
        } catch (error) {
          if (prevDetail) {
            setDetailsCache((prev) => ({ ...prev, [taskId]: prevDetail }));
          }
          throw error;
        }
      }
      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [initial.mode, setDetailsCache],
  );

  const getAttachmentDownloadUrl = useCallback(
    async (attachmentId: string): Promise<string | null> => {
      if (initial.mode === 'preview') return null;
      const res = await fetch(`/api/v1/attachments/${attachmentId}/presign-download`);
      const data = await parseApiJson<{ downloadUrl: string }>(res);
      return data.downloadUrl;
    },
    [initial.mode],
  );

  const createTaskReminder = useCallback(
    async (taskId: string, input: CreateTaskReminderInput): Promise<TaskReminderDto | null> => {
      const appendReminderToCache = (created: TaskReminderDto) => {
        setDetailsCache((prev) => {
          const detail = prev[taskId];
          if (!detail) return prev;
          const merged = [
            ...detail.reminders.filter((r) => r.id !== created.id),
            created,
          ].sort((a, b) => a.remindAt.localeCompare(b.remindAt));
          return {
            ...prev,
            [taskId]: { ...detail, reminders: merged },
          };
        });
      };

      if (initial.mode === 'preview') {
        const created: TaskReminderDto = {
          id: crypto.randomUUID(),
          taskId,
          kind: 'custom',
          remindAt: input.remindAt,
          channelPush: input.channelPush ?? true,
          channelEmail: input.channelEmail ?? false,
          sentAt: null,
          cancelledAt: null,
          createdAt: new Date().toISOString(),
        };
        appendReminderToCache(created);
        return created;
      }

      const res = await fetch(`/api/v1/tasks/${taskId}/reminders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const created = await parseApiJson<TaskReminderDto>(res);
      appendReminderToCache(created);
      return created;
    },
    [initial.mode, setDetailsCache],
  );

  const deleteTaskReminder = useCallback(
    async (taskId: string, reminderId: string): Promise<TaskDetailDto | null> => {
      const prevDetail = detailsCacheRef.current[taskId];
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        nextDetail = {
          ...detail,
          reminders: detail.reminders.filter((r) => r.id !== reminderId),
        };
        return { ...prev, [taskId]: nextDetail };
      });
      if (initial.mode === 'live') {
        try {
          const res = await fetch(`/api/v1/tasks/${taskId}/reminders/${reminderId}`, {
            method: 'DELETE',
          });
          await parseApiJson(res);
        } catch (error) {
          if (prevDetail) {
            setDetailsCache((prev) => ({ ...prev, [taskId]: prevDetail }));
          }
          throw error;
        }
      }
      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [initial.mode, setDetailsCache],
  );

  const createRecurringRule = useCallback(
    async (input: CreateRecurringRuleInput): Promise<RecurringRuleDto | null> => {
      if (initial.mode === 'preview') {
        const project = projects.find((p) => p.id === input.projectId) ?? null;
        const nowIso = new Date().toISOString();
        const created: RecurringRuleDto = {
          id: crypto.randomUUID(),
          projectId: input.projectId ?? null,
          projectName: project?.name ?? null,
          titleTemplate: input.titleTemplate,
          descriptionTemplate: input.descriptionTemplate ?? null,
          priority: input.priority ?? 'medium',
          defaultTagIds: input.defaultTagIds ?? [],
          cadence: input.cadence,
          intervalValue: input.intervalValue ?? 1,
          daysOfWeek: input.daysOfWeek ?? null,
          dayOfMonth: input.dayOfMonth ?? null,
          timeOfDay: input.timeOfDay ?? '08:00:00',
          timezone: input.timezone ?? 'Asia/Jakarta',
          nextRunAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          isActive: input.isActive ?? true,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setRecurringRules((prev) => [...prev, created]);
        return created;
      }

      const res = await fetch('/api/v1/recurring-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const created = await parseApiJson<RecurringRuleDto>(res);
      setRecurringRules((prev) => [...prev, created]);
      return created;
    },
    [initial.mode, projects],
  );

  const updateRecurringRule = useCallback(
    async (id: string, input: UpdateRecurringRuleInput): Promise<RecurringRuleDto | null> => {
      if (initial.mode === 'preview') {
        let updatedRule: RecurringRuleDto | null = null;
        setRecurringRules((prev) =>
          prev.map((rule) => {
            if (rule.id !== id) return rule;
            const proj =
              input.projectId !== undefined
                ? projects.find((p) => p.id === input.projectId) ?? null
                : null;
            updatedRule = {
              ...rule,
              ...input,
              projectName:
                input.projectId !== undefined ? proj?.name ?? null : rule.projectName,
              updatedAt: new Date().toISOString(),
            };
            return updatedRule;
          }),
        );
        return updatedRule;
      }

      const res = await fetch(`/api/v1/recurring-rules/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const updated = await parseApiJson<RecurringRuleDto>(res);
      setRecurringRules((prev) => prev.map((r) => (r.id === id ? updated : r)));
      return updated;
    },
    [initial.mode, projects],
  );

  const deleteRecurringRule = useCallback(
    async (id: string) => {
      setRecurringRules((prev) => prev.filter((r) => r.id !== id));
      if (initial.mode === 'live') {
        const res = await fetch(`/api/v1/recurring-rules/${id}`, { method: 'DELETE' });
        await parseApiJson(res);
      }
    },
    [initial.mode],
  );

  const runRecurringRuleNow = useCallback(
    async (id: string): Promise<TaskDetailDto | null> => {
      if (initial.mode === 'preview') {
        const rule = recurringRules.find((r) => r.id === id);
        if (!rule) return null;
        const nowIso = new Date().toISOString();
        const dateKey = nowIso.slice(0, 10);
        const taskId = crypto.randomUUID();
        const detail: TaskDetailDto = {
          id: taskId,
          projectId: rule.projectId,
          projectName: rule.projectName ?? null,
          title: rule.titleTemplate
            .replaceAll('{{date}}', dateKey)
            .replaceAll('{{month}}', dateKey.slice(0, 7)),
          description: rule.descriptionTemplate,
          status: 'backlog',
          priority: rule.priority,
          position: tasks.length,
          dueAt: new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
          completedAt: null,
          archivedAt: null,
          source: 'recurring',
          requesterName: null,
          currentRoundNumber: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
          tags: tags.filter((t) => rule.defaultTagIds.includes(t.id)),
          openRevisionItemsCount: 0,
          revisionRounds: [],
          attachments: [],
          reminders: [],
        };
        setTasks((prev) => [detail, ...prev]);
        setDetailsCache((prev) => ({ ...prev, [taskId]: detail }));
        return detail;
      }

      const res = await fetch(`/api/v1/recurring-rules/${id}/run-now`, { method: 'POST' });
      const data = await parseApiJson<{ task: TaskDetailDto | null; nextRunAt: string }>(res);
      if (data.task) {
        const spawned = data.task;
        setTasks((prev) => [spawned, ...prev]);
        setDetailsCache((prev) => ({ ...prev, [spawned.id]: spawned }));
      }
      setRecurringRules((prev) =>
        prev.map((r) => (r.id === id ? { ...r, nextRunAt: data.nextRunAt } : r)),
      );
      return data.task;
    },
    [initial.mode, recurringRules, setDetailsCache, tags, tasks.length],
  );

  const refreshNotifications = useCallback(async () => {
    if (initial.mode === 'preview') return;
    const res = await fetch('/api/v1/notifications?limit=50');
    const data = await parseApiJson<{ items: NotificationDto[]; unreadCount: number }>(res);
    setNotifications(data.items);
    setUnreadNotificationsCount(data.unreadCount);
  }, [initial.mode]);

  const markNotificationsRead = useCallback(
    async (ids?: string[]) => {
      const nowIso = new Date().toISOString();
      setNotifications((prev) => {
        const next = prev.map((n) =>
          !ids || ids.includes(n.id) ? { ...n, isRead: true, readAt: n.readAt ?? nowIso } : n,
        );
        setUnreadNotificationsCount(next.filter((n) => !n.isRead).length);
        return next;
      });

      if (initial.mode === 'live') {
        const res = await fetch('/api/v1/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ids && ids.length > 0 ? { ids } : { markAll: true }),
        });
        const data = await parseApiJson<{ unreadCount: number }>(res);
        setUnreadNotificationsCount(data.unreadCount);
      }
    },
    [initial.mode],
  );

  const createShareLink = useCallback(
    async (input: CreateShareLinkInput) => {
      if (initial.mode === 'preview') {
        const token = `preview_${Math.random().toString(36).slice(2, 14)}`;
        const project = projects.find((p) => p.id === input.projectId) ?? null;
        const task = tasks.find((t) => t.id === input.taskId) ?? null;
        const created: ShareLinkDto = {
          id: crypto.randomUUID(),
          scope: input.scope,
          projectId: input.projectId ?? null,
          projectName: project?.name ?? null,
          taskId: input.taskId ?? null,
          taskTitle: task?.title ?? null,
          label: input.label ?? null,
          hasPin: Boolean(input.pin),
          canCreateRequest: input.canCreateRequest ?? false,
          canSubmitRevision: input.canSubmitRevision ?? true,
          expiresAt: input.expiresInDays
            ? new Date(Date.now() + input.expiresInDays * 86400000).toISOString()
            : null,
          revokedAt: null,
          lastAccessedAt: null,
          createdAt: new Date().toISOString(),
        };
        setShareLinks((prev) => [created, ...prev]);
        return {
          shareLink: created,
          plaintextToken: token,
          sharePath: input.scope === 'project' ? `/p/${token}` : `/r/${token}`,
        };
      }

      const res = await fetch('/api/v1/share-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await parseApiJson<{
        shareLink: ShareLinkDto;
        plaintextToken: string;
        sharePath: string;
      }>(res);
      setShareLinks((prev) => [data.shareLink, ...prev]);
      return data;
    },
    [initial.mode, projects, tasks],
  );

  const revokeShareLink = useCallback(
    async (shareLinkId: string) => {
      const nowIso = new Date().toISOString();
      setShareLinks((prev) =>
        prev.map((link) => (link.id === shareLinkId ? { ...link, revokedAt: nowIso } : link)),
      );
      if (initial.mode === 'live') {
        const res = await fetch(`/api/v1/share-links/${shareLinkId}`, { method: 'DELETE' });
        await parseApiJson(res);
      }
    },
    [initial.mode],
  );

  const registerDeviceToken = useCallback(
    async (input: RegisterDeviceTokenInput): Promise<DeviceTokenDto | null> => {
      if (initial.mode === 'preview') {
        const created: DeviceTokenDto = {
          id: crypto.randomUUID(),
          platform: input.platform,
          deviceLabel: input.deviceLabel ?? 'Browser',
          tokenPreview: `${input.token.slice(0, 8)}...${input.token.slice(-6)}`,
          lastSeenAt: new Date().toISOString(),
          revokedAt: null,
          createdAt: new Date().toISOString(),
        };
        setDeviceTokens((prev) => [created, ...prev]);
        return created;
      }

      const res = await fetch('/api/v1/device-tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const created = await parseApiJson<DeviceTokenDto>(res);
      setDeviceTokens((prev) => [created, ...prev.filter((d) => d.id !== created.id)]);
      return created;
    },
    [initial.mode],
  );

  const revokeDeviceToken = useCallback(
    async (deviceId: string) => {
      setDeviceTokens((prev) => prev.filter((d) => d.id !== deviceId));
      if (initial.mode === 'live') {
        const res = await fetch(`/api/v1/device-tokens/${deviceId}`, { method: 'DELETE' });
        await parseApiJson(res);
      }
    },
    [initial.mode],
  );

  const createPersonalApiKey = useCallback(
    async (name: string, scopes: ApiKeyScope[], expiresInDays?: number | null) => {
      if (initial.mode === 'preview') {
        const token = `wl_live_preview_${Math.random().toString(16).slice(2, 18)}`;
        const createdKey: ApiKeyDto = {
          id: crypto.randomUUID(),
          name,
          keyPrefix: token.slice(0, 14),
          scopes,
          lastUsedAt: null,
          expiresAt: expiresInDays
            ? new Date(Date.now() + expiresInDays * 86400000).toISOString()
            : null,
          revokedAt: null,
          createdAt: new Date().toISOString(),
        };
        setApiKeys((prev) => [createdKey, ...prev]);
        return { apiKey: createdKey, plaintextToken: token };
      }

      const res = await fetch('/api/v1/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, scopes, expiresInDays: expiresInDays ?? null }),
      });
      const data = await parseApiJson<{ apiKey: ApiKeyDto; plaintextToken: string }>(res);
      setApiKeys((prev) => [data.apiKey, ...prev]);
      return data;
    },
    [initial.mode],
  );

  const revokePersonalApiKey = useCallback(
    async (keyId: string) => {
      const nowIso = new Date().toISOString();
      setApiKeys((prev) =>
        prev.map((k) => (k.id === keyId ? { ...k, revokedAt: nowIso } : k)),
      );
      if (initial.mode === 'live') {
        const res = await fetch(`/api/v1/api-keys/${keyId}`, { method: 'DELETE' });
        await parseApiJson(res);
      }
    },
    [initial.mode],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      mode: initial.mode,
      userEmail: initial.userEmail,
      r2Enabled: initial.r2Enabled,
      fcmServerEnabled: initial.fcmServerEnabled,
      mailerProvider: initial.mailerProvider,
      projects,
      tags,
      tasks,
      archivedTasks,
      apiKeys,
      recurringRules,
      notifications,
      unreadNotificationsCount,
      shareLinks,
      deviceTokens,
      selectedTaskId,
      isNewTaskOpen,
      newTaskDefaultProjectId,
      isProjectModalOpen,
      editingProject,
      isAiDrawerOpen,
      aiDraftPrompt,
      openTask,
      closeTask,
      openNewTask,
      closeNewTask,
      openNewProject,
      openEditProject,
      closeProjectModal,
      openAiDrawer,
      closeAiDrawer,
      consumeAiDraftPrompt,
      getCachedTaskDetail,
      loadTaskDetail,
      createTask,
      updateTask,
      updateTaskStatus,
      createTag,
      updateTag,
      deleteTag,
      createProject,
      updateProject,
      deleteProject,
      submitRevisionRound,
      decideRevisionRound,
      addRevisionItem,
      updateRevisionItem,
      toggleRevisionItem,
      deleteRevisionItem,
      uploadTaskAttachment,
      deleteAttachment,
      getAttachmentDownloadUrl,
      createTaskReminder,
      deleteTaskReminder,
      createRecurringRule,
      updateRecurringRule,
      deleteRecurringRule,
      runRecurringRuleNow,
      refreshNotifications,
      markNotificationsRead,
      createShareLink,
      revokeShareLink,
      registerDeviceToken,
      revokeDeviceToken,
      createPersonalApiKey,
      revokePersonalApiKey,
    }),
    [
      addRevisionItem,
      aiDraftPrompt,
      apiKeys,
      archivedTasks,
      closeAiDrawer,
      closeNewTask,
      closeProjectModal,
      closeTask,
      consumeAiDraftPrompt,
      createPersonalApiKey,
      createProject,
      createRecurringRule,
      createShareLink,
      createTag,
      createTask,
      createTaskReminder,
      decideRevisionRound,
      deleteAttachment,
      deleteProject,
      deleteRecurringRule,
      deleteRevisionItem,
      deleteTag,
      deleteTaskReminder,
      deviceTokens,
      editingProject,
      getAttachmentDownloadUrl,
      getCachedTaskDetail,
      initial.fcmServerEnabled,
      initial.mailerProvider,
      initial.mode,
      initial.r2Enabled,
      initial.userEmail,
      isAiDrawerOpen,
      isNewTaskOpen,
      isProjectModalOpen,
      loadTaskDetail,
      markNotificationsRead,
      newTaskDefaultProjectId,
      notifications,
      openAiDrawer,
      openEditProject,
      openNewProject,
      openNewTask,
      openTask,
      projects,
      recurringRules,
      refreshNotifications,
      registerDeviceToken,
      revokeDeviceToken,
      revokePersonalApiKey,
      revokeShareLink,
      runRecurringRuleNow,
      selectedTaskId,
      shareLinks,
      submitRevisionRound,
      tags,
      tasks,
      toggleRevisionItem,
      unreadNotificationsCount,
      updateProject,
      updateRecurringRule,
      updateRevisionItem,
      updateTag,
      updateTask,
      updateTaskStatus,
      uploadTaskAttachment,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
