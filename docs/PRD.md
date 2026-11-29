# PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker

- **Product Name:** Workloop
- **Document Status:** Draft — Locked Specification (Ready for Phase 1 Scaffold)
- **Target Monorepo:** `/home/rizalkurnia/Projects/workloop` (`pnpm` + `Turborepo`)
- **Companion AI Service:** [`todo-ai-service/docs/PRD.md`](file:///home/rizalkurnia/Projects/todo-ai-service/docs/PRD.md) (Adapter: `workloop` on `Qwen/Qwen2.5-7B-Instruct`)
- **Primary Persona:** Web Developer & BI Analyst (personal-first workspace with optional stakeholder share links and Android companion)

---

## 1. Executive Summary, Problem Statement & Core Principles

### 1.1 Problem Statement
A dual-role **Web Developer & BI Analyst** handles two distinct work streams every day:
1. **Web Development:** Bug fixes, feature sprints, staging previews, and multi-round UI/API revisions from managers or stakeholders.
2. **BI Analytics:** Ad-hoc SQL requests, ETL troubleshooting, recurring daily/weekly/monthly KPI dashboard refreshes, and layout/metric revisions in BI tools.

Standard todo apps lack versioned deliverable tracking (`v1`, `v2`, `v3`), structured revision checklists paired with private proof-of-work screenshots, and low-friction stakeholder review without forcing external logins. Conversely, heavy enterprise tools (Jira, Asana) add excessive setup overhead for a solo operator whose briefs arrive via WhatsApp, meetings, or automated pipeline alerts.

### 1.2 Core Product Principles
1. **Personal-First with 1-Click Direct `Mark as Done`:** Revision rounds are strictly **opt-in per task**. Personal tasks, quick bugs, and routine BI jobs can move directly from `backlog` or `in_progress` to `done` in one click. Even on review-tracked tasks, the Owner retains full override authority to `Approve` or `Mark as Done` manually (e.g., after verbal or WhatsApp sign-off).
2. **API-First Contract (`/api/v1/...`):** Next.js PWA (`apps/web`), the future React Native Expo Android app (`apps/mobile`), and user-managed external scripts/CI pipelines all consume the same authenticated REST/SSE endpoints and shared Zod schemas (`packages/shared`).
3. **Private Proof-of-Work Storage:** All deliverable screenshots and exports go directly from the client to a private **Cloudflare R2** bucket (`workloop-attachments`) via short-lived presigned URLs, avoiding server payload limits and public bucket exposure.
4. **Human-in-the-Loop AI with Graceful Degradation:** Workloop integrates a domain fine-tuned Multi-LoRA assistant (`workloop` adapter) for Indonesian/mixed Web Dev & BI brief parsing and revision breakdown. Every mutation uses an editable **Draft Confirmation Card**; if the GPU host is offline, 100% of core Workloop features remain functional.

---

## 2. Core User Flows (Locked)

### Flow 1: Morning Daily Triage (`Today & Overdue`)
1. Owner opens Workloop and lands on **Today & Overdue** (default home view).
2. The Bento summary surfaces three actionable groups plus a compact Web Dev vs. BI workload summary:
   - **Overdue:** Tasks past `due_at` and unresolved `revision_needed` tasks.
   - **Due Today:** Tasks due today (`Asia/Jakarta`, `UTC+7`), including recurring BI tasks automatically spawned by `recurring_rules`.
   - **Needs Revision:** Tasks with open `revision_items`.
3. Owner promotes selected tasks to `in_progress`, ticks off quick tasks via 1-click `Mark as Done`, or switches to the **Kanban / List Board** for full project context.

### Flow 2: Task Capture (3 Entry Channels)
- **Channel A — Manual Quick Add:** Click `+ New Task` (or shortcut), enter title, select project, attach custom tags (e.g., `Web Dev`, `BI`, `Bug`), set priority, optional `due_at`, and optional custom `remind_at`.
- **Channel B — Workloop AI Brief Parsing (Phase 3):** Paste raw WhatsApp/meeting notes into the AI drawer. The assistant resolves context and calls `proposeTaskFromBrief`, rendering an editable **Draft Confirmation Card**. Owner reviews/edits fields and clicks **Confirm & Save**; edits log automatically to `ai_feedback`.
- **Channel C — Stakeholder Project Link (`/p/{token}`):** If a project link has `can_create_request = true`, a manager/stakeholder opens `/p/{token}` (passing optional PIN verification), fills title, description, target date, and optional R2 attachments. The task enters `backlog` tagged with source `stakeholder_link` and triggers an In-App + FCM Push + Email notification to the Owner.

### Flow 3: Execution — Direct Completion vs. Versioned Revision Loop

```mermaid
flowchart LR
    Backlog["backlog / in_progress"] -->|"1-Click Mark as Done (Personal / Direct)"| Done["done (Direct Completion)"]
    Backlog -->|"Submit Deliverable v1 (URL + R2 + Changelog)"| Review["ready_for_review"]
    Review -->|"Solo Mode: Owner logs WhatsApp feedback"| RevNeeded["revision_needed"]
    Review -->|"Share Link /r/{token}: Stakeholder Requests Revision"| RevNeeded
    Review -->|"Owner Manual Override or Stakeholder Approve"| Approved["approved -> done"]
    RevNeeded -->|"Resolve checklist items -> Soft prompt -> Manual Submit v(n+1)"| Review
```

1. **Direct Completion Path:** For any task without formal review needs, Owner clicks **Mark as Done** from the Today view, Kanban card, or Task Detail drawer (`status = 'done'`, `completed_at = now()`).
2. **Versioned Revision Path:**
   - Owner clicks **Submit Deliverable (`v1`)**, enters `preview_url` (staging URL or BI dashboard URL), writes `summary_changelog`, and uploads screenshots/PDF/CSV directly to Cloudflare R2.
   - Task moves to `ready_for_review`.
   - **Solo Mode:** Owner sends the link or drafted message (`draftReviewMessage`) via WhatsApp. Feedback received in chat is entered manually or split via AI (`proposeRevisionItems`) into structured `revision_items`, moving the task to `revision_needed`.
   - **Stakeholder Link Mode:** Owner copies `/r/{token}` (with optional PIN and expiration). The stakeholder views the deliverable without an account and clicks either **Approve** or **Request Revision** (adding checklist items).
   - **Checklist Resolution & Next Version:** Owner checks off each item in `revision_items`. Once 100% of active round items are checked, the UI displays a **non-blocking soft prompt banner** suggesting *"All checklist items resolved — Submit Revision `v{n+1}`?"*. Owner retains manual control and clicks **Submit Revision `v{n+1}`** when ready, preserving `v1`, `v2`, `v3` history as an immutable audit trail.

### Flow 4: Recurring BI Schedule Loop
1. Owner defines a rule in **Recurring Rules** (e.g., `"Weekly KPI Dashboard Refresh"` every Monday `08:00`, or `"Monthly Revenue Reconciliation"` on the `1st` of each month).
2. Supabase `pg_cron` triggers the daily recurring generator at `07:30 Asia/Jakarta` (or within 5 minutes of `next_run_at`).
3. The backend inserts a fresh task into `backlog` (or `Today`), links configured project/tags (e.g., `BI`, `Dashboard`), sets `due_at`, advances `next_run_at`, and dispatches a notification.

### Flow 5: Notifications & Custom Per-Task Reminders
1. **Automatic Triggers:** `H-1` deadline warning, `H-0` morning due digest, overdue alert, recurring task generated, and stakeholder request/revision/approval events.
2. **Custom Reminders:** Owner attaches one or more explicit `remind_at` timestamps on any task (`"Remind me 2 hours before the 15:00 sync"`).
3. Supabase `pg_cron` polls due reminders every `5` minutes via `pg_net` and routes alerts to **In-App Notification Center**, **FCM Push** (Web PWA + Android), and **Resend/Brevo Email** (for critical/overdue/stakeholder events).

### Flow 6: User-Managed Personal API Keys (`Settings -> API Keys`)
1. From **Settings -> API Keys**, Owner clicks **Create API Key**, enters a label (e.g., `"BI Pipeline Alert"`, `"GitHub Actions"`), selects granular scopes (e.g., `tasks:write`, `notifications:read`, or `all`), and picks an expiration (`30d`, `90d`, `1y`, or `never`).
2. The server generates `wl_live_<random>`, displays the full plaintext token **once** for copying, and stores only `key_prefix` + SHA-256 `key_hash`.
3. External CI jobs, Python ETL scripts, or automation workflows call `/api/v1/tasks` with `Authorization: Bearer wl_live_...` to auto-create urgent bug/ETL tasks that immediately trigger push notifications. Keys can be audited (`last_used_at`) and revoked anytime.

### Flow 7: Android Companion Usage Pattern (Phase 4)
1. While Web (`apps/web`) serves as the primary workspace for Kanban triage, SQL/BI notes, and multi-image review, the Expo Android app (`apps/mobile`) optimizes mobile immediacy:
   - Tap an **FCM Push** notification to deep-link straight to the target task or revision checklist.
   - Quick-capture tasks or stakeholder feedback right after leaving a meeting.
   - Upload camera/gallery screenshots directly to Cloudflare R2 using the exact same presigned upload API.

---

## 3. System Architecture & Monorepo Stack

### 3.1 High-Level Architecture

```mermaid
flowchart LR
    Web["Web PWA (apps/web)"] -->|"Cookie / JWT"| Gateway["Workloop API Gateway (/api/v1 on Vercel)"]
    Android["Expo Android (apps/mobile)"] -->|"Bearer JWT"| Gateway
    Ext["External Scripts / BI / CI"] -->|"Bearer wl_live_... Key"| Gateway
    Share["Stakeholders (/p/{token} & /r/{token})"] -->|"Share Token + Optional PIN"| Gateway
    Gateway -->|"Drizzle ORM / RLS"| DB["Supabase PostgreSQL + Auth"]
    Cron["Supabase pg_cron + pg_net"] -->|"5-min Poller & Daily Digest"| Gateway
    Web -->|"Presigned PUT/GET"| R2["Cloudflare R2 (workloop-attachments)"]
    Android -->|"Presigned PUT/GET"| R2
    Gateway -->|"Push Notifications"| FCM["Firebase Cloud Messaging"]
    Gateway -->|"Transactional Email"| Mail["Resend / Brevo"]
    Gateway -->|"SSE + /v1/chat/completions"| GPU["Shared Multi-LoRA Server (vLLM / FastAPI)"]
    GPU -->|"Adapter: workloop"| LoRA["workloop-qwen2.5-7b + portfolio + kosera"]
```

### 3.2 TypeScript Monorepo Layout (`/home/rizalkurnia/Projects/workloop/`)

```text
workloop/
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
├── docs/
│   └── PRD.md                           # This document
├── packages/
│   └── shared/                          # Shared Zod schemas, TS types, enums, API client, date helpers
│       ├── src/
│       │   ├── schemas/                 # Task, revision, tag, attachment, share-link, api-key Zod schemas
│       │   ├── client/                  # Typed fetch wrapper for Web & Expo Android
│       │   └── constants/               # Status workflow, priority levels, API scopes, default tag presets
│       └── package.json
├── apps/
│   ├── web/                             # Next.js App Router + Tailwind v4 + shadcn/ui + PWA + Drizzle + API v1
│   │   ├── src/app/                     # App routes + /p/[token] + /r/[token] + /api/v1/...
│   │   ├── src/db/                      # Drizzle schema, migrations, Supabase client
│   │   ├── src/lib/                     # Auth (JWT + API key + Share token), R2 client, FCM, Mailer, AI gateway
│   │   └── public/                      # PWA manifest + sw.js + firebase-messaging-sw.js
│   └── mobile/                          # Phase 4: React Native (Expo) Android client + FCM + R2 picker
└── .github/
    └── workflows/                       # Lint, typecheck, unit/integration tests
```

### 3.3 Managed Cloud Free-Tier Infrastructure

| Component | Service | Free-Tier Constraint & Architectural Mitigation |
| :--- | :--- | :--- |
| **Web & API Hosting** | Vercel (Hobby) | Serverless body cap `4.5 MB` -> bypassed via Direct-to-R2 presigned `PUT`. Hobby cron runs max `1x/day` -> **never use Vercel Cron for reminders**. |
| **Database, Auth & Scheduler** | Supabase PostgreSQL | Managed Postgres + Auth JWT + `pg_cron` + `pg_net` polling Workloop internal cron endpoints every `5` minutes cleanly without Vercel cron limits. |
| **Object Storage** | Cloudflare R2 | `10 GB` free storage, zero egress fees. Private bucket `workloop-attachments` with strict CORS and short-lived presigned URLs. |
| **Push Notifications** | Firebase Cloud Messaging (FCM) | Free cross-platform push supporting both Web Push (PWA service worker) and native Android push via unified `device_tokens`. |
| **Transactional Email** | Resend (`3,000/mo`) or Brevo (`300/day`) | Used for high-signal alerts (stakeholder actions, overdue escalation, optional review-ready email). |
| **AI Inference** | Shared Multi-LoRA GPU Host | Shared Colab FastAPI tunnel (dev) or persistent `vLLM` (prod) hosting `Qwen/Qwen2.5-7B-Instruct` + `workloop` LoRA (`todo-ai-service`). |

---

## 4. PostgreSQL Data Model (Drizzle ORM + Supabase RLS)

All core tables reside in PostgreSQL with `owner_id uuid NOT NULL REFERENCES auth.users(id)` and Row Level Security (RLS) policies scoping reads/writes strictly to `auth.uid() = owner_id`. Server-side routes authenticating Personal API Keys or Public Share Links enforce `owner_id` / scope filtering explicitly.

### 4.1 Core Task, Tag & Schedule Tables

1. **`projects`**
   - `id` (uuid PK), `owner_id` (uuid, indexed), `name` (text, not null), `slug` (text), `category` (`'web_dev' | 'bi' | 'general'`), `color` (text, hex), `is_archived` (boolean default `false`), `created_at`, `updated_at`.
2. **`tags`** (User-Customizable Tags)
   - `id` (uuid PK), `owner_id` (uuid), `name` (text, not null), `color` (text, hex), `created_at`.
   - `UNIQUE (owner_id, lower(name))`.
   - **Auto-seeded Presets on First Sign-Up:** `Web Dev`, `BI`, `Dashboard`, `Bug`, `Ad-hoc` (all editable/deletable by Owner).
3. **`recurring_rules`**
   - `id` (uuid PK), `owner_id` (uuid), `project_id` (uuid FK -> `projects.id` nullable), `title_template` (text, not null), `description_template` (text), `priority` (`'low' | 'medium' | 'high' | 'urgent'`), `default_tag_ids` (uuid[]), `cadence` (`'daily' | 'weekly' | 'monthly'`), `interval_value` (int default `1`), `days_of_week` (int[] nullable, `0-6`), `day_of_month` (int nullable, `1-31`), `time_of_day` (time default `'08:00:00'`), `timezone` (text default `'Asia/Jakarta'`), `next_run_at` (timestamptz, indexed), `is_active` (boolean default `true`), `created_at`, `updated_at`.
4. **`tasks`**
   - `id` (uuid PK), `owner_id` (uuid), `project_id` (uuid FK nullable), `recurring_rule_id` (uuid FK nullable), `title` (text, not null), `description` (text), `status` (`'backlog' | 'in_progress' | 'ready_for_review' | 'revision_needed' | 'approved' | 'done'`, default `'backlog'`), `priority` (`'low' | 'medium' | 'high' | 'urgent'`, default `'medium'`), `position` (numeric/double precision for Kanban column ordering), `due_at` (timestamptz nullable), `completed_at` (timestamptz nullable), `archived_at` (timestamptz nullable), `source` (`'manual' | 'ai_draft' | 'stakeholder_link' | 'recurring' | 'api_key'`, default `'manual'`), `requester_name` (text nullable), `current_round_number` (int default `0`), `created_at`, `updated_at`.
   - **Indexes:** `(owner_id, status, archived_at)`, `(owner_id, due_at)`, `(project_id, status)`.
   - **7-Day Board Auto-Archive Rule:** Tasks with `status = 'done'` and `completed_at < now() - interval '7 days'` have `archived_at` stamped by the daily maintenance job. Archived tasks drop off active Kanban columns automatically while remaining searchable in **History / Archive**.
5. **`task_tags`**
   - `task_id` (uuid FK -> `tasks.id` on delete cascade), `tag_id` (uuid FK -> `tags.id` on delete cascade), PK `(task_id, tag_id)`.

### 4.2 Versioned Revisions & Private R2 Attachments

6. **`revision_rounds`**
   - `id` (uuid PK), `owner_id` (uuid), `task_id` (uuid FK -> `tasks.id` on delete cascade), `version_number` (int, not null), `preview_url` (text nullable, validated `http:`/`https:` only), `summary_changelog` (text nullable), `decision` (`'pending' | 'revision_requested' | 'approved'`, default `'pending'`), `decided_by` (`'owner' | 'stakeholder'` nullable), `decided_at` (timestamptz nullable), `created_at`, `updated_at`.
   - `UNIQUE (task_id, version_number)`.
7. **`revision_items`**
   - `id` (uuid PK), `owner_id` (uuid), `revision_round_id` (uuid FK -> `revision_rounds.id` on delete cascade), `task_id` (uuid FK -> `tasks.id` on delete cascade), `content` (text, not null), `source_note` (text nullable), `is_resolved` (boolean default `false`), `resolved_at` (timestamptz nullable), `position` (int default `0`), `created_by` (`'owner' | 'stakeholder' | 'ai_draft'`), `created_at`.
8. **`attachments`**
   - `id` (uuid PK), `owner_id` (uuid), `task_id` (uuid FK -> `tasks.id` on delete cascade), `revision_round_id` (uuid FK -> `revision_rounds.id` nullable on delete set null), `uploaded_by` (`'owner' | 'stakeholder'`), `r2_bucket` (text default `'workloop-attachments'`), `r2_key` (text unique, not null), `original_filename` (text, not null), `mime_type` (text, not null), `size_bytes` (bigint, not null), `upload_status` (`'pending' | 'ready' | 'deleted'`, default `'pending'`), `created_at`, `confirmed_at` (timestamptz nullable).

### 4.3 Share Links, Reminders, Notifications & Personal API Keys

9. **`share_links`**
   - `id` (uuid PK), `owner_id` (uuid), `scope` (`'project' | 'task'`), `project_id` (uuid FK nullable), `task_id` (uuid FK nullable), `label` (text nullable), `token_hash` (text unique, not null), `pin_hash` (text nullable), `can_create_request` (boolean default `false`), `can_submit_revision` (boolean default `true`), `expires_at` (timestamptz nullable), `revoked_at` (timestamptz nullable), `last_accessed_at` (timestamptz nullable), `created_at`.
   - Check constraint ensuring `(scope = 'project' AND project_id IS NOT NULL AND task_id IS NULL) OR (scope = 'task' AND task_id IS NOT NULL)`.
10. **`task_reminders`**
    - `id` (uuid PK), `owner_id` (uuid), `task_id` (uuid FK -> `tasks.id` on delete cascade), `kind` (`'custom' | 'h_minus_1' | 'h_zero' | 'overdue'`), `remind_at` (timestamptz, indexed), `channel_push` (boolean default `true`), `channel_email` (boolean default `false`), `sent_at` (timestamptz nullable), `cancelled_at` (timestamptz nullable), `created_at`.
11. **`device_tokens`**
    - `id` (uuid PK), `owner_id` (uuid), `platform` (`'web_fcm' | 'android_fcm'`), `token` (text unique, not null), `device_label` (text nullable), `last_seen_at` (timestamptz), `revoked_at` (timestamptz nullable), `created_at`.
12. **`notifications`**
    - `id` (uuid PK), `owner_id` (uuid), `task_id` (uuid FK nullable on delete set null), `type` (`'reminder' | 'overdue' | 'recurring_spawned' | 'stakeholder_request' | 'stakeholder_revision' | 'stakeholder_approved'`), `title` (text, not null), `body` (text, not null), `deep_link` (text nullable), `dedupe_key` (text unique nullable), `is_read` (boolean default `false`), `read_at` (timestamptz nullable), `created_at`.
13. **`api_keys`**
    - `id` (uuid PK), `owner_id` (uuid), `name` (text, not null), `key_prefix` (text, not null — e.g. `wl_live_8f3a1c`), `key_hash` (text unique, not null — SHA-256), `scopes` (text[], not null), `last_used_at` (timestamptz nullable), `last_used_ip` (inet nullable), `expires_at` (timestamptz nullable), `revoked_at` (timestamptz nullable), `created_at`.

### 4.4 AI Conversation & Feedback Tables

14. **`ai_conversations`**
    - `id` (uuid PK), `owner_id` (uuid), `title` (text), `created_at`, `updated_at`.
15. **`ai_messages`**
    - `id` (uuid PK), `owner_id` (uuid), `conversation_id` (uuid FK -> `ai_conversations.id` on delete cascade), `role` (`'user' | 'assistant' | 'tool'`), `content` (text), `tool_calls_json` (jsonb nullable), `draft_card_json` (jsonb nullable), `created_at`.
16. **`ai_feedback`**
    - `id` (uuid PK), `owner_id` (uuid), `message_id` (uuid FK -> `ai_messages.id` on delete cascade), `prompt_messages_json` (jsonb, not null), `raw_tool_calls_json` (jsonb nullable), `corrected_tool_calls_json` (jsonb nullable), `rating` (`'up' | 'down'` nullable), `notes` (text nullable), `exported_to_sft_at` (timestamptz nullable), `created_at`.

---

## 5. API Contract (`/api/v1/...`), Authentication & Personal API Keys

### 5.1 Unified Auth Middleware
Every `/api/v1/*` route (except `/api/v1/public/*` and `/api/v1/cron/*`) resolves the caller via one unified auth resolver:
1. **Supabase Session Cookie** (`apps/web` SSR & browser requests).
2. **Supabase Bearer JWT** (`Authorization: Bearer eyJ...` for `apps/mobile` Expo Android).
3. **Personal API Key** (`Authorization: Bearer wl_live_...`):
   - Computes SHA-256 of the presented token, looks up `api_keys` where `revoked_at IS NULL` and `(expires_at IS NULL OR expires_at > now())`.
   - Enforces route scope (`all` or specific resource scope), binds `owner_id`, and updates `last_used_at` asynchronously.
4. **Public Share Token (`/api/v1/public/p/:token` & `/api/v1/public/r/:token`):**
   - Validates SHA-256 `token_hash` in `share_links` where `revoked_at IS NULL` and unexpired.
   - If `pin_hash` is set, requires a valid PIN session cookie (issued via `POST /api/v1/public/verify-pin` with strict IP/token brute-force rate limiting, max 5 failed attempts per 15 minutes).
5. **Cron Webhooks (`/api/v1/cron/*`):** Verified via `Authorization: Bearer <CRON_SECRET>` using constant-time comparison (`crypto.timingSafeEqual`).

### 5.2 Personal API Key Scopes
| Scope | Permitted Operations |
| :--- | :--- |
| `tasks:read` | List tasks, inspect task detail, projects, tags, recurring rules |
| `tasks:write` | Create tasks, update fields, transition status (`Mark as Done`), manage reminders |
| `revisions:read` | Read revision rounds, checklists, and presigned download URLs |
| `revisions:write` | Create revision rounds, add/toggle revision checklist items |
| `attachments:write` | Request R2 presigned uploads and confirm uploads |
| `notifications:read` | Read notification inbox and unread counts |
| `all` | Full access to all `/api/v1/*` endpoints except creating/revoking API keys (creating/revoking API keys requires interactive Web/Android session JWT) |

### 5.3 Core API Endpoints

| Domain | Endpoints | Auth Modes |
| :--- | :--- | :--- |
| **Tasks** | `GET/POST /api/v1/tasks`, `GET/PATCH/DELETE /api/v1/tasks/:id`, `PATCH /api/v1/tasks/:id/status` | Session, JWT, API Key |
| **Organization** | `GET/POST/PATCH/DELETE /api/v1/projects`, `/api/v1/tags` | Session, JWT, API Key |
| **Recurring** | `GET/POST/PATCH/DELETE /api/v1/recurring-rules`, `POST /api/v1/recurring-rules/:id/run-now` | Session, JWT, API Key |
| **Revisions** | `GET/POST /api/v1/tasks/:id/revisions`, `PATCH /api/v1/revisions/:id/decision`, `POST/PATCH/DELETE /api/v1/revisions/:id/items/:itemId` | Session, JWT, API Key |
| **Attachments (R2)** | `POST /api/v1/attachments/presign-upload`, `POST /api/v1/attachments/:id/confirm`, `GET /api/v1/attachments/:id/presign-download`, `DELETE /api/v1/attachments/:id` | Session, JWT, API Key |
| **Share Links** | `GET/POST /api/v1/share-links`, `DELETE /api/v1/share-links/:id` | Session, JWT |
| **Public Review** | `POST /api/v1/public/verify-pin`, `GET/POST /api/v1/public/p/:token`, `GET/POST /api/v1/public/r/:token`, `POST /api/v1/public/r/:token/presign-upload` | Share Token (+PIN) |
| **Reminders & Push** | `GET/POST/DELETE /api/v1/tasks/:id/reminders`, `GET/PATCH /api/v1/notifications`, `POST/DELETE /api/v1/device-tokens` | Session, JWT, API Key |
| **API Keys** | `GET/POST /api/v1/api-keys`, `DELETE /api/v1/api-keys/:id` | Session, JWT only |
| **Workloop AI** | `POST /api/v1/ai/chat` (SSE), `GET /api/v1/ai/health`, `POST /api/v1/ai/feedback` | Session, JWT |
| **Docs & Cron** | `GET /api/v1/openapi.json`, `POST /api/v1/cron/reminders`, `POST /api/v1/cron/daily-digest`, `POST /api/v1/cron/cleanup-r2` | Public/Docs, `CRON_SECRET` |

---

## 6. Cloudflare R2 Private Attachment Pipeline

Because Vercel Serverless Functions enforce a `4.5 MB` request body limit and Cloudflare R2 must stay private:

1. **Step 1 — Presign Upload (`POST /api/v1/attachments/presign-upload` or public share equivalent):**
   - Validates `task_id` ownership (or authorized share link), filename sanitization, allowed MIME type (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`, `text/csv`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`), and `size_bytes <= 15 MB`.
   - Inserts a row in `attachments` with `upload_status = 'pending'` and structured key `owners/{owner_id}/tasks/{task_id}/{uuid}-{safe_filename}`.
   - Returns `{ attachmentId, uploadUrl, expiresInSeconds: 300 }` (S3-compatible presigned `PUT` URL bound to `Content-Type` and `Content-Length`).
2. **Step 2 — Direct Client-to-R2 `PUT`:**
   - Web browser or Expo Android uploads bytes directly to `uploadUrl` (R2 bucket CORS allows `PUT`/`GET` from Workloop origin only).
3. **Step 3 — Confirm Upload (`POST /api/v1/attachments/:id/confirm`):**
   - Server performs an R2 `HeadObject` check verifying the object exists and its stored size/type matches; updates `upload_status = 'ready'` and `confirmed_at = now()`.
4. **Step 4 — Private Preview & Download (`GET /api/v1/attachments/:id/presign-download`):**
   - Verifies Owner session/JWT/API Key OR valid Share Link scope matching that task, then issues a **15-minute presigned `GET` URL** (`ResponseContentDisposition: inline` for images/PDF previews).
5. **Orphan Cleanup:**
   - Daily `02:00 Asia/Jakarta` cron queries `attachments` where `upload_status = 'pending'` and `created_at < now() - interval '24 hours'`, deletes any partial R2 objects, and marks records `deleted`.

---

## 7. Notification Engine & Recurring Scheduler

### 7.1 `pg_cron` + `pg_net` Job Schedule

| Job | Schedule (`UTC` / `WIB`) | Target Endpoint | Responsibility |
| :--- | :--- | :--- | :--- |
| `workloop-reminders-poll` | Every `5` minutes | `POST /api/v1/cron/reminders` | Processes due `task_reminders` (`remind_at <= now() AND sent_at IS NULL`) and overdue transitions |
| `workloop-daily-digest` | `00:30 UTC` (`07:30 WIB`) | `POST /api/v1/cron/daily-digest` | Spawns due `recurring_rules`, creates `H-1` / `H-0` reminders, archives `done` tasks older than `7` days, dispatches morning summary |
| `workloop-r2-cleanup` | `19:00 UTC` (`02:00 WIB`) | `POST /api/v1/cron/cleanup-r2` | Removes unconfirmed R2 `pending` uploads older than 24h |

### 7.2 Channel Routing & Idempotency
- Every alert generates an In-App `notifications` record keyed by a deterministic `dedupe_key` (e.g., `h0:{task_id}:2026-11-30`) so retries never double-notify.
- **FCM Push** runs on all enabled notifications across every active `device_tokens` entry (`web_fcm` and `android_fcm`), automatically deactivating tokens flagged `NotRegistered` by FCM.
- **Email (Resend/Brevo)** triggers on: `stakeholder_request`, `stakeholder_revision`, `stakeholder_approved`, `overdue` alerts, and custom reminders where `channel_email = true`.

---

## 8. AI Assistant Integration Contract (`todo-ai-service`)

Workloop connects to the shared GPU endpoint defined in [`todo-ai-service/docs/PRD.md`](file:///home/rizalkurnia/Projects/todo-ai-service/docs/PRD.md):
- **Model Identifier:** `LLM_MODEL_NAME=workloop` (`Qwen/Qwen2.5-7B-Instruct` before Phase 4 LoRA weights finish training).
- **Dynamic System Context Injected Per Request:** Current `Asia/Jakarta` timestamp + day of week, Owner's active `projects` (`{ id, name }`), and Owner's active custom `tags` (`{ name, color }`).
- **Tools (6 total):**
  - **Auto-executed Read Tools (max 2 rounds/turn):** `listTasks`, `getTaskRevisionHistory`, `getWorkloadSummary`.
  - **Interactive Draft Tools (`event: draft_card` over SSE):** `proposeTaskFromBrief`, `proposeRevisionItems`, `draftReviewMessage`.
- **Stream Safety & Feedback Loop:** `/api/v1/ai/chat` buffers initial chunks to suppress raw `<tool_call>` XML tags from appearing in UI. When the Owner edits or rates a Draft Confirmation Card before saving, the UI calls `POST /api/v1/ai/feedback` storing `raw_tool_calls_json` and `corrected_tool_calls_json` for future `sft_v2` QLoRA retraining.
- **Offline Resilience:** `GET /api/v1/ai/health` probes the GPU server with a short timeout; when offline, the AI drawer shows an offline banner while manual workflows remain 100% available.

---

## 9. Visual Design System & UI/UX Specification (Locked)

### 9.1 Aesthetic Direction
- **Style:** **Hybrid Precision Minimal (80% base) + Light Bento Grid (20% on `Today & Overdue`)**.
- **Design Principles:** Clean `1px` hairline borders, consistent `8px` / `12px` radii, restrained elevation without heavy drop shadows, high information density with comfortable breathing room for 8+ hour daily Web Dev & BI workflows.

### 9.2 Color Tokens & Dual Mode
Dual Mode (Light & Dark) follows OS preference (`prefers-color-scheme`) by default with an instant manual theme toggle in the top bar/settings.

| Token Role | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| **App Background** | `#F8FAFC` (Slate 50) | `#090D16` | Page canvas |
| **Surface / Card** | `#FFFFFF` | `#111827` | Bento blocks, Kanban cards, drawers |
| **Elevated Surface** | `#F1F5F9` (Slate 100) | `#1E293B` (Slate 800) | Popovers, active tabs, hover states |
| **Hairline Border** | `#E2E8F0` (Slate 200) | `rgba(148, 163, 184, 0.16)` | Card frames, dividers, inputs |
| **Primary Text** | `#0F172A` (Slate 900) | `#F8FAFC` (Slate 50) | Titles, task names, headings |
| **Muted Text** | `#475569` (Slate 600) | `#94A3B8` (Slate 400) | Metadata, timestamps, subtitles |
| **Primary Accent** | `#4F46E5` (Indigo 600) | `#6366F1` (Indigo 500) | Primary CTAs, active nav, focus rings |
| **Semantic Status** | Red `#DC2626` / Amber `#D97706` / Emerald `#059669` | Red `#F87171` / Amber `#FBBF24` / Emerald `#34D399` | Overdue, `revision_needed`, `approved`/`done` |

### 9.3 Typography
- **UI Sans:** `Inter` or `Plus Jakarta Sans` for crisp Indonesian/English legibility across tables, Kanban cards, and review notes.
- **Technical Mono:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` for revision badges (`v1`, `v2`), dates/countdowns (`H-1`), BI metric counts, and API key prefixes (`wl_live_...`).

### 9.4 Core Screen Inventory (8 Views)
1. **`/today` (Default Home — Bento Grid):** Overdue card, Due Today + recurring BI card, Needs Revision card, and compact Web Dev vs. BI progress block + quick `+ New Task` trigger.
2. **`/board` (Kanban & Compact List Toggle):** Filterable by project, custom tags, priority, due range; 6 columns (`backlog`, `in_progress`, `ready_for_review`, `revision_needed`, `approved`, `done` auto-archived after 7 days) plus `/archive` view.
3. **Task Detail Drawer / Modal:** Title, status switcher + **1-click `Mark as Done`**, custom tags, custom reminders, and **Revision Rounds Timeline (`v1`, `v2`, `v3`)** with `preview_url`, R2 image gallery, checklist items, and soft 100%-complete prompt banner.
4. **`/recurring`:** CRUD manager for daily/weekly/monthly BI schedules with `next_run_at` preview and manual `"Run Now"` trigger.
5. **`/notifications` + Bell Popover:** Unread badge, mark read/all read, deep-links into exact task/revision round.
6. **Workloop AI Slide-over Drawer:** Streaming SSE chat, read tool citations, editable Draft Confirmation Cards, and thumbs up/down feedback.
7. **`/settings`:** Custom Tags manager, Projects manager, Notification/FCM device toggles, Theme toggle, and **Personal API Keys** manager (`wl_live_...` show-once creation + revoke).
8. **Public Share Views (`/p/[token]`, `/r/[token]`):** Branded minimal Slate + Indigo header, PIN unlock gate (when enabled), project request submission form (`/p/[token]`), and deliverable review screen (`/r/[token]`) with Approve / Request Revision actions and private R2 image lightbox.

### 9.5 Implementation Skill Alignment
During Phase 1+ engineering, load the corresponding skills from `~/.gemini/skill-library/INDEX.md`:
- Architecture & Backend: `nextjs-react19-best-practices`, `drizzle-orm-postgres`, `supabase-ssr-rls`.
- Visual & Interaction Craft: `minimal`, `high-end-visual-taste`, `bento`, `saas-dashboard-ux`, `dark-mode-design`, `better-typography`, `tailwind-v4-shadcn-ui`, `design-system-microinteractions`.

---

## 10. Security, Privacy & Non-Functional Requirements

1. **Tenant & Owner Isolation:** Every authenticated query filters by `owner_id` backed by Supabase RLS and verified API Key / JWT context.
2. **Secret & PIN Protection:**
   - High-entropy `api_keys` tokens (`>= 32` random bytes) and `share_links` tokens are stored exclusively as SHA-256 hashes.
   - Optional 4–8 digit Share Link PINs are salted and hashed with `scrypt` (or `bcrypt`/`argon2id`) and protected by per-IP + per-token brute-force rate limiting.
3. **Input & URL Safety:**
   - `preview_url` strictly rejects non-`http:`/`https:` schemes (blocking `javascript:` and `data:` XSS vectors).
   - Cloudflare R2 uploads enforce server-side MIME whitelist, `15 MB` size cap, and `HeadObject` confirmation; private objects never leak raw bucket URLs without presigned signatures.
4. **Performance & PWA Targets:**
   - First-screen `/today` load `< 1.5s` on cached PWA shell; optimistic UI updates on `Mark as Done` and checklist item toggles.
   - Installable Next.js PWA (`manifest.json` + service worker) supporting mobile viewport responsiveness down to `360px` width.

---

## 11. Phased Execution Roadmap

| Phase | Milestone | Key Deliverables & Exit Criteria |
| :--- | :--- | :--- |
| **Phase 1** | **Monorepo Scaffold & Core Web MVP** | `pnpm` + `Turborepo` (`apps/web`, `packages/shared`); Supabase Auth + Drizzle schema + RLS; Precision Minimal + Bento UI (`/today`, `/board`, Task Detail Drawer, 1-click `Mark as Done`); Direct-to-R2 presigned `PUT`/`GET`/`confirm`; **Personal API Keys** (`/api/v1/*` + `/settings`) |
| **Phase 2** | **Revisions, Recurring, Notifications & Share Links** | Versioned Revision Rounds (`v1`, `v2`, checklist + 100%-complete prompt banner); Recurring BI scheduler (`pg_cron` + `pg_net`); Custom per-task reminders + FCM Web Push + Resend/Brevo Email; Project (`/p/[token]`) & Task (`/r/[token]`) share links with optional PIN |
| **Phase 3** | **Workloop AI Gateway (`todo-ai-service`)** | `/api/v1/ai/chat` SSE gateway + `/api/v1/ai/health`; `<tool_call>` suppression; editable Draft Confirmation Cards; `ai_feedback` collection wired to `workloop` Multi-LoRA adapter |
| **Phase 4** | **Android Companion (`apps/mobile`)** | React Native (Expo) app sharing `packages/shared`; Supabase Bearer JWT login; FCM Android deep-linking; quick-add & mobile R2 gallery upload |
| **Phase 5** | **Polish, OpenAPI, E2E & `sft_v2` Flywheel** | `/api/v1/openapi.json` docs for Personal API Key users; Playwright E2E + auth/share-link security suite; `sft_v2` retraining export loop |
