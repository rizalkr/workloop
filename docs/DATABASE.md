# Workloop Database Schema & Operations

Workloop uses **PostgreSQL 16+** (Supabase PostgreSQL in production or local Docker Compose in development) accessed through **Drizzle ORM** (`drizzle-orm/postgres-js`) and `postgres.js`.

---

## 1. Connection & Drizzle Configuration

- **Drizzle Config (`apps/web/drizzle.config.ts`)**:
  - Dialect: `postgresql`
  - Schema entry: `./src/db/schema.ts`
  - Migrations output directory: `./drizzle`
  - CLI connection URL: `process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? ''`
- **Runtime Pool (`apps/web/src/db/index.ts`)**:
  - Uses a `globalThis` singleton (`__workloopPgClient`, `__workloopDb`, `__workloopDbUrl`) to avoid connection exhaustion across Next.js HMR reloads and server chunks.
  - Pool settings: `prepare: false` (required for Supabase Supavisor transaction pooling on port `6543`), `max: 5`, `idle_timeout: 20` seconds, `max_lifetime: 1800` seconds, `connect_timeout: 15` seconds.
- **Enum Strategy**: Domain enums (`status`, `priority`, `cadence`, `decision`, etc.) are stored as `text` columns in PostgreSQL and validated at runtime by Zod schemas in `packages/shared/src/schemas.ts`.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    projects ||--o{ tasks : "has tasks (set null)"
    projects ||--o{ recurring_rules : "has rules (set null)"
    projects ||--o{ share_links : "project shares (cascade)"
    recurring_rules ||--o{ tasks : "spawns tasks (set null)"
    tasks ||--o{ task_tags : "tagged with (cascade)"
    tags ||--o{ task_tags : "applied to (cascade)"
    tasks ||--o{ revision_rounds : "has versions (cascade)"
    tasks ||--o{ revision_items : "has items (cascade)"
    revision_rounds ||--o{ revision_items : "contains items (cascade)"
    tasks ||--o{ attachments : "has files (cascade)"
    revision_rounds ||--o{ attachments : "round proof (set null)"
    tasks ||--o{ share_links : "review shares (cascade)"
    tasks ||--o{ task_reminders : "has reminders (cascade)"
    tasks ||--o{ notifications : "referenced by (set null)"
    ai_conversations ||--o{ ai_messages : "contains (cascade)"
    ai_messages ||--o{ ai_feedback : "evaluated by (cascade)"
```

Independent owner-scoped tables (no foreign keys to other public tables): `device_tokens`, `api_keys`, and `user_ai_settings` (1 row per `owner_id`).

---

## 3. Tables Reference (`apps/web/src/db/schema.ts`)

All **17 tables** are partitioned by `owner_id` (`uuid`, except `task_tags` which inherits ownership from `tasks`).

### 3.1 Core Workspace Tables

#### `projects`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | Supabase `auth.users.id` |
| `name` | `text` | `NOT NULL` | |
| `slug` | `text` | `NOT NULL` | Unique per `(owner_id, slug)` |
| `category` | `text` | `NOT NULL`, default `'general'` | Freeform category (`General`, `Work`, `Client`, etc.) |
| `color` | `text` | `NOT NULL`, default `'#4F46E5'` | 6-digit hex color |
| `is_archived` | `boolean` | `NOT NULL`, default `false` | |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Unique**: `projects_owner_slug_uq(owner_id, slug)`
- **Index**: `projects_owner_idx(owner_id)`

#### `tags`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `name` | `text` | `NOT NULL` | Case-insensitive unique per owner |
| `color` | `text` | `NOT NULL`, default `'#4F46E5'` | |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Unique Index**: `tags_owner_lower_name_uq(owner_id, lower(name))`
- **Index**: `tags_owner_idx(owner_id)`

#### `recurring_rules`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `project_id` | `uuid` | FK -> `projects.id` (`ON DELETE SET NULL`) | |
| `title_template` | `text` | `NOT NULL` | Supports `{{date}}` and `{{month}}` |
| `description_template` | `text` | nullable | Supports `{{date}}` and `{{month}}` |
| `priority` | `text` | `NOT NULL`, default `'medium'` | `low \| medium \| high \| urgent` |
| `default_tag_ids` | `uuid[]` | `NOT NULL`, default `'{}'::uuid[]` | |
| `cadence` | `text` | `NOT NULL` | `daily \| weekly \| monthly` |
| `interval_value` | `integer` | `NOT NULL`, default `1` | `1..365` |
| `days_of_week` | `integer[]` | nullable | `0..6` (Sunday..Saturday) |
| `day_of_month` | `integer` | nullable | `1..31` |
| `time_of_day` | `time` | `NOT NULL`, default `'08:00:00'` | |
| `timezone` | `text` | `NOT NULL`, default `'Asia/Jakarta'` | IANA timezone |
| `next_run_at` | `timestamptz` | `NOT NULL` | Next scheduled UTC execution |
| `is_active` | `boolean` | `NOT NULL`, default `true` | |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |
| `updated_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Indexes**: `recurring_rules_owner_idx(owner_id)`, `recurring_rules_next_run_idx(is_active, next_run_at)`

#### `tasks`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `project_id` | `uuid` | FK -> `projects.id` (`ON DELETE SET NULL`) | |
| `recurring_rule_id` | `uuid` | FK -> `recurring_rules.id` (`ON DELETE SET NULL`) | |
| `title` | `text` | `NOT NULL` | |
| `description` | `text` | nullable | |
| `status` | `text` | `NOT NULL`, default `'backlog'` | `backlog \| in_progress \| ready_for_review \| revision_needed \| approved \| done` |
| `priority` | `text` | `NOT NULL`, default `'medium'` | `low \| medium \| high \| urgent` |
| `position` | `double precision` | `NOT NULL`, default `0` | Ordering key |
| `due_at` | `timestamptz` | nullable | |
| `completed_at` | `timestamptz` | nullable | Set when moved to `done` |
| `archived_at` | `timestamptz` | nullable | Set after 7 days in `done` by daily cron |
| `source` | `text` | `NOT NULL`, default `'manual'` | `manual \| ai_draft \| stakeholder_link \| recurring \| api_key` |
| `requester_name` | `text` | nullable | Set by stakeholder portal or AI brief |
| `current_round_number` | `integer` | `NOT NULL`, default `0` | Latest deliverable version number |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |
| `updated_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Indexes**:
  - `tasks_owner_status_archived_idx(owner_id, status, archived_at)`
  - `tasks_owner_due_idx(owner_id, due_at)`
  - `tasks_project_status_idx(project_id, status)`

#### `task_tags`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `task_id` | `uuid` | PK (composite), FK -> `tasks.id` (`ON DELETE CASCADE`) | |
| `tag_id` | `uuid` | PK (composite), FK -> `tags.id` (`ON DELETE CASCADE`) | |

- **Primary Key**: `(task_id, tag_id)`
- **Index**: `task_tags_tag_idx(tag_id)`

---

### 3.2 Deliverable Revisions & Private Attachments

#### `revision_rounds`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `task_id` | `uuid` | `NOT NULL`, FK -> `tasks.id` (`ON DELETE CASCADE`) | |
| `version_number` | `integer` | `NOT NULL` | Sequential `1, 2, 3...` per task |
| `preview_url` | `text` | nullable | Staging / BI preview URL |
| `summary_changelog` | `text` | nullable | |
| `decision` | `text` | `NOT NULL`, default `'pending'` | `pending \| revision_requested \| approved` |
| `decided_by` | `text` | nullable | `'owner' \| 'stakeholder' \| null` |
| `decided_at` | `timestamptz` | nullable | |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |
| `updated_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Unique**: `revision_rounds_task_version_uq(task_id, version_number)`
- **Index**: `revision_rounds_owner_idx(owner_id)`

#### `revision_items`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `revision_round_id` | `uuid` | `NOT NULL`, FK -> `revision_rounds.id` (`ON DELETE CASCADE`) | |
| `task_id` | `uuid` | `NOT NULL`, FK -> `tasks.id` (`ON DELETE CASCADE`) | |
| `content` | `text` | `NOT NULL` | Checklist item description |
| `source_note` | `text` | nullable | Raw chat snippet / reviewer context |
| `is_resolved` | `boolean` | `NOT NULL`, default `false` | |
| `resolved_at` | `timestamptz` | nullable | |
| `position` | `integer` | `NOT NULL`, default `0` | |
| `created_by` | `text` | `NOT NULL`, default `'owner'` | `'owner' \| 'stakeholder' \| 'ai_draft'` |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Indexes**: `revision_items_round_idx(revision_round_id)`, `revision_items_task_resolved_idx(task_id, is_resolved)`

#### `attachments`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `task_id` | `uuid` | `NOT NULL`, FK -> `tasks.id` (`ON DELETE CASCADE`) | |
| `revision_round_id` | `uuid` | nullable, FK -> `revision_rounds.id` (`ON DELETE SET NULL`) | |
| `uploaded_by` | `text` | `NOT NULL`, default `'owner'` | `'owner' \| 'stakeholder'` |
| `r2_bucket` | `text` | `NOT NULL`, default `'workloop-attachments'` | |
| `r2_key` | `text` | `NOT NULL` | `owners/{ownerId}/tasks/{taskId}/{uuid}-{filename}` |
| `original_filename` | `text` | `NOT NULL` | |
| `mime_type` | `text` | `NOT NULL` | |
| `size_bytes` | `bigint` | `NOT NULL` | Mapped with `{ mode: 'number' }` |
| `upload_status` | `text` | `NOT NULL`, default `'pending'` | `'pending' \| 'ready' \| 'deleted'` |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |
| `confirmed_at` | `timestamptz` | nullable | |

- **Unique**: `attachments_r2_key_uq(r2_key)`
- **Indexes**: `attachments_task_idx(task_id, upload_status)`, `attachments_pending_cleanup_idx(upload_status, created_at)`

---

### 3.3 Sharing, Reminders, Notifications & API Keys

#### `share_links`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `scope` | `text` | `NOT NULL` | `'project' \| 'task'` |
| `project_id` | `uuid` | nullable, FK -> `projects.id` (`ON DELETE CASCADE`) | Required for `scope = 'project'` |
| `task_id` | `uuid` | nullable, FK -> `tasks.id` (`ON DELETE CASCADE`) | Required for `scope = 'task'` |
| `token_hash` | `text` | `NOT NULL` | SHA-256 hex digest of raw token |
| `label` | `text` | nullable | |
| `pin_hash` | `text` | nullable | `scrypt$<salt>$<hash>` |
| `can_create_request` | `boolean` | `NOT NULL`, default `false` | Project portal flag |
| `can_submit_revision` | `boolean` | `NOT NULL`, default `true` | Task review portal flag |
| `expires_at` | `timestamptz` | nullable | |
| `revoked_at` | `timestamptz` | nullable | |
| `last_accessed_at` | `timestamptz` | nullable | |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Unique**: `share_links_token_hash_uq(token_hash)`
- **Check**: `share_links_scope_target_chk`: `(scope = 'project' AND project_id IS NOT NULL AND task_id IS NULL) OR (scope = 'task' AND task_id IS NOT NULL)`
- **Index**: `share_links_owner_idx(owner_id)`

#### `task_reminders`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `task_id` | `uuid` | `NOT NULL`, FK -> `tasks.id` (`ON DELETE CASCADE`) | |
| `kind` | `text` | `NOT NULL`, default `'custom'` | `custom \| h_minus_1 \| h_zero \| overdue` |
| `remind_at` | `timestamptz` | `NOT NULL` | |
| `channel_push` | `boolean` | `NOT NULL`, default `true` | |
| `channel_email` | `boolean` | `NOT NULL`, default `false` | |
| `sent_at` | `timestamptz` | nullable | |
| `cancelled_at` | `timestamptz` | nullable | |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Index**: `task_reminders_due_idx(remind_at, sent_at, cancelled_at)`

#### `device_tokens`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `platform` | `text` | `NOT NULL` | `web_fcm \| android_fcm` |
| `token` | `text` | `NOT NULL` | FCM registration token |
| `device_label` | `text` | nullable | |
| `last_seen_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |
| `revoked_at` | `timestamptz` | nullable | Set on manual revoke or FCM `UNREGISTERED` |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Unique**: `device_tokens_token_uq(token)`
- **Index**: `device_tokens_owner_idx(owner_id)`

#### `notifications`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `task_id` | `uuid` | nullable, FK -> `tasks.id` (`ON DELETE SET NULL`) | |
| `type` | `text` | `NOT NULL` | `reminder \| overdue \| recurring_spawned \| stakeholder_request \| stakeholder_revision \| stakeholder_approved` |
| `title` | `text` | `NOT NULL` | |
| `body` | `text` | `NOT NULL` | |
| `deep_link` | `text` | nullable | e.g., `/today?task=<uuid>` |
| `dedupe_key` | `text` | `NOT NULL` | Enforces idempotent dispatch |
| `is_read` | `boolean` | `NOT NULL`, default `false` | |
| `read_at` | `timestamptz` | nullable | |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Unique**: `notifications_dedupe_uq(dedupe_key)`
- **Index**: `notifications_owner_unread_idx(owner_id, is_read, created_at)`

#### `api_keys`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `name` | `text` | `NOT NULL` | |
| `key_prefix` | `text` | `NOT NULL` | First 14 chars (`wl_live_xxxxxx`) |
| `key_hash` | `text` | `NOT NULL` | SHA-256 hex digest |
| `scopes` | `text[]` | `NOT NULL` | Array of `ApiKeyScope` |
| `last_used_ip` | `inet` | nullable | |
| `last_used_at` | `timestamptz` | nullable | |
| `expires_at` | `timestamptz` | nullable | |
| `revoked_at` | `timestamptz` | nullable | |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Unique**: `api_keys_hash_uq(key_hash)`
- **Index**: `api_keys_owner_idx(owner_id)`

---

### 3.4 AI Conversations, SFT Feedback & BYOK Settings

#### `ai_conversations`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `title` | `text` | `NOT NULL`, default `'New Conversation'` | |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |
| `updated_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Index**: `ai_conversations_owner_idx(owner_id, updated_at)`

#### `ai_messages`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `conversation_id` | `uuid` | `NOT NULL`, FK -> `ai_conversations.id` (`ON DELETE CASCADE`) | |
| `role` | `text` | `NOT NULL` | `user \| assistant \| tool` |
| `content` | `text` | `NOT NULL` | |
| `tool_calls_json` | `jsonb` | nullable | `AiToolCall[]` emitted by assistant |
| `draft_card_json` | `jsonb` | nullable | `AiDraftCardDto[]` attached to message |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Index**: `ai_messages_conv_idx(conversation_id, created_at)`

#### `ai_feedback`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `id` | `uuid` | PK, `defaultRandom()` | |
| `owner_id` | `uuid` | `NOT NULL` | |
| `message_id` | `uuid` | `NOT NULL`, FK -> `ai_messages.id` (`ON DELETE CASCADE`) | |
| `prompt_messages_json` | `jsonb` | `NOT NULL` | Conversation snapshot up to `message_id` |
| `raw_tool_calls_json` | `jsonb` | nullable | Original model tool calls |
| `corrected_tool_calls_json` | `jsonb` | nullable | User-edited draft card parameters |
| `rating` | `text` | nullable | `'up' \| 'down' \| null` |
| `notes` | `text` | nullable | |
| `exported_to_sft_at` | `timestamptz` | nullable | Marks rows exported for LoRA training |
| `created_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

- **Index**: `ai_feedback_owner_idx(owner_id, created_at)`

#### `user_ai_settings`
| Column | Type | Constraints / Default | Notes |
|---|---|---|---|
| `owner_id` | `uuid` | PK | One configuration row per user |
| `active_source` | `text` | `NOT NULL`, default `'server'` | `'server' \| 'byok'` |
| `provider_preset` | `text` | `NOT NULL`, default `'gemini'` | `'gemini' \| 'groq' \| 'openrouter' \| 'custom'` |
| `base_url` | `text` | nullable | Validated HTTPS URL for `custom` preset |
| `model_name` | `text` | `NOT NULL`, default `'gemini-4-hydrogen'` | |
| `api_key_encrypted` | `text` | nullable | `v1:<iv_b64>:<tag_b64>:<ciphertext_b64>` (AES-256-GCM) |
| `api_key_hint` | `text` | nullable | Masked preview (e.g., `AIza••••9xYz`) |
| `updated_at` | `timestamptz` | `NOT NULL`, `defaultNow()` | |

---

## 4. Row-Level Security (`apps/web/src/db/rls.sql`)

Although server routes enforce `owner_id` checks in Drizzle queries, `apps/web/src/db/rls.sql` enables PostgreSQL Row-Level Security across all 17 tables as defense-in-depth for direct Supabase roles (`authenticated`):
- All 16 owner-scoped tables (`projects`, `tags`, `recurring_rules`, `tasks`, `revision_rounds`, `revision_items`, `attachments`, `share_links`, `task_reminders`, `device_tokens`, `notifications`, `api_keys`, `ai_conversations`, `ai_messages`, `ai_feedback`, `user_ai_settings`) define `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies using `(select auth.uid()) = owner_id` (initPlan optimization so `auth.uid()` is evaluated once per statement).
- `task_tags` defines `SELECT`, `INSERT`, and `DELETE` policies checking `EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_id AND t.owner_id = (select auth.uid()))`.

---

## 5. Scheduled Jobs (`apps/web/src/db/pg_cron.sql`)

`apps/web/src/db/pg_cron.sql` configures `pg_cron` + `pg_net` inside Supabase PostgreSQL to invoke the internal cron endpoints with `Authorization: Bearer <CRON_SECRET>`:

| Job Name | Cron (UTC) | Equivalent WIB (UTC+7) | Endpoint | Purpose |
|---|---|---|---|---|
| `workloop-reminders-poll` | `*/5 * * * *` | Every 5 minutes | `POST /api/v1/cron/reminders` | Dispatch due custom/auto reminders and daily overdue alerts |
| `workloop-daily-digest` | `30 0 * * *` | `07:30 WIB` daily | `POST /api/v1/cron/daily-digest` | Spawn recurring tasks, auto-archive done >7d, schedule H-1/H-0, send morning digest |
| `workloop-r2-cleanup` | `0 19 * * *` | `02:00 WIB` daily | `POST /api/v1/cron/cleanup-r2` | Delete stale `pending` attachments >24h from R2 and mark `deleted` |

Before running `pg_cron.sql` in the Supabase SQL Editor, replace the `<YOUR_APP_DOMAIN>` and `<YOUR_CRON_SECRET>` placeholders.

---

## 6. Migrations & Local Dev Seed

### Drizzle CLI Scripts (from workspace root)

```bash
# Push schema directly to PostgreSQL (recommended for local dev / quick sync)
pnpm db:push

# Generate SQL migration files under apps/web/drizzle/
pnpm db:generate

# Apply generated SQL migrations
pnpm db:migrate

# Open Drizzle Studio UI
pnpm db:studio
```

All `db:*` commands load environment variables from `.env.local` (symlinked to `.env` in local development).

### Local Development Seed (`scripts/seed-dev.sql`)

`scripts/seed-dev.sql` is an idempotent (`ON CONFLICT DO NOTHING`) SQL seed targeting the default local dev user (`00000000-0000-4000-8000-000000000001`):
- 2 projects (`Company Web Portal`, `Executive BI Warehouse`)
- 5 tags (`Web Dev`, `BI`, `Dashboard`, `Bug`, `Ad-hoc`)
- 2 recurring rules (weekly KPI dashboard refresh + monthly revenue reconciliation)
- 5 tasks spanning `revision_needed`, `in_progress`, `backlog`, `ready_for_review`, and `done` (archived)
- 2 revision rounds (`v1`, `v2`), 2 revision checklist items, 10 task-tag associations, and 3 sample notifications.
