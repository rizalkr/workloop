# Workloop REST & SSE API Reference

Complete reference for the Workloop HTTP API (`/api/v1/*`), covering all **49 route files (73 HTTP handlers)** in `apps/web/src/app/api/v1/`.

---

## Table of Contents

- [1. Introduction & Conventions](#1-introduction--conventions)
- [2. Authentication & Authorization](#2-authentication--authorization)
- [3. Shared Enums & Validation Limits](#3-shared-enums--validation-limits)
- [4. Quick Endpoint Index](#4-quick-endpoint-index)
- [5. Endpoint Reference](#5-endpoint-reference)
  - [5.1 System & Health](#51-system--health)
  - [5.2 Projects](#52-projects)
  - [5.3 Tags](#53-tags)
  - [5.4 Tasks](#54-tasks)
  - [5.5 Versioned Revisions](#55-versioned-revisions)
  - [5.6 Task Reminders](#56-task-reminders)
  - [5.7 Attachments (Cloudflare R2)](#57-attachments-cloudflare-r2)
  - [5.8 Recurring Rules](#58-recurring-rules)
  - [5.9 Notifications & Device Tokens](#59-notifications--device-tokens)
  - [5.10 Personal API Keys](#510-personal-api-keys)
  - [5.11 Share Links Management](#511-share-links-management)
  - [5.12 Public Stakeholder Portals](#512-public-stakeholder-portals)
  - [5.13 AI Assistant & BYOK Settings](#513-ai-assistant--byok-settings)
  - [5.14 Account Management](#514-account-management)
  - [5.15 Internal Cron Jobs](#515-internal-cron-jobs)
- [6. End-to-End cURL Workflows](#6-end-to-end-curl-workflows)

---

## 1. Introduction & Conventions

- **Base URL**: `/api/v1` (e.g., `http://localhost:3000/api/v1` in local development).
- **Content-Type**: All request and response payloads use `application/json`, except `POST /api/v1/ai/chat` when `stream: true` (default), which responds with `text/event-stream; charset=utf-8`.
- **Middleware Behavior**: `/api/v1/` is listed in `PUBLIC_PREFIXES` (`apps/web/src/lib/supabase/middleware.ts`), so unauthenticated API calls are never redirected to `/login`. Every route enforces authentication internally and returns structured JSON errors.

### Machine-Readable OpenAPI 3.1 Spec

Workloop publishes an auto-generated **OpenAPI 3.1.0** specification synced with `@workloop/shared` Zod schemas at:

- **`GET /api/v1/openapi.json`** (public, raw OpenAPI 3.1 JSON — not wrapped in `{ ok, data }`, cached via `Cache-Control` + `ETag` with `304 Not Modified` support).

```bash
curl -sS https://www.workloop.my.id/api/v1/openapi.json | jq '.info, (.paths | keys | length)'
```

### Standard JSON Response Envelope

Implemented in `apps/web/src/lib/api-response.ts`:

- **Success (`200 OK` or `201 Created`)**:
  ```json
  {
    "ok": true,
    "data": {}
  }
  ```

- **Error (`4xx` / `5xx`)**:
  ```json
  {
    "ok": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Request validation failed",
      "details": {
        "formErrors": [],
        "fieldErrors": {
          "title": ["String must contain at least 1 character(s)"]
        }
      }
    }
  }
  ```
  `details` is omitted when `undefined`. For Zod validation failures (`fromZodError`), `details` is the flattened Zod error object `{ formErrors: string[], fieldErrors: Record<string, string[]> }`.

### Standard Error Codes

| HTTP Status | Error Code | Description |
|---|---|---|
| `400` | `VALIDATION_ERROR` | JSON payload or parameter failed Zod validation. |
| `400` | `INVALID_ID` | Path parameter is not a valid UUID (`projects/[id]`, `tags/[id]`). |
| `400` | `OBJECT_NOT_FOUND` | Attachment object does not exist in Cloudflare R2 during confirmation. |
| `400` | `SIZE_MISMATCH` | Uploaded R2 object size does not match declared `sizeBytes`. |
| `400` | `NO_DELIVERABLE` | Public review action attempted on a task with no revision rounds yet. |
| `400` | `API_KEY_REQUIRED` | Activating/testing BYOK AI without providing or storing an API key. |
| `400` | `INVALID_BASE_URL` | Custom AI base URL failed HTTPS or SSRF network validation. |
| `400` | `ENCRYPTION_ERROR` | Stored encrypted BYOK key could not be decrypted. |
| `400` | `AI_BYOK_ERROR` | Failed to load or decrypt user BYOK configuration during chat. |
| `400` | `AI_BYOK_NOT_CONFIGURED` | Chat explicitly requested `source: "byok"` with no saved BYOK key. |
| `401` | `UNAUTHORIZED` | Missing/invalid session, expired/invalid bearer JWT, invalid/revoked API key, or invalid cron secret. |
| `401` | `INVALID_PIN` | Wrong share link PIN or invalid token during PIN verification (`details.remainingAttempts`). |
| `403` | `FORBIDDEN` | Personal API key used on an interactive-only route, or share link permission flag is disabled. |
| `403` | `FORBIDDEN_SCOPE` | Personal API key lacks the required `ApiKeyScope`. |
| `403` | `PIN_REQUIRED` | Public share link requires a valid PIN cookie before access or mutation. |
| `404` | `NOT_FOUND` | Resource does not exist, is not owned by the caller, or is revoked/expired. |
| `404` | `PROJECT_NOT_FOUND` | Referenced `projectId` does not exist or belongs to another owner. |
| `409` | `TAG_EXISTS` | A tag with the same case-insensitive name already exists for this owner. |
| `429` | `RATE_LIMITED` | PIN verification exceeded 5 failed attempts in 15 minutes (includes `Retry-After` header). |
| `502` | `AI_SERVICE_UNAVAILABLE` | Upstream LLM provider failed during non-streaming `POST /api/v1/ai/chat`. |
| `503` | `AUTH_UNCONFIGURED` | Supabase auth is unconfigured and `LOCAL_DEV_AUTH` is disabled. |
| `503` | `DB_UNCONFIGURED` | `DATABASE_URL` is not configured. |
| `503` | `R2_UNCONFIGURED` | Cloudflare R2 credentials are not configured. |
| `503` | `CRON_UNCONFIGURED` | `CRON_SECRET` is not configured. |
| `503` | `SHARE_SECRET_UNCONFIGURED` | `SHARE_COOKIE_SECRET` is missing or shorter than 16 characters in production. |
| `503` | `AI_SERVICE_UNCONFIGURED` | Neither BYOK nor server `LLM_SERVICE_URL` is configured. |
| `503` | `ENCRYPTION_UNCONFIGURED` | `AI_SETTINGS_ENCRYPTION_KEY` is missing when saving a BYOK API key. |

### Input Formatting Conventions

- **Timestamps**: Offset ISO-8601 datetime strings (e.g., `2026-12-01T17:00:00+07:00` or `2026-12-01T10:00:00Z`).
- **Hex Colors**: 6-digit hex strings matching `/^#[0-9A-Fa-f]{6}$/` (e.g., `#4F46E5`).
- **URLs**: Valid `http:` or `https:` URLs only (`httpUrlSchema`).
- **Share PINs**: 4 to 8 numeric digits (`/^\d{4,8}$/`).
- **Time of Day**: `HH:MM` or `HH:MM:SS` (`/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/`).

---

## 2. Authentication & Authorization

### 2.1 Authenticated Workspace & API Key Auth (`resolveApiAuth`)

Implemented in `apps/web/src/lib/auth.ts`. Credentials are evaluated in the following order:

1. **Personal API Key (`Authorization: Bearer wl_live_<64-hex>`)**
   - Token format: `wl_live_` prefix + 32 random hex-encoded bytes (72 characters total).
   - Stored as `key_prefix` (first 14 chars) and `key_hash` (lowercase SHA-256 hex digest).
   - Validated against `api_keys` where `revoked_at IS NULL` and `(expires_at IS NULL OR expires_at > now)`.
   - Scope check: Requires `scopes` to contain `'all'` or the route's `requiredScope`; otherwise returns `403 FORBIDDEN_SCOPE`.
   - Side effect: Non-blocking update of `api_keys.last_used_at`.
   - No built-in rate limit is imposed on Personal API Keys.

2. **Supabase Bearer JWT (`Authorization: Bearer <jwt>`)**
   - Any non-`wl_live_` Bearer token is validated via `supabase.auth.getUser(token)`.
   - Grants `authType: 'jwt'` with `scopes: ['all']`.

3. **Supabase Session Cookie**
   - When no `Authorization: Bearer` header is present and Supabase env vars are configured, `@supabase/ssr` reads session cookies via Next.js `cookies()`.
   - Grants `authType: 'session'` with `scopes: ['all']`.

4. **Local Dev Auth (`LOCAL_DEV_AUTH=true`)**
   - Active only when `NODE_ENV !== 'production'`, `LOCAL_DEV_AUTH=true`, and Supabase is not configured.
   - Resolves to `LOCAL_DEV_USER_ID` (default `00000000-0000-4000-8000-000000000001`).

### 2.2 Personal API Key Scopes

Defined in `packages/shared/src/constants.ts`:

| Scope | Grants Access To |
|---|---|
| `tasks:read` | List/read projects, tags, tasks, reminders, recurring rules, and presign attachment downloads. |
| `tasks:write` | Create/update/delete projects, tags, tasks, reminders, and recurring rules (including `run-now`). |
| `revisions:read` | Read task revision history (`/api/v1/tasks/{id}/revisions`). |
| `revisions:write` | Create revision rounds, record decisions, and manage revision checklist items. |
| `attachments:write` | Presign uploads, confirm uploads, and delete attachments. |
| `notifications:read` | List notifications, mark notifications read, and list registered device tokens. |
| `all` | Full access to all API key-compatible endpoints. |

### 2.3 Interactive-Only Endpoints (`requireInteractiveUser`)

Personal API keys (`wl_live_...`) are explicitly blocked with `403 FORBIDDEN` on:
- `/api/v1/api-keys` and `/api/v1/api-keys/{id}`
- `/api/v1/share-links` and `/api/v1/share-links/{id}`
- `/api/v1/ai/chat`, `/api/v1/ai/feedback`, `/api/v1/ai/conversations`, `/api/v1/ai/conversations/{id}`, `/api/v1/ai/settings`, `/api/v1/ai/settings/test`, and `/api/v1/ai/health` (when auth is enabled)
- `/api/v1/account` and `/api/v1/account/password` (interactive cookie session only; Bearer JWTs and Personal API keys receive `403 FORBIDDEN`)

Use a Supabase session cookie, Supabase JWT, or Local Dev Auth session for these endpoints.

### 2.4 Public Share Links & PIN Cookie

Implemented in `apps/web/src/lib/share-links.ts`:
- Share tokens are 24 random bytes encoded as `base64url`, hashed with SHA-256 in `share_links.token_hash`.
- Optional PINs (4-8 digits) are hashed using `scrypt` with a 16-byte random salt.
- Successful `POST /api/v1/public/verify-pin` sets an `HttpOnly`, `SameSite=Lax`, `Path=/` cookie (`Secure` in production):
  - **Cookie name**: `wl_share_pin_<tokenHash.slice(0, 16)>`
  - **Value**: `<tokenHash.slice(0, 24)>.<expUnixSec>.<hmacSha256Base64Url>`
  - **Signing Secret**: Uses `SHARE_COOKIE_SECRET` (`>= 16` chars). Production fails closed (`503 SHARE_SECRET_UNCONFIGURED`) when missing or weak; non-production generates an ephemeral random per-process secret when unset.
  - **TTL**: 12 hours (`43200` seconds)
- **Rate Limit**: 5 failed attempts per `(clientIp, tokenHash)` within a 15-minute window returns `429 RATE_LIMITED` with `Retry-After`. Uses Upstash Redis REST (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) with hashed keys when configured for cross-instance serverless consistency, falling back gracefully to a bounded per-isolate in-memory `Map` (max 5,000 entries).

### 2.5 Internal Cron Secret (`verifyCronRequest`)

Implemented in `apps/web/src/lib/cron-auth.ts`:
- Requires `Authorization: Bearer <CRON_SECRET>`.
- Verified in constant time (`crypto.timingSafeEqual` over SHA-256 digests).

---

## 3. Shared Enums & Validation Limits

Defined in `packages/shared/src/constants.ts` and `packages/shared/src/schemas.ts`:

- **`TASK_STATUSES`**: `backlog`, `in_progress`, `ready_for_review`, `revision_needed`, `approved`, `done`
- **`TASK_PRIORITIES`**: `low`, `medium`, `high`, `urgent`
- **`TASK_SOURCES`**: `manual`, `ai_draft`, `stakeholder_link`, `recurring`, `api_key`
- **`REVISION_DECISIONS`**: `pending`, `revision_requested`, `approved`
- **`SHARE_LINK_SCOPES`**: `project`, `task`
- **`RECURRING_CADENCES`**: `daily`, `weekly`, `monthly`
- **`REMINDER_KINDS`**: `custom`, `h_minus_1`, `h_zero`, `overdue`
- **`NOTIFICATION_TYPES`**: `reminder`, `overdue`, `recurring_spawned`, `stakeholder_request`, `stakeholder_revision`, `stakeholder_approved`
- **`DEVICE_PLATFORMS`**: `web_fcm`, `android_fcm`, `ios_fcm`
- **`ALLOWED_ATTACHMENT_MIME_TYPES`**: `image/png`, `image/jpeg`, `image/webp`, `application/pdf`, `text/csv`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
- **`MAX_ATTACHMENT_SIZE_BYTES`**: `15728640` (15 MiB)
- **`AI_PROVIDER_SOURCES`**: `server`, `byok`
- **`AI_BYOK_PRESETS`**: `gemini`, `groq`, `openrouter`, `custom`
- **`AI_FEEDBACK_RATINGS`**: `up`, `down`

---

## 4. Quick Endpoint Index

| Method | Endpoint | Auth / Scope | Summary |
|---|---|---|---|
| `GET` | `/api/v1/health` | Public | Service & integration status |
| `GET` | `/api/v1/openapi.json` | Public | Machine-readable OpenAPI 3.1.0 spec |
| `GET` | `/api/v1/projects` | `tasks:read` | List all projects |
| `POST` | `/api/v1/projects` | `tasks:write` | Create a project |
| `GET` | `/api/v1/projects/{id}` | `tasks:read` | Get a single project |
| `PATCH` | `/api/v1/projects/{id}` | `tasks:write` | Update or archive a project |
| `DELETE` | `/api/v1/projects/{id}` | `tasks:write` | Delete a project |
| `GET` | `/api/v1/tags` | `tasks:read` | List tags (auto-seeds 5 defaults) |
| `POST` | `/api/v1/tags` | `tasks:write` | Create a tag |
| `PATCH` | `/api/v1/tags/{id}` | `tasks:write` | Update a tag |
| `DELETE` | `/api/v1/tags/{id}` | `tasks:write` | Delete a tag |
| `GET` | `/api/v1/tasks` | `tasks:read` | List & filter tasks |
| `POST` | `/api/v1/tasks` | `tasks:write` | Create a task |
| `GET` | `/api/v1/tasks/{id}` | `tasks:read` | Get full task detail |
| `PATCH` | `/api/v1/tasks/{id}` | `tasks:write` | Update task fields & tags |
| `DELETE` | `/api/v1/tasks/{id}` | `tasks:write` | Delete a task |
| `PATCH` | `/api/v1/tasks/{id}/status` | `tasks:write` | Move task status / mark done |
| `GET` | `/api/v1/tasks/{id}/revisions` | `revisions:read` | List task revision rounds |
| `POST` | `/api/v1/tasks/{id}/revisions` | `revisions:write` | Submit a new revision round |
| `PATCH` | `/api/v1/revisions/{id}/decision` | `revisions:write` | Record round decision |
| `POST` | `/api/v1/revisions/{id}/items` | `revisions:write` | Add a revision checklist item |
| `PATCH` | `/api/v1/revisions/{id}/items/{itemId}` | `revisions:write` | Edit or resolve checklist item |
| `DELETE` | `/api/v1/revisions/{id}/items/{itemId}` | `revisions:write` | Delete checklist item |
| `GET` | `/api/v1/tasks/{id}/reminders` | `tasks:read` | List active task reminders |
| `POST` | `/api/v1/tasks/{id}/reminders` | `tasks:write` | Create a custom task reminder |
| `DELETE` | `/api/v1/tasks/{id}/reminders/{reminderId}` | `tasks:write` | Cancel a task reminder |
| `POST` | `/api/v1/attachments/presign-upload` | `attachments:write` | Presign direct R2 upload |
| `POST` | `/api/v1/attachments/{id}/confirm` | `attachments:write` | Verify & confirm R2 upload |
| `GET` | `/api/v1/attachments/{id}/presign-download` | `tasks:read` | Presign inline R2 download |
| `DELETE` | `/api/v1/attachments/{id}` | `attachments:write` | Delete attachment from R2 & DB |
| `GET` | `/api/v1/recurring-rules` | `tasks:read` | List recurring rules |
| `POST` | `/api/v1/recurring-rules` | `tasks:write` | Create a recurring rule |
| `PATCH` | `/api/v1/recurring-rules/{id}` | `tasks:write` | Update recurring rule |
| `DELETE` | `/api/v1/recurring-rules/{id}` | `tasks:write` | Delete recurring rule |
| `POST` | `/api/v1/recurring-rules/{id}/run-now` | `tasks:write` | Spawn a task immediately |
| `GET` | `/api/v1/notifications` | `notifications:read` | List notifications & unread count |
| `PATCH` | `/api/v1/notifications` | `notifications:read` | Mark notifications read |
| `GET` | `/api/v1/device-tokens` | `notifications:read` | List active FCM tokens |
| `POST` | `/api/v1/device-tokens` | Any valid auth | Register/refresh FCM token |
| `DELETE` | `/api/v1/device-tokens` | Any valid auth | Revoke FCM token by query/body |
| `DELETE` | `/api/v1/device-tokens/{id}` | Any valid auth | Revoke FCM token by ID |
| `GET` | `/api/v1/api-keys` | Interactive only | List Personal API Keys |
| `POST` | `/api/v1/api-keys` | Interactive only | Generate Personal API Key |
| `DELETE` | `/api/v1/api-keys/{id}` | Interactive only | Revoke Personal API Key |
| `GET` | `/api/v1/share-links` | Interactive only | List share links |
| `POST` | `/api/v1/share-links` | Interactive only | Create `/p/` or `/r/` share link |
| `DELETE` | `/api/v1/share-links/{id}` | Interactive only | Revoke share link |
| `POST` | `/api/v1/public/verify-pin` | Public (rate-limited) | Verify share link PIN cookie |
| `GET` | `/api/v1/public/p/{token}` | Share token (+ PIN) | Load project request portal |
| `POST` | `/api/v1/public/p/{token}` | Share token (+ PIN) | Submit stakeholder request |
| `POST` | `/api/v1/public/p/{token}/presign-upload` | Share token (+ PIN) | Presign request attachment |
| `POST` | `/api/v1/public/p/{token}/attachments/{attachmentId}/confirm` | Share token (+ PIN) | Confirm request attachment |
| `GET` | `/api/v1/public/r/{token}` | Share token (+ PIN) | Load deliverable review portal |
| `POST` | `/api/v1/public/r/{token}` | Share token (+ PIN) | Approve or request revision |
| `POST` | `/api/v1/public/r/{token}/presign-upload` | Share token (+ PIN) | Presign review attachment |
| `POST` | `/api/v1/public/r/{token}/attachments/{attachmentId}/confirm` | Share token (+ PIN) | Confirm review attachment |
| `GET` | `/api/v1/public/r/{token}/attachments/{attachmentId}/presign-download` | Share token (+ PIN) | Presign deliverable download |
| `POST` | `/api/v1/ai/chat` | Interactive only | Agentic AI chat (SSE or JSON) |
| `POST` | `/api/v1/ai/feedback` | Interactive only | Submit AI SFT feedback |
| `GET` | `/api/v1/ai/conversations` | Interactive only | List AI chat conversations |
| `GET` | `/api/v1/ai/conversations/{id}` | Interactive only | Get AI conversation messages & ratings |
| `DELETE` | `/api/v1/ai/conversations/{id}` | Interactive only | Delete AI conversation |
| `GET` | `/api/v1/ai/health` | Interactive (if auth on) | Probe AI gateway / BYOK status |
| `GET` | `/api/v1/ai/settings` | Interactive only | Get BYOK AI settings |
| `PUT` | `/api/v1/ai/settings` | Interactive only | Save/encrypt BYOK AI settings |
| `DELETE` | `/api/v1/ai/settings` | Interactive only | Reset BYOK AI settings |
| `POST` | `/api/v1/ai/settings/test` | Interactive only | Test BYOK model connection |
| `PATCH` | `/api/v1/account` | Cookie session only | Update account display name |
| `DELETE` | `/api/v1/account` | Cookie session only | Delete account & all workspace data |
| `POST` | `/api/v1/account/password` | Cookie session only | Change account password |
| `POST` | `/api/v1/cron/reminders` | `CRON_SECRET` | Poll due reminders & overdue alerts |
| `POST` | `/api/v1/cron/daily-digest` | `CRON_SECRET` | Spawn recurring, auto-archive, digest |
| `POST` | `/api/v1/cron/cleanup-r2` | `CRON_SECRET` | Clean pending R2 uploads >24h |

---

## 5. Endpoint Reference

### 5.1 System & Health

#### `GET /api/v1/health`
Returns service liveness and integration configuration flags. No authentication required.

- **Success `200 OK`**:
  ```json
  {
    "ok": true,
    "data": {
      "service": "workloop-web",
      "status": "ok",
      "timestamp": "2026-12-01T07:30:00.000Z",
      "integrations": {
        "database": true,
        "supabaseAuth": true,
        "localDevAuth": false,
        "cloudflareR2": true,
        "fcmServer": true,
        "emailMailer": "resend",
        "cronSecret": true,
        "shareCookieSecret": true,
        "distributedRateLimit": true,
        "aiGateway": true
      }
    }
  }
  ```

#### `GET /api/v1/openapi.json`
Returns the raw **OpenAPI 3.1.0** specification JSON document covering all `/api/v1/*` endpoints, authentication schemes, Personal API Key scopes, and schemas. Public endpoint; not wrapped in `{ "ok": true, "data": ... }`.

- **Response Headers**:
  - `Content-Type: application/json; charset=utf-8`
  - `Cache-Control: public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400`
  - `ETag: "<16-char-sha256-hex>"`
  - `Access-Control-Allow-Origin: *`
- **Success `200 OK`**: Raw OpenAPI 3.1.0 JSON object.
- **Not Modified `304`**: Returned when `If-None-Match` matches the current `ETag`.

---

### 5.2 Projects

#### `GET /api/v1/projects`
Lists all projects owned by the authenticated user, ordered by `name ASC`.
- **Auth**: `tasks:read`
- **Success `200 OK`**: `ProjectDto[]`
  ```json
  {
    "ok": true,
    "data": [
      {
        "id": "00000000-0000-4000-8000-000000000101",
        "name": "Company Web Portal",
        "slug": "company-web-portal-k9a2",
        "category": "Web Dev",
        "color": "#4F46E5",
        "isArchived": false
      }
    ]
  }
  ```
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/projects`
Creates a project and generates a unique slug (`${slugifiedName}-${4-char-base36}`).
- **Auth**: `tasks:write`
- **Request Body (`createProjectSchema`)**:
  - `name` (`string`, required, 1-120 chars)
  - `category` (`string`, optional, 1-40 chars, default `"General"`)
  - `color` (`string`, optional, 6-digit hex, default `"#4F46E5"`)
- **Success `201 Created`**: `ProjectDto`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `503 DB_UNCONFIGURED`.

#### `GET /api/v1/projects/{id}`
Retrieves a single project by UUID.
- **Auth**: `tasks:read`
- **Path Parameters**: `id` (UUID; malformed UUID returns `400 INVALID_ID`)
- **Success `200 OK`**: `ProjectDto`
- **Errors**: `400 INVALID_ID`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `PATCH /api/v1/projects/{id}`
Updates project metadata or archive state.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (UUID)
- **Request Body (`updateProjectSchema`)**: At least one field required:
  - `name?` (`string`, 1-120)
  - `category?` (`string`, 1-40)
  - `color?` (`string`, 6-digit hex)
  - `isArchived?` (`boolean`)
- **Success `200 OK`**: Updated `ProjectDto`
- **Errors**: `400 INVALID_ID`, `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `DELETE /api/v1/projects/{id}`
Permanently deletes a project. Tasks and recurring rules referencing this project have `project_id` set to `null`; project-scoped share links cascade delete.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (UUID)
- **Success `200 OK`**: `{ "deletedId": "<uuid>" }`
- **Errors**: `400 INVALID_ID`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.3 Tags

#### `GET /api/v1/tags`
Lists owner tags ordered by `createdAt ASC`. If the owner has zero tags, automatically seeds the 5 default presets (`Priority`, `Follow-up`, `Blocked`, `Routine`, `Ad-hoc`) before returning.
- **Auth**: `tasks:read`
- **Success `200 OK`**: `TagDto[]` (`{ id, name, color }[]`)
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/tags`
Creates a tag. Tag names are unique case-insensitively per owner.
- **Auth**: `tasks:write`
- **Request Body (`createTagSchema`)**:
  - `name` (`string`, required, 1-40 chars)
  - `color` (`string`, optional, 6-digit hex, default `"#4F46E5"`)
- **Success `201 Created`**: `TagDto`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `409 TAG_EXISTS`, `503 DB_UNCONFIGURED`.

#### `PATCH /api/v1/tags/{id}`
Updates a tag name or color. Performs a case-insensitive uniqueness check against the owner's other tags.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (UUID)
- **Request Body (`updateTagSchema`)**: At least one of `name?` (`string`, 1-40) or `color?` (`string`, 6-digit hex).
- **Success `200 OK`**: `TagDto`
- **Errors**: `400 INVALID_ID`, `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `409 TAG_EXISTS`, `503 DB_UNCONFIGURED`.

#### `DELETE /api/v1/tags/{id}`
Deletes a tag and cascades `task_tags` associations.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (UUID)
- **Success `200 OK`**: `{ "deletedId": "<uuid>" }`
- **Errors**: `400 INVALID_ID`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.4 Tasks

#### `GET /api/v1/tasks`
Lists tasks owned by the user, ordered by `position ASC, createdAt DESC`.
- **Auth**: `tasks:read`
- **Query Parameters**:
  - `status` (`string`, optional): exact match on `TASK_STATUSES`.
  - `projectId` (`string` UUID, optional): filter by project.
  - `tagId` (`string` UUID, optional): filter tasks linked to this tag.
  - `priority` (`string`, optional): exact match on `TASK_PRIORITIES`.
  - `archived` (`string`, optional): `"true"` returns archived tasks (`archived_at IS NOT NULL`); omitted or any other value returns non-archived tasks (`archived_at IS NULL`).
  - `q` (`string`, optional): case-insensitive substring match (`ILIKE %q%`) on `title` or `description`.
- **Success `200 OK`**: `TaskDto[]`
  ```json
  {
    "ok": true,
    "data": [
      {
        "id": "00000000-0000-4000-8000-000000000301",
        "projectId": "00000000-0000-4000-8000-000000000101",
        "projectName": "Company Web Portal",
        "title": "Fix checkout webhook retry",
        "description": "Handle idempotent retries for gateway timeout.",
        "status": "in_progress",
        "priority": "high",
        "position": 0,
        "dueAt": "2026-12-03T10:00:00.000Z",
        "completedAt": null,
        "archivedAt": null,
        "source": "manual",
        "requesterName": null,
        "currentRoundNumber": 1,
        "createdAt": "2026-12-01T02:00:00.000Z",
        "updatedAt": "2026-12-01T02:00:00.000Z",
        "tags": [{ "id": "...", "name": "Priority", "color": "#DC2626" }],
        "openRevisionItemsCount": 2
      }
    ]
  }
  ```
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/tasks`
Creates a new task in a transaction with verified owned tags.
- **Auth**: `tasks:write`
- **Request Body (`createTaskSchema`)**:
  - `title` (`string`, required, 1-200)
  - `description` (`string | null`, optional, max 10000)
  - `projectId` (`string | null`, optional UUID)
  - `status` (`TaskStatus`, optional, default `"backlog"`)
  - `priority` (`TaskPriority`, optional, default `"medium"`)
  - `dueAt` (`string | null`, optional ISO datetime with offset)
  - `requesterName` (`string | null`, optional, max 120)
  - `tagIds` (`string[]`, optional UUID array, max 20)
  - `source` (`"manual" | "ai_draft"`, optional; automatically overridden to `"api_key"` when authenticated with a Personal API Key)
- **Business Logic**:
  - If `status === "done"`, `completedAt` is initialized immediately.
  - Only `tagIds` belonging to the caller are attached.
- **Success `201 Created`**: `TaskDetailDto` (extends `TaskDto` with `revisionRounds`, `attachments`, `reminders`).
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 PROJECT_NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `GET /api/v1/tasks/{id}`
Retrieves full task details including `tags`, `revisionRounds` (ordered by `versionNumber DESC`, with nested `items` and `attachments`), ready `attachments` (ordered by `createdAt DESC`), and non-cancelled `reminders` (ordered by `remindAt ASC`).
- **Auth**: `tasks:read`
- **Path Parameters**: `id` (task UUID)
- **Success `200 OK`**: `TaskDetailDto`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `PATCH /api/v1/tasks/{id}`
Updates task metadata and optionally replaces all tag assignments.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (task UUID)
- **Request Body (`updateTaskSchema`)**: At least one field required:
  - `title?` (`string`, 1-200)
  - `description?` (`string | null`, max 10000)
  - `projectId?` (`string | null`, UUID)
  - `priority?` (`TaskPriority`)
  - `dueAt?` (`string | null`, ISO datetime with offset)
  - `requesterName?` (`string | null`, max 120)
  - `position?` (`number`, finite)
  - `tagIds?` (`string[]`, UUID array, max 20; replaces existing tag links)
- **Success `200 OK`**: Updated `TaskDetailDto`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `DELETE /api/v1/tasks/{id}`
Deletes a task and cascades `task_tags`, `revision_rounds`, `revision_items`, `attachments`, `task_reminders`, and task-scoped `share_links`.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (task UUID)
- **Success `200 OK`**: `{ "deletedId": "<uuid>" }`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `PATCH /api/v1/tasks/{id}/status`
Moves a task across workflow statuses, optionally updates board `position`, toggles archive/restore state, and rebalances sibling task positions in a transaction.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (task UUID)
- **Request Body (`updateTaskStatusSchema`)**:
  - `status` (`TaskStatus`, required)
  - `position?` (`number`, optional finite)
  - `archived?` (`boolean`, optional; `false` restores an archived task, `true` archives it)
  - `rebalance?` (`Array<{ id: string (UUID), position: number }>`, optional, max 200 items)
- **Business Logic**:
  - Moving to `"done"` sets `completedAt = now` (preserving `archivedAt` unless `archived` is explicitly set).
  - Moving to any other status clears both `completedAt = null` and `archivedAt = null` (automatically unarchiving archived tasks).
- **Success `200 OK`**: `{ "id": "<uuid>", "status": "done", "position": 0, "completedAt": "2026-12-01T...", "archivedAt": null, "updatedAt": "2026-12-01T..." }`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.5 Versioned Revisions

#### `GET /api/v1/tasks/{id}/revisions`
Lists raw `revision_rounds` rows for a task ordered by `versionNumber DESC`. For nested `items` and `attachments` per round, use `GET /api/v1/tasks/{id}`.
- **Auth**: `revisions:read`
- **Path Parameters**: `id` (task UUID)
- **Success `200 OK`**: Array of `revision_rounds` objects (`id`, `ownerId`, `taskId`, `versionNumber`, `previewUrl`, `summaryChangelog`, `decision`, `decidedBy`, `decidedAt`, `createdAt`, `updatedAt`).
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/tasks/{id}/revisions`
Submits a new deliverable revision round (`v1`, `v2`, ...) inside a database transaction.
- **Auth**: `revisions:write`
- **Path Parameters**: `id` (task UUID)
- **Request Body (`createRevisionRoundSchema`)** (empty body defaults to `{}`):
  - `previewUrl` (`string | null`, optional `http`/`https` URL)
  - `summaryChangelog` (`string | null`, optional, max 4000)
  - `createdBy` (`"owner" | "ai_draft"`, optional, default `"owner"` for seeded items)
  - `items` (`Array<{ content: string (1-500), sourceNote?: string | null (<=4000) }>`, optional, max 50)
- **Business Logic**:
  - Computes `nextVersion = max(task.currentRoundNumber, latestRound.versionNumber ?? 0) + 1`.
  - Creates round with `decision: "pending"`.
  - Updates parent task `currentRoundNumber = nextVersion`, `completedAt = null`, and `status = items.length > 0 ? "revision_needed" : "ready_for_review"`.
- **Success `201 Created`**: Created `revision_rounds` object.
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `PATCH /api/v1/revisions/{id}/decision`
Owner manual decision override for a revision round.
- **Auth**: `revisions:write`
- **Path Parameters**: `id` (revision round UUID)
- **Request Body (`updateRevisionDecisionSchema`)**:
  - `decision` (`"pending" | "revision_requested" | "approved"`, required)
  - `markDone` (`boolean`, optional; when `decision === "approved"` and `markDone: true`, task moves to `"done"` instead of `"approved"`)
  - `createdBy` (`"owner" | "ai_draft"`, optional)
  - `items` (`Array<{ content: string (1-500), sourceNote?: string | null (<=4000) }>`, optional, max 50; inserted if `decision === "revision_requested"`)
- **Business Logic**:
  - Updates `decision`, `decidedBy = "owner"`, `decidedAt = now` (or both `null` if `decision === "pending"`).
  - Transitions parent task status: `"pending"` -> `"ready_for_review"`, `"revision_requested"` -> `"revision_needed"`, `"approved"` -> `markDone ? "done" : "approved"`.
- **Success `200 OK`**: `{ "round": { ... }, "taskStatus": "approved" }`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/revisions/{id}/items`
Appends a new checklist item to an existing revision round and transitions the parent task status to `"revision_needed"`.
- **Auth**: `revisions:write`
- **Path Parameters**: `id` (revision round UUID)
- **Request Body (`createRevisionItemSchema`)**:
  - `content` (`string`, required, 1-500)
  - `sourceNote` (`string | null`, optional, max 4000)
  - `createdBy` (`"owner" | "ai_draft"`, optional, default `"owner"`)
- **Success `201 Created`**: `RevisionItemDto`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `PATCH /api/v1/revisions/{id}/items/{itemId}`
Updates item text, `sourceNote`, or resolution state (`isResolved`).
- **Auth**: `revisions:write`
- **Path Parameters**: `id` (revision round UUID), `itemId` (revision item UUID)
- **Request Body (`updateRevisionItemSchema`)**: At least one field required:
  - `content?` (`string`, 1-500)
  - `sourceNote?` (`string | null`, max 4000)
  - `isResolved?` (`boolean`; sets `resolvedAt = now` when `true`, `null` when `false`)
- **Success `200 OK`**: Updated `RevisionItemDto`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `DELETE /api/v1/revisions/{id}/items/{itemId}`
Deletes a revision checklist item.
- **Auth**: `revisions:write`
- **Path Parameters**: `id` (revision round UUID), `itemId` (revision item UUID)
- **Success `200 OK`**: `{ "deletedId": "<uuid>" }`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.6 Task Reminders

#### `GET /api/v1/tasks/{id}/reminders`
Lists active (non-cancelled) reminders for a task, ordered by `remindAt ASC`.
- **Auth**: `tasks:read`
- **Path Parameters**: `id` (task UUID)
- **Success `200 OK`**: `TaskReminderDto[]`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/tasks/{id}/reminders`
Schedules a custom reminder (`kind: "custom"`) on a task.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (task UUID)
- **Request Body (`createTaskReminderSchema`)**:
  - `remindAt` (`string`, required ISO datetime with offset)
  - `channelPush` (`boolean`, optional, default `true`)
  - `channelEmail` (`boolean`, optional, default `false`)
- **Success `201 Created`**: `TaskReminderDto`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `DELETE /api/v1/tasks/{id}/reminders/{reminderId}`
Soft-cancels a reminder by setting `cancelledAt = now`.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (task UUID), `reminderId` (reminder UUID)
- **Success `200 OK`**: `{ "cancelledId": "<uuid>" }`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.7 Attachments (Cloudflare R2)

Private file uploads use a 3-step direct-to-R2 flow so binary files never pass through the Next.js server:
1. Call `POST /api/v1/attachments/presign-upload` to receive `{ attachmentId, uploadUrl, expiresInSeconds: 300 }`.
2. Perform a `PUT` request directly to `uploadUrl` with matching `Content-Type` and exact `Content-Length`.
3. Call `POST /api/v1/attachments/{attachmentId}/confirm` so the server verifies the object via `HeadObject` and transitions `uploadStatus` from `"pending"` to `"ready"`.

#### `POST /api/v1/attachments/presign-upload`
Creates a pending attachment record and returns a 5-minute presigned R2 `PUT` URL.
- **Auth**: `attachments:write`
- **Request Body (`presignUploadSchema`)**:
  - `taskId` (`string` UUID, required)
  - `revisionRoundId` (`string | null`, optional UUID)
  - `filename` (`string`, required, 1-255)
  - `mimeType` (`ALLOWED_ATTACHMENT_MIME_TYPES`, required)
  - `sizeBytes` (`integer`, required, `1..15728640`)
- **Success `201 Created`**: `{ "attachmentId": "<uuid>", "uploadUrl": "https://...", "expiresInSeconds": 300 }`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`, `503 R2_UNCONFIGURED`.

#### `POST /api/v1/attachments/{id}/confirm`
Verifies object presence and exact byte length in R2 via `HeadObjectCommand`, then marks `uploadStatus = "ready"`.
- **Auth**: `attachments:write`
- **Path Parameters**: `id` (attachment UUID)
- **Success `200 OK`**: `AttachmentDto` (`uploadStatus: "ready"`)
- **Errors**: `400 OBJECT_NOT_FOUND`, `400 SIZE_MISMATCH`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`, `503 R2_UNCONFIGURED`.

#### `GET /api/v1/attachments/{id}/presign-download`
Generates a 15-minute presigned R2 `GET` URL (`Content-Disposition: inline`) for a confirmed (`uploadStatus = "ready"`) attachment.
- **Auth**: `tasks:read`
- **Path Parameters**: `id` (attachment UUID)
- **Success `200 OK`**: `{ "id": "<uuid>", "downloadUrl": "https://...", "expiresInSeconds": 900 }`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`, `503 R2_UNCONFIGURED`.

#### `DELETE /api/v1/attachments/{id}`
Deletes the object from R2 (best-effort) and soft-deletes the database record (`uploadStatus = "deleted"`).
- **Auth**: `attachments:write`
- **Path Parameters**: `id` (attachment UUID)
- **Success `200 OK`**: `{ "deletedId": "<uuid>" }`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.8 Recurring Rules

#### `GET /api/v1/recurring-rules`
Lists recurring schedule rules ordered by `nextRunAt ASC`.
- **Auth**: `tasks:read`
- **Success `200 OK`**: `RecurringRuleDto[]`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/recurring-rules`
Creates a recurring rule and computes its initial `nextRunAt` in the rule's timezone.
- **Auth**: `tasks:write`
- **Request Body (`createRecurringRuleSchema`)**:
  - `projectId` (`string | null`, optional UUID)
  - `titleTemplate` (`string`, required, 1-200; supports `{{date}}` and `{{month}}` placeholders)
  - `descriptionTemplate` (`string | null`, optional, max 10000; supports `{{date}}` and `{{month}}`)
  - `priority` (`TaskPriority`, optional, default `"medium"`)
  - `defaultTagIds` (`string[]`, optional UUID array, max 20, default `[]`)
  - `cadence` (`"daily" | "weekly" | "monthly"`, required)
  - `intervalValue` (`integer`, optional, `1..365`, default `1`)
  - `daysOfWeek` (`number[] | null`, optional `0..6` Sun-Sat, max 7 items)
  - `dayOfMonth` (`integer | null`, optional, `1..31`)
  - `timeOfDay` (`string`, optional, `HH:MM` or `HH:MM:SS`, default `"08:00:00"`)
  - `timezone` (`string`, optional, 1-64, default `"Asia/Jakarta"`)
  - `isActive` (`boolean`, optional, default `true`)
- **Success `201 Created`**: `RecurringRuleDto`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 PROJECT_NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `PATCH /api/v1/recurring-rules/{id}`
Updates a recurring rule. Recomputes `nextRunAt` whenever any schedule parameter (`cadence`, `intervalValue`, `daysOfWeek`, `dayOfMonth`, `timeOfDay`, `timezone`) changes.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (rule UUID)
- **Request Body (`updateRecurringRuleSchema`)**: Partial of `createRecurringRuleSchema` (at least one field required).
- **Success `200 OK`**: Updated `RecurringRuleDto`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `404 PROJECT_NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `DELETE /api/v1/recurring-rules/{id}`
Deletes a recurring rule. Previously spawned tasks keep their data with `recurring_rule_id` set to `null`.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (rule UUID)
- **Success `200 OK`**: `{ "deletedId": "<uuid>" }`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/recurring-rules/{id}/run-now`
Immediately spawns a task (`status: "backlog"`, `source: "recurring"`, `dueAt` at 17:00 local time or `now + 4h` if past 17:00), attaches owned `defaultTagIds`, preserves future `nextRunAt` if still upcoming, and dispatches a `recurring_spawned` push notification.
- **Auth**: `tasks:write`
- **Path Parameters**: `id` (rule UUID)
- **Success `201 Created`**: `{ "task": TaskDetailDto | null, "nextRunAt": "2026-12-02T01:00:00.000Z" }`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.9 Notifications & Device Tokens

#### `GET /api/v1/notifications`
Lists notifications ordered by `createdAt DESC` alongside the total unread count.
- **Auth**: `notifications:read`
- **Query Parameters**:
  - `unreadOnly` (`string`, optional): `"true"` filters to `isRead = false`.
  - `limit` (`integer`, optional, default `50`, clamped `1..100`).
- **Success `200 OK`**: `{ "items": NotificationDto[], "unreadCount": 3 }`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `503 DB_UNCONFIGURED`.

#### `PATCH /api/v1/notifications`
Marks specific notifications or all unread notifications as read.
- **Auth**: `notifications:read`
- **Request Body (`markNotificationsSchema`)**:
  - `ids?` (`string[]` UUIDs, max 100)
  - `markAll?` (`boolean`)
  - Must provide either `markAll: true` or a non-empty `ids` array.
- **Success `200 OK`**: `{ "unreadCount": 0 }`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `503 DB_UNCONFIGURED`.

#### `GET /api/v1/device-tokens`
Lists active (non-revoked) registered FCM tokens for the user with masked token previews (`first8...last6`).
- **Auth**: `notifications:read`
- **Success `200 OK`**: `DeviceTokenDto[]`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/device-tokens`
Registers or refreshes an FCM push token (upserts on `token`, clears `revokedAt`, updates `lastSeenAt`).
- **Auth**: Any valid `resolveApiAuth()` credential (no specific scope enforced).
- **Request Body (`registerDeviceTokenSchema`)**:
  - `token` (`string`, required, 10-4096 chars)
  - `platform` (`"web_fcm" | "android_fcm" | "ios_fcm"`, required)
  - `deviceLabel` (`string | null`, optional, max 120)
- **Success `201 Created`**: `DeviceTokenDto`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `503 DB_UNCONFIGURED`.

#### `DELETE /api/v1/device-tokens`
Revokes a device token by query parameter (`?id=<uuid>` or `?token=<fcm-token>`) or JSON body (`{ "token": "..." }`).
- **Auth**: Any valid `resolveApiAuth()` credential (no specific scope enforced).
- **Success `200 OK`**: `{ "revokedId": "<uuid>" }`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `DELETE /api/v1/device-tokens/{id}`
Revokes a device token by UUID.
- **Auth**: Any valid `resolveApiAuth()` credential (no specific scope enforced).
- **Path Parameters**: `id` (device token UUID)
- **Success `200 OK`**: `{ "revokedId": "<uuid>" }`
- **Errors**: `401 UNAUTHORIZED`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.10 Personal API Keys

All endpoints in this group require an **interactive session** (`requireInteractiveUser()`); Personal API keys receive `403 FORBIDDEN`.

#### `GET /api/v1/api-keys`
Lists Personal API Keys owned by the user (metadata and `keyPrefix` only; hashes and plaintext tokens are never returned).
- **Auth**: Interactive session / JWT
- **Success `200 OK`**: `ApiKeyDto[]`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/api-keys`
Generates a new `wl_live_<64-hex>` Personal API Key. `plaintextToken` is returned **once** at creation time.
- **Auth**: Interactive session / JWT
- **Request Body (`createApiKeySchema`)**:
  - `name` (`string`, required, 1-80)
  - `scopes` (`ApiKeyScope[]`, required, min 1 item)
  - `expiresInDays` (`integer | null`, optional, `1..3650`)
- **Success `201 Created`**: `{ "apiKey": ApiKeyDto, "plaintextToken": "wl_live_..." }`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 DB_UNCONFIGURED`.

#### `DELETE /api/v1/api-keys/{id}`
Revokes an active Personal API Key (`revokedAt = now`).
- **Auth**: Interactive session / JWT
- **Path Parameters**: `id` (API key UUID)
- **Success `200 OK`**: `{ "id": "<uuid>", "revokedAt": "2026-12-01T..." }`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.11 Share Links Management

All endpoints in this group require an **interactive session** (`requireInteractiveUser()`).

#### `GET /api/v1/share-links`
Lists share links owned by the user, optionally filtered by `taskId` or `projectId`.
- **Auth**: Interactive session / JWT
- **Query Parameters**: `taskId` (optional UUID), `projectId` (optional UUID).
- **Success `200 OK`**: `ShareLinkDto[]`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/share-links`
Creates a project request link (`/p/{token}`) or task deliverable review link (`/r/{token}`). `plaintextToken` and `sharePath` are returned **once** upon creation.
- **Auth**: Interactive session / JWT
- **Request Body (`createShareLinkSchema`)**:
  - `scope` (`"project" | "task"`, required)
  - `projectId` (`string` UUID, required when `scope === "project"`, forbidden when `"task"`)
  - `taskId` (`string` UUID, required when `scope === "task"`, forbidden when `"project"`)
  - `label` (`string | null`, optional, max 120)
  - `pin` (`string | null`, optional, 4-8 digits)
  - `canCreateRequest` (`boolean`, optional, default `false`; forced `false` for `"task"`)
  - `canSubmitRevision` (`boolean`, optional, default `true`; forced `false` for `"project"`)
  - `expiresInDays` (`integer | null`, optional, `1..365`)
- **Success `201 Created`**: `{ "shareLink": ShareLinkDto, "plaintextToken": "...", "sharePath": "/r/..." }`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`, `503 SHARE_SECRET_UNCONFIGURED`.

#### `DELETE /api/v1/share-links/{id}`
Revokes a share link immediately (`revokedAt = now`).
- **Auth**: Interactive session / JWT
- **Path Parameters**: `id` (share link UUID)
- **Success `200 OK`**: `{ "revokedId": "<uuid>" }`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.12 Public Stakeholder Portals

No login required. Protected by unguessable share tokens (`base64url`) and optional scrypt-hashed PINs with 12-hour `HttpOnly` signed cookies.

#### `POST /api/v1/public/verify-pin`
Verifies a share link PIN and sets the `wl_share_pin_<tokenHash16>` cookie. Rate-limited to **5 failed attempts per 15 minutes** per `(clientIp, tokenHash)`.
- **Auth**: Public
- **Request Body (`verifySharePinSchema`)**:
  - `token` (`string`, required, 8-128)
  - `pin` (`string`, required, 4-8 digits)
- **Success `200 OK`**: `{ "verified": true }` (+ `Set-Cookie`)
- **Errors**: `400 VALIDATION_ERROR`, `401 INVALID_PIN` (`details.remainingAttempts`), `429 RATE_LIMITED` (`Retry-After` header, `details.retryAfterSeconds`), `503 DB_UNCONFIGURED`, `503 SHARE_SECRET_UNCONFIGURED`.

#### `GET /api/v1/public/p/{token}`
Fetches project portal metadata and up to 10 recent stakeholder requests (`source = "stakeholder_link"`).
- **Auth**: Public project share token (`scope = "project"`)
- **Success `200 OK`**:
  - When PIN-locked and cookie absent/invalid: `{ "pinRequired": true, "label": "Client Portal" }`
  - When unlocked:
    ```json
    {
      "ok": true,
      "data": {
        "pinRequired": false,
        "label": "Client Portal",
        "canCreateRequest": true,
        "r2Enabled": true,
        "project": { "id": "...", "name": "...", "category": "Client", "color": "#4F46E5" },
        "recentRequests": [
          { "id": "...", "title": "...", "status": "backlog", "priority": "medium", "requesterName": "Budi", "createdAt": "..." }
        ]
      }
    }
    ```
- **Errors**: `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/public/p/{token}`
Submits a new stakeholder task request (`status: "backlog"`, `source: "stakeholder_link"`) and dispatches a `stakeholder_request` notification (push + email).
- **Auth**: Public project share token (+ valid PIN cookie if PIN-enabled; requires `canCreateRequest === true`)
- **Request Body (`publicProjectRequestSchema`)**:
  - `title` (`string`, required, 1-200)
  - `description` (`string | null`, optional, max 10000)
  - `requesterName` (`string`, required, 1-120)
  - `priority` (`TaskPriority`, optional, default `"medium"`)
  - `dueAt` (`string | null`, optional ISO datetime with offset)
- **Success `201 Created`**: `{ "id": "...", "title": "...", "status": "backlog", "priority": "medium", "requesterName": "...", "createdAt": "..." }`
- **Errors**: `400 VALIDATION_ERROR`, `403 PIN_REQUIRED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/public/p/{token}/presign-upload`
Presigns a 5-minute direct R2 `PUT` upload for a task previously created via the same project share link (`source = "stakeholder_link"`).
- **Auth**: Public project share token (+ PIN cookie; requires `canCreateRequest === true`)
- **Request Body (`publicPresignUploadSchema`)**:
  - `taskId` (`string` UUID, **required** in this handler)
  - `filename` (`string`, required, 1-255)
  - `mimeType` (`ALLOWED_ATTACHMENT_MIME_TYPES`, required)
  - `sizeBytes` (`integer`, required, `1..15728640`)
- **Success `201 Created`**: `{ "attachmentId": "<uuid>", "uploadUrl": "https://...", "expiresInSeconds": 300 }`
- **Errors**: `400 VALIDATION_ERROR`, `403 PIN_REQUIRED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`, `503 R2_UNCONFIGURED`.

#### `POST /api/v1/public/p/{token}/attachments/{attachmentId}/confirm`
Confirms a stakeholder project request upload via R2 `HeadObject` size verification.
- **Auth**: Public project share token (+ PIN cookie)
- **Success `200 OK`**: `{ "id": "<uuid>", "originalFilename": "...", "uploadStatus": "ready" }`
- **Errors**: `400 OBJECT_NOT_FOUND`, `400 SIZE_MISMATCH`, `403 PIN_REQUIRED`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`, `503 R2_UNCONFIGURED`.

#### `GET /api/v1/public/r/{token}`
Fetches task deliverable review data, versioned revision rounds, and ready attachments.
- **Auth**: Public task review token (`scope = "task"`)
- **Success `200 OK`**:
  - When PIN-locked: `{ "pinRequired": true, "label": "v2 Review" }`
  - When unlocked: `{ "pinRequired": false, "label": "...", "canSubmitRevision": true, "r2Enabled": true, "task": { "id", "projectName", "title", "description", "status", "priority", "dueAt", "currentRoundNumber", "revisionRounds": [...], "attachments": [...] } }`
- **Errors**: `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/public/r/{token}`
Submits a stakeholder review decision (`approve` or `request_revision`) against the task's latest revision round and dispatches a `stakeholder_approved` or `stakeholder_revision` notification (push + email).
- **Auth**: Public task review token (+ PIN cookie; requires `canSubmitRevision === true`)
- **Request Body (`publicReviewActionSchema`)**:
  - `action` (`"approve" | "request_revision"`, required)
  - `reviewerName` (`string | null`, optional, max 120)
  - `items` (`Array<{ content: string (1-500), sourceNote?: string | null (<=4000) }>`, required non-empty when `action === "request_revision"`, max 50)
- **Success `200 OK`**: Full refreshed review portal payload (same shape as `GET /api/v1/public/r/{token}`).
- **Errors**: `400 VALIDATION_ERROR`, `400 NO_DELIVERABLE`, `403 PIN_REQUIRED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/public/r/{token}/presign-upload`
Presigns a 5-minute direct R2 `PUT` upload for stakeholder revision reference attachments. `taskId` in body is ignored in favor of the share link's `taskId`; optional `revisionRoundId` is verified against the task.
- **Auth**: Public task review token (+ PIN cookie; requires `canSubmitRevision === true`)
- **Request Body (`publicPresignUploadSchema`)**: `revisionRoundId?`, `filename`, `mimeType`, `sizeBytes`.
- **Success `201 Created`**: `{ "attachmentId": "<uuid>", "uploadUrl": "https://...", "expiresInSeconds": 300 }`
- **Errors**: `400 VALIDATION_ERROR`, `403 PIN_REQUIRED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`, `503 R2_UNCONFIGURED`.

#### `POST /api/v1/public/r/{token}/attachments/{attachmentId}/confirm`
Confirms a stakeholder review upload via R2 `HeadObject` and returns `AttachmentDto`.
- **Auth**: Public task review token (+ PIN cookie)
- **Success `200 OK`**: `AttachmentDto`
- **Errors**: `400 OBJECT_NOT_FOUND`, `400 SIZE_MISMATCH`, `403 PIN_REQUIRED`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`, `503 R2_UNCONFIGURED`.

#### `GET /api/v1/public/r/{token}/attachments/{attachmentId}/presign-download`
Generates a 15-minute presigned R2 `GET` URL (`Content-Disposition: inline`) for a ready attachment on the shared task.
- **Auth**: Public task review token (+ PIN cookie)
- **Success `200 OK`**: `{ "id": "<uuid>", "downloadUrl": "https://...", "expiresInSeconds": 900 }`
- **Errors**: `403 PIN_REQUIRED`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`, `503 R2_UNCONFIGURED`.

---

### 5.13 AI Assistant & BYOK Settings

All endpoints in this group are interactive-only (`requireInteractiveUser()`), except `GET /api/v1/ai/health` when neither Supabase nor `LOCAL_DEV_AUTH` is configured (preview mode).

#### `POST /api/v1/ai/chat`
Runs the Workloop agentic assistant loop (`maxDuration = 120`, up to `MAX_TOOL_ROUNDS = 2` tool-calling iterations) with read tools (`listTasks`, `getTaskRevisionHistory`, `getWorkloadSummary`) and draft-only write tools (`proposeTaskFromBrief`, `proposeRevisionItems`, `draftReviewMessage`). Draft tools **never mutate the database directly**; they emit editable Draft Confirmation Cards for human review.

- **Auth**: Interactive session / JWT
- **Request Body (`aiChatRequestSchema`)**:
  - `conversationId` (`string | null`, optional UUID; creates a new `ai_conversations` row if omitted)
  - `messages` (`Array<{ role: "user" | "assistant", content: string (1-6000) }>`, required, 1-30 messages)
  - `stream` (`boolean`, optional, default `true`)
  - `maxNewTokens` (`integer`, optional, `64..2048`, default `768`)
  - `source` (`"server" | "byok"`, optional override for the user's saved `activeSource`)

- **Success `200 OK` (`stream: false`)**: JSON envelope with `AiChatDonePayload`:
  ```json
  {
    "ok": true,
    "data": {
      "conversationId": "<uuid>",
      "messageId": "<uuid>",
      "content": "Here is a draft task brief for your review.",
      "draftCards": [],
      "citations": [],
      "toolsUsed": ["proposeTaskFromBrief"]
    }
  }
  ```

- **Success `200 OK` (`stream: true`, Server-Sent Events)**:
  Headers: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`.
  Events emitted:
  - `status`: `{ "stage": "thinking" | "generating", "message": "..." }` or `{ "stage": "tool", "tool": "listTasks", "message": "..." }`
  - `token`: `{ "delta": "partial text..." }` (raw `<tool_call>...</tool_call>` XML blocks are stripped by a stateful stream filter)
  - `citation`: `AiReadCitationDto` (`{ "tool": "listTasks", "summary": "...", "count": 4, "taskIds": ["..."] }`)
  - `draft_card`: `AiDraftCardDto` (`kind: "task_brief" | "revision_items" | "review_message"`)
  - `done`: `AiChatDonePayload`
  - `error`: `{ "detail": "..." }`

  Example wire frames:
  ```text
  event: status
  data: {"stage":"tool","tool":"listTasks","message":"Checking tasks in Workloop..."}

  event: citation
  data: {"tool":"listTasks","summary":"Found 3 matching task(s)","count":3,"taskIds":["..."]}

  event: token
  data: {"delta":"You have 3 overdue tasks today."}

  event: done
  data: {"conversationId":"...","messageId":"...","content":"You have 3 overdue tasks today.","draftCards":[],"citations":[...],"toolsUsed":["listTasks"]}
  ```

- **Errors**: `400 VALIDATION_ERROR`, `400 AI_BYOK_ERROR`, `400 AI_BYOK_NOT_CONFIGURED`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `502 AI_SERVICE_UNAVAILABLE`, `503 DB_UNCONFIGURED`, `503 AI_SERVICE_UNCONFIGURED`.

#### `POST /api/v1/ai/feedback`
Captures thumbs up/down ratings, user-edited `correctedToolCalls` from Draft Confirmation Cards, and notes into `ai_feedback` alongside the snapshotted `prompt_messages_json` and `raw_tool_calls_json`.
- **Auth**: Interactive session / JWT
- **Request Body (`aiFeedbackSchema`)**:
  - `messageId` (`string` UUID, required)
  - `rating` (`"up" | "down" | null`, optional)
  - `correctedToolCalls` (`AiToolCall[] | null`, optional, max 10)
  - `notes` (`string | null`, optional, max 2000)
  - Requires at least one of `rating`, non-empty `correctedToolCalls`, or non-empty `notes`.
- **Success `201 Created`**: `AiFeedbackResultDto` (`{ id, messageId, rating, hasCorrection, createdAt }`)
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/ai/feedback/export`
Exports unexported `ai_feedback` rows (`exported_to_sft_at IS NULL`) in OpenAI SFT v2 training format (JSONL by default, or `{ ok: true, data: AiSftExportResultDto }`) and stamps `exported_to_sft_at` unless `markExported: false`.
- **Auth**: Interactive session / JWT (scoped to caller) or `CRON_SECRET`
- **Request Body (`exportAiFeedbackSchema`, optional)**:
  - `limit` (`integer`, optional, `1..500`, default `200`)
  - `markExported` (`boolean`, optional, default `true`)
  - `includeExported` (`boolean`, optional, default `false`)
  - `includeNegativeOnly` (`boolean`, optional, default `false`)
  - `format` (`"jsonl" | "json"`, optional, default `"jsonl"`)
  - `ownerId` (`string` UUID, optional; honored only with `CRON_SECRET`)
- **Success `200 OK`**: `application/x-ndjson` stream (with `X-Workloop-Export-Count` and `X-Workloop-Export-Marked` headers) or `AiSftExportResultDto` when `format: "json"`.
- **Errors**: `400 INVALID_JSON`, `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 DB_UNCONFIGURED`.

#### `GET /api/v1/ai/health`
Returns health and configuration status of the active AI source (`server` or `byok`).
- **Auth**: Interactive session / JWT when Supabase or `LOCAL_DEV_AUTH` is enabled; open in preview mode.
- **Query Parameters**:
  - `source` (`"server" | "byok"`, optional; defaults to user's `activeSource`)
  - `probe` (`string`, optional; `"1"` forces an upstream `/models` or `/health` probe even when `LLM_SKIP_HEALTH_PROBE=true` or `source=byok`)
- **Success `200 OK`**: `AiHealthDto` (`status: "online" | "offline" | "unconfigured" | "standby"`, `provider`, `model`, `adapter`, `availableAdapters`, `device`, `dtype`, `latencyMs`, `source`, `activeSource`, `byokConfigured`, `byokPreset`, `byokModel`, `serverConfigured`, `serverModel`).
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN`.

#### `GET /api/v1/ai/settings`
Reads the user's BYOK AI provider configuration without returning the decrypted API key (returns `hasApiKey` and masked `apiKeyHint`).
- **Auth**: Interactive session / JWT
- **Success `200 OK`**: `AiUserSettingsDto`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 DB_UNCONFIGURED`.

#### `PUT /api/v1/ai/settings`
Saves or updates the user's BYOK AI provider configuration. Encrypts `apiKey` with AES-256-GCM using `AI_SETTINGS_ENCRYPTION_KEY`. If `apiKey` is omitted or blank, the previously encrypted key is preserved.
- **Auth**: Interactive session / JWT
- **Request Body (`upsertAiSettingsSchema`)**:
  - `activeSource` (`"server" | "byok"`, required)
  - `providerPreset` (`"gemini" | "groq" | "openrouter" | "custom"`, required)
  - `baseUrl` (`string | null`, optional, max 500; required and SSRF-validated public HTTPS URL when `providerPreset === "custom"`)
  - `modelName` (`string`, required, 1-160)
  - `apiKey` (`string`, optional, max 512)
- **Success `200 OK`**: Updated `AiUserSettingsDto`
- **Errors**: `400 VALIDATION_ERROR`, `400 API_KEY_REQUIRED`, `400 INVALID_BASE_URL`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 DB_UNCONFIGURED`, `503 ENCRYPTION_UNCONFIGURED`.

#### `DELETE /api/v1/ai/settings`
Deletes the user's saved BYOK configuration and resets to server defaults.
- **Auth**: Interactive session / JWT
- **Success `200 OK`**: Default `AiUserSettingsDto`
- **Errors**: `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/ai/settings/test`
Tests an OpenAI-compatible BYOK provider configuration (`GET /models` with fallback to a minimal `POST /chat/completions`) using either the submitted `apiKey` or the stored encrypted key.
- **Auth**: Interactive session / JWT
- **Request Body (`testAiSettingsSchema`)**:
  - `providerPreset` (`"gemini" | "groq" | "openrouter" | "custom"`, required)
  - `baseUrl` (`string | null`, optional, max 500)
  - `modelName` (`string`, required, 1-160)
  - `apiKey` (`string`, optional, max 512)
- **Success `200 OK`**: `AiConnectionTestResultDto` (`{ ok, latencyMs, model, message }`)
- **Errors**: `400 VALIDATION_ERROR`, `400 API_KEY_REQUIRED`, `400 ENCRYPTION_ERROR`, `400 INVALID_BASE_URL`, `401 UNAUTHORIZED`, `403 FORBIDDEN`.

#### `GET /api/v1/ai/conversations`
Lists recent AI chat conversations owned by the user, ordered by `updatedAt DESC`.
- **Auth**: Interactive session / JWT
- **Query Parameters**:
  - `limit` (`integer`, optional, `1..50`, default `25`)
- **Success `200 OK`**: `AiConversationSummaryDto[]` (`{ id, title, messageCount, lastMessagePreview, createdAt, updatedAt }[]`)
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 DB_UNCONFIGURED`.

#### `GET /api/v1/ai/conversations/{id}`
Retrieves messages, parsed Draft Confirmation Cards, and feedback ratings for a conversation.
- **Auth**: Interactive session / JWT
- **Path Parameters**: `id` (conversation UUID)
- **Success `200 OK`**: `AiConversationDetailDto`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

#### `DELETE /api/v1/ai/conversations/{id}`
Deletes an AI conversation and cascades its stored messages and feedback rows.
- **Auth**: Interactive session / JWT
- **Path Parameters**: `id` (conversation UUID)
- **Success `200 OK`**: `{ "id": "<uuid>", "deleted": true }`
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `503 DB_UNCONFIGURED`.

---

### 5.14 Account Management

All endpoints in this group require an **interactive cookie session** (`authType === "session"`); Personal API keys and Bearer JWTs receive `403 FORBIDDEN`.

#### `PATCH /api/v1/account`
Updates the signed-in user's display name in Supabase user metadata (`full_name` and `display_name`).
- **Auth**: Interactive cookie session only
- **Request Body (`updateAccountProfileSchema`)**:
  - `displayName` (`string`, required, max 80)
- **Success `200 OK`**: `{ "email": "user@example.com", "displayName": "Rizal" }`
- **Errors**: `400 VALIDATION_ERROR`, `400 ACCOUNT_UPDATE_FAILED`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 AUTH_UNCONFIGURED`.

#### `DELETE /api/v1/account`
Permanently deletes all workspace data owned by the user in a database transaction, deletes the Supabase Auth user via `SUPABASE_SERVICE_ROLE_KEY`, and removes R2 attachment objects.
- **Auth**: Interactive cookie session only
- **Request Body (`deleteAccountSchema`)**:
  - `currentPassword` (`string`, required when Supabase Auth is configured, max 128)
  - `confirmation` (`"DELETE"`, required literal)
- **Success `200 OK`**: `{ "deleted": true }`
- **Errors**: `400 VALIDATION_ERROR`, `400 INVALID_CURRENT_PASSWORD`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 DB_UNCONFIGURED`, `503 ACCOUNT_DELETE_UNCONFIGURED`, `503 AUTH_UNCONFIGURED`.

#### `POST /api/v1/account/password`
Verifies the user's current password and updates to a new password.
- **Auth**: Interactive cookie session only
- **Request Body (`changePasswordSchema`)**:
  - `currentPassword` (`string`, required, 1-128)
  - `newPassword` (`string`, required, 6-128)
- **Success `200 OK`**: `{ "updated": true }`
- **Errors**: `400 VALIDATION_ERROR`, `400 PASSWORD_UNCHANGED`, `400 INVALID_CURRENT_PASSWORD`, `400 PASSWORD_UPDATE_FAILED`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `503 AUTH_UNCONFIGURED`.

---

### 5.15 Internal Cron Jobs

Scheduled via Supabase `pg_cron` + `pg_net` (`apps/web/src/db/pg_cron.sql`) or external scheduler. All routes require `Authorization: Bearer <CRON_SECRET>`.

#### `POST /api/v1/cron/reminders`
Intended cadence: **every 5 minutes** (`*/5 * * * *`).
1. Queries up to 100 due `task_reminders` (`remind_at <= now`, `sent_at IS NULL`, `cancelled_at IS NULL`). Cancels reminders whose parent task is `done` or archived; otherwise dispatches notifications (`dedupeKey: rem:{id}`) and sets `sent_at = now`.
2. Queries up to 200 open, unarchived overdue tasks (`due_at <= now`, `status != 'done'`) and dispatches daily deduplicated overdue alerts (`dedupeKey: overdue:{taskId}:{jakartaDate}`, push + email).
- **Success `200 OK`**: `{ "processedAt": "...", "sentReminders": 2, "cancelledReminders": 0, "overdueNotified": 1 }`
- **Errors**: `401 UNAUTHORIZED`, `503 CRON_UNCONFIGURED`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/cron/daily-digest`
Intended cadence: **daily at 07:30 WIB** (`30 0 * * *` UTC).
1. Spawns tasks for active `recurring_rules` with `next_run_at <= now`.
2. Auto-archives tasks where `status = 'done'`, `completed_at < now - 7 days`, and `archived_at IS NULL`.
3. Schedules `h_zero` (due today WIB) and `h_minus_1` (due tomorrow WIB) `task_reminders` at 08:00 WIB without duplicating existing non-cancelled auto-reminders.
4. Dispatches a push-only Morning Digest notification per owner (`dedupeKey: digest:{ownerId}:{jakartaDate}`).
- **Success `200 OK`**: `{ "processedAt": "...", "spawnedRecurring": 1, "autoArchivedCount": 3, "scheduledAutoReminders": 4, "digestsSent": 1 }`
- **Errors**: `401 UNAUTHORIZED`, `503 CRON_UNCONFIGURED`, `503 DB_UNCONFIGURED`.

#### `POST /api/v1/cron/cleanup-r2`
Intended cadence: **daily at 02:00 WIB** (`0 19 * * *` UTC).
Finds up to 100 `pending` attachments older than 24 hours, deletes their objects in Cloudflare R2 (if configured), and sets `upload_status = "deleted"`.
- **Success `200 OK`**: `{ "cleanedCount": 2 }`
- **Errors**: `401 UNAUTHORIZED`, `503 CRON_UNCONFIGURED`, `503 DB_UNCONFIGURED`.

---

## 6. End-to-End cURL Workflows

### A. Create and Update a Task with a Personal API Key

```bash
export WL_URL="http://localhost:3000"
export WL_KEY="wl_live_your_64_char_hex_token"

# 1. Create a task (source will automatically be recorded as "api_key")
curl -sS -X POST "$WL_URL/api/v1/tasks" \
  -H "Authorization: Bearer $WL_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Reconcile Q4 revenue export",
    "priority": "high",
    "dueAt": "2026-12-02T17:00:00+07:00"
  }'

# 2. Mark task as done
curl -sS -X PATCH "$WL_URL/api/v1/tasks/<TASK_ID>/status" \
  -H "Authorization: Bearer $WL_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "status": "done" }'
```

### B. 3-Step Private Attachment Upload to Cloudflare R2

```bash
# 1. Request presigned PUT URL
PRESIGN=$(curl -sS -X POST "$WL_URL/api/v1/attachments/presign-upload" \
  -H "Authorization: Bearer $WL_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "taskId": "<TASK_ID>",
    "filename": "report.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 12345
  }')

ATT_ID=$(echo "$PRESIGN" | jq -r '.data.attachmentId')
PUT_URL=$(echo "$PRESIGN" | jq -r '.data.uploadUrl')

# 2. Upload binary directly to R2
curl -sS -X PUT "$PUT_URL" \
  -H "Content-Type: application/pdf" \
  --data-binary @report.pdf

# 3. Confirm upload (server verifies object via HeadObject)
curl -sS -X POST "$WL_URL/api/v1/attachments/$ATT_ID/confirm" \
  -H "Authorization: Bearer $WL_KEY"
```

### C. Public Stakeholder PIN Verification & Review Submission

```bash
# 1. Unlock PIN-protected review link and save cookie jar
curl -sS -c cookies.txt -X POST "$WL_URL/api/v1/public/verify-pin" \
  -H "Content-Type: application/json" \
  -d '{ "token": "<SHARE_TOKEN>", "pin": "1234" }'

# 2. Submit revision checklist items
curl -sS -b cookies.txt -X POST "$WL_URL/api/v1/public/r/<SHARE_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "request_revision",
    "reviewerName": "Finance Lead",
    "items": [
      {
        "content": "Adjust Y-axis scale to millions",
        "sourceNote": "Slide 2 chart"
      }
    ]
  }'
```

### D. Stream AI Assistant Chat (Interactive Session Cookie)

```bash
curl -N -X POST "$WL_URL/api/v1/ai/chat" \
  -H "Authorization: Bearer <SUPABASE_USER_JWT>" \
  -H "Content-Type: application/json" \
  -d '{
    "stream": true,
    "messages": [
      { "role": "user", "content": "Ringkas task yang overdue minggu ini" }
    ]
  }'
```

### E. Trigger Cron Endpoint Manually

```bash
curl -sS -X POST "$WL_URL/api/v1/cron/reminders" \
  -H "Authorization: Bearer $CRON_SECRET"
```
