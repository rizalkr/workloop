# Workloop Deployment & Environment Guide

This guide covers all environment variables, local development setups, external service integrations (Supabase, Cloudflare R2, Firebase Cloud Messaging, Resend/Brevo, AI Gateway & BYOK), and production deployment verification.

---

## 1. Prerequisites

- **Node.js**: `>= 22.0.0`
- **pnpm**: `12.23.0` (`packageManager` in root `package.json`)
- **Docker** (optional): for running PostgreSQL 16 locally via `docker-compose.yml`

Install workspace dependencies from the repository root:

```bash
pnpm install
```

---

## 2. Environment Variables Reference

Copy `.env.example` to `.env` (and symlink `.env.local -> .env` if using Drizzle CLI scripts from `apps/web`):

```bash
cp .env.example .env
ln -sf .env .env.local
```

### 2.1 App & Database

| Variable | Required | Default | Description |
|---|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Recommended | `http://localhost:3000` | Public base URL used for notification deep-links and emails. |
| `DATABASE_URL` | Live mode | — | PostgreSQL connection URI. In Supabase, use the IPv4 **Transaction Pooler** URI (port `6543`, `?pgbouncer=true` optional; `prepare: false` is set in code). |
| `DIRECT_URL` | Migrations | `DATABASE_URL` | Direct/Session Pooler URI (port `5432`) used by `drizzle-kit` CLI commands. |

### 2.2 Authentication (Supabase or Local Dev Auth)

| Variable | Required | Default | Description |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase mode | — | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase mode | — | Modern Supabase publishable key (`sb_publishable_...`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Legacy fallback | — | Legacy Supabase anon key (used if publishable key is unset). |
| `LOCAL_DEV_AUTH` | Local DB only | `false` | Set `true` in non-production when Supabase is unconfigured to enable single-user local dev auth. |
| `LOCAL_DEV_USER_ID` | Optional | `00000000-0000-4000-8000-000000000001` | UUID used for `owner_id` in Local Dev Auth mode (matches `scripts/seed-dev.sql`). |
| `LOCAL_DEV_USER_EMAIL` | Optional | `dev@workloop.local` | Display email in sidebar when `LOCAL_DEV_AUTH=true`. |

### 2.3 Cloudflare R2 (Private Attachments)

| Variable | Required | Default | Description |
|---|---|---|---|
| `R2_ACCOUNT_ID` | For R2 | — | Cloudflare account ID (`https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`). |
| `R2_ACCESS_KEY_ID` | For R2 | — | R2 S3 API token access key ID. |
| `R2_SECRET_ACCESS_KEY` | For R2 | — | R2 S3 API token secret access key. |
| `R2_BUCKET_NAME` | Optional | `workloop-attachments` | Private R2 bucket name. |

### 2.4 Cron & Public Share Link Security

| Variable | Required | Default | Description |
|---|---|---|---|
| `CRON_SECRET` | Production | — | Bearer secret protecting `POST /api/v1/cron/*` endpoints. |
| `SHARE_COOKIE_SECRET` | Production (`>= 16` chars) | Ephemeral random secret in non-production (`NODE_ENV !== 'production'`) | HMAC-SHA256 signing secret for `wl_share_pin_*` cookies. Fails closed in production when missing or shorter than 16 characters. |
| `UPSTASH_REDIS_REST_URL` | Optional | — | Upstash Redis REST endpoint for distributed PIN rate limiting across serverless instances. Falls back to bounded per-isolate memory when unset. |
| `UPSTASH_REDIS_REST_TOKEN` | Optional | — | Upstash Redis REST Bearer token paired with `UPSTASH_REDIS_REST_URL`. |

### 2.5 Firebase Cloud Messaging (Web Push)

| Variable | Required | Default | Description |
|---|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Web Push | — | Firebase web app API key. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Web Push | — | Firebase auth domain. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Web Push | — | Firebase project ID. |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Web Push | — | Firebase storage bucket. |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Web Push | — | Firebase Cloud Messaging sender ID. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Web Push | — | Firebase web app ID. |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Web Push | — | Web Push certificate VAPID public key. |
| `FCM_PROJECT_ID` | Server Push | — | GCP/Firebase project ID for FCM HTTP v1 API. |
| `FCM_CLIENT_EMAIL` | Server Push | — | Service account client email (`firebase-adminsdk-...`). |
| `FCM_PRIVATE_KEY` | Server Push | — | Service account RSA private key (`\n` escapes are normalized automatically). |

### 2.6 Transactional Email (Resend or Brevo)

| Variable | Required | Default | Description |
|---|---|---|---|
| `EMAIL_PROVIDER` | Optional | `resend` | Preferred email provider (`resend` or `brevo`). Falls back automatically if the selected provider's key is unset. |
| `RESEND_API_KEY` | Resend | — | Resend API key (`re_...`). |
| `BREVO_API_KEY` | Brevo | — | Brevo transactional email API key. |
| `EMAIL_FROM` | Optional | `notifications@workloop.local` | Verified sender email address. |
| `EMAIL_FROM_NAME` | Optional | `Workloop` | Sender display name. |
| `WORKLOOP_OWNER_EMAIL` | Optional | — | Fallback recipient if the DB connection cannot read `auth.users.email`. |

### 2.7 AI Gateway & BYOK Encryption

| Variable | Required | Default | Description |
|---|---|---|---|
| `LLM_PROVIDER` | Optional | `openai-compatible` | `openai-compatible` (or `custom-fastapi` / `colab-fastapi` / `fastapi`). |
| `LLM_SERVICE_URL` | Shared AI | — | Base URL of the shared LLM gateway (e.g., vLLM, OpenRouter, Gemini OpenAI endpoint, or FastAPI LoRA server). |
| `LLM_MODEL_NAME` | Optional | `workloop` | Default model/adapter name sent to the shared gateway. |
| `LLM_API_KEY` | Shared AI | Fallback: `AI_API_KEY` | API key for the shared LLM gateway (optional if gateway is unauthenticated). |
| `LLM_SKIP_HEALTH_PROBE` | Optional | `false` | Set `true` for serverless/cold-start GPUs so `/api/v1/ai/health` returns `standby` instead of actively probing `/models`. |
| `AI_SETTINGS_ENCRYPTION_KEY` | For BYOK | — | Symmetric AES-256-GCM key (`>= 16` chars; recommended 64-char hex via `openssl rand -hex 32`). |

### 2.8 Production Observability & Ops Alerting

| Variable | Required | Default | Description |
|---|---|---|---|
| `SENTRY_DSN` | Optional | — | Sentry DSN (`https://<publicKey>@<host>/<projectId>`) for zero-dependency Sentry Envelope error reporting from `instrumentation.ts`, cron jobs, FCM, and mailer failures. |
| `SENTRY_ENVIRONMENT` | Optional | `NODE_ENV` | Environment label sent in Sentry error envelopes. |
| `SENTRY_RELEASE` | Optional | — | Release/commit SHA tag sent in Sentry error envelopes. |
| `OPS_ALERT_WEBHOOK_URL` | Optional | — | HTTPS Slack/Discord/generic webhook URL for throttled cron, FCM, R2, and email failure alerts. |
| `OPS_ALERT_EMAIL` | Optional | — | Ops recipient email for non-email-channel failure alerts (requires Resend/Brevo configured). |
| `OPS_ALERT_COOLDOWN_MS` | Optional | `900000` | Per-channel/key alert throttle window in milliseconds (`15` minutes default). |

### 2.9 AI SFT v2 Training Export

Export unexported `ai_feedback` rows (`exported_to_sft_at IS NULL`) to OpenAI SFT v2 JSONL format and stamp `exported_to_sft_at`:

```bash
# CLI export (writes JSONL and stamps exported rows; add --dry-run to preview without stamping)
pnpm sft:export --out ./exports/workloop-sft-v2.jsonl --limit 200
```

Or via HTTP: `POST /api/v1/ai/feedback/export` (authenticated with interactive session/JWT or `Authorization: Bearer $CRON_SECRET`).

---

## 3. Setup Modes

### 3.1 Zero-Config Preview Mode

Start the UI immediately without PostgreSQL or Supabase credentials:

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000` (redirects to `/today`). The app runs in `preview` mode using in-memory demo data.

### 3.2 Local PostgreSQL + `LOCAL_DEV_AUTH` (Docker Compose)

1. Start PostgreSQL 16 (bound to `127.0.0.1:5435`):
   ```bash
   docker compose up -d
   ```
2. Configure `.env` (and `.env.local` symlink):
   ```env
   DATABASE_URL=postgresql://workloop:workloop_dev@127.0.0.1:5435/workloop
   DIRECT_URL=postgresql://workloop:workloop_dev@127.0.0.1:5435/workloop
   LOCAL_DEV_AUTH=true
   LOCAL_DEV_USER_ID=00000000-0000-4000-8000-000000000001
   LOCAL_DEV_USER_EMAIL=dev@workloop.local
   CRON_SECRET=local-dev-cron-secret
   SHARE_COOKIE_SECRET=local-dev-share-secret
   AI_SETTINGS_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
   ```
3. Push the Drizzle schema and seed development data:
   ```bash
   pnpm db:push
   docker exec -i workloop-db psql -U workloop -d workloop < scripts/seed-dev.sql
   ```
4. Start the development server:
   ```bash
   pnpm dev
   ```

---

## 4. Production Integration Setup

### 4.1 Supabase PostgreSQL, RLS & `pg_cron`

1. Set `DATABASE_URL` (Transaction Pooler, port `6543`) and `DIRECT_URL` (Session Pooler, port `5432`), plus `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
2. Push schema or run migrations:
   ```bash
   pnpm db:migrate
   # or pnpm db:push
   ```
3. Apply Row-Level Security policies in the Supabase SQL Editor using `apps/web/src/db/rls.sql`.
4. Update `<YOUR_APP_DOMAIN>` and `<YOUR_CRON_SECRET>` inside `apps/web/src/db/pg_cron.sql`, then execute it in the Supabase SQL Editor to schedule `workloop-reminders-poll`, `workloop-daily-digest`, and `workloop-r2-cleanup`.

### 4.2 Cloudflare R2 CORS Configuration

Because clients and stakeholders upload files directly to R2 presigned URLs via `PUT`, configure CORS on your private R2 bucket (`workloop-attachments`):

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://your-workloop-domain.com"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type", "Content-Length"],
    "MaxAgeSeconds": 3600
  }
]
```

Keep public bucket access **disabled**. All downloads are gated by short-lived presigned `GET` URLs (`900s` TTL).

### 4.3 Generating Secrets

```bash
# CRON_SECRET / SHARE_COOKIE_SECRET / AI_SETTINGS_ENCRYPTION_KEY
openssl rand -hex 32
```

---

## 5. Production Verification Checklist

1. **Build & Static Checks**:
   ```bash
   pnpm lint
   pnpm typecheck
   pnpm build
   ```
2. **System Health Probe**:
   ```bash
   curl -sS https://your-workloop-domain.com/api/v1/health
   ```
   Confirm `database`, `supabaseAuth`, and configured optional flags (`cloudflareR2`, `aiGateway`) report `true`.
3. **Cron Smoke Test**:
   ```bash
   curl -sS -X POST https://your-workloop-domain.com/api/v1/cron/reminders \
     -H "Authorization: Bearer $CRON_SECRET"
   ```
   Expected response: HTTP `200` with `{ "ok": true, "data": { "processedAt": "...", ... } }`.
