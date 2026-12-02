import { expect, test } from '@playwright/test';
import {
  cleanupEntities,
  createTestProject,
  createTestTask,
  isPreviewMode,
  uniqueSuffix,
} from '../helpers/api-helpers';

test.describe('Workloop API Integration', () => {
  test.skip(isPreviewMode(), 'Full mutating API integration tests require Local Docker mode.');

  test('health endpoint confirms isolated local Docker + mock R2 environment', async ({ request }) => {
    const res = await request.get('/api/v1/health');
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.service).toBe('workloop-web');
    expect(json.data.integrations).toMatchObject({
      database: true,
      supabaseAuth: false,
      localDevAuth: true,
      cloudflareR2: true,
      fcmServer: false,
      emailMailer: null,
      shareCookieSecret: true,
    });
  });

  test('OpenAPI 3.1 endpoint returns valid schema with ETag 304 caching', async ({ request }) => {
    const res = await request.get('/api/v1/openapi.json');
    expect(res.status()).toBe(200);
    const etag = res.headers()['etag'];
    expect(etag).toBeTruthy();

    const spec = await res.json();
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/api/v1/tasks']).toBeTruthy();

    const cached = await request.get('/api/v1/openapi.json', {
      headers: { 'If-None-Match': etag },
    });
    expect(cached.status()).toBe(304);
  });

  test('Project and Task CRUD + status transitions persist cleanly', async ({ request }) => {
    const suffix = uniqueSuffix('api');
    const taskIds: string[] = [];
    const projectIds: string[] = [];

    try {
      const project = await createTestProject(request, `API Project ${suffix}`);
      projectIds.push(project.id);

      const task = await createTestTask(request, {
        title: `API Task ${suffix}`,
        description: 'Created via API integration suite',
        projectId: project.id,
        priority: 'high',
        status: 'backlog',
      });
      taskIds.push(task.id);

      const listRes = await request.get(`/api/v1/tasks?q=${encodeURIComponent(suffix)}`);
      expect(listRes.status()).toBe(200);
      const listJson = await listRes.json();
      expect(listJson.ok).toBe(true);
      expect(listJson.data.some((t: { id: string }) => t.id === task.id)).toBe(true);

      const patchRes = await request.patch(`/api/v1/tasks/${task.id}`, {
        data: { title: `API Task Updated ${suffix}`, priority: 'urgent' },
      });
      expect(patchRes.status()).toBe(200);
      const patchJson = await patchRes.json();
      expect(patchJson.data.title).toBe(`API Task Updated ${suffix}`);
      expect(patchJson.data.priority).toBe('urgent');

      const moveInProgress = await request.patch(`/api/v1/tasks/${task.id}/status`, {
        data: { status: 'in_progress', position: 1024 },
      });
      expect(moveInProgress.status()).toBe(200);
      const inProgressJson = await moveInProgress.json();
      expect(inProgressJson.data.status).toBe('in_progress');
      expect(inProgressJson.data.position).toBe(1024);

      const moveDone = await request.patch(`/api/v1/tasks/${task.id}/status`, {
        data: { status: 'done' },
      });
      expect(moveDone.status()).toBe(200);
      const doneJson = await moveDone.json();
      expect(doneJson.data.status).toBe('done');
      expect(doneJson.data.completedAt).toBeTruthy();

      const deleteTaskRes = await request.delete(`/api/v1/tasks/${task.id}`);
      expect(deleteTaskRes.status()).toBe(200);
      taskIds.pop();

      const getDeleted = await request.get(`/api/v1/tasks/${task.id}`);
      expect(getDeleted.status()).toBe(404);
    } finally {
      await cleanupEntities(request, { taskIds, projectIds });
    }
  });

  test('Versioned revision rounds, checklist items, and approval workflow', async ({ request }) => {
    const suffix = uniqueSuffix('rev');
    const taskIds: string[] = [];

    try {
      const task = await createTestTask(request, {
        title: `Revision API Task ${suffix}`,
        priority: 'medium',
      });
      taskIds.push(task.id);

      // Submit v1 deliverable round -> task becomes ready_for_review
      const v1Res = await request.post(`/api/v1/tasks/${task.id}/revisions`, {
        data: {
          previewUrl: 'https://staging.example.com/v1',
          summaryChangelog: 'Initial dashboard layout',
        },
      });
      expect(v1Res.status()).toBe(201);
      const v1Json = await v1Res.json();
      expect(v1Json.data.versionNumber).toBe(1);
      expect(v1Json.data.taskStatus).toBe('ready_for_review');
      const v1Id = v1Json.data.id as string;

      // Request revision with initial checklist item
      const decisionRes = await request.patch(`/api/v1/revisions/${v1Id}/decision`, {
        data: {
          decision: 'revision_requested',
          items: [{ content: 'Fix chart axis label', sourceNote: 'Stakeholder note' }],
        },
      });
      expect(decisionRes.status()).toBe(200);
      const decisionJson = await decisionRes.json();
      expect(decisionJson.data.taskStatus).toBe('revision_needed');
      expect(decisionJson.data.addedItems).toHaveLength(1);
      const itemId = decisionJson.data.addedItems[0].id as string;

      // Add another checklist item
      const addItemRes = await request.post(`/api/v1/revisions/${v1Id}/items`, {
        data: { content: 'Add CSV export button' },
      });
      expect(addItemRes.status()).toBe(201);

      // Resolve first checklist item
      const resolveRes = await request.patch(`/api/v1/revisions/${v1Id}/items/${itemId}`, {
        data: { isResolved: true },
      });
      expect(resolveRes.status()).toBe(200);
      const resolveJson = await resolveRes.json();
      expect(resolveJson.data.isResolved).toBe(true);
      expect(resolveJson.data.resolvedAt).toBeTruthy();

      // Submit v2 deliverable round and approve + mark done
      const v2Res = await request.post(`/api/v1/tasks/${task.id}/revisions`, {
        data: {
          previewUrl: 'https://staging.example.com/v2',
          summaryChangelog: 'Fixed chart axis and added CSV export',
        },
      });
      expect(v2Res.status()).toBe(201);
      const v2Json = await v2Res.json();
      expect(v2Json.data.versionNumber).toBe(2);
      const v2Id = v2Json.data.id as string;

      const approveRes = await request.patch(`/api/v1/revisions/${v2Id}/decision`, {
        data: { decision: 'approved', markDone: true },
      });
      expect(approveRes.status()).toBe(200);
      const approveJson = await approveRes.json();
      expect(approveJson.data.taskStatus).toBe('done');
    } finally {
      await cleanupEntities(request, { taskIds });
    }
  });

  test('R2 mock presign-upload, validation guards, presign-download, and delete lifecycle', async ({
    request,
  }) => {
    const suffix = uniqueSuffix('r2');
    const taskIds: string[] = [];

    try {
      const task = await createTestTask(request, { title: `R2 Attachment Task ${suffix}` });
      taskIds.push(task.id);

      const fileBody = Buffer.from(`id,note\n1,Workloop E2E attachment payload ${suffix}\n`, 'utf8');

      const presignRes = await request.post('/api/v1/attachments/presign-upload', {
        data: {
          taskId: task.id,
          filename: 'deliverable-report.csv',
          mimeType: 'text/csv',
          sizeBytes: fileBody.byteLength,
        },
      });
      expect(presignRes.status()).toBe(201);
      const presignJson = await presignRes.json();
      const { attachmentId, uploadUrl } = presignJson.data as {
        attachmentId: string;
        uploadUrl: string;
      };
      expect(uploadUrl).toContain('127.0.0.1');

      // Confirming before PUT should fail with OBJECT_NOT_FOUND
      const missingConfirm = await request.post(`/api/v1/attachments/${attachmentId}/confirm`);
      expect(missingConfirm.status()).toBe(400);
      const missingJson = await missingConfirm.json();
      expect(missingJson.error.code).toBe('OBJECT_NOT_FOUND');

      // Uploading wrong size should fail with SIZE_MISMATCH
      const wrongPut = await request.put(uploadUrl, {
        headers: { 'Content-Type': 'text/csv' },
        data: Buffer.from('short', 'utf8'),
      });
      expect(wrongPut.ok()).toBe(true);

      const mismatchConfirm = await request.post(`/api/v1/attachments/${attachmentId}/confirm`);
      expect(mismatchConfirm.status()).toBe(400);
      const mismatchJson = await mismatchConfirm.json();
      expect(mismatchJson.error.code).toBe('SIZE_MISMATCH');

      // Uploading exact size should confirm cleanly
      const validPut = await request.put(uploadUrl, {
        headers: { 'Content-Type': 'text/csv' },
        data: fileBody,
      });
      expect(validPut.ok()).toBe(true);

      const okConfirm = await request.post(`/api/v1/attachments/${attachmentId}/confirm`);
      expect(okConfirm.status()).toBe(200);
      const okConfirmJson = await okConfirm.json();
      expect(okConfirmJson.data.uploadStatus).toBe('ready');

      // Presign download returns readable bytes from mock R2
      const dlPresign = await request.get(`/api/v1/attachments/${attachmentId}/presign-download`);
      expect(dlPresign.status()).toBe(200);
      const dlJson = await dlPresign.json();
      const dlFile = await request.get(dlJson.data.downloadUrl);
      expect(dlFile.status()).toBe(200);
      expect(await dlFile.text()).toBe(fileBody.toString('utf8'));

      // Delete attachment
      const delRes = await request.delete(`/api/v1/attachments/${attachmentId}`);
      expect(delRes.status()).toBe(200);

      const dlAfterDelete = await request.get(`/api/v1/attachments/${attachmentId}/presign-download`);
      expect(dlAfterDelete.status()).toBe(404);
    } finally {
      await cleanupEntities(request, { taskIds });
    }
  });

  test('Personal API keys enforce scope permissions and interactive-only boundaries', async ({
    request,
  }) => {
    const suffix = uniqueSuffix('key');
    const apiKeyIds: string[] = [];

    try {
      const createKeyRes = await request.post('/api/v1/api-keys', {
        data: {
          name: `E2E Read-Only ${suffix}`,
          scopes: ['tasks:read'],
        },
      });
      expect(createKeyRes.status()).toBe(201);
      const createKeyJson = await createKeyRes.json();
      const token = createKeyJson.data.plaintextToken as string;
      const keyId = createKeyJson.data.apiKey.id as string;
      apiKeyIds.push(keyId);
      expect(token).toMatch(/^wl_live_/);

      // Allowed scope succeeds
      const readRes = await request.get('/api/v1/tasks', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(readRes.status()).toBe(200);

      // Missing write scope returns 403 FORBIDDEN_SCOPE
      const writeRes = await request.post('/api/v1/tasks', {
        headers: { Authorization: `Bearer ${token}` },
        data: { title: 'Should be forbidden' },
      });
      expect(writeRes.status()).toBe(403);
      const writeJson = await writeRes.json();
      expect(writeJson.error.code).toBe('FORBIDDEN_SCOPE');

      // API keys management rejects API key auth (interactive session required)
      const manageRes = await request.get('/api/v1/api-keys', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(manageRes.status()).toBe(403);

      // Bogus API key fails with 401
      const badRes = await request.get('/api/v1/tasks', {
        headers: { Authorization: 'Bearer wl_live_invalid_token_value' },
      });
      expect(badRes.status()).toBe(401);
    } finally {
      await cleanupEntities(request, { apiKeyIds });
    }
  });
});
