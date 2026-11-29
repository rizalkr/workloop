-- Workloop Supabase pg_cron + pg_net Scheduler Setup
-- Replace <APP_URL> (e.g. https://workloop.vercel.app) and <CRON_SECRET> before running in Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 1. Poll due task_reminders & overdue alerts every 5 minutes
SELECT cron.unschedule('workloop-reminders-poll')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'workloop-reminders-poll');

SELECT cron.schedule(
  'workloop-reminders-poll',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := '<APP_URL>/api/v1/cron/reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <CRON_SECRET>'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- 2. Daily recurring BI spawner, H-1/H-0 reminders, 7-day auto-archive & morning digest at 07:30 WIB (00:30 UTC)
SELECT cron.unschedule('workloop-daily-digest')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'workloop-daily-digest');

SELECT cron.schedule(
  'workloop-daily-digest',
  '30 0 * * *',
  $$
  SELECT net.http_post(
    url := '<APP_URL>/api/v1/cron/daily-digest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <CRON_SECRET>'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- 3. Cleanup orphan unconfirmed R2 pending uploads older than 24h at 02:00 WIB (19:00 UTC)
SELECT cron.unschedule('workloop-r2-cleanup')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'workloop-r2-cleanup');

SELECT cron.schedule(
  'workloop-r2-cleanup',
  '0 19 * * *',
  $$
  SELECT net.http_post(
    url := '<APP_URL>/api/v1/cron/cleanup-r2',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <CRON_SECRET>'
    ),
    body := '{}'::jsonb
  );
  $$
);
