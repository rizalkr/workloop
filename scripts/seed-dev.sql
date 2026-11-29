-- Idempotent local development seed for Workloop
-- Owner matches default LOCAL_DEV_USER_ID (00000000-0000-4000-8000-000000000001)

INSERT INTO projects (id, owner_id, name, slug, category, color, is_archived)
VALUES
  (
    '00000000-0000-4000-8000-000000000101',
    '00000000-0000-4000-8000-000000000001',
    'Company Web Portal',
    'company-web-portal',
    'web_dev',
    '#4F46E5',
    false
  ),
  (
    '00000000-0000-4000-8000-000000000102',
    '00000000-0000-4000-8000-000000000001',
    'Executive BI Warehouse',
    'executive-bi-warehouse',
    'bi',
    '#0D9488',
    false
  )
ON CONFLICT DO NOTHING;

INSERT INTO tags (id, owner_id, name, color)
VALUES
  ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000001', 'Web Dev', '#4F46E5'),
  ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000001', 'BI', '#0D9488'),
  ('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000001', 'Dashboard', '#0284C7'),
  ('00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000001', 'Bug', '#DC2626'),
  ('00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000001', 'Ad-hoc', '#D97706')
ON CONFLICT DO NOTHING;

INSERT INTO recurring_rules (
  id,
  owner_id,
  project_id,
  title_template,
  description_template,
  priority,
  default_tag_ids,
  cadence,
  interval_value,
  days_of_week,
  day_of_month,
  time_of_day,
  timezone,
  next_run_at,
  is_active
)
VALUES
  (
    '00000000-0000-4000-8000-000000000801',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000102',
    'Weekly KPI Dashboard Refresh ({{date}})',
    'Verify BigQuery scheduled marts and refresh executive Looker cards.',
    'high',
    ARRAY['00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000203']::uuid[],
    'weekly',
    1,
    ARRAY[1]::integer[],
    NULL,
    '08:00:00',
    'Asia/Jakarta',
    NOW() + INTERVAL '18 hours',
    true
  ),
  (
    '00000000-0000-4000-8000-000000000802',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000102',
    'Monthly Revenue Reconciliation ({{month}})',
    'Cross-check ERP net settlement vs warehouse fact_revenue.',
    'urgent',
    ARRAY['00000000-0000-4000-8000-000000000202']::uuid[],
    'monthly',
    1,
    NULL,
    1,
    '08:30:00',
    'Asia/Jakarta',
    NOW() + INTERVAL '48 hours',
    true
  )
ON CONFLICT DO NOTHING;

INSERT INTO tasks (
  id,
  owner_id,
  project_id,
  recurring_rule_id,
  title,
  description,
  status,
  priority,
  position,
  due_at,
  completed_at,
  archived_at,
  source,
  requester_name,
  current_round_number,
  created_at,
  updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000301',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000102',
    NULL,
    'Fix Q4 Sales Margin SQL variance on Looker Executive Board',
    'Manager flagged net margin percentage mismatch between ERP export and Looker KPI card after discount column refactor.',
    'revision_needed',
    'urgent',
    0,
    NOW() - INTERVAL '4 hours',
    NULL,
    NULL,
    'manual',
    'Head of Finance',
    1,
    NOW() - INTERVAL '2 days',
    NOW() - INTERVAL '2 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000302',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000101',
    NULL,
    'Deploy invoice PDF export fix to staging',
    'Patch Puppeteer viewport margin clipping on multi-page customer statements.',
    'in_progress',
    'high',
    1,
    NOW() + INTERVAL '5 hours',
    NULL,
    NULL,
    'manual',
    NULL,
    0,
    NOW() - INTERVAL '1 day',
    NOW() - INTERVAL '1 hour'
  ),
  (
    '00000000-0000-4000-8000-000000000303',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000102',
    '00000000-0000-4000-8000-000000000801',
    'Weekly Retention Cohort Refresh (Routine BI)',
    'Verify BigQuery scheduled query run and check cohort table freshness.',
    'backlog',
    'medium',
    2,
    NOW() + INTERVAL '7 hours',
    NULL,
    NULL,
    'recurring',
    NULL,
    0,
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '2 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000304',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000101',
    NULL,
    'Landing Hero responsive layout update',
    'Updated mobile CTA alignment and image aspect ratio.',
    'ready_for_review',
    'medium',
    3,
    NOW() + INTERVAL '24 hours',
    NULL,
    NULL,
    'manual',
    'Product Lead',
    2,
    NOW() - INTERVAL '4 days',
    NOW() - INTERVAL '6 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000305',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000102',
    NULL,
    'Q3 Ad-hoc Churn CSV Export for Marketing',
    'Delivered CSV extract of inactive accounts older than 90 days.',
    'done',
    'low',
    4,
    NOW() - INTERVAL '10 days',
    NOW() - INTERVAL '9 days',
    NOW() - INTERVAL '2 days',
    'manual',
    'Growth Team',
    0,
    NOW() - INTERVAL '12 days',
    NOW() - INTERVAL '2 days'
  )
ON CONFLICT DO NOTHING;

INSERT INTO task_tags (task_id, tag_id)
VALUES
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000202'),
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000203'),
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000204'),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000201'),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000204'),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000202'),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000203'),
  ('00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000201'),
  ('00000000-0000-4000-8000-000000000305', '00000000-0000-4000-8000-000000000202'),
  ('00000000-0000-4000-8000-000000000305', '00000000-0000-4000-8000-000000000205')
ON CONFLICT DO NOTHING;

INSERT INTO revision_rounds (
  id,
  owner_id,
  task_id,
  version_number,
  preview_url,
  summary_changelog,
  decision,
  decided_by,
  decided_at,
  created_at,
  updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000401',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000301',
    1,
    'https://lookerstudio.google.com/reporting/example-q4-sales',
    'Joined net_discount_amt into fact_sales_margin mart and republished KPI tiles.',
    'revision_requested',
    'owner',
    NOW() - INTERVAL '5 hours',
    NOW() - INTERVAL '1 day',
    NOW() - INTERVAL '5 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000402',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000304',
    2,
    'https://staging.example.com/landing',
    'Adjusted mobile 375px padding and compressed hero asset.',
    'pending',
    NULL,
    NULL,
    NOW() - INTERVAL '6 hours',
    NOW() - INTERVAL '6 hours'
  )
ON CONFLICT DO NOTHING;

INSERT INTO revision_items (
  id,
  owner_id,
  revision_round_id,
  task_id,
  content,
  source_note,
  is_resolved,
  resolved_at,
  position,
  created_by,
  created_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000501',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000401',
    '00000000-0000-4000-8000-000000000301',
    'Exclude inter-branch transfer SKUs from gross revenue denominator',
    'WhatsApp feedback from finance sync',
    true,
    NOW() - INTERVAL '3 hours',
    0,
    'owner',
    NOW() - INTERVAL '5 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000502',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000401',
    '00000000-0000-4000-8000-000000000301',
    'Format MoM variance delta badge in percentage points with 1 decimal',
    NULL,
    false,
    NULL,
    1,
    'owner',
    NOW() - INTERVAL '5 hours'
  )
ON CONFLICT DO NOTHING;

INSERT INTO notifications (
  id,
  owner_id,
  task_id,
  type,
  title,
  body,
  deep_link,
  dedupe_key,
  is_read,
  read_at,
  created_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000901',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000301',
    'overdue',
    'Overdue Task Alert',
    'Fix Q4 Sales Margin SQL variance on Looker Executive Board',
    '/today?task=00000000-0000-4000-8000-000000000301',
    'seed-overdue-301',
    false,
    NULL,
    NOW() - INTERVAL '1 hour'
  ),
  (
    '00000000-0000-4000-8000-000000000902',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000303',
    'recurring_spawned',
    'Recurring BI Task Spawned',
    'Weekly Retention Cohort Refresh (Routine BI)',
    '/today?task=00000000-0000-4000-8000-000000000303',
    'seed-recurring-303',
    false,
    NULL,
    NOW() - INTERVAL '2 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000903',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000304',
    'stakeholder_revision',
    'Product Lead requested revisions on v1',
    'Landing Hero responsive layout update',
    '/today?task=00000000-0000-4000-8000-000000000304',
    'seed-revision-304',
    true,
    NOW() - INTERVAL '4 hours',
    NOW() - INTERVAL '6 hours'
  )
ON CONFLICT DO NOTHING;
