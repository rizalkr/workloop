import { defineConfig, devices } from '@playwright/test';

const e2ePort = process.env.E2E_PORT || '3100';
const previewBaseUrl = process.env.E2E_BASE_URL?.trim();
const isPreviewMode = process.env.E2E_MODE === 'preview' || Boolean(previewBaseUrl);
const baseURL = previewBaseUrl || `http://127.0.0.1:${e2ePort}`;

export const AUTH_STORAGE_STATE_PATH = 'playwright/.auth/user.json';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: 'api',
      testMatch: /e2e\/api\/.*\.spec\.ts/,
      dependencies: ['setup'],
    },
    {
      name: 'flows',
      testMatch: /e2e\/flows\/.*\.spec\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: AUTH_STORAGE_STATE_PATH,
      },
    },
    {
      name: 'public-security',
      testMatch: /e2e\/public\/.*\.spec\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
      },
    },
  ],
  ...(isPreviewMode
    ? {}
    : {
        webServer: {
          command: 'node ./e2e/start-local-stack.mjs',
          url: `${baseURL}/api/v1/health`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      }),
});
