'use client';

import type {
  ApiKeyDto,
  DeviceTokenDto,
  NotificationDto,
  ProjectDto,
  RecurringRuleDto,
  ShareLinkDto,
  TagDto,
  TaskDetailDto,
  TaskDto,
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
import type { WorkspaceBootstrapData } from '@/lib/workspace-data';
import { useWorkspaceCoreActions } from './workspace/use-workspace-core-actions';
import { useWorkspaceOpsActions } from './workspace/use-workspace-ops-actions';
import { useWorkspaceRevisionActions } from './workspace/use-workspace-revision-actions';
import { useWorkspaceTaskExtrasActions } from './workspace/use-workspace-task-extras-actions';
import type { WorkspaceContextValue } from './workspace/workspace-helpers';

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  initial,
  children,
}: {
  initial: WorkspaceBootstrapData;
  children: ReactNode;
}) {
  const [projects, setProjects] = useState<ProjectDto[]>(initial.projects);
  const [userDisplayName, setUserDisplayName] = useState<string | null>(initial.userDisplayName);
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

  const coreActions = useWorkspaceCoreActions({
    mode: initial.mode,
    projects,
    tags,
    tasks,
    archivedTasks,
    detailsCacheRef,
    setDetailsCache,
    setProjects,
    setTags,
    setTasks,
    setArchivedTasks,
    setRecurringRules,
    setShareLinks,
  });

  const revisionActions = useWorkspaceRevisionActions({
    mode: initial.mode,
    tasks,
    archivedTasks,
    detailsCacheRef,
    setDetailsCache,
    setTasks,
    setArchivedTasks,
    loadTaskDetail: coreActions.loadTaskDetail,
  });

  const taskExtrasActions = useWorkspaceTaskExtrasActions({
    mode: initial.mode,
    detailsCacheRef,
    setDetailsCache,
  });

  const opsActions = useWorkspaceOpsActions({
    mode: initial.mode,
    projects,
    tags,
    tasks,
    recurringRules,
    setDetailsCache,
    setTasks,
    setRecurringRules,
    setNotifications,
    setUnreadNotificationsCount,
    setShareLinks,
    setDeviceTokens,
    setApiKeys,
  });

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      mode: initial.mode,
      userEmail: initial.userEmail,
      userDisplayName,
      accountDeletionEnabled: initial.accountDeletionEnabled,
      setUserDisplayName,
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
      ...coreActions,
      ...revisionActions,
      ...taskExtrasActions,
      ...opsActions,
    }),
    [
      initial.mode,
      initial.userEmail,
      userDisplayName,
      initial.accountDeletionEnabled,
      initial.r2Enabled,
      initial.fcmServerEnabled,
      initial.mailerProvider,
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
      coreActions,
      revisionActions,
      taskExtrasActions,
      opsActions,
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
