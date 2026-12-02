import { expect, test } from '@playwright/test';
import { isPreviewMode, setEnglishLocale } from '../helpers/api-helpers';

test.describe('Authentication & Recovery Flows', () => {
  test.beforeEach(async ({ page }) => {
    await setEnglishLocale(page);
  });

  if (!isPreviewMode()) {
    test('login and reset-password render local preview mode fallback and /auth/confirm sanitizes redirects', async ({
      page,
      request,
    }) => {
      await page.goto('/');
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('link', { name: 'Open Preview Workspace' })).toBeVisible();

      await page.goto('/login');
      await expect(page.getByRole('heading', { name: 'Workloop' })).toBeVisible();
      await expect(page.getByText('Preview Mode Active')).toBeVisible();

      await page.getByRole('link', { name: 'Open Preview Workspace' }).click();
      await expect(page).toHaveURL(/\/today/);
      await expect(page.getByRole('heading', { name: 'Today & Overdue' })).toBeVisible();

      await page.goto('/reset-password');
      await expect(page.getByRole('heading', { name: 'Workloop' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Open Preview Workspace' })).toBeVisible();

      // Recovery callback redirects safely to /reset-password with no-store
      const recoveryRes = await request.get('/auth/confirm?type=recovery&next=/reset-password', {
        maxRedirects: 0,
      });
      expect(recoveryRes.status()).toBe(307);
      expect(recoveryRes.headers()['location']).toMatch(/\/reset-password$/);
      expect(recoveryRes.headers()['cache-control']).toBe('no-store');

      // Open redirect attempts fall back to /today
      const evilRes = await request.get('/auth/confirm?next=https://evil.example.com', {
        maxRedirects: 0,
      });
      expect(evilRes.status()).toBe(307);
      expect(evilRes.headers()['location']).toMatch(/\/today$/);
    });
  } else {
    test('preview auth pages render sign-in, signup mismatch guard, forgot-password, and invalid reset state', async ({
      browser,
    }) => {
      const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      const page = await context.newPage();
      await setEnglishLocale(page);

      try {
        // Public landing page at / renders without redirecting unauthenticated users
        await page.goto('/');
        await expect(page).toHaveURL(/\/$/);
        await expect(page.getByRole('link', { name: 'Get Started' })).toBeVisible();

        // Unauthenticated workspace visit redirects to /login
        await page.goto('/today');
        await expect(page).toHaveURL(/\/login/);

        await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();

        // Switch to Sign Up and verify password mismatch validation
        await page.getByRole('button', { name: "Don't have an account? Create one" }).click();
        await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
        await page.getByLabel('Email Address').fill('e2e-check@example.com');
        await page.getByLabel('Password', { exact: true }).fill('secret123');
        await page.getByLabel('Confirm Password', { exact: true }).fill('different123');
        await expect(page.getByText('Passwords do not match.')).toBeVisible();

        // Switch to Forgot Password mode
        await page.goto('/login?mode=forgot');
        await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();

        // Expired confirmation banner check
        await page.goto('/login?auth_error=expired');
        await expect(page.getByText(/confirmation link has expired/i)).toBeVisible();

        // Reset password without session shows invalid-session prompt
        await page.goto('/reset-password');
        await expect(page.getByText('Reset link expired or invalid')).toBeVisible();
        await expect(page.getByRole('link', { name: 'Request New Reset Link' })).toBeVisible();
      } finally {
        await context.close();
      }
    });
  }
});
