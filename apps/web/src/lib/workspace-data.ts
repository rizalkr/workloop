import 'server-only';

import type {
  ApiKeyDto,
  DevicePlatform,
  DeviceTokenDto,
  NotificationDto,
  NotificationType,
  ProjectDto,
  RecurringCadence,
  RecurringRuleDto,
  ShareLinkDto,
  ShareLinkScope,
  TagDto,
  TaskDetailDto,
  TaskDto,
  TaskPriority,
} from '@workloop/shared';
import { and, asc, count, desc, eq, isNull } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import {
  apiKeys,
  deviceTokens,
  notifications,
  projects,
  recurringRules,
  shareLinks,
  tasks,
} from '@/db/schema';
import {
  DEMO_API_KEYS,
  DEMO_DEVICE_TOKENS,
  DEMO_NOTIFICATIONS,
  DEMO_PROJECTS,
  DEMO_RECURRING_RULES,
  DEMO_SHARE_LINKS,
  DEMO_TAGS,
  DEMO_TASKS,
} from './demo-data';
import { extractDisplayNameFromMetadata } from './account';
import { getLocalDevUser, isLocalDevAuthEnabled } from './auth';
import { isFcmServerConfigured } from './fcm';
import { getConfiguredEmailProvider, type EmailProvider } from './mailer';
import { resolveSharePathFromEncrypted } from './share-links';
import { isSupabaseAdminConfigured } from './supabase/env';
import { createServerSupabaseClient, isSupabaseServerConfigured } from './supabase/server';
import { ensureDefaultTags, getTaskDetailForOwner, listTasksForOwner } from './task-queries';

export interface WorkspaceBootstrapData {
  mode: 'live' | 'preview';
  userEmail: string | null;
  userDisplayName: string | null;
  accountDeletionEnabled: boolean;
  r2Enabled: boolean;
  fcmServerEnabled: boolean;
  mailerProvider: EmailProvider | null;
  projects: ProjectDto[];
  tags: TagDto[];
  tasks: TaskDto[];
  archivedTasks: TaskDto[];
  demoTaskDetails: Record<string, TaskDetailDto>;
  apiKeys: ApiKeyDto[];
  recurringRules: RecurringRuleDto[];
  notifications: NotificationDto[];
  unreadNotificationsCount: number;
  shareLinks: ShareLinkDto[];
  deviceTokens: DeviceTokenDto[];
}

function maskDeviceToken(token: string): string {
  if (token.length <= 16) return `${token.slice(0, 4)}...`;
  return `${token.slice(0, 8)}...${token.slice(-6)}`;
}

export async function loadWorkspaceBootstrap(): Promise<WorkspaceBootstrapData> {
  const r2Enabled = Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim(),
  );
  const fcmServerEnabled = isFcmServerConfigured();
  const mailerProvider = getConfiguredEmailProvider();

  const supabaseConfigured = isSupabaseServerConfigured();
  const localDevAuth = isLocalDevAuthEnabled();

  if (!isDatabaseConfigured() || (!supabaseConfigured && !localDevAuth)) {
    const detailsMap: Record<string, TaskDetailDto> = {};
    for (const task of DEMO_TASKS) {
      detailsMap[task.id] = task;
    }

    return {
      mode: 'preview',
      userEmail: 'preview@workloop.local',
      userDisplayName: 'Preview User',
      accountDeletionEnabled: false,
      r2Enabled: false,
      fcmServerEnabled: false,
      mailerProvider: null,
      projects: DEMO_PROJECTS,
      tags: DEMO_TAGS,
      tasks: DEMO_TASKS.filter((t) => !t.archivedAt),
      archivedTasks: DEMO_TASKS.filter((t) => Boolean(t.archivedAt)),
      demoTaskDetails: detailsMap,
      apiKeys: DEMO_API_KEYS,
      recurringRules: DEMO_RECURRING_RULES,
      notifications: DEMO_NOTIFICATIONS,
      unreadNotificationsCount: DEMO_NOTIFICATIONS.filter((n) => !n.isRead).length,
      shareLinks: DEMO_SHARE_LINKS,
      deviceTokens: DEMO_DEVICE_TOKENS,
    };
  }

  let user: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  } | null = null;
  if (supabaseConfigured) {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user: supabaseUser },
    } = await supabase.auth.getUser();
    user = supabaseUser;
  } else if (localDevAuth) {
    user = getLocalDevUser();
  }

  if (!user) {
    return {
      mode: 'preview',
      userEmail: null,
      userDisplayName: null,
      accountDeletionEnabled: false,
      r2Enabled,
      fcmServerEnabled,
      mailerProvider,
      projects: [],
      tags: [],
      tasks: [],
      archivedTasks: [],
      demoTaskDetails: {},
      apiKeys: [],
      recurringRules: [],
      notifications: [],
      unreadNotificationsCount: 0,
      shareLinks: [],
      deviceTokens: [],
    };
  }

  const db = getDb();
  const [
    ownerProjects,
    ownerTags,
    activeTasks,
    archivedTasks,
    keyRows,
    ruleRows,
    notificationRows,
    unreadRows,
    shareLinkRows,
    deviceTokenRows,
  ] = await Promise.all([
    db
      .select({
        id: projects.id,
        name: projects.name,
        slug: projects.slug,
        category: projects.category,
        color: projects.color,
        isArchived: projects.isArchived,
      })
      .from(projects)
      .where(eq(projects.ownerId, user.id))
      .orderBy(asc(projects.name)),
    ensureDefaultTags(db, user.id),
    listTasksForOwner(db, user.id, { archived: false }),
    listTasksForOwner(db, user.id, { archived: true }),
    db
      .select({
        id: apiKeys.id,
        name: apiKeys.name,
        keyPrefix: apiKeys.keyPrefix,
        scopes: apiKeys.scopes,
        lastUsedAt: apiKeys.lastUsedAt,
        expiresAt: apiKeys.expiresAt,
        revokedAt: apiKeys.revokedAt,
        createdAt: apiKeys.createdAt,
      })
      .from(apiKeys)
      .where(eq(apiKeys.ownerId, user.id))
      .orderBy(desc(apiKeys.createdAt)),
    db
      .select({
        rule: recurringRules,
        projectName: projects.name,
      })
      .from(recurringRules)
      .leftJoin(projects, eq(recurringRules.projectId, projects.id))
      .where(eq(recurringRules.ownerId, user.id))
      .orderBy(asc(recurringRules.nextRunAt)),
    db
      .select()
      .from(notifications)
      .where(eq(notifications.ownerId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50),
    db
      .select({ total: count() })
      .from(notifications)
      .where(and(eq(notifications.ownerId, user.id), eq(notifications.isRead, false))),
    db
      .select({
        link: shareLinks,
        projectName: projects.name,
        taskTitle: tasks.title,
      })
      .from(shareLinks)
      .leftJoin(projects, eq(shareLinks.projectId, projects.id))
      .leftJoin(tasks, eq(shareLinks.taskId, tasks.id))
      .where(eq(shareLinks.ownerId, user.id))
      .orderBy(desc(shareLinks.createdAt)),
    db
      .select()
      .from(deviceTokens)
      .where(and(eq(deviceTokens.ownerId, user.id), isNull(deviceTokens.revokedAt)))
      .orderBy(desc(deviceTokens.lastSeenAt)),
  ]);

  return {
    mode: 'live',
    userEmail: user.email ?? null,
    userDisplayName: supabaseConfigured
      ? extractDisplayNameFromMetadata(user.user_metadata)
      : 'Local Dev',
    accountDeletionEnabled: supabaseConfigured ? isSupabaseAdminConfigured() : localDevAuth,
    r2Enabled,
    fcmServerEnabled,
    mailerProvider,
    projects: ownerProjects as ProjectDto[],
    tags: ownerTags,
    tasks: activeTasks,
    archivedTasks,
    demoTaskDetails: {},
    apiKeys: keyRows.map((row) => ({
      id: row.id,
      name: row.name,
      keyPrefix: row.keyPrefix,
      scopes: row.scopes as ApiKeyDto['scopes'],
      lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
    recurringRules: ruleRows.map(({ rule, projectName }) => ({
      id: rule.id,
      projectId: rule.projectId,
      projectName,
      titleTemplate: rule.titleTemplate,
      descriptionTemplate: rule.descriptionTemplate,
      priority: rule.priority as TaskPriority,
      defaultTagIds: rule.defaultTagIds,
      cadence: rule.cadence as RecurringCadence,
      intervalValue: rule.intervalValue,
      daysOfWeek: rule.daysOfWeek,
      dayOfMonth: rule.dayOfMonth,
      timeOfDay: rule.timeOfDay,
      timezone: rule.timezone,
      nextRunAt: rule.nextRunAt.toISOString(),
      isActive: rule.isActive,
      createdAt: rule.createdAt.toISOString(),
      updatedAt: rule.updatedAt.toISOString(),
    })),
    notifications: notificationRows.map((row) => ({
      id: row.id,
      taskId: row.taskId,
      type: row.type as NotificationType,
      title: row.title,
      body: row.body,
      deepLink: row.deepLink,
      isRead: row.isRead,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
    unreadNotificationsCount: Number(unreadRows[0]?.total ?? 0),
    shareLinks: shareLinkRows.map(({ link, projectName, taskTitle }) => ({
      id: link.id,
      scope: link.scope as ShareLinkScope,
      projectId: link.projectId,
      projectName,
      taskId: link.taskId,
      taskTitle,
      label: link.label,
      sharePath: resolveSharePathFromEncrypted(
        link.scope as ShareLinkScope,
        link.tokenEncrypted,
        Boolean(link.revokedAt),
      ),
      hasPin: Boolean(link.pinHash),
      canCreateRequest: link.canCreateRequest,
      canSubmitRevision: link.canSubmitRevision,
      expiresAt: link.expiresAt?.toISOString() ?? null,
      revokedAt: link.revokedAt?.toISOString() ?? null,
      lastAccessedAt: link.lastAccessedAt?.toISOString() ?? null,
      createdAt: link.createdAt.toISOString(),
    })),
    deviceTokens: deviceTokenRows.map((row) => ({
      id: row.id,
      platform: row.platform as DevicePlatform,
      deviceLabel: row.deviceLabel,
      tokenPreview: maskDeviceToken(row.token),
      lastSeenAt: row.lastSeenAt.toISOString(),
      revokedAt: row.revokedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export { getTaskDetailForOwner };
