'use client';

import type {
  ApiKeyDto,
  ApiKeyScope,
  CreateRecurringRuleInput,
  CreateShareLinkInput,
  DeviceTokenDto,
  NotificationDto,
  ProjectDto,
  RecurringRuleDto,
  RegisterDeviceTokenInput,
  ShareLinkDto,
  TagDto,
  TaskDetailDto,
  TaskDto,
  UpdateRecurringRuleInput,
} from '@workloop/shared';
import {
  useCallback,
  useMemo,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  requestJson,
  type DetailsCacheUpdater,
  type WorkspaceMode,
} from './workspace-helpers';

interface UseWorkspaceOpsActionsParams {
  mode: WorkspaceMode;
  projects: ProjectDto[];
  tags: TagDto[];
  tasks: TaskDto[];
  recurringRules: RecurringRuleDto[];
  setDetailsCache: DetailsCacheUpdater;
  setTasks: Dispatch<SetStateAction<TaskDto[]>>;
  setRecurringRules: Dispatch<SetStateAction<RecurringRuleDto[]>>;
  setNotifications: Dispatch<SetStateAction<NotificationDto[]>>;
  setUnreadNotificationsCount: Dispatch<SetStateAction<number>>;
  setShareLinks: Dispatch<SetStateAction<ShareLinkDto[]>>;
  setDeviceTokens: Dispatch<SetStateAction<DeviceTokenDto[]>>;
  setApiKeys: Dispatch<SetStateAction<ApiKeyDto[]>>;
}

export function useWorkspaceOpsActions({
  mode,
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
}: UseWorkspaceOpsActionsParams) {
  const createRecurringRule = useCallback(
    async (input: CreateRecurringRuleInput): Promise<RecurringRuleDto | null> => {
      if (mode === 'preview') {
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

      const created = await requestJson<RecurringRuleDto>('/api/v1/recurring-rules', {
        method: 'POST',
        body: input,
      });
      setRecurringRules((prev) => [...prev, created]);
      return created;
    },
    [mode, projects, setRecurringRules],
  );

  const updateRecurringRule = useCallback(
    async (id: string, input: UpdateRecurringRuleInput): Promise<RecurringRuleDto | null> => {
      if (mode === 'preview') {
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

      const updated = await requestJson<RecurringRuleDto>(`/api/v1/recurring-rules/${id}`, {
        method: 'PATCH',
        body: input,
      });
      setRecurringRules((prev) => prev.map((r) => (r.id === id ? updated : r)));
      return updated;
    },
    [mode, projects, setRecurringRules],
  );

  const deleteRecurringRule = useCallback(
    async (id: string) => {
      setRecurringRules((prev) => prev.filter((r) => r.id !== id));
      if (mode === 'live') {
        await requestJson(`/api/v1/recurring-rules/${id}`, { method: 'DELETE' });
      }
    },
    [mode, setRecurringRules],
  );

  const runRecurringRuleNow = useCallback(
    async (id: string): Promise<TaskDetailDto | null> => {
      if (mode === 'preview') {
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

      const data = await requestJson<{ task: TaskDetailDto | null; nextRunAt: string }>(
        `/api/v1/recurring-rules/${id}/run-now`,
        { method: 'POST' },
      );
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
    [mode, recurringRules, setDetailsCache, setRecurringRules, setTasks, tags, tasks.length],
  );

  const refreshNotifications = useCallback(async () => {
    if (mode === 'preview') return;
    const data = await requestJson<{ items: NotificationDto[]; unreadCount: number }>(
      '/api/v1/notifications?limit=50',
    );
    setNotifications(data.items);
    setUnreadNotificationsCount(data.unreadCount);
  }, [mode, setNotifications, setUnreadNotificationsCount]);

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

      if (mode === 'live') {
        const data = await requestJson<{ unreadCount: number }>('/api/v1/notifications', {
          method: 'PATCH',
          body: ids && ids.length > 0 ? { ids } : { markAll: true },
        });
        setUnreadNotificationsCount(data.unreadCount);
      }
    },
    [mode, setNotifications, setUnreadNotificationsCount],
  );

  const createShareLink = useCallback(
    async (input: CreateShareLinkInput) => {
      const nowIso = new Date().toISOString();
      const applyShareLinkState = (prev: ShareLinkDto[], nextLink: ShareLinkDto) => {
        const cleaned =
          nextLink.scope === 'task' && nextLink.taskId
            ? prev.map((link) =>
                link.scope === 'task' && link.taskId === nextLink.taskId && !link.revokedAt
                  ? { ...link, revokedAt: nowIso, sharePath: null }
                  : link,
              )
            : prev;
        return [nextLink, ...cleaned];
      };

      if (mode === 'preview') {
        const token = `preview_${Math.random().toString(36).slice(2, 14)}`;
        const project = projects.find((p) => p.id === input.projectId) ?? null;
        const task = tasks.find((t) => t.id === input.taskId) ?? null;
        const sharePath = input.scope === 'project' ? `/p/${token}` : `/r/${token}`;
        const created: ShareLinkDto = {
          id: crypto.randomUUID(),
          scope: input.scope,
          projectId: input.projectId ?? null,
          projectName: project?.name ?? null,
          taskId: input.taskId ?? null,
          taskTitle: task?.title ?? null,
          label: input.label ?? null,
          sharePath,
          hasPin: Boolean(input.pin),
          canCreateRequest: input.canCreateRequest ?? false,
          canSubmitRevision: input.canSubmitRevision ?? true,
          expiresAt: input.expiresInDays
            ? new Date(Date.now() + input.expiresInDays * 86400000).toISOString()
            : null,
          revokedAt: null,
          lastAccessedAt: null,
          createdAt: nowIso,
        };
        setShareLinks((prev) => applyShareLinkState(prev, created));
        return {
          shareLink: created,
          plaintextToken: token,
          sharePath,
        };
      }

      const data = await requestJson<{
        shareLink: ShareLinkDto;
        plaintextToken: string;
        sharePath: string;
      }>('/api/v1/share-links', {
        method: 'POST',
        body: input,
      });
      const nextLink: ShareLinkDto = {
        ...data.shareLink,
        sharePath: data.shareLink.sharePath ?? data.sharePath,
      };
      setShareLinks((prev) => applyShareLinkState(prev, nextLink));
      return {
        ...data,
        shareLink: nextLink,
      };
    },
    [mode, projects, setShareLinks, tasks],
  );

  const revokeShareLink = useCallback(
    async (shareLinkId: string) => {
      const nowIso = new Date().toISOString();
      setShareLinks((prev) =>
        prev.map((link) =>
          link.id === shareLinkId ? { ...link, revokedAt: nowIso, sharePath: null } : link,
        ),
      );
      if (mode === 'live') {
        await requestJson(`/api/v1/share-links/${shareLinkId}`, { method: 'DELETE' });
      }
    },
    [mode, setShareLinks],
  );

  const registerDeviceToken = useCallback(
    async (input: RegisterDeviceTokenInput): Promise<DeviceTokenDto | null> => {
      if (mode === 'preview') {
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

      const created = await requestJson<DeviceTokenDto>('/api/v1/device-tokens', {
        method: 'POST',
        body: input,
      });
      setDeviceTokens((prev) => [created, ...prev.filter((d) => d.id !== created.id)]);
      return created;
    },
    [mode, setDeviceTokens],
  );

  const revokeDeviceToken = useCallback(
    async (deviceId: string) => {
      setDeviceTokens((prev) => prev.filter((d) => d.id !== deviceId));
      if (mode === 'live') {
        await requestJson(`/api/v1/device-tokens/${deviceId}`, { method: 'DELETE' });
      }
    },
    [mode, setDeviceTokens],
  );

  const createPersonalApiKey = useCallback(
    async (name: string, scopes: ApiKeyScope[], expiresInDays?: number | null) => {
      if (mode === 'preview') {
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

      const data = await requestJson<{ apiKey: ApiKeyDto; plaintextToken: string }>(
        '/api/v1/api-keys',
        {
          method: 'POST',
          body: { name, scopes, expiresInDays: expiresInDays ?? null },
        },
      );
      setApiKeys((prev) => [data.apiKey, ...prev]);
      return data;
    },
    [mode, setApiKeys],
  );

  const revokePersonalApiKey = useCallback(
    async (keyId: string) => {
      const nowIso = new Date().toISOString();
      setApiKeys((prev) =>
        prev.map((k) => (k.id === keyId ? { ...k, revokedAt: nowIso } : k)),
      );
      if (mode === 'live') {
        await requestJson(`/api/v1/api-keys/${keyId}`, { method: 'DELETE' });
      }
    },
    [mode, setApiKeys],
  );

  return useMemo(
    () => ({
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
    ],
  );
}
