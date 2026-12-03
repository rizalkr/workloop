import { expect, test } from '@playwright/test';
import {
  cleanupEntities,
  createTestTask,
  hasPreviewCredentials,
  isPreviewMode,
  setEnglishLocale,
  uniqueSuffix,
} from '../helpers/api-helpers';

function getTodayFutureLocalInput(): string {
  const now = new Date();
  const target = new Date(now);
  target.setHours(23, 55, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setTime(now.getTime() + 120_000);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

test.describe('Today, Board & Versioned Revision Flows', () => {
  test.skip(
    isPreviewMode() && !hasPreviewCredentials(),
    'Authenticated E2E flows require preview credentials or Local Docker mode.',
  );

  const createdTaskIds: string[] = [];

  test.beforeEach(async ({ page }) => {
    await setEnglishLocale(page);
  });

  test.afterEach(async ({ request }) => {
    await cleanupEntities(request, { taskIds: createdTaskIds.splice(0) });
  });

  test('create task from Today modal, triage on Board Kanban/List, and mark Done', async ({
    page,
    request,
  }) => {
    const suffix = uniqueSuffix('crud');
    const title = `E2E Today Task ${suffix}`;

    await page.goto('/today');
    await expect(page.getByRole('heading', { name: 'Today & Overdue' })).toBeVisible();

    await page.getByRole('button', { name: /New Task/i }).click();
    const modal = page.getByRole('dialog', { name: 'New Task' });
    await expect(modal).toBeVisible();

    await modal
      .getByPlaceholder('e.g., Prepare Q2 roadmap deck or Fix login redirect')
      .fill(title);
    await modal
      .locator('select', { has: page.locator('option', { hasText: 'High' }) })
      .selectOption('high');
    await modal.locator('input[type="datetime-local"]').fill(getTodayFutureLocalInput());
    await modal
      .getByPlaceholder('Paste chat notes, context, or acceptance details...')
      .fill('Created from Playwright E2E flow');

    const createResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/api/v1/tasks') && res.request().method() === 'POST',
    );
    await modal.getByRole('button', { name: 'Create Task' }).click();
    const createRes = await createResponsePromise;
    expect(createRes.status()).toBe(201);
    const createdJson = await createRes.json();
    createdTaskIds.push(createdJson.data.id as string);

    // Appears on Today and persists across reload
    await expect(page.getByText(title)).toBeVisible();
    await page.reload();
    await expect(page.getByText(title)).toBeVisible();

    // Triage on Board Kanban & List views
    await page.goto('/board');
    await expect(page.getByRole('heading', { name: 'Workspace Board' })).toBeVisible();
    await page.getByPlaceholder('Filter tasks...').fill(title);

    const card = page.locator('[data-board-card="true"]', { hasText: title });
    await expect(card).toBeVisible();

    const moveResPromise = page.waitForResponse(
      (res) => res.url().includes(`/api/v1/tasks/${createdJson.data.id}/status`) && res.request().method() === 'PATCH',
    );
    await card.getByLabel('Move status').selectOption('in_progress');
    expect((await moveResPromise).status()).toBe(200);

    // Switch to List view and mark Done
    await page.getByRole('button', { name: 'List' }).click();
    const row = page.locator('tbody tr', { hasText: title });
    await expect(row).toBeVisible();
    await expect(row.getByText('In Progress')).toBeVisible();

    const doneResPromise = page.waitForResponse(
      (res) => res.url().includes(`/api/v1/tasks/${createdJson.data.id}/status`) && res.request().method() === 'PATCH',
    );
    await row.getByRole('button', { name: 'Done', exact: true }).click();
    expect((await doneResPromise).status()).toBe(200);
    await expect(row.getByText('Done')).toBeVisible();

    // Verify cleanup target exists
    const verifyRes = await request.get(`/api/v1/tasks/${createdJson.data.id}`);
    expect(verifyRes.status()).toBe(200);
    const verifyJson = await verifyRes.json();
    expect(verifyJson.data.status).toBe('done');
  });

  test('submit v1, request revision checklist, upload R2 attachment, resolve, submit v2, and approve', async ({
    page,
    request,
  }) => {
    const suffix = uniqueSuffix('revui');
    const title = `E2E Revision Flow ${suffix}`;
    const task = await createTestTask(request, { title, priority: 'high' });
    createdTaskIds.push(task.id);

    await page.goto('/board');
    await page.getByPlaceholder('Filter tasks...').fill(title);
    await page.getByRole('button', { name: title, exact: true }).click();

    const drawer = page.getByRole('dialog', { name: 'Task details' });
    await expect(drawer).toBeVisible();

    // Create v1
    await drawer.getByRole('button', { name: 'Create v1' }).click();
    await drawer
      .getByPlaceholder('https://... (optional if attaching images/files)')
      .fill('https://staging.example.com/e2e-v1');
    await drawer
      .getByPlaceholder('Summary changelog for this deliverable...')
      .fill('First E2E deliverable build');
    await drawer.getByRole('button', { name: 'Save Round v1' }).click();

    await expect(drawer.getByText('First E2E deliverable build')).toBeVisible();
    await expect(drawer.getByText('Ready for Review').first()).toBeVisible();

    // Request Revision with checklist item
    await drawer.getByRole('button', { name: 'Request Revision' }).click();
    await drawer
      .getByPlaceholder('Optional initial revision item...')
      .fill('Fix mobile hero alignment');
    await drawer.getByRole('button', { name: 'Mark Revision Needed' }).click();

    await expect(drawer.getByText('Revision Needed').first()).toBeVisible();
    const itemCheckbox = drawer.getByLabel('Fix mobile hero alignment');
    await expect(itemCheckbox).not.toBeChecked();

    // Check off checklist item -> banner offers Create v2
    await itemCheckbox.check();
    await expect(itemCheckbox).toBeChecked();
    await expect(
      drawer.getByText('All checklist items in v1 are resolved. Ready to create v2?'),
    ).toBeVisible();

    // Upload attachment via mock R2 (skip only in Preview mode when R2 is disabled)
    if (!isPreviewMode()) {
      const confirmPromise = page.waitForResponse(
        (res) => res.url().includes('/api/v1/attachments/') && res.url().endsWith('/confirm'),
      );
      await drawer.locator('input[type="file"]').first().setInputFiles({
        name: 'e2e-spec-proof.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('item,status\nmobile-hero,verified\n', 'utf8'),
      });
      const confirmRes = await confirmPromise;
      expect(confirmRes.status()).toBe(200);
      await expect(drawer.getByText('e2e-spec-proof.csv').first()).toBeVisible();
    }

    // Create v2 and Approve & Done
    await drawer.getByRole('button', { name: 'Create v2' }).first().click();
    await drawer
      .getByPlaceholder('Summary changelog for this deliverable...')
      .fill('Fixed mobile hero alignment');
    await drawer.getByRole('button', { name: 'Save Round v2' }).click();
    await expect(drawer.getByText('Fixed mobile hero alignment')).toBeVisible();

    await drawer.getByRole('button', { name: 'Approve & Done' }).click();
    await expect(drawer.getByText('Done').first()).toBeVisible();
  });
});
