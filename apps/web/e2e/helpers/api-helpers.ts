import { expect, type APIRequestContext, type Page } from '@playwright/test';

export function isPreviewMode(): boolean {
  return process.env.E2E_MODE === 'preview' || Boolean(process.env.E2E_BASE_URL?.trim());
}

export function hasPreviewCredentials(): boolean {
  return Boolean(process.env.E2E_TEST_EMAIL?.trim() && process.env.E2E_TEST_PASSWORD);
}

export function uniqueSuffix(prefix = 'e2e'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function setEnglishLocale(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.localStorage.setItem('workloop-locale', 'en');
  });
}

export interface CreatedProject {
  id: string;
  name: string;
  slug: string;
  category: string;
  color: string;
  isArchived: boolean;
}

export interface CreatedTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  projectId: string | null;
  currentRoundNumber: number;
}

export interface CreatedShareLink {
  shareLink: {
    id: string;
    scope: 'project' | 'task';
    projectId: string | null;
    taskId: string | null;
    label: string | null;
    hasPin: boolean;
  };
  plaintextToken: string;
  sharePath: string;
}

export async function createTestProject(
  request: APIRequestContext,
  name: string,
  options?: { category?: string; color?: string },
): Promise<CreatedProject> {
  const res = await request.post('/api/v1/projects', {
    data: {
      name,
      category: options?.category ?? 'Web Dev',
      color: options?.color ?? '#4F46E5',
    },
  });
  expect(res.status(), `Failed to create project "${name}"`).toBe(201);
  const json = await res.json();
  expect(json.ok).toBe(true);
  return json.data as CreatedProject;
}

export async function deleteTestProject(request: APIRequestContext, id: string): Promise<void> {
  await request.delete(`/api/v1/projects/${id}`).catch(() => {});
}

export async function createTestTask(
  request: APIRequestContext,
  payload: {
    title: string;
    description?: string | null;
    projectId?: string | null;
    status?: string;
    priority?: string;
    dueAt?: string | null;
  },
): Promise<CreatedTask> {
  const res = await request.post('/api/v1/tasks', { data: payload });
  expect(res.status(), `Failed to create task "${payload.title}"`).toBe(201);
  const json = await res.json();
  expect(json.ok).toBe(true);
  return json.data as CreatedTask;
}

export async function deleteTestTask(request: APIRequestContext, id: string): Promise<void> {
  await request.delete(`/api/v1/tasks/${id}`).catch(() => {});
}

export async function createRevisionRound(
  request: APIRequestContext,
  taskId: string,
  payload?: { previewUrl?: string | null; summaryChangelog?: string | null },
): Promise<{ id: string; versionNumber: number; taskStatus: string }> {
  const res = await request.post(`/api/v1/tasks/${taskId}/revisions`, {
    data: payload ?? {},
  });
  expect(res.status()).toBe(201);
  const json = await res.json();
  expect(json.ok).toBe(true);
  return json.data as { id: string; versionNumber: number; taskStatus: string };
}

export async function createShareLink(
  request: APIRequestContext,
  payload: {
    scope: 'project' | 'task';
    projectId?: string;
    taskId?: string;
    label?: string;
    pin?: string;
    canCreateRequest?: boolean;
    canSubmitRevision?: boolean;
    expiresInDays?: number;
  },
): Promise<CreatedShareLink> {
  const res = await request.post('/api/v1/share-links', { data: payload });
  expect(res.status()).toBe(201);
  const json = await res.json();
  expect(json.ok).toBe(true);
  return json.data as CreatedShareLink;
}

export async function revokeShareLink(request: APIRequestContext, id: string): Promise<void> {
  await request.delete(`/api/v1/share-links/${id}`).catch(() => {});
}

export async function cleanupEntities(
  request: APIRequestContext,
  ids: {
    shareLinkIds?: string[];
    taskIds?: string[];
    projectIds?: string[];
    apiKeyIds?: string[];
  },
): Promise<void> {
  for (const id of ids.shareLinkIds ?? []) {
    await revokeShareLink(request, id);
  }
  for (const id of ids.taskIds ?? []) {
    await deleteTestTask(request, id);
  }
  for (const id of ids.projectIds ?? []) {
    await deleteTestProject(request, id);
  }
  for (const id of ids.apiKeyIds ?? []) {
    await request.delete(`/api/v1/api-keys/${id}`).catch(() => {});
  }
}
