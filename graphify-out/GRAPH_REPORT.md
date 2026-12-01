# Graph Report - workloop  (2026-12-01)

## Corpus Check
- 135 files · ~90,052 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 1180 nodes · 3504 edges · 67 communities (57 shown, 10 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 52 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `05979f4a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- isDatabaseConfigured
- chat/route.ts
- PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker
- workspace-context.tsx
- Workloop Database Schema & Operations
- src/index.ts
- RecurringPage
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
- 2. Core User Flows (Locked)
- 5.2 Projects
- 5.7 Attachments (Cloudflare R2)
- 2. Authentication & Authorization
- TagDto
- 5.9 Notifications & Device Tokens
- 6. End-to-End cURL Workflows
- 5. Core Subsystems
- 9. Visual Design System & UI/UX Specification (Locked)
- 4. PostgreSQL Data Model (Drizzle ORM + Supabase RLS)
- 5.11 Share Links Management
- 5.14 Internal Cron Jobs
- 4. Production Integration Setup
- 3. System Architecture & Monorepo Stack
- AiDraftCardKind
- ApiKeyScope
- @aws-sdk/s3-request-presigner
- tailwind-merge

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
- `Standard JSON Response Envelope` --references--> `fromZodError()`  [INFERRED]
  docs/API.md → apps/web/src/lib/api-response.ts
- `Standard Error Codes` --references--> `ApiKeyScope`  [INFERRED]
  docs/API.md → packages/shared/src/constants.ts
- `2.1 Authenticated Workspace & API Key Auth (`resolveApiAuth`)` --references--> `resolveApiAuth()`  [INFERRED]
  docs/API.md → apps/web/src/lib/auth.ts
- `2.3 Interactive-Only Endpoints (`requireInteractiveUser`)` --references--> `requireInteractiveUser()`  [INFERRED]
  docs/API.md → apps/web/src/lib/auth.ts
- `2.5 Internal Cron Secret (`verifyCronRequest`)` --references--> `verifyCronRequest()`  [INFERRED]
  docs/API.md → apps/web/src/lib/cron-auth.ts

## Import Cycles
- None detected.

## Communities (67 total, 10 thin omitted)

### Community 0 - "isDatabaseConfigured"
Cohesion: 0.07
Nodes (132): dynamic, POST(), DELETE(), dynamic, GET(), dynamic, POST(), DELETE() (+124 more)

### Community 1 - "chat/route.ts"
Cohesion: 0.08
Nodes (30): buildDraftReadySummary(), dynamic, getToolStatusMessage(), maxDuration, POST(), runAgenticChat(), aiConversations, aiMessages (+22 more)

### Community 2 - "PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker"
Cohesion: 0.13
Nodes (15): 10. Security, Privacy & Non-Functional Requirements, 11. Phased Execution Roadmap, 1.1 Problem Statement, 1.2 Core Product Principles, 1. Executive Summary, Problem Statement & Core Principles, 5.1 Unified Auth Middleware, 5.2 Personal API Key Scopes, 5.3 Core API Endpoints (+7 more)

### Community 3 - "workspace-context.tsx"
Cohesion: 0.09
Nodes (7): dynamic, WorkspaceLayout(), SettingsTab, parseApiJson(), sortProjectsByName(), WorkspaceContext, WorkspaceProvider()

### Community 4 - "Workloop Database Schema & Operations"
Cohesion: 0.07
Nodes (29): 1. Connection & Drizzle Configuration, 2. Entity-Relationship Diagram, 3.1 Core Workspace Tables, 3.2 Deliverable Revisions & Private Attachments, 3.3 Sharing, Reminders, Notifications & API Keys, 3.4 AI Conversations, SFT Feedback & BYOK Settings, 3. Tables Reference (`apps/web/src/db/schema.ts`), 4. Row-Level Security (`apps/web/src/db/rls.sql`) (+21 more)

### Community 5 - "src/index.ts"
Cohesion: 0.11
Nodes (17): inter, jetbrainsMono, metadata, RootLayout(), LocaleContext, LocaleContextValue, LocaleProvider(), normalizeLocale() (+9 more)

### Community 7 - "web/package.json"
Cohesion: 0.11
Nodes (24): devDependencies, dotenv-cli@^8.0.0, drizzle-kit@^0.31.4, eslint@^9.26.0, eslint-config-next@15.3.6, tailwindcss@^4.1.6, @tailwindcss/postcss@^4.1.6, @types/node@^22.15.0 (+16 more)

### Community 8 - "share-links.ts"
Cohesion: 0.12
Nodes (29): POST(), WorkloopDb, shareLinks, generatePersonalApiKey(), hashSecret(), base64UrlEncode(), CachedToken, getFcmConfig() (+21 more)

### Community 9 - "schemas.ts"
Cohesion: 0.04
Nodes (65): RevisionDecision, aiChatRequestSchema, aiFeedbackSchema, aiToolCallSchema, createApiKeySchema, createProjectSchema, createRecurringRuleSchema, createRevisionItemSchema (+57 more)

### Community 10 - "dependencies"
Cohesion: 0.09
Nodes (22): dependencies, @aws-sdk/client-s3@^3.780.0, clsx@^2.1.1, drizzle-orm@^0.44.2, firebase@^13.4.0, lucide-react@^0.511.0, next@^15.3.6, postgres@^3.4.7 (+14 more)

### Community 11 - "constants.ts"
Cohesion: 0.05
Nodes (36): AI_ALL_TOOLS, AI_BYOK_PRESET_META, AI_BYOK_PRESETS, AI_DRAFT_CARD_KINDS, AI_DRAFT_TOOLS, AI_DUE_RANGES, AI_FEEDBACK_RATINGS, AI_PROVIDER_SOURCES (+28 more)

### Community 12 - "5.13 AI Assistant & BYOK Settings"
Cohesion: 0.13
Nodes (19): 5.13 AI Assistant & BYOK Settings, `DELETE /api/v1/ai/settings`, `GET /api/v1/ai/health`, `GET /api/v1/ai/settings`, `POST /api/v1/ai/chat`, `POST /api/v1/ai/feedback`, `POST /api/v1/ai/settings/test`, `PUT /api/v1/ai/settings` (+11 more)

### Community 13 - "ai-draft-cards.tsx"
Cohesion: 0.12
Nodes (13): ProjectsPage(), AiDraftCardList(), ReviewMessageCard(), handleCopy(), RevisionItemsCard(), handleApply(), hasEdits(), submitAiCorrectionFeedback() (+5 more)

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
Cohesion: 0.16
Nodes (17): @supabase/ssr@^0.6.1, GET(), LoginPage(), handleSubmit(), handleSignOut(), isLocalDevAuthEnabled(), createBrowserSupabaseClient(), isSupabaseClientConfigured() (+9 more)

### Community 19 - "shared/package.json"
Cohesion: 0.15
Nodes (14): dependencies, zod@^3.25.0, devDependencies, typescript@^5.8.0, exports, typescript, zod, name (+6 more)

### Community 20 - "tasks"
Cohesion: 0.13
Nodes (14): dependsOn, inputs, outputs, cache, persistent, dependsOn, $schema, tasks (+6 more)

### Community 21 - "workspace-data.ts"
Cohesion: 0.12
Nodes (19): getLocalDevUser(), DEMO_API_KEYS, DEMO_DEVICE_TOKENS, DEMO_NOTIFICATIONS, DEMO_PROJECTS, DEMO_RECURRING_RULES, DEMO_SHARE_LINKS, DEMO_TAGS (+11 more)

### Community 22 - "settings/page.tsx"
Cohesion: 0.13
Nodes (6): SettingsPage(), handleEnableWebPush(), AiByokSettings(), getFirebaseClientConfig(), isFcmClientConfigured(), requestWebPushToken()

### Community 23 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 24 - "useLocale"
Cohesion: 0.16
Nodes (19): ArchivePage(), BoardPage(), NotificationsPage(), ProjectDetailPage(), WEEKDAY_VALUES, BentoTaskRow(), isTodayLocal(), TodayPage() (+11 more)

### Community 25 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:generate, db:migrate, db:push, db:studio, dev, lint (+2 more)

### Community 26 - "eslint.config.mjs"
Cohesion: 0.22
Nodes (6): compat, __dirname, eslintConfig, __filename, @eslint/eslintrc@^3.3.1, @eslint/eslintrc

### Community 27 - "ai-drawer.tsx"
Cohesion: 0.12
Nodes (10): AiByokSettingsProps, AiDrawer(), handleSubmit(), sendPrompt(), DrawerMessage, ChatMarkdown, ChatMarkdownProps, isSafeLinkUrl() (+2 more)

### Community 28 - "manifest.json"
Cohesion: 0.25
Nodes (7): background_color, description, display, name, short_name, start_url, theme_color

### Community 29 - "keyboard-provider.tsx"
Cohesion: 0.11
Nodes (13): PublicProjectSharePage(), PublicReviewSharePage(), KeyboardProvider(), handleKeyDown(), PublicProjectShare(), handleKeyDown(), PublicReviewShare(), handleKeyDown() (+5 more)

### Community 30 - "cn"
Cohesion: 0.16
Nodes (18): AppShell(), CommandPalette(), handleInputKeyDown(), runItem(), PaletteItem, ESCAPE_PRIORITY, EscapeLayerEntry, KeyboardContext (+10 more)

### Community 31 - "llm-client.ts"
Cohesion: 0.07
Nodes (48): dynamic, GET(), PUT(), userAiSettings, decryptSecret(), encryptSecret(), getEncryptionKey(), getRawEncryptionKey() (+40 more)

### Community 32 - "Workloop Deployment & Environment Guide"
Cohesion: 0.18
Nodes (6): 1. Prerequisites, 3.1 Zero-Config Preview Mode, 3.2 Local PostgreSQL + `LOCAL_DEV_AUTH` (Docker Compose), 3. Setup Modes, 5. Production Verification Checklist, Workloop Deployment & Environment Guide

### Community 33 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, @firebase/util, protobufjs, packages

### Community 34 - "5. Endpoint Reference"
Cohesion: 0.18
Nodes (11): 5.10 Personal API Keys, 5.1 System & Health, 5.6 Task Reminders, 5. Endpoint Reference, `DELETE /api/v1/api-keys/{id}`, `DELETE /api/v1/tasks/{id}/reminders/{reminderId}`, `GET /api/v1/api-keys`, `GET /api/v1/health` (+3 more)

### Community 41 - "notifications.ts"
Cohesion: 0.39
Nodes (7): WorkspaceContextValue, buildEmailHtml(), EmailProvider, escapeHtml(), getConfiguredEmailProvider(), isMailerConfigured(), sendTransactionalEmail()

### Community 42 - "5.12 Public Stakeholder Portals"
Cohesion: 0.20
Nodes (10): 5.12 Public Stakeholder Portals, `GET /api/v1/public/p/{token}`, `GET /api/v1/public/r/{token}`, `GET /api/v1/public/r/{token}/attachments/{attachmentId}/presign-download`, `POST /api/v1/public/p/{token}`, `POST /api/v1/public/p/{token}/attachments/{attachmentId}/confirm`, `POST /api/v1/public/p/{token}/presign-upload`, `POST /api/v1/public/r/{token}` (+2 more)

### Community 43 - "Workloop"
Cohesion: 0.22
Nodes (9): API Overview, Documentation, Key Capabilities, Option A: Zero-Config Preview Mode, Option B: Local PostgreSQL (Docker Compose), Quickstart, Tech Stack & Monorepo Structure, Workloop (+1 more)

### Community 44 - "TaskPriority"
Cohesion: 0.14
Nodes (22): WorkspaceBootstrapData, 5.4 Tasks, 5.8 Recurring Rules, `DELETE /api/v1/recurring-rules/{id}`, `DELETE /api/v1/tasks/{id}`, `GET /api/v1/recurring-rules`, `GET /api/v1/tasks`, `GET /api/v1/tasks/{id}` (+14 more)

### Community 45 - "Workloop REST & SSE API Reference"
Cohesion: 0.25
Nodes (8): 1. Introduction & Conventions, 3. Shared Enums & Validation Limits, 4. Quick Endpoint Index, Input Formatting Conventions, Standard Error Codes, Standard JSON Response Envelope, Table of Contents, Workloop REST & SSE API Reference

### Community 46 - "5.5 Versioned Revisions"
Cohesion: 0.29
Nodes (8): 5.5 Versioned Revisions, `DELETE /api/v1/revisions/{id}/items/{itemId}`, `GET /api/v1/tasks/{id}/revisions`, `PATCH /api/v1/revisions/{id}/decision`, `PATCH /api/v1/revisions/{id}/items/{itemId}`, `POST /api/v1/revisions/{id}/items`, `POST /api/v1/tasks/{id}/revisions`, RevisionItemDto

### Community 47 - "Workloop Architecture & Subsystems"
Cohesion: 0.25
Nodes (8): 1. High-Level System Architecture, 2. Monorepo Layout, 3. Runtime Operating Modes, 4.1 Route Map (`apps/web/src/app/`), 4.2 Global Shell, i18n, Theming & Keyboard System, 4. Frontend Views & User Experience, 6. Security Controls Summary, Workloop Architecture & Subsystems

### Community 48 - "2. Environment Variables Reference"
Cohesion: 0.25
Nodes (8): 2.1 App & Database, 2.2 Authentication (Supabase or Local Dev Auth), 2.3 Cloudflare R2 (Private Attachments), 2.4 Cron & Public Share Link Security, 2.5 Firebase Cloud Messaging (Web Push), 2.6 Transactional Email (Resend or Brevo), 2.7 AI Gateway & BYOK Encryption, 2. Environment Variables Reference

### Community 49 - "2. Core User Flows (Locked)"
Cohesion: 0.25
Nodes (8): 2. Core User Flows (Locked), Flow 1: Morning Daily Triage (`Today & Overdue`), Flow 2: Task Capture (3 Entry Channels), Flow 3: Execution — Direct Completion vs. Versioned Revision Loop, Flow 4: Recurring BI Schedule Loop, Flow 5: Notifications & Custom Per-Task Reminders, Flow 6: User-Managed Personal API Keys (`Settings -> API Keys`), Flow 7: Android Companion Usage Pattern (Phase 4)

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

### Community 56 - "5. Core Subsystems"
Cohesion: 0.33
Nodes (6): 5.1 Task Lifecycle & Versioned Revision Rounds, 5.2 Cloudflare R2 Private Attachment Lifecycle, 5.3 Recurring Schedule & Reminder Engine, 5.4 Multi-Channel Notification Dispatcher, 5.5 Workloop AI Assistant & BYOK Architecture, 5. Core Subsystems

### Community 57 - "9. Visual Design System & UI/UX Specification (Locked)"
Cohesion: 0.33
Nodes (6): 9.1 Aesthetic Direction, 9.2 Color Tokens & Dual Mode, 9.3 Typography, 9.4 Core Screen Inventory (8 Views), 9.5 Implementation Skill Alignment, 9. Visual Design System & UI/UX Specification (Locked)

### Community 58 - "4. PostgreSQL Data Model (Drizzle ORM + Supabase RLS)"
Cohesion: 0.40
Nodes (5): 4.1 Core Task, Tag & Schedule Tables, 4.2 Versioned Revisions & Private R2 Attachments, 4.3 Share Links, Reminders, Notifications & Personal API Keys, 4.4 AI Conversation & Feedback Tables, 4. PostgreSQL Data Model (Drizzle ORM + Supabase RLS)

### Community 59 - "5.11 Share Links Management"
Cohesion: 0.50
Nodes (4): 5.11 Share Links Management, `DELETE /api/v1/share-links/{id}`, `GET /api/v1/share-links`, `POST /api/v1/share-links`

### Community 60 - "5.14 Internal Cron Jobs"
Cohesion: 0.50
Nodes (4): 5.14 Internal Cron Jobs, `POST /api/v1/cron/cleanup-r2`, `POST /api/v1/cron/daily-digest`, `POST /api/v1/cron/reminders`

### Community 61 - "4. Production Integration Setup"
Cohesion: 0.50
Nodes (4): 4.1 Supabase PostgreSQL, RLS & `pg_cron`, 4.2 Cloudflare R2 CORS Configuration, 4.3 Generating Secrets, 4. Production Integration Setup

### Community 62 - "3. System Architecture & Monorepo Stack"
Cohesion: 0.50
Nodes (4): 3.1 High-Level Architecture, 3.2 TypeScript Monorepo Layout (`/home/rizalkurnia/Projects/workloop/`), 3.3 Managed Cloud Free-Tier Infrastructure, 3. System Architecture & Monorepo Stack

### Community 63 - "AiDraftCardKind"
Cohesion: 0.50
Nodes (4): AiDraftCardKind, AiReviewChannel, AiReviewMessageDraftCard, AiRevisionItemsDraftCard

### Community 64 - "ApiKeyScope"
Cohesion: 0.67
Nodes (3): `api_keys`, ApiKeyScope, ApiKeyDto

## Knowledge Gaps
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `requireInteractiveUser()` connect `isDatabaseConfigured` to `chat/route.ts`, `5. Endpoint Reference`, `5.13 AI Assistant & BYOK Settings`, `Workloop Architecture & Subsystems`, `2. Authentication & Authorization`, `5.11 Share Links Management`, `llm-client.ts`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Should `isDatabaseConfigured` be split into smaller, more focused modules?**
  _Cohesion score 0.07232916807384893 - nodes in this community are weakly interconnected._
- **Why does `next` connect `isDatabaseConfigured` to `chat/route.ts`, `next.config.ts`, `workspace-context.tsx`, `src/index.ts`, `app/page.tsx`, `web/package.json`, `share-links.ts`, `dependencies`, `ai/health/route.ts`, `useLocale`, `ai-drawer.tsx`, `cn`, `llm-client.ts`?**
  _High betweenness centrality (0.089) - this node is a cross-community bridge._
- **Should `chat/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07729468599033816 - nodes in this community are weakly interconnected._
- **Why does `Workloop Architecture & Subsystems` connect `Workloop Architecture & Subsystems` to `Workloop Deployment & Environment Guide`, `5. Core Subsystems`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Should `PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Should `workspace-context.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0873015873015873 - nodes in this community are weakly interconnected._