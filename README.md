# Workloop

**Personal Task, Recurring Schedule & Versioned Deliverable Revision Tracker**

[![CI](https://github.com/rizalkr/workloop/actions/workflows/ci.yml/badge.svg)](https://github.com/rizalkr/workloop/actions/workflows/ci.yml)

Workloop is an API-first, bilingual (Indonesian & English) personal productivity and stakeholder review workspace built with **Next.js 15 App Router**, **React 19**, **Tailwind CSS v4**, **Drizzle ORM**, **PostgreSQL / Supabase**, and **Cloudflare R2**.

- **Live Demo**: [workloop.my.id](https://www.workloop.my.id) (hosted live Supabase-backed instance)
- **Local Preview**: Run `pnpm install && pnpm dev` for instant **Zero-Config Preview Mode** with full in-memory demo data (no database or auth setup required)

---

## Product Showcase

### Today & Overdue Bento Dashboard (`/today`)
Daily triage across overdue tasks, routine items, open revision checklists, and active projects with 1-click completion.

![Workloop Today & Overdue Bento Dashboard](docs/images/today-dashboard.png)

### 6-Stage Kanban Workspace Board (`/board`)
Filterable Kanban and compact list view across `Backlog`, `In Progress`, `Ready for Review`, `Revision Needed`, and completion stages with inline priority/status controls.

![Workloop 6-Stage Kanban Board](docs/images/kanban-board.png)

### Task Detail & Versioned Revision Rounds
Structured deliverable tracking (`v1`, `v2`, ...) with changelogs, preview links, owner review actions (`Approve`, `Approve & Done`, `Request Revision`), checklist items with `sourceNote` context, and R2 attachments.

![Workloop Task Detail Drawer and Versioned Revision Rounds](docs/images/task-detail-revisions.png)

### Human-in-the-Loop Workloop AI Drawer
Streaming SSE assistant with read-only workspace tools and editable Draft Confirmation Cards so every database write stays explicitly owner-approved.

![Workloop AI Assistant Drawer](docs/images/ai-assistant.png)

---

## Key Capabilities

- **Today Bento & Multi-View Workspace**: `/today` Bento summary (`Overdue`, `Due Today`, `Needs Revision`, `Active / Done`), `/board` 6-stage Kanban & compact list view, dedicated `/projects` & `/projects/[id]` views, and `/archive` for auto-archived tasks.
- **1-Click Completion & Versioned Revision Rounds**: Mark tasks `done` in one click, or run structured deliverable review rounds (`v1`, `v2`, ...) with preview URLs, changelogs, checklist items (`sourceNote` context), and owner overrides.
- **Zero-Login Stakeholder Portals**: Share project intake portals (`/p/[token]`) and deliverable review portals (`/r/[token]`) with optional scrypt-hashed PINs (12h `HttpOnly` cookies, IP rate-limiting) and direct R2 file attachments.
- **Recurring Schedules & Reminders**: Timezone-aware (`Asia/Jakarta` default) `daily`, `weekly`, and `monthly` rules with `{{date}}` / `{{month}}` placeholders, `Run Now` execution, custom per-task reminders, and automated `pg_cron` digest/overdue polling.
- **Multi-Channel Notifications**: In-app inbox (`/notifications`), Firebase Cloud Messaging (FCM HTTP v1) Web Push with stale-token cleanup, and Resend/Brevo transactional emails.
- **API-First Integration**: Full `/api/v1/*` REST API authenticated via Supabase session/JWT or scoped Personal API Keys (`wl_live_...`).
- **Human-in-the-Loop Workloop AI + BYOK**: Streaming SSE AI drawer with read tools (`listTasks`, `getTaskRevisionHistory`, `getWorkloadSummary`), editable Draft Confirmation Cards (zero automatic DB writes), SFT feedback logging, and AES-256-GCM encrypted user BYOK providers (`Gemini`, `Groq`, `OpenRouter`, or SSRF-guarded `Custom`).
- **Keyboard-First & Themeable UI**: Global Command Palette (`Cmd/Ctrl+K`), AI drawer shortcut (`Cmd/Ctrl+J`), single-key shortcuts (`N`, `P`, `/`, `?`), `system`/`light`/`dark` themes, and Indonesian (`id`) / English (`en`) localization.

---

## Engineering Highlights & Trade-offs

- **Fail-Closed Share Portal Auth & Hybrid Serverless Rate Limiting**: Share links use 24-byte `base64url` tokens (stored as SHA-256 digests), scrypt-hashed PINs, and 12-hour HMAC-SHA256 `HttpOnly` cookies backed by a fail-closed `SHARE_COOKIE_SECRET` in production (`>=16` chars, no fallback to `DATABASE_URL` or `CRON_SECRET`). Brute-force protection (`5` attempts / `15` minutes) supports zero-dependency Upstash Redis REST pipelines (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) with automatic fallback to a bounded (`5,000`-entry) in-memory map. *Trade-off*: requires no external Redis for local development while maintaining cross-instance enforcement on serverless deployments.
- **Direct-to-R2 Presigned Attachment Pipeline**: Browser and stakeholder portal uploads transfer binaries directly to a private Cloudflare R2 bucket using 300s presigned `PUT` URLs (`900s` presigned `GET` downloads), followed by server-side `HeadObject` size verification and daily cron cleanup (`POST /api/v1/cron/cleanup-r2`) for unconfirmed uploads. *Trade-off*: avoids Next.js/serverless payload and timeout bottlenecks at the cost of a two-step presign-then-confirm flow.
- **Human-in-the-Loop AI with AES-256-GCM BYOK & SSRF Guard**: AI draft tools emit SSE `draft_card` events rendered as editable confirmation cards instead of mutating database state directly, wrapped in a stateful XML `<tool_call>` suppression filter and paired with SFT feedback capture (`POST /api/v1/ai/feedback`). User BYOK keys are encrypted at rest with AES-256-GCM, and custom provider endpoints must pass HTTPS and DNS/IP SSRF validation. *Trade-off*: adds an explicit confirmation step in exchange for predictable data integrity.
- **Zero-Dependency Native Test Runner & Fast-Fail CI**: Unit tests run on Node 22's built-in `node:test` and `node:assert/strict` using a lightweight `module.registerHooks` TypeScript/alias loader (`apps/web/scripts/test-loader.mjs`), covering critical security and domain logic (`crypto`, `api-keys`, `share-links`, `recurring`, `stream-utils`). GitHub Actions (`.github/workflows/ci.yml`) gates PRs on `typecheck`, `lint`, `test`, and `build`. *Trade-off*: fast CI with zero extra test-runner dependencies; full browser E2E tests are intentionally deferred.
- **Dual-Mode Runtime, Versioned Migrations & Modular Frontend**: A single codebase adapts across Preview Mode, Local Docker Dev Mode, and Production Supabase + RLS Mode. Schema evolution is tracked via versioned Drizzle SQL migrations (`apps/web/drizzle/0000_init_schema.sql`), while complex UI modules are split into focused domain hooks and components (`components/workspace/`, `components/task-detail/`, `components/settings/`) without barrel re-exports. *Trade-off*: preserves clean tree-shaking and maintainable diffs without over-engineering micro-frontends.
- **Single-Owner Workspace Model**: Data isolation combines explicit `owner_id` query scoping, PostgreSQL RLS (`rls.sql`), and `requireInteractiveUser()` separation between interactive browser sessions and scoped `wl_live_` API keys. *Trade-off*: intentionally omits multi-tenant org/RBAC complexity to optimize solo builder speed and zero-login external reviews.

---

## Tech Stack & Monorepo Structure

| Package / Path | Stack & Purpose |
|---|---|
| `apps/web` (`@workloop/web`) | Next.js 15.3 (App Router, Turbopack), React 19, Tailwind CSS v4, Drizzle ORM, versioned SQL migrations (`apps/web/drizzle/`), `node:test` unit suite (`scripts/test-loader.mjs`), Supabase SSR, AWS S3 SDK (R2), Firebase Web SDK |
| `packages/shared` (`@workloop/shared`) | Shared domain constants, Zod validation schemas, and TypeScript DTOs |
| `.github/workflows/ci.yml` | GitHub Actions workflow running `typecheck`, `lint`, `test`, and `build` |
| `scripts/seed-dev.sql` | Idempotent PostgreSQL seed script for local development |
| `docker-compose.yml` | Local PostgreSQL 16 service on `127.0.0.1:5435` |
| `docs/` | Product, API, Database, Architecture, Deployment guides, and UI screenshots (`docs/images/`) |

---

## Quickstart

### Option A: Zero-Config Preview Mode

Runs immediately with full in-memory demo data (no database or auth setup required):

```bash
pnpm install
pnpm dev
```

Visit `http://localhost:3000`.

### Option B: Local PostgreSQL (Docker Compose)

1. Install dependencies and start PostgreSQL 16:
   ```bash
   pnpm install
   docker compose up -d
   ```
2. Create `.env` from `.env.example` (and `.env.local -> .env`), setting:
   ```env
   DATABASE_URL=postgresql://workloop:workloop_dev@127.0.0.1:5435/workloop
   DIRECT_URL=postgresql://workloop:workloop_dev@127.0.0.1:5435/workloop
   LOCAL_DEV_AUTH=true
   ```
3. Apply migrations (or push the schema directly), seed sample data, and run the dev server:
   ```bash
   pnpm db:migrate
   docker exec -i workloop-db psql -U workloop -d workloop < scripts/seed-dev.sql
   pnpm dev
   ```

For Supabase, Cloudflare R2, Upstash Redis rate limiting, FCM, Email, and AI Gateway setup, see [Deployment & Environment Guide](docs/DEPLOYMENT.md).

---

## Workspace Scripts

Run from the repository root via Turborepo:

| Script | Description |
|---|---|
| `pnpm dev` | Start Next.js development server with Turbopack |
| `pnpm build` | Build all packages and the Next.js production bundle |
| `pnpm lint` | Run ESLint (`@workloop/web`) and TypeScript checks (`@workloop/shared`) |
| `pnpm typecheck` | Run `tsc --noEmit` across the monorepo |
| `pnpm test` | Run unit tests across `apps/web` using Node's built-in `node:test` runner |
| `pnpm db:generate` | Generate Drizzle SQL migrations under `apps/web/drizzle/` |
| `pnpm db:migrate` | Apply versioned Drizzle SQL migrations |
| `pnpm db:push` | Push Drizzle schema directly to PostgreSQL |
| `pnpm db:studio` | Launch Drizzle Studio |

---

## API Overview

All endpoints live under `/api/v1` and return a consistent JSON envelope:

```json
{ "ok": true, "data": {} }
```

Create a scoped Personal API Key (`wl_live_...`) in **Settings -> Developer** and call the API directly:

```bash
curl -sS -X POST "http://localhost:3000/api/v1/tasks" \
  -H "Authorization: Bearer wl_live_your_token" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Publish weekly KPI report",
    "priority": "high",
    "dueAt": "2026-12-02T17:00:00+07:00"
  }'
```

See [REST & SSE API Reference](docs/API.md) for all **44 route files (66 endpoints)**, authentication modes, scopes, SSE streaming events, error codes, and cURL workflows.

---

## Documentation

| Document | Contents |
|---|---|
| [API Reference](docs/API.md) | Complete `/api/v1/*` endpoint specs, auth, scopes, SSE protocol, error codes, and cURL examples |
| [Architecture Guide](docs/ARCHITECTURE.md) | System diagram, monorepo structure, frontend routes, R2/recurring/notification/AI subsystems, and security model |
| [Database Reference](docs/DATABASE.md) | ERD, all 17 Drizzle PostgreSQL tables, indexes, RLS policies, `pg_cron` jobs, and migrations |
| [Deployment Guide](docs/DEPLOYMENT.md) | Full environment variable reference, local Docker & production Supabase/R2/Upstash/FCM/AI setup |
| [Product Requirements (PRD)](docs/PRD.md) | Original product requirements specification |
