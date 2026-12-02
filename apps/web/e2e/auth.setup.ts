import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test as setup } from '@playwright/test';
import { AUTH_STORAGE_STATE_PATH } from '../playwright.config';
import { hasPreviewCredentials, isPreviewMode, setEnglishLocale } from './helpers/api-helpers';

setup('prepare browser authentication state', async ({ page }) => {
  const statePath = path.resolve(process.cwd(), AUTH_STORAGE_STATE_PATH);
  await fs.mkdir(path.dirname(statePath), { recursive: true });

  if (isPreviewMode() && hasPreviewCredentials()) {
    const email = process.env.E2E_TEST_EMAIL!.trim();
    const password = process.env.E2E_TEST_PASSWORD!;

    await setEnglishLocale(page);
    await page.goto('/login');
    await page.getByLabel('Email Address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign In to Workloop' }).click();
    await expect(page).toHaveURL(/\/today/, { timeout: 20_000 });
    await page.context().storageState({ path: statePath });
    return;
  }

  await fs.writeFile(statePath, JSON.stringify({ cookies: [], origins: [] }, null, 2));
});
