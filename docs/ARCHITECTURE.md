# Workloop Architecture & Subsystems

Workloop is a personal-first task, recurring schedule, and versioned deliverable revision workspace built as a TypeScript monorepo with Next.js App Router, Drizzle ORM, Cloudflare R2, Firebase Cloud Messaging, and an agentic human-in-the-loop AI assistant.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    Owner["Owner Browser / PWA"] --> NextApp["Next.js 15 App Router + /api/v1"]
    Portal["Stakeholder Portals (/p and /r)"] --> NextApp
    ApiClient["CLI / Scripts (wl_live_ API Keys)"] --> NextApp
    Shared["@workloop/shared (Zod + Types)"] --> NextApp
    NextApp --> Pg["PostgreSQL / Supabase + RLS"]
    PgCron["pg_cron + pg_net"] -->|"CRON_SECRET"| NextApp
    NextApp -->|"Presigned PUT/GET"| R2["Cloudflare R2 Private Bucket"]
    Owner -.->|"Direct Upload/Download"| R2
    Portal -.->|"Direct Upload/Download"| R2
    NextApp -->|"HTTP v1 Push"| FCM["Firebase Cloud Messaging"]
    NextApp -->|"Email Alerts"| Mailer["Resend / Brevo"]
    NextApp -->|"Server Gateway or Encrypted BYOK"| AI["OpenAI-Compatible / FastAPI LLM"]
```

---

## 2. Monorepo Layout

```text
workloop/
├── apps/
│   └── web/
│       ├── drizzle.config.ts            # Drizzle ORM PostgreSQL config
│       ├── next.config.ts               # Next.js configuration
│       ├── public/
│       │   ├── manifest.json            # Web App Manifest
│       │   ├── sw.js                    # Service Worker shell
│       │   └── firebase-messaging-sw.js # FCM background push worker
│       └── src/
│           ├── middleware.ts            # Supabase cookie refresh & route guard
│           ├── app/
│           │   ├── page.tsx             # Redirects / -> /today
│           │   ├── login/               # Sign-in / sign-up + preview bypass
│           │   ├── (workspace)/         # Authenticated app shell & 8 views
│           │   ├── p/[token]/           # Public project request portal
│           │   ├── r/[token]/           # Public deliverable review portal
│           │   └── api/v1/              # 44 REST & SSE route handlers
│           ├── components/              # Shell, drawers, modals, palette, i18n
│           ├── db/                      # schema.ts, index.ts, rls.sql, pg_cron.sql
│           └── lib/                     # Auth, R2, recurring, FCM, mailer, AI
├── packages/
│   └── shared/
│       └── src/
│           ├── constants.ts             # Domain enums, limits, BYOK presets
│           ├── schemas.ts               # Shared Zod request/input validators
│           ├── types.ts                 # Shared DTOs and inferred input types
│           └── index.ts                 # Barrel export
├── scripts/
│   └── seed-dev.sql                     # Idempotent local PostgreSQL seed
├── docs/                                # Product, API, DB, Architecture, Deploy docs
├── docker-compose.yml                   # Local PostgreSQL 16 service (port 5435)
├── pnpm-workspace.yaml                  # Workspace definition (apps/*, packages/*)
└── turbo.json                           # Turborepo task pipeline
```

---

## 3. Runtime Operating Modes

Workloop adapts automatically to the configured environment (`apps/web/src/lib/workspace-data.ts` & `apps/web/src/lib/auth.ts`):

1. **Preview Mode (`mode: "preview"`)**:
   - Triggered automatically when `DATABASE_URL` is missing, or when neither Supabase nor `LOCAL_DEV_AUTH` is configured.
   - Middleware passes all routes through without redirecting to `/login`.
   - Bootstraps in-memory demo data (`apps/web/src/lib/demo-data.ts`) for `preview@workloop.local`. Client-side task/project/revision/share mutations work locally in React state; AI chat and BYOK settings indicate that live DB/auth mode is required.
2. **Local Dev Mode (`LOCAL_DEV_AUTH=true`)**:
   - Active only when `NODE_ENV !== 'production'` and Supabase is not configured.
   - Bypasses Supabase Auth and authenticates every interactive request as `LOCAL_DEV_USER_ID` (`00000000-0000-4000-8000-000000000001`), backed by a real PostgreSQL instance (e.g., Docker Compose).
3. **Production / Live Mode**:
   - Uses Supabase Auth (cookies for web UI, Bearer JWT for programmatic clients), PostgreSQL via Supavisor transaction pooling, optional Cloudflare R2, FCM, Resend/Brevo, and Shared AI Gateway / BYOK.

---

## 4. Frontend Views & User Experience

### 4.1 Route Map (`apps/web/src/app/`)

| Route | Access | Purpose |
|---|---|---|
| `/` | Public | Redirects to `/today`. |
| `/login` | Public | Supabase email/password sign-in and sign-up (or preview bypass notice). |
| `/today` | Workspace | Default Bento home: Overdue, Due Today, Needs Revision, Active Projects, and 1-click `Mark as Done`. |
| `/projects` | Workspace | Project portfolio with Active/Archived tabs, search, task progress bars, and full CRUD. |
| `/projects/[id]` | Workspace | Project-scoped stats, List & Kanban toggle, project task creation, and `/p/...` share link generator. |
| `/board` | Workspace | Global 6-column Kanban & Compact List view filtered by search, project, tag, and priority. |
| `/recurring` | Workspace | Recurring schedule rules builder (`daily`/`weekly`/`monthly`), pause/resume, and manual `Run Now`. |
| `/notifications` | Workspace | Notification inbox (`All`/`Unread`) with deep-links into the Task Detail drawer. |
| `/archive` | Workspace | Read-only archive of tasks completed >7 days ago (auto-archived by daily cron). |
| `/settings` | Workspace | 4-tab console: `General` (theme, locale, shortcuts, tags), `Notifications` (FCM push & device tokens), `Sharing` (manage `/p/` and `/r/` links), `Developer` (AI health, BYOK settings, R2 status, Personal API Keys). |
| `/p/[token]` | Public | Stakeholder Project Request Portal with optional PIN gate, recent requests, and up to 5 R2 file attachments. |
| `/r/[token]` | Public | Stakeholder Deliverable Review Portal with optional PIN gate, image lightbox, Approve / Request Revision checklist, and version timeline. |

### 4.2 Global Shell, i18n, Theming & Keyboard System

- **State (`WorkspaceProvider`)**: Loads initial workspace state, handles `?task=<id>` deep-links, registers `/sw.js`, and coordinates optimistic updates across views.
- **Localization (`LocaleProvider`, `apps/web/src/lib/i18n/messages.ts`)**: Supports **Indonesian (`id`, default)** and **English (`en`)**, persisted in `localStorage` (`workloop-locale`) and cookie (`workloop-locale`), with pre-hydration `<html lang>` initialization.
- **Theming (`ThemeProvider`, `globals.css`)**: Supports `system` (default), `light`, and `dark` with anti-FOUC initialization in `app/layout.tsx`, Tailwind CSS v4 tokens, `Inter`, and `JetBrains Mono` (`.mono-num`).
- **Keyboard Shortcuts (`KeyboardProvider`, `CommandPalette`, `ShortcutsHelpModal`)**:
  - `Cmd/Ctrl + K`: Toggle Command Palette (searches Actions, Pages, Active Projects, and Non-archived Tasks).
  - `Cmd/Ctrl + J`: Toggle Workloop AI drawer.
  - `Cmd/Ctrl + Enter`: Submit the closest `<form>` (active in workspace and public share portals).
  - `Esc`: Priority-layered dismissal stack (help modal -> palette -> modals/drawers -> popovers -> blur input).
  - Single-key shortcuts (toggleable in Settings, disabled inside text inputs): `N` (New Task), `P` (New Project), `/` (focus search or open Command Palette), `?` (Shortcuts Help Modal).

---

## 5. Core Subsystems

### 5.1 Task Lifecycle & Versioned Revision Rounds

Tasks follow a dual-track workflow:
1. **Direct Completion**: Any task can be marked `done` in 1 click (`PATCH /api/v1/tasks/{id}/status`), setting `completed_at`.
2. **Versioned Revision Loop**:
   - Submitting a deliverable (`POST /api/v1/tasks/{id}/revisions`) creates an immutable `revision_rounds` entry (`v1`, `v2`, ...) with optional `previewUrl`, `summaryChangelog`, and checklist items, moving the task to `ready_for_review` (or `revision_needed` if items were pre-attached).
   - Stakeholders review via `/r/{token}` (`POST /api/v1/public/r/{token}`) or the owner overrides via `PATCH /api/v1/revisions/{id}/decision`.
   - Checklist items track `is_resolved`, `resolved_at`, `source_note`, and `created_by` (`owner`, `stakeholder`, `ai_draft`).

### 5.2 Cloudflare R2 Private Attachment Lifecycle

All file binaries transfer directly between browser/client and Cloudflare R2 using S3-compatible presigned URLs (`apps/web/src/lib/r2.ts`). Allowed MIME types (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`, `text/csv`, `.xlsx`) and max size (`15 MiB`) are validated before presigning.

```mermaid
sequenceDiagram
    participant Client as "Browser / API Client"
    participant API as "Workloop API (/api/v1)"
    participant R2 as "Cloudflare R2"
    participant DB as "PostgreSQL"

    Client->>API: "POST /attachments/presign-upload (metadata)"
    API->>DB: "Insert attachment (upload_status = 'pending')"
    API-->>Client: "201 { attachmentId, uploadUrl (TTL 300s) }"
    Client->>R2: "PUT uploadUrl (binary + Content-Type)"
    Client->>API: "POST /attachments/{id}/confirm"
    API->>R2: "HeadObject (verify existence + sizeBytes)"
    API->>DB: "Update upload_status = 'ready', confirmed_at = now"
    API-->>Client: "200 AttachmentDto"
```

Unconfirmed `pending` uploads older than 24 hours are purged daily by `POST /api/v1/cron/cleanup-r2`.

### 5.3 Recurring Schedule & Reminder Engine

Implemented in `apps/web/src/lib/recurring.ts` using pure `Intl.DateTimeFormat` timezone calculations (no external date library; default `Asia/Jakarta`):
- Supports `daily`, `weekly` (`daysOfWeek` `0..6`), and `monthly` (clamping `dayOfMonth` to month length) with configurable `intervalValue` and `timeOfDay`.
- Renders `{{date}}` (`YYYY-MM-DD`) and `{{month}}` (`YYYY-MM`) placeholders in the rule's configured timezone.
- Spawns tasks inside a transaction (`status: 'backlog'`, `source: 'recurring'`, attaching owned `defaultTagIds`) and dispatches a deduplicated `recurring_spawned` push notification.
- Daily cron (`POST /api/v1/cron/daily-digest` at 07:30 WIB) also auto-archives tasks `done` for >7 days and creates `h_zero` / `h_minus_1` reminders for open due tasks.

### 5.4 Multi-Channel Notification Dispatcher

Implemented in `apps/web/src/lib/notifications.ts`, `fcm.ts`, and `mailer.ts`:
- **Idempotency**: Every notification uses a unique `dedupe_key` (`ON CONFLICT DO NOTHING`). Duplicate dispatches skip both push and email side effects.
- **FCM HTTP v1 (`fcm.ts`)**: Signs a short-lived RS256 Google OAuth2 service-account JWT (cached with a 60-second refresh buffer) and sends parallel push notifications to active `device_tokens`. Tokens returning `404` or `UNREGISTERED` / `NotRegistered` are automatically revoked (`revoked_at = now`).
- **Transactional Email (`mailer.ts`)**: Supports **Resend** and **Brevo**. Triggered automatically when `sendEmail: true` or when notification `type` is in `EMAIL_ENABLED_TYPES` (`stakeholder_request`, `stakeholder_revision`, `stakeholder_approved`, `overdue`). Resolves recipient from `auth.users.email` with fallback to `WORKLOOP_OWNER_EMAIL`.

### 5.5 Workloop AI Assistant & BYOK Architecture

Implemented across `apps/web/src/lib/ai/`:
- **Dual Provider Routing (`llm-client.ts`, `user-settings.ts`)**:
  - **Shared Server Gateway**: Connects to `LLM_SERVICE_URL` using `openai-compatible` (`/chat/completions`) or `custom-fastapi` (`/chat`), with `503` exponential retry backoff and Google Gemini compatibility handling (`reasoning_effort`, `extra_content` thought-signature preservation).
  - **User BYOK (`user_ai_settings`)**: Supports `gemini`, `groq`, `openrouter`, and `custom` presets. API keys are encrypted at rest with **AES-256-GCM** (`crypto.ts`, `AI_SETTINGS_ENCRYPTION_KEY`). Custom URLs pass strict **SSRF validation** (HTTPS required, no embedded credentials, DNS/IP blocking of loopback, RFC1918, link-local, CGNAT, and cloud metadata ranges).
- **Human-in-the-Loop Tool Calling (`prompts.ts`, `tools.ts`, `stream-utils.ts`)**:
  - Live Asia/Jakarta time, active projects, and owner tags are injected into the system prompt.
  - **Read tools** (`listTasks`, `getTaskRevisionHistory`, `getWorkloadSummary`) return `citation` events.
  - **Draft tools** (`proposeTaskFromBrief`, `proposeRevisionItems`, `draftReviewMessage`) never write to the database; they emit `draft_card` SSE events rendered as editable confirmation cards (`TaskBriefCard`, `RevisionItemsCard`, `ReviewMessageCard`).
  - A stateful XML stream filter (`createToolCallSuppressionFilter`) prevents raw `<tool_call>...</tool_call>` blocks from flickering in streamed markdown output.
  - User edits and ratings on draft cards are captured via `POST /api/v1/ai/feedback` into `ai_feedback` for SFT fine-tuning export.

---

## 6. Security Controls Summary

| Layer | Mechanism |
|---|---|
| Workspace & API Auth | Supabase SSR cookies, Supabase JWT, or `wl_live_` Personal API keys (SHA-256 hashed, scoped, revocable) |
| Interactive Isolation | `requireInteractiveUser()` blocks API keys from managing API keys, share links, or AI settings/chat |
| Tenant Isolation | Explicit `owner_id` scoping in every Drizzle query + PostgreSQL RLS (`rls.sql`) |
| Public Share Portals | 24-byte `base64url` tokens (SHA-256 stored), scrypt-hashed PINs, 12h HMAC-SHA256 `HttpOnly` cookies (fail-closed `SHARE_COOKIE_SECRET` in production), 5-attempt/15-min rate limit (optional Upstash Redis REST for serverless consistency + bounded in-memory fallback) |
| Private Files | Private R2 bucket accessed exclusively via short-lived presigned URLs (300s PUT / 900s GET) + `HeadObject` size verification |
| AI BYOK Keys | AES-256-GCM authenticated encryption at rest + strict DNS/IP SSRF guard for custom endpoints |
| Internal Cron | `Authorization: Bearer <CRON_SECRET>` verified with SHA-256 + `crypto.timingSafeEqual` |
