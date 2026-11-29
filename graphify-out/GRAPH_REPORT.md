# Graph Report - workloop  (2026-11-29)

## Corpus Check
- 113 files · ~55,202 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: .example 1, (none) 1, .css 1)

## Summary
- 800 nodes · 2704 edges · 41 communities (33 shown, 8 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `94d9f725`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- isDatabaseConfigured
- chat/route.ts
- PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker
- workspace-data.ts
- recurring.ts
- useWorkspace
- types.ts
- web/package.json
- share-links.ts
- schemas.ts
- dependencies
- constants.ts
- src/index.ts
- ai-draft-cards.tsx
- compilerOptions
- db
- scripts
- TaskPriority
- TaskDetailDrawer
- shared/package.json
- tasks
- loadWorkspaceBootstrap
- SettingsPage
- compilerOptions
- theme-provider.tsx
- scripts
- eslint.config.mjs
- supabase/middleware.ts
- manifest.json
- ai/health/route.ts
- AiDrawer
- task-queries.ts
- PublicProjectShare
- allowBuilds
- server-only
- next.config.ts
- postcss.config.mjs

## God Nodes (most connected - your core abstractions)
1. `isDatabaseConfigured()` - 102 edges
2. `fail()` - 101 edges
3. `getDb()` - 100 edges
4. `ok()` - 77 edges
5. `authErrorResponse()` - 75 edges
6. `resolveApiAuth()` - 66 edges
7. `next` - 55 edges
8. `drizzle-orm` - 50 edges
9. `fromZodError()` - 50 edges
10. `created()` - 34 edges

## Surprising Connections (you probably didn't know these)
- `DrawerMessage` --references--> `AiFeedbackRating`  [EXTRACTED]
  apps/web/src/components/ai-drawer.tsx → packages/shared/src/constants.ts
- `WorkspaceContextValue` --references--> `TaskStatus`  [EXTRACTED]
  apps/web/src/components/workspace-context.tsx → packages/shared/src/constants.ts
- `WorkspaceContextValue` --references--> `TaskReminderDto`  [EXTRACTED]
  apps/web/src/components/workspace-context.tsx → packages/shared/src/types.ts
- `DraftToolResult` --references--> `AiDraftCardDto`  [EXTRACTED]
  apps/web/src/lib/ai/tools.ts → packages/shared/src/types.ts
- `AuthContext` --references--> `ApiKeyScope`  [EXTRACTED]
  apps/web/src/lib/auth.ts → packages/shared/src/constants.ts

## Import Cycles
- None detected.

## Communities (41 total, 8 thin omitted)

### Community 0 - "isDatabaseConfigured"
Cohesion: 0.11
Nodes (96): dynamic, POST(), DELETE(), GET(), POST(), POST(), GET(), DELETE() (+88 more)

### Community 1 - "chat/route.ts"
Cohesion: 0.07
Nodes (59): buildDraftReadySummary(), dynamic, getToolStatusMessage(), maxDuration, POST(), runAgenticChat(), DrawerMessage, aiConversations (+51 more)

### Community 2 - "PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker"
Cohesion: 0.05
Nodes (38): 10. Security, Privacy & Non-Functional Requirements, 11. Phased Execution Roadmap, 1.1 Problem Statement, 1.2 Core Product Principles, 1. Executive Summary, Problem Statement & Core Principles, 2. Core User Flows (Locked), 3.1 High-Level Architecture, 3.2 TypeScript Monorepo Layout (`/home/rizalkurnia/Projects/workloop/`) (+30 more)

### Community 3 - "workspace-data.ts"
Cohesion: 0.14
Nodes (33): WorkspaceContext, WorkspaceContextValue, AuthContext, DEMO_API_KEYS, DEMO_DEVICE_TOKENS, DEMO_NOTIFICATIONS, DEMO_PROJECTS, DEMO_RECURRING_RULES (+25 more)

### Community 4 - "recurring.ts"
Cohesion: 0.13
Nodes (31): POST(), WorkloopDb, deviceTokens, notifications, recurringRules, base64UrlEncode(), CachedToken, getFcmConfig() (+23 more)

### Community 5 - "useWorkspace"
Cohesion: 0.18
Nodes (19): ArchivePage(), BoardPage(), NotificationsPage(), RecurringPage(), WEEKDAYS, BentoTaskRow(), isTodayLocal(), TodayPage() (+11 more)

### Community 6 - "types.ts"
Cohesion: 0.08
Nodes (29): AiDraftCardKind, AiFeedbackRating, AiReviewChannel, createTaskSchema, markNotificationsSchema, publicReviewActionSchema, registerDeviceTokenSchema, updateRevisionItemSchema (+21 more)

### Community 7 - "web/package.json"
Cohesion: 0.11
Nodes (24): devDependencies, dotenv-cli@^8.0.0, drizzle-kit@^0.31.4, eslint@^9.26.0, eslint-config-next@15.3.6, tailwindcss@^4.1.6, @tailwindcss/postcss@^4.1.6, @types/node@^22.15.0 (+16 more)

### Community 8 - "share-links.ts"
Cohesion: 0.16
Nodes (21): POST(), shareLinks, generatePersonalApiKey(), hashSecret(), checkPinRateLimit(), clearPinFailures(), createPinCookieValue(), extractClientIp() (+13 more)

### Community 9 - "schemas.ts"
Cohesion: 0.08
Nodes (23): aiFeedbackSchema, aiToolCallSchema, createApiKeySchema, createProjectSchema, createRecurringRuleSchema, createRevisionItemSchema, createRevisionRoundSchema, createShareLinkSchema (+15 more)

### Community 10 - "dependencies"
Cohesion: 0.09
Nodes (23): dependencies, @aws-sdk/client-s3@^3.780.0, @aws-sdk/s3-request-presigner@^3.780.0, clsx@^2.1.1, drizzle-orm@^0.44.2, firebase@^13.4.0, lucide-react@^0.511.0, next@^15.3.6 (+15 more)

### Community 11 - "constants.ts"
Cohesion: 0.09
Nodes (21): AI_ALL_TOOLS, AI_DRAFT_CARD_KINDS, AI_DRAFT_TOOLS, AI_FEEDBACK_RATINGS, AI_READ_TOOLS, AiDraftToolName, AiDueRange, AiToolName (+13 more)

### Community 12 - "src/index.ts"
Cohesion: 0.20
Nodes (13): LoginPage(), handleSubmit(), TYPE_LABELS, QUICK_PROMPTS, handleSignOut(), NAV_ITEMS, useTheme(), createBrowserSupabaseClient() (+5 more)

### Community 13 - "ai-draft-cards.tsx"
Cohesion: 0.16
Nodes (14): AiDraftCardList(), ReviewMessageCard(), handleCopy(), RevisionItemsCard(), handleApply(), hasEdits(), submitAiCorrectionFeedback(), TaskBriefCard() (+6 more)

### Community 14 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 15 - "db"
Cohesion: 0.11
Nodes (18): container_name, environment, healthcheck, image, ports, restart, volumes, POSTGRES_DB (+10 more)

### Community 16 - "scripts"
Cohesion: 0.12
Nodes (17): devDependencies, turbo@^2.5.4, engines, node, name, packageManager, private, scripts (+9 more)

### Community 17 - "TaskPriority"
Cohesion: 0.18
Nodes (9): PublicReviewSharePage(), ProjectShareState, PublicReviewShare(), ReviewShareState, TASK_PRIORITIES, TaskPriority, TaskStatus, AttachmentDto (+1 more)

### Community 19 - "shared/package.json"
Cohesion: 0.15
Nodes (14): dependencies, zod@^3.25.0, devDependencies, typescript@^5.8.0, exports, typescript, zod, name (+6 more)

### Community 20 - "tasks"
Cohesion: 0.13
Nodes (14): dependsOn, inputs, outputs, cache, persistent, dependsOn, $schema, tasks (+6 more)

### Community 21 - "loadWorkspaceBootstrap"
Cohesion: 0.18
Nodes (10): dynamic, WorkspaceLayout(), AppShell(), NewTaskModal(), parseApiJson(), WorkspaceProvider(), getLocalDevUser(), createServerSupabaseClient() (+2 more)

### Community 22 - "SettingsPage"
Cohesion: 0.20
Nodes (5): SettingsPage(), handleEnableWebPush(), getFirebaseClientConfig(), isFcmClientConfigured(), requestWebPushToken()

### Community 23 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 24 - "theme-provider.tsx"
Cohesion: 0.21
Nodes (9): inter, jetbrainsMono, metadata, RootLayout(), applyDomTheme(), ThemeContext, ThemeContextValue, ThemeMode (+1 more)

### Community 25 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:generate, db:migrate, db:push, db:studio, dev, lint (+2 more)

### Community 26 - "eslint.config.mjs"
Cohesion: 0.22
Nodes (6): compat, __dirname, eslintConfig, __filename, @eslint/eslintrc@^3.3.1, @eslint/eslintrc

### Community 27 - "supabase/middleware.ts"
Cohesion: 0.32
Nodes (6): @supabase/ssr@^0.6.1, PUBLIC_PREFIXES, updateSession(), config, middleware(), @supabase/ssr

### Community 28 - "manifest.json"
Cohesion: 0.25
Nodes (7): background_color, description, display, name, short_name, start_url, theme_color

### Community 29 - "ai/health/route.ts"
Cohesion: 0.46
Nodes (5): dynamic, GET(), GET(), isLocalDevAuthEnabled(), isSupabaseServerConfigured()

### Community 30 - "AiDrawer"
Cohesion: 0.29
Nodes (3): AiDrawer(), handleSubmit(), sendPrompt()

### Community 31 - "task-queries.ts"
Cohesion: 0.29
Nodes (7): taskTags, ListTasksFilter, DEFAULT_TAG_PRESETS, ReminderKind, TaskSource, RevisionItemDto, TaskReminderDto

### Community 33 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, @firebase/util, protobufjs, packages

### Community 34 - "server-only"
Cohesion: 0.33
Nodes (4): server-only@^0.0.1, @supabase/supabase-js@^2.49.4, server-only, @supabase/supabase-js

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `isDatabaseConfigured` to `chat/route.ts`, `next.config.ts`, `recurring.ts`, `app/page.tsx`, `web/package.json`, `share-links.ts`, `dependencies`, `src/index.ts`, `theme-provider.tsx`, `supabase/middleware.ts`, `ai/health/route.ts`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Should `isDatabaseConfigured` be split into smaller, more focused modules?**
  _Cohesion score 0.10895631321030133 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `isDatabaseConfigured` to `chat/route.ts`, `workspace-data.ts`, `recurring.ts`, `web/package.json`, `share-links.ts`, `dependencies`, `task-queries.ts`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Should `chat/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06628621597892889 - nodes in this community are weakly interconnected._
- **Why does `TaskDetailDrawer()` connect `TaskDetailDrawer` to `useWorkspace`, `src/index.ts`, `loadWorkspaceBootstrap`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker` be split into smaller, more focused modules?**
  _Cohesion score 0.05128205128205128 - nodes in this community are weakly interconnected._
- **Should `workspace-data.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13655761024182078 - nodes in this community are weakly interconnected._