# Graph Report - workloop  (2026-12-01)

## Corpus Check
- 135 files · ~90,045 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 1182 nodes · 3504 edges · 72 communities (62 shown, 10 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 52 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e0ab30fb`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- isDatabaseConfigured
- chat/route.ts
- PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker
- workspace-context.tsx
- 3.3 Sharing, Reminders, Notifications & API Keys
- src/index.ts
- user-settings.ts
- web/package.json
- share-links.ts
- schemas.ts
- dependencies
- constants.ts
- 5.13 AI Assistant & BYOK Settings
- ai-draft-cards.tsx
- compilerOptions
- db
- scripts
- ai/health/route.ts
- TaskDetailDrawer
- shared/package.json
- tasks
- workspace-data.ts
- settings/page.tsx
- compilerOptions
- useLocale
- scripts
- eslint.config.mjs
- ai-drawer.tsx
- manifest.json
- keyboard-provider.tsx
- cn
- llm-client.ts
- Workloop Deployment & Environment Guide
- allowBuilds
- 5. Endpoint Reference
- next.config.ts
- postcss.config.mjs
- notifications.ts
- 5.12 Public Stakeholder Portals
- Workloop
- TaskPriority
- Workloop REST & SSE API Reference
- 5.5 Versioned Revisions
- Workloop Architecture & Subsystems
- 2. Environment Variables Reference
- recurring.ts
- 5.2 Projects
- 5.7 Attachments (Cloudflare R2)
- 2. Authentication & Authorization
- TagDto
- 5.9 Notifications & Device Tokens
- 6. End-to-End cURL Workflows
- tools.ts
- ai/health/route.ts
- notifications.ts
- 5.11 Share Links Management
- 5.14 Internal Cron Jobs
- Workloop Database Schema & Operations
- RecurringRuleDto
- types.ts
- ApiKeyScope
- @aws-sdk/s3-request-presigner
- tailwind-merge
- WorkspaceBootstrapData
- 3.1 Core Workspace Tables
- `POST /api/v1/ai/chat`
- 3.4 AI Conversations, SFT Feedback & BYOK Settings

## God Nodes (most connected - your core abstractions)
1. `isDatabaseConfigured()` - 115 edges
2. `getDb()` - 113 edges
3. `fail()` - 112 edges
4. `ok()` - 88 edges
5. `authErrorResponse()` - 86 edges
6. `resolveApiAuth()` - 75 edges
7. `next` - 66 edges
8. `fromZodError()` - 59 edges
9. `drizzle-orm` - 53 edges
10. `useLocale()` - 47 edges

## Surprising Connections (you probably didn't know these)
- ``POST /api/v1/tasks/{id}/reminders`` --references--> `TaskReminderDto`  [INFERRED]
  docs/API.md → packages/shared/src/types.ts
- ``POST /api/v1/public/p/{token}`` --references--> `TaskPriority`  [INFERRED]
  docs/API.md → packages/shared/src/constants.ts
- `Standard Error Codes` --references--> `ApiKeyScope`  [INFERRED]
  docs/API.md → packages/shared/src/constants.ts
- `Standard JSON Response Envelope` --references--> `fromZodError()`  [INFERRED]
  docs/API.md → apps/web/src/lib/api-response.ts
- `2.3 Interactive-Only Endpoints (`requireInteractiveUser`)` --references--> `requireInteractiveUser()`  [INFERRED]
  docs/API.md → apps/web/src/lib/auth.ts

## Import Cycles
- None detected.

## Communities (72 total, 10 thin omitted)

### Community 0 - "isDatabaseConfigured"
Cohesion: 0.09
Nodes (111): dynamic, POST(), DELETE(), dynamic, GET(), PUT(), dynamic, POST() (+103 more)

### Community 1 - "chat/route.ts"
Cohesion: 0.11
Nodes (19): buildDraftReadySummary(), dynamic, getToolStatusMessage(), maxDuration, POST(), runAgenticChat(), aiConversations, aiMessages (+11 more)

### Community 2 - "PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker"
Cohesion: 0.05
Nodes (38): 10. Security, Privacy & Non-Functional Requirements, 11. Phased Execution Roadmap, 1.1 Problem Statement, 1.2 Core Product Principles, 1. Executive Summary, Problem Statement & Core Principles, 2. Core User Flows (Locked), 3.1 High-Level Architecture, 3.2 TypeScript Monorepo Layout (`/home/rizalkurnia/Projects/workloop/`) (+30 more)

### Community 3 - "workspace-context.tsx"
Cohesion: 0.11
Nodes (6): dynamic, WorkspaceLayout(), parseApiJson(), sortProjectsByName(), WorkspaceContext, WorkspaceProvider()

### Community 4 - "3.3 Sharing, Reminders, Notifications & API Keys"
Cohesion: 0.20
Nodes (10): 3.2 Deliverable Revisions & Private Attachments, 3.3 Sharing, Reminders, Notifications & API Keys, 3. Tables Reference (`apps/web/src/db/schema.ts`), `attachments`, `device_tokens`, `notifications`, `revision_items`, `revision_rounds` (+2 more)

### Community 5 - "src/index.ts"
Cohesion: 0.13
Nodes (14): inter, jetbrainsMono, metadata, RootLayout(), LocaleContext, LocaleContextValue, LocaleProvider(), normalizeLocale() (+6 more)

### Community 6 - "user-settings.ts"
Cohesion: 0.12
Nodes (14): userAiSettings, decryptSecret(), encryptSecret(), getEncryptionKey(), getRawEncryptionKey(), isAiEncryptionConfigured(), maskApiKey(), ResolvedLlmConfig (+6 more)

### Community 7 - "web/package.json"
Cohesion: 0.11
Nodes (24): devDependencies, dotenv-cli@^8.0.0, drizzle-kit@^0.31.4, eslint@^9.26.0, eslint-config-next@15.3.6, tailwindcss@^4.1.6, @tailwindcss/postcss@^4.1.6, @types/node@^22.15.0 (+16 more)

### Community 8 - "share-links.ts"
Cohesion: 0.17
Nodes (20): POST(), shareLinks, generatePersonalApiKey(), hashSecret(), checkPinRateLimit(), clearPinFailures(), createPinCookieValue(), extractClientIp() (+12 more)

### Community 9 - "schemas.ts"
Cohesion: 0.06
Nodes (34): aiChatRequestSchema, aiFeedbackSchema, aiToolCallSchema, createApiKeySchema, createProjectSchema, createRecurringRuleSchema, createRevisionItemSchema, createRevisionRoundSchema (+26 more)

### Community 10 - "dependencies"
Cohesion: 0.09
Nodes (22): dependencies, @aws-sdk/client-s3@^3.780.0, clsx@^2.1.1, drizzle-orm@^0.44.2, firebase@^13.4.0, lucide-react@^0.511.0, next@^15.3.6, postgres@^3.4.7 (+14 more)

### Community 11 - "constants.ts"
Cohesion: 0.05
Nodes (36): AI_ALL_TOOLS, AI_BYOK_PRESET_META, AI_BYOK_PRESETS, AI_DRAFT_CARD_KINDS, AI_DRAFT_TOOLS, AI_DUE_RANGES, AI_FEEDBACK_RATINGS, AI_PROVIDER_SOURCES (+28 more)

### Community 12 - "5.13 AI Assistant & BYOK Settings"
Cohesion: 0.19
Nodes (14): 5.13 AI Assistant & BYOK Settings, `DELETE /api/v1/ai/settings`, `GET /api/v1/ai/health`, `GET /api/v1/ai/settings`, `POST /api/v1/ai/feedback`, `POST /api/v1/ai/settings/test`, `PUT /api/v1/ai/settings`, AiByokPreset (+6 more)

### Community 13 - "ai-draft-cards.tsx"
Cohesion: 0.13
Nodes (11): AiDraftCardList(), ReviewMessageCard(), handleCopy(), RevisionItemsCard(), handleApply(), hasEdits(), submitAiCorrectionFeedback(), TaskBriefCard() (+3 more)

### Community 14 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 15 - "db"
Cohesion: 0.11
Nodes (18): container_name, environment, healthcheck, image, ports, restart, volumes, POSTGRES_DB (+10 more)

### Community 16 - "scripts"
Cohesion: 0.12
Nodes (17): devDependencies, turbo@^2.5.4, engines, node, name, packageManager, private, scripts (+9 more)

### Community 17 - "ai/health/route.ts"
Cohesion: 0.19
Nodes (14): @supabase/ssr@^0.6.1, LoginPage(), handleSubmit(), handleSignOut(), createBrowserSupabaseClient(), isSupabaseClientConfigured(), getSupabasePublicConfig(), SupabasePublicConfig (+6 more)

### Community 19 - "shared/package.json"
Cohesion: 0.15
Nodes (14): dependencies, zod@^3.25.0, devDependencies, typescript@^5.8.0, exports, typescript, zod, name (+6 more)

### Community 20 - "tasks"
Cohesion: 0.13
Nodes (14): dependsOn, inputs, outputs, cache, persistent, dependsOn, $schema, tasks (+6 more)

### Community 21 - "workspace-data.ts"
Cohesion: 0.14
Nodes (14): getLocalDevUser(), DEMO_API_KEYS, DEMO_DEVICE_TOKENS, DEMO_NOTIFICATIONS, DEMO_PROJECTS, DEMO_RECURRING_RULES, DEMO_SHARE_LINKS, DEMO_TAGS (+6 more)

### Community 22 - "settings/page.tsx"
Cohesion: 0.10
Nodes (8): SettingsPage(), handleEnableWebPush(), SettingsTab, AiByokSettings(), ThemeMode, getFirebaseClientConfig(), isFcmClientConfigured(), requestWebPushToken()

### Community 23 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 24 - "useLocale"
Cohesion: 0.14
Nodes (19): ArchivePage(), BoardPage(), NotificationsPage(), ProjectDetailPage(), ProjectsPage(), RecurringPage(), WEEKDAY_VALUES, BentoTaskRow() (+11 more)

### Community 25 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:generate, db:migrate, db:push, db:studio, dev, lint (+2 more)

### Community 26 - "eslint.config.mjs"
Cohesion: 0.22
Nodes (6): compat, __dirname, eslintConfig, __filename, @eslint/eslintrc@^3.3.1, @eslint/eslintrc

### Community 27 - "ai-drawer.tsx"
Cohesion: 0.15
Nodes (8): AiByokSettingsProps, AiDrawer(), DrawerMessage, ChatMarkdown, ChatMarkdownProps, isSafeLinkUrl(), renderInline(), sanitizeStreamingMarkdown()

### Community 28 - "manifest.json"
Cohesion: 0.25
Nodes (7): background_color, description, display, name, short_name, start_url, theme_color

### Community 29 - "keyboard-provider.tsx"
Cohesion: 0.09
Nodes (18): PublicProjectSharePage(), PublicReviewSharePage(), EscapeLayerEntry, KeyboardContext, KeyboardContextValue, KeyboardProvider(), handleKeyDown(), ProjectShareState (+10 more)

### Community 30 - "cn"
Cohesion: 0.15
Nodes (18): AppShell(), CommandPalette(), handleInputKeyDown(), runItem(), PaletteItem, ESCAPE_PRIORITY, useEscapeLayer(), useKeyboard() (+10 more)

### Community 31 - "llm-client.ts"
Cohesion: 0.12
Nodes (24): handleSubmit(), sendPrompt(), buildLLMHeaders(), CheckLLMHealthOptions, createAbortError(), extractSafeErrorDetail(), formatOpenAICompatibleMessages(), formatQwenFastApiMessages() (+16 more)

### Community 32 - "Workloop Deployment & Environment Guide"
Cohesion: 0.18
Nodes (10): 1. Prerequisites, 3.1 Zero-Config Preview Mode, 3.2 Local PostgreSQL + `LOCAL_DEV_AUTH` (Docker Compose), 3. Setup Modes, 4.1 Supabase PostgreSQL, RLS & `pg_cron`, 4.2 Cloudflare R2 CORS Configuration, 4.3 Generating Secrets, 4. Production Integration Setup (+2 more)

### Community 33 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, @firebase/util, protobufjs, packages

### Community 34 - "5. Endpoint Reference"
Cohesion: 0.18
Nodes (11): 5.10 Personal API Keys, 5.1 System & Health, 5.6 Task Reminders, 5. Endpoint Reference, `DELETE /api/v1/api-keys/{id}`, `DELETE /api/v1/tasks/{id}/reminders/{reminderId}`, `GET /api/v1/api-keys`, `GET /api/v1/health` (+3 more)

### Community 41 - "notifications.ts"
Cohesion: 0.60
Nodes (5): buildEmailHtml(), escapeHtml(), getConfiguredEmailProvider(), isMailerConfigured(), sendTransactionalEmail()

### Community 42 - "5.12 Public Stakeholder Portals"
Cohesion: 0.20
Nodes (10): 5.12 Public Stakeholder Portals, `GET /api/v1/public/p/{token}`, `GET /api/v1/public/r/{token}`, `GET /api/v1/public/r/{token}/attachments/{attachmentId}/presign-download`, `POST /api/v1/public/p/{token}`, `POST /api/v1/public/p/{token}/attachments/{attachmentId}/confirm`, `POST /api/v1/public/p/{token}/presign-upload`, `POST /api/v1/public/r/{token}` (+2 more)

### Community 43 - "Workloop"
Cohesion: 0.22
Nodes (9): API Overview, Documentation, Key Capabilities, Option A: Zero-Config Preview Mode, Option B: Local PostgreSQL (Docker Compose), Quickstart, Tech Stack & Monorepo Structure, Workloop (+1 more)

### Community 44 - "TaskPriority"
Cohesion: 0.26
Nodes (13): ListTasksFilter, 5.4 Tasks, `DELETE /api/v1/tasks/{id}`, `GET /api/v1/tasks`, `GET /api/v1/tasks/{id}`, `PATCH /api/v1/tasks/{id}`, `PATCH /api/v1/tasks/{id}/status`, `POST /api/v1/tasks` (+5 more)

### Community 45 - "Workloop REST & SSE API Reference"
Cohesion: 0.25
Nodes (8): 1. Introduction & Conventions, 3. Shared Enums & Validation Limits, 4. Quick Endpoint Index, Input Formatting Conventions, Standard Error Codes, Standard JSON Response Envelope, Table of Contents, Workloop REST & SSE API Reference

### Community 46 - "5.5 Versioned Revisions"
Cohesion: 0.29
Nodes (8): 5.5 Versioned Revisions, `DELETE /api/v1/revisions/{id}/items/{itemId}`, `GET /api/v1/tasks/{id}/revisions`, `PATCH /api/v1/revisions/{id}/decision`, `PATCH /api/v1/revisions/{id}/items/{itemId}`, `POST /api/v1/revisions/{id}/items`, `POST /api/v1/tasks/{id}/revisions`, RevisionItemDto

### Community 47 - "Workloop Architecture & Subsystems"
Cohesion: 0.15
Nodes (13): 1. High-Level System Architecture, 2. Monorepo Layout, 3. Runtime Operating Modes, 4.1 Route Map (`apps/web/src/app/`), 4.2 Global Shell, i18n, Theming & Keyboard System, 4. Frontend Views & User Experience, 5.1 Task Lifecycle & Versioned Revision Rounds, 5.2 Cloudflare R2 Private Attachment Lifecycle (+5 more)

### Community 48 - "2. Environment Variables Reference"
Cohesion: 0.25
Nodes (8): 2.1 App & Database, 2.2 Authentication (Supabase or Local Dev Auth), 2.3 Cloudflare R2 (Private Attachments), 2.4 Cron & Public Share Link Security, 2.5 Firebase Cloud Messaging (Web Push), 2.6 Transactional Email (Resend or Brevo), 2.7 AI Gateway & BYOK Encryption, 2. Environment Variables Reference

### Community 49 - "recurring.ts"
Cohesion: 0.25
Nodes (18): POST(), POST(), REMINDER_PREFIX, recurringRules, taskReminders, verifyCronRequest(), dispatchNotification(), addLocalDays() (+10 more)

### Community 50 - "5.2 Projects"
Cohesion: 0.38
Nodes (7): 5.2 Projects, `DELETE /api/v1/projects/{id}`, `GET /api/v1/projects`, `GET /api/v1/projects/{id}`, `PATCH /api/v1/projects/{id}`, `POST /api/v1/projects`, ProjectDto

### Community 51 - "5.7 Attachments (Cloudflare R2)"
Cohesion: 0.29
Nodes (7): 5.7 Attachments (Cloudflare R2), `DELETE /api/v1/attachments/{id}`, `GET /api/v1/attachments/{id}/presign-download`, `POST /api/v1/attachments/{id}/confirm`, `POST /api/v1/attachments/presign-upload`, `POST /api/v1/public/r/{token}/attachments/{attachmentId}/confirm`, AttachmentDto

### Community 52 - "2. Authentication & Authorization"
Cohesion: 0.33
Nodes (6): 2.1 Authenticated Workspace & API Key Auth (`resolveApiAuth`), 2.2 Personal API Key Scopes, 2.3 Interactive-Only Endpoints (`requireInteractiveUser`), 2.4 Public Share Links & PIN Cookie, 2.5 Internal Cron Secret (`verifyCronRequest`), 2. Authentication & Authorization

### Community 53 - "TagDto"
Cohesion: 0.40
Nodes (6): 5.3 Tags, `DELETE /api/v1/tags/{id}`, `GET /api/v1/tags`, `PATCH /api/v1/tags/{id}`, `POST /api/v1/tags`, TagDto

### Community 54 - "5.9 Notifications & Device Tokens"
Cohesion: 0.33
Nodes (6): 5.9 Notifications & Device Tokens, `DELETE /api/v1/device-tokens`, `DELETE /api/v1/device-tokens/{id}`, `GET /api/v1/device-tokens`, `GET /api/v1/notifications`, `PATCH /api/v1/notifications`

### Community 55 - "6. End-to-End cURL Workflows"
Cohesion: 0.33
Nodes (6): 6. End-to-End cURL Workflows, A. Create and Update a Task with a Personal API Key, B. 3-Step Private Attachment Upload to Cloudflare R2, C. Public Stakeholder PIN Verification & Review Submission, D. Stream AI Assistant Chat (Interactive Session Cookie), E. Trigger Cron Endpoint Manually

### Community 56 - "tools.ts"
Cohesion: 0.17
Nodes (11): buildDraftCard(), DraftToolResult, executeReadTool(), isUuid(), ReadToolExecutionResult, toCadence(), toOptionalIsoDate(), toOptionalString() (+3 more)

### Community 57 - "ai/health/route.ts"
Cohesion: 0.26
Nodes (14): dynamic, GET(), GET(), checkLLMHealth(), getLLMModelName(), getLLMProvider(), getLLMServiceUrl(), getServerDefaultLlmConfig() (+6 more)

### Community 58 - "notifications.ts"
Cohesion: 0.20
Nodes (14): WorkloopDb, notifications, base64UrlEncode(), CachedToken, getFcmConfig(), getGoogleAccessToken(), isFcmServerConfigured(), isUnregisteredFcmError() (+6 more)

### Community 59 - "5.11 Share Links Management"
Cohesion: 0.50
Nodes (4): 5.11 Share Links Management, `DELETE /api/v1/share-links/{id}`, `GET /api/v1/share-links`, `POST /api/v1/share-links`

### Community 60 - "5.14 Internal Cron Jobs"
Cohesion: 0.50
Nodes (4): 5.14 Internal Cron Jobs, `POST /api/v1/cron/cleanup-r2`, `POST /api/v1/cron/daily-digest`, `POST /api/v1/cron/reminders`

### Community 61 - "Workloop Database Schema & Operations"
Cohesion: 0.25
Nodes (8): 1. Connection & Drizzle Configuration, 2. Entity-Relationship Diagram, 4. Row-Level Security (`apps/web/src/db/rls.sql`), 5. Scheduled Jobs (`apps/web/src/db/pg_cron.sql`), 6. Migrations & Local Dev Seed, Drizzle CLI Scripts (from workspace root), Local Development Seed (`scripts/seed-dev.sql`), Workloop Database Schema & Operations

### Community 62 - "RecurringRuleDto"
Cohesion: 0.33
Nodes (7): 5.8 Recurring Rules, `DELETE /api/v1/recurring-rules/{id}`, `GET /api/v1/recurring-rules`, `PATCH /api/v1/recurring-rules/{id}`, `POST /api/v1/recurring-rules`, `POST /api/v1/recurring-rules/{id}/run-now`, RecurringRuleDto

### Community 63 - "types.ts"
Cohesion: 0.06
Nodes (38): AiDraftCardKind, AiReviewChannel, RecurringCadence, ReminderKind, RevisionDecision, AiChatMessageRole, AiChatRequestInput, AiFeedbackInput (+30 more)

### Community 64 - "ApiKeyScope"
Cohesion: 0.67
Nodes (3): `api_keys`, ApiKeyScope, ApiKeyDto

### Community 67 - "WorkspaceBootstrapData"
Cohesion: 0.33
Nodes (6): WorkspaceContextValue, EmailProvider, WorkspaceBootstrapData, `POST /api/v1/device-tokens`, DevicePlatform, DeviceTokenDto

### Community 68 - "3.1 Core Workspace Tables"
Cohesion: 0.33
Nodes (6): 3.1 Core Workspace Tables, `projects`, `recurring_rules`, `tags`, `task_tags`, `tasks`

### Community 70 - "`POST /api/v1/ai/chat`"
Cohesion: 0.40
Nodes (5): `POST /api/v1/ai/chat`, AiReadToolName, AiChatDonePayload, AiDraftCardDto, AiReadCitationDto

### Community 71 - "3.4 AI Conversations, SFT Feedback & BYOK Settings"
Cohesion: 0.40
Nodes (5): 3.4 AI Conversations, SFT Feedback & BYOK Settings, `ai_conversations`, `ai_feedback`, `ai_messages`, `user_ai_settings`

## Knowledge Gaps
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `requireInteractiveUser()` connect `isDatabaseConfigured` to `chat/route.ts`, `5. Endpoint Reference`, `5.13 AI Assistant & BYOK Settings`, `Workloop Architecture & Subsystems`, `2. Authentication & Authorization`, `ai/health/route.ts`, `5.11 Share Links Management`?**
  _High betweenness centrality (0.106) - this node is a cross-community bridge._
- **Should `isDatabaseConfigured` be split into smaller, more focused modules?**
  _Cohesion score 0.08566512045488553 - nodes in this community are weakly interconnected._
- **Why does `next` connect `isDatabaseConfigured` to `chat/route.ts`, `next.config.ts`, `src/index.ts`, `app/page.tsx`, `web/package.json`, `share-links.ts`, `dependencies`, `recurring.ts`, `ai/health/route.ts`, `settings/page.tsx`, `useLocale`, `ai/health/route.ts`, `ai-drawer.tsx`, `keyboard-provider.tsx`, `cn`?**
  _High betweenness centrality (0.092) - this node is a cross-community bridge._
- **Should `chat/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1111111111111111 - nodes in this community are weakly interconnected._
- **Why does `Workloop Architecture & Subsystems` connect `Workloop Architecture & Subsystems` to `README.md`?**
  _High betweenness centrality (0.087) - this node is a cross-community bridge._
- **Should `PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker` be split into smaller, more focused modules?**
  _Cohesion score 0.05263157894736842 - nodes in this community are weakly interconnected._
- **Should `workspace-context.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11428571428571428 - nodes in this community are weakly interconnected._