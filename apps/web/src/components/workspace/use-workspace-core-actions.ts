'use client';

import type {
  CreateTaskInput,
  ProjectDto,
  RecurringRuleDto,
  ShareLinkDto,
  TagDto,
  TaskDetailDto,
  TaskDto,
  TaskStatus,
  UpdateProjectInput,
  UpdateTagInput,
  UpdateTaskInput,
} from '@workloop/shared';
import {
  useCallback,
  useMemo,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import {
  requestJson,
  sortProjectsByName,
  type DetailsCacheUpdater,
  type WorkspaceMode,
} from './workspace-helpers';

interface UseWorkspaceCoreActionsParams {
  mode: WorkspaceMode;
  projects: ProjectDto[];
  tags: TagDto[];
  tasks: TaskDto[];
  archivedTasks: TaskDto[];
  detailsCacheRef: MutableRefObject<Record<string, TaskDetailDto>>;
  setDetailsCache: DetailsCacheUpdater;
  setProjects: Dispatch<SetStateAction<ProjectDto[]>>;
  setTags: Dispatch<SetStateAction<TagDto[]>>;
  setTasks: Dispatch<SetStateAction<TaskDto[]>>;
  setArchivedTasks: Dispatch<SetStateAction<TaskDto[]>>;
  setRecurringRules: Dispatch<SetStateAction<RecurringRuleDto[]>>;
  setShareLinks: Dispatch<SetStateAction<ShareLinkDto[]>>;
}

export function useWorkspaceCoreActions({
  mode,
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
}: UseWorkspaceCoreActionsParams) {
  const getCachedTaskDetail = useCallback(
    (taskId: string): TaskDetailDto | null => detailsCacheRef.current[taskId] ?? null,
    [detailsCacheRef],
  );

  const loadTaskDetail = useCallback(
    async (taskId: string): Promise<TaskDetailDto | null> => {
      if (mode === 'preview') {
        return detailsCacheRef.current[taskId] ?? null;
      }
      const detail = await requestJson<TaskDetailDto>(`/api/v1/tasks/${taskId}`);
      setDetailsCache((prev) => ({ ...prev, [taskId]: detail }));
      return detail;
    },
    [detailsCacheRef, mode, setDetailsCache],
  );

  const createTask = useCallback(
    async (input: CreateTaskInput): Promise<TaskDto | null> => {
      if (mode === 'preview') {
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

      const detail = await requestJson<TaskDetailDto>('/api/v1/tasks', {
        method: 'POST',
        body: input,
      });
      setTasks((prev) => [detail, ...prev]);
      setDetailsCache((prev) => ({ ...prev, [detail.id]: detail }));
      return detail;
    },
    [mode, projects, setDetailsCache, setTasks, tags, tasks.length],
  );

  const updateTask = useCallback(
    async (taskId: string, input: UpdateTaskInput): Promise<TaskDetailDto | null> => {
      const nowIso = new Date().toISOString();
      const prevTask = tasks.find((t) => t.id === taskId) ?? null;
      const prevArchived = archivedTasks.find((t) => t.id === taskId) ?? null;
      const prevDetail = detailsCacheRef.current[taskId];
      const existingTask = prevTask ?? prevArchived ?? prevDetail ?? null;

      if (!existingTask) {
        if (mode === 'preview') return null;
        const detail = await requestJson<TaskDetailDto>(`/api/v1/tasks/${taskId}`, {
          method: 'PATCH',
          body: input,
        });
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
        : mode === 'preview'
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

      if (mode === 'preview') {
        return optimisticDetail;
      }

      try {
        const detail = await requestJson<TaskDetailDto>(`/api/v1/tasks/${taskId}`, {
          method: 'PATCH',
          body: input,
        });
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
    [archivedTasks, detailsCacheRef, mode, projects, setArchivedTasks, setDetailsCache, setTasks, tags, tasks],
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

      if (mode === 'live') {
        try {
          await requestJson(`/api/v1/tasks/${taskId}/status`, {
            method: 'PATCH',
            body: { status },
          });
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
    [archivedTasks, detailsCacheRef, mode, setArchivedTasks, setDetailsCache, setTasks, tasks],
  );

  const createTag = useCallback(
    async (name: string, color: string): Promise<TagDto | null> => {
      if (mode === 'preview') {
        const created: TagDto = { id: crypto.randomUUID(), name, color };
        setTags((prev) => [...prev, created]);
        return created;
      }

      const created = await requestJson<TagDto>('/api/v1/tags', {
        method: 'POST',
        body: { name, color },
      });
      setTags((prev) => [...prev, created]);
      return created;
    },
    [mode, setTags],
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
      if (mode === 'live') {
        await requestJson(`/api/v1/tags/${tagId}`, { method: 'DELETE' });
      }
    },
    [mode, setDetailsCache, setTags, setTasks],
  );

  const updateTag = useCallback(
    async (tagId: string, input: UpdateTagInput): Promise<TagDto | null> => {
      let updated: TagDto | null = null;
      if (mode === 'preview') {
        const existing = tags.find((t) => t.id === tagId);
        if (!existing) return null;
        updated = {
          id: existing.id,
          name: input.name ?? existing.name,
          color: input.color ?? existing.color,
        };
      } else {
        updated = await requestJson<TagDto>(`/api/v1/tags/${tagId}`, {
          method: 'PATCH',
          body: input,
        });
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
    [mode, setDetailsCache, setTags, setTasks, tags],
  );

  const createProject = useCallback(
    async (
      name: string,
      category: string,
      color: string,
    ): Promise<ProjectDto | null> => {
      if (mode === 'preview') {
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
      const created = await requestJson<ProjectDto>('/api/v1/projects', {
        method: 'POST',
        body: { name, category, color },
      });
      setProjects((prev) => sortProjectsByName([...prev, created]));
      return created;
    },
    [mode, setProjects],
  );

  const updateProject = useCallback(
    async (projectId: string, input: UpdateProjectInput): Promise<ProjectDto | null> => {
      let updated: ProjectDto | null = null;
      if (mode === 'preview') {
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
        updated = await requestJson<ProjectDto>(`/api/v1/projects/${projectId}`, {
          method: 'PATCH',
          body: input,
        });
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
    [mode, projects, setDetailsCache, setProjects, setRecurringRules, setShareLinks, setTasks],
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (mode === 'live') {
        await requestJson(`/api/v1/projects/${projectId}`, { method: 'DELETE' });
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
    [mode, setDetailsCache, setProjects, setRecurringRules, setShareLinks, setTasks],
  );

  return useMemo(
    () => ({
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
    }),
    [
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
    ],
  );
}
