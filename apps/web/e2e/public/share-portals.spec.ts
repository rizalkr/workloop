import { expect, test } from '@playwright/test';
import {
  cleanupEntities,
  createRevisionRound,
  createShareLink,
  createTestProject,
  createTestTask,
  isPreviewMode,
  setEnglishLocale,
  uniqueSuffix,
} from '../helpers/api-helpers';

test.describe('Public Share Portals & PIN Security', () => {
  test.skip(isPreviewMode(), 'Public portal seeding and PIN brute-force checks run in Local Docker mode.');

  const shareLinkIds: string[] = [];
  const taskIds: string[] = [];
  const projectIds: string[] = [];

  test.beforeEach(async ({ page }) => {
    await setEnglishLocale(page);
  });

  test.afterEach(async ({ request }) => {
    await cleanupEntities(request, {
      shareLinkIds: shareLinkIds.splice(0),
      taskIds: taskIds.splice(0),
      projectIds: projectIds.splice(0),
    });
  });

  test('/p/[token] enforces PIN gate, accepts stakeholder ticket + R2 upload, and persists', async ({
    page,
    request,
  }) => {
    const suffix = uniqueSuffix('projportal');
    const project = await createTestProject(request, `Portal Project ${suffix}`);
    projectIds.push(project.id);

    const share = await createShareLink(request, {
      scope: 'project',
      projectId: project.id,
      label: `Client Portal ${suffix}`,
      pin: '2468',
      canCreateRequest: true,
    });
    shareLinkIds.push(share.shareLink.id);

    // Unauthenticated API GET reveals only pinRequired metadata, and POST is blocked
    const unauthGet = await request.get(`/api/v1/public/p/${share.plaintextToken}`);
    expect(unauthGet.status()).toBe(200);
    const unauthJson = await unauthGet.json();
    expect(unauthJson.data.pinRequired).toBe(true);
    expect(unauthJson.data.project).toBeUndefined();

    const unauthPost = await request.post(`/api/v1/public/p/${share.plaintextToken}`, {
      data: { title: 'Blocked without PIN', requesterName: 'Mallory' },
    });
    expect(unauthPost.status()).toBe(403);

    // Visit browser portal -> wrong PIN fails -> correct PIN unlocks
    await page.goto(share.sharePath);
    await expect(page.getByText('PIN Required')).toBeVisible();

    await page.getByPlaceholder('Enter PIN...').fill('0000');
    await page.getByRole('button', { name: 'Unlock Portal' }).click();
    await expect(page.getByText(/Incorrect PIN/i)).toBeVisible();

    await page.getByPlaceholder('Enter PIN...').fill('2468');
    await page.getByRole('button', { name: 'Unlock Portal' }).click();
    await expect(page.getByRole('heading', { name: project.name })).toBeVisible();

    // Submit stakeholder ticket with mock R2 attachment
    const ticketTitle = `Stakeholder Ticket ${suffix}`;
    await page.getByPlaceholder('e.g., Head of Finance').fill('Finance Lead');
    await page
      .getByPlaceholder('Brief summary of the ticket, issue, or deliverable...')
      .fill(ticketTitle);
    await page
      .getByPlaceholder('Share context, metrics, links, or reproduction steps...')
      .fill('Please reconcile Q4 column formatting.');

    await page.locator('input[type="file"]').setInputFiles({
      name: 'stakeholder-brief.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('section,note\nQ4,Reconcile formatting\n', 'utf8'),
    });

    const submitPromise = page.waitForResponse(
      (res) => res.url().endsWith(`/api/v1/public/p/${share.plaintextToken}`) && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Submit Ticket' }).click();
    const submitRes = await submitPromise;
    expect(submitRes.status()).toBe(201);
    const createdTicket = await submitRes.json();
    taskIds.push(createdTicket.data.id as string);

    await expect(page.getByText(`Ticket "${ticketTitle}" was submitted to Workloop.`)).toBeVisible();
    await expect(page.getByText(ticketTitle).last()).toBeVisible();

    // Owner API sees created ticket + confirmed attachment
    const detailRes = await request.get(`/api/v1/tasks/${createdTicket.data.id}`);
    expect(detailRes.status()).toBe(200);
    const detailJson = await detailRes.json();
    expect(detailJson.data.source).toBe('stakeholder_link');
    expect(detailJson.data.attachments.some((a: { originalFilename: string }) => a.originalFilename === 'stakeholder-brief.csv')).toBe(true);
  });

  test('/r/[token] supports PIN unlock, reference upload, revision request, approval, and revocation', async ({
    page,
    request,
  }) => {
    const suffix = uniqueSuffix('revportal');
    const task = await createTestTask(request, {
      title: `Deliverable Review ${suffix}`,
      description: 'Public review portal E2E task',
    });
    taskIds.push(task.id);

    await createRevisionRound(request, task.id, {
      previewUrl: 'https://staging.example.com/portal-v1',
      summaryChangelog: 'Initial candidate v1',
    });

    const share = await createShareLink(request, {
      scope: 'task',
      taskId: task.id,
      label: `Review ${suffix}`,
      pin: '1357',
      canSubmitRevision: true,
    });
    shareLinkIds.push(share.shareLink.id);

    await page.goto(share.sharePath);
    await expect(page.getByText('PIN Required')).toBeVisible();
    await page.getByPlaceholder('Enter PIN...').fill('1357');
    await page.getByRole('button', { name: 'Unlock Deliverable' }).click();

    await expect(page.getByRole('heading', { name: task.title })).toBeVisible();
    await expect(page.getByText('Initial candidate v1')).toBeVisible();

    // Upload reference screenshot/file to mock R2
    const confirmPromise = page.waitForResponse(
      (res) => res.url().includes(`/api/v1/public/r/${share.plaintextToken}/attachments/`) && res.url().endsWith('/confirm'),
    );
    await page.locator('input[type="file"]').setInputFiles({
      name: 'review-markup.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('element,issue\nchart,Improve label contrast\n', 'utf8'),
    });
    expect((await confirmPromise).status()).toBe(200);
    await expect(page.getByText('review-markup.csv')).toBeVisible();

    // Submit revision feedback
    await page.getByPlaceholder('e.g., Product Lead').fill('Product Lead');
    await page.getByPlaceholder('Revision item #1...').fill('Adjust chart label contrast');
    await page.getByRole('button', { name: 'Request Revision' }).click();

    await expect(
      page.getByText('Revision feedback submitted. The owner has been notified.'),
    ).toBeVisible();
    await expect(page.getByText('Revision Needed').first()).toBeVisible();
    await expect(page.getByText('Adjust chart label contrast')).toBeVisible();

    // Owner submits v2, then reviewer approves deliverable
    await createRevisionRound(request, task.id, {
      previewUrl: 'https://staging.example.com/portal-v2',
      summaryChangelog: 'Updated chart contrast v2',
    });
    await page.reload();
    await expect(page.getByText('Updated chart contrast v2')).toBeVisible();

    await page.getByRole('button', { name: 'Approve Deliverable' }).click();
    await expect(
      page.getByText('Deliverable approved. The owner has been notified.'),
    ).toBeVisible();
    await expect(page.getByText('Approved').first()).toBeVisible();

    // Revoking link blocks further public access
    const revokeRes = await request.delete(`/api/v1/share-links/${share.shareLink.id}`);
    expect(revokeRes.status()).toBe(200);
    shareLinkIds.pop();

    const afterRevokeApi = await request.get(`/api/v1/public/r/${share.plaintextToken}`);
    expect(afterRevokeApi.status()).toBe(404);

    await page.reload();
    await expect(page.getByText(/invalid, expired, or revoked/i)).toBeVisible();
  });

  test('PIN brute-force rate limiting returns 429 after 5 failures and isolates by IP and scope', async ({
    request,
  }) => {
    const suffix = uniqueSuffix('pinsec');
    const task = await createTestTask(request, { title: `PIN Security Task ${suffix}` });
    taskIds.push(task.id);

    const share = await createShareLink(request, {
      scope: 'task',
      taskId: task.id,
      label: `PIN Guard ${suffix}`,
      pin: '9988',
      canSubmitRevision: false,
    });
    shareLinkIds.push(share.shareLink.id);

    // Cross-scope token check: task token must NOT resolve on /api/v1/public/p/[token]
    const wrongScopeRes = await request.get(`/api/v1/public/p/${share.plaintextToken}`);
    expect(wrongScopeRes.status()).toBe(404);

    const attackerIp = `203.0.113.${(Date.now() % 200) + 10}`;
    const otherIp = `198.51.100.${(Date.now() % 200) + 10}`;

    for (let attempt = 1; attempt <= 5; attempt++) {
      const failRes = await request.post('/api/v1/public/verify-pin', {
        headers: { 'X-Forwarded-For': attackerIp },
        data: { token: share.plaintextToken, pin: '0000' },
      });
      expect(failRes.status()).toBe(401);
      const failJson = await failRes.json();
      expect(failJson.error.code).toBe('INVALID_PIN');
      expect(failJson.error.details.remainingAttempts).toBe(5 - attempt);
    }

    // 6th attempt from blocked IP fails with 429 RATE_LIMITED even with the correct PIN
    const blockedRes = await request.post('/api/v1/public/verify-pin', {
      headers: { 'X-Forwarded-For': attackerIp },
      data: { token: share.plaintextToken, pin: '9988' },
    });
    expect(blockedRes.status()).toBe(429);
    expect(Number(blockedRes.headers()['retry-after'])).toBeGreaterThan(0);
    expect(blockedRes.headers()['set-cookie']).toBeUndefined();
    const blockedJson = await blockedRes.json();
    expect(blockedJson.error.code).toBe('RATE_LIMITED');

    // Different IP is unaffected and succeeds with HttpOnly cookie
    const validRes = await request.post('/api/v1/public/verify-pin', {
      headers: { 'X-Forwarded-For': otherIp },
      data: { token: share.plaintextToken, pin: '9988' },
    });
    expect(validRes.status()).toBe(200);
    const setCookie = validRes.headers()['set-cookie'] ?? '';
    expect(setCookie).toContain('wl_share_pin_');
    expect(setCookie.toLowerCase()).toContain('httponly');
  });
});
