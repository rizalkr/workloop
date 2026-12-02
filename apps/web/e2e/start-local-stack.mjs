import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMockR2Server } from './mock-r2-server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, '..');

const e2ePort = String(process.env.E2E_PORT || '3100');
const r2Port = Number(process.env.E2E_R2_PORT || '4100');
const dbUrl =
  process.env.E2E_DATABASE_URL?.trim() ||
  'postgresql://workloop:workloop_dev@127.0.0.1:5435/workloop';

async function main() {
  const mockR2 = await startMockR2Server(r2Port, '127.0.0.1');
  console.log(`[e2e-stack] mock R2 listening at ${mockR2.url}`);

  // Override .env.local values explicitly so E2E never touches live Supabase, R2, Upstash, Resend, or FCM.
  const childEnv = {
    ...process.env,
    NODE_ENV: 'development',
    NEXT_TELEMETRY_DISABLED: '1',
    DATABASE_URL: dbUrl,
    DIRECT_URL: dbUrl,
    NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${e2ePort}`,
    LOCAL_DEV_AUTH: 'true',
    LOCAL_DEV_USER_ID: '00000000-0000-4000-8000-000000000001',
    LOCAL_DEV_USER_EMAIL: 'dev@workloop.local',
    NEXT_PUBLIC_SUPABASE_URL: '',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
    SUPABASE_SERVICE_ROLE_KEY: '',
    SHARE_COOKIE_SECRET: 'e2e-test-share-cookie-secret-32chars!',
    UPSTASH_REDIS_REST_URL: '',
    UPSTASH_REDIS_REST_TOKEN: '',
    R2_ACCOUNT_ID: 'e2e-mock-account',
    R2_ACCESS_KEY_ID: 'e2e-mock-access-key',
    R2_SECRET_ACCESS_KEY: 'e2e-mock-secret-key',
    R2_BUCKET_NAME: 'workloop-e2e-mock',
    R2_ENDPOINT: mockR2.url,
    RESEND_API_KEY: '',
    BREVO_API_KEY: '',
    FCM_PROJECT_ID: '',
    FCM_CLIENT_EMAIL: '',
    FCM_PRIVATE_KEY: '',
    LLM_SERVICE_URL: '',
    CRON_SECRET: 'e2e-cron-secret',
  };

  const nextBin = path.join(webDir, 'node_modules', '.bin', 'next');
  const nextProc = spawn(nextBin, ['dev', '--turbopack', '-H', '127.0.0.1', '-p', e2ePort], {
    cwd: webDir,
    env: childEnv,
    stdio: 'inherit',
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (!nextProc.killed) {
      nextProc.kill(signal);
    }
    await mockR2.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  nextProc.on('exit', async (code) => {
    await mockR2.close();
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error('[e2e-stack] failed to start:', err);
  process.exit(1);
});
