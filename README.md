# Workloop

**Personal Task, Recurring Schedule & Versioned Deliverable Revision Tracker**

Workloop is an API-first, bilingual (Indonesian & English) personal productivity and stakeholder review workspace built with **Next.js 15 App Router**, **React 19**, **Tailwind CSS v4**, **Drizzle ORM**, **PostgreSQL / Supabase**, and **Cloudflare R2**.

---

## Key Capabilities

- **Today Bento & Multi-View Workspace**: `/today` Bento summary (Overdue, Due Today, Needs Revision, Active Projects), `/board` 6-column Kanban & compact table view, dedicated `/projects` & `/projects/[id]` views, and `/archive` for auto-archived tasks.
- **1-Click Completion & Versioned Revision Rounds**: Mark tasks `done` in one click, or run structured deliverable review rounds (`v1`, `v2`, ...) with preview URLs, changelogs, checklist items (`sourceNote` context), and owner overrides.
- **Zero-Login Stakeholder Portals**: Share project intake portals (`/p/[token]`) and deliverable review portals (`/r/[token]`) with optional scrypt-hashed PINs (12h `HttpOnly` cookies, IP rate-limiting) and direct R2 file attachments.
- **Recurring Schedules & Reminders**: Timezone-aware (`Asia/Jakarta` default) `daily`, `weekly`, and `monthly` rules with `{{date}}` / `{{month}}` placeholders, `Run Now` execution, custom per-task reminders, and automated `pg_cron` digest/overdue polling.
- **Multi-Channel Notifications**: In-app inbox (`/notifications`), Firebase Cloud Messaging (FCM HTTP v1) Web Push with stale-token cleanup, and Resend/Brevo transactional emails.
- **API-First Integration**: Full `/api/v1/*` REST API authenticated via Supabase session/JWT or scoped Personal API Keys (`wl_live_...`).
- **Human-in-the-Loop Workloop AI + BYOK**: Streaming SSE AI drawer with read tools (`listTasks`, `getTaskRevisionHistory`, `getWorkloadSummary`), editable Draft Confirmation Cards (zero automatic DB writes), SFT feedback logging, and AES-256-GCM encrypted user BYOK providers (`Gemini`, `Groq`, `OpenRouter`, or SSRF-guarded `Custom`).
- **Keyboard-First & Themeable UI**: Global Command Palette (`Cmd/Ctrl+K`), AI drawer shortcut (`Cmd/Ctrl+J`), single-key shortcuts (`N`, `P`, `/`, `?`), `system`/`light`/`dark` themes, and Indonesian (`id`) / English (`en`) localization.

---

## Tech Stack & Monorepo Structure

| Package / Path | Stack & Purpose |
|---|---|
| `apps/web` (`@workloop/web`) | Next.js 15.3 (App Router, Turbopack), React 19, Tailwind CSS v4, Drizzle ORM, Supabase SSR, AWS S3 SDK (R2), Firebase Web SDK |
| `packages/shared` (`@workloop/shared`) | Shared domain constants, Zod validation schemas, and TypeScript DTOs |
| `scripts/seed-dev.sql` | Idempotent PostgreSQL seed script for local development |
| `docker-compose.yml` | Local PostgreSQL 16 service on `127.0.0.1:5435` |
| `docs/` | Product, API, Database, Architecture, and Deployment documentation |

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
3. Push the schema, seed sample data, and run the dev server:
   ```bash
   pnpm db:push
   docker exec -i workloop-db psql -U workloop -d workloop < scripts/seed-dev.sql
   pnpm dev
   ```

For Supabase, Cloudflare R2, FCM, Email, and AI Gateway setup, see [Deployment & Environment Guide](docs/DEPLOYMENT.md).

---

## Workspace Scripts

Run from the repository root via Turborepo:

| Script | Description |
|---|---|
| `pnpm dev` | Start Next.js development server with Turbopack |
| `pnpm build` | Build all packages and the Next.js production bundle |
| `pnpm lint` | Run ESLint (`@workloop/web`) and TypeScript checks (`@workloop/shared`) |
| `pnpm typecheck` | Run `tsc --noEmit` across the monorepo |
| `pnpm db:generate` | Generate Drizzle SQL migrations under `apps/web/drizzle/` |
| `pnpm db:migrate` | Apply Drizzle SQL migrations |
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
| [Deployment Guide](docs/DEPLOYMENT.md) | Full environment variable reference, local Docker & production Supabase/R2/FCM/AI setup |
| [Product Requirements (PRD)](docs/PRD.md) | Original product requirements specification |
