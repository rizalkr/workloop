# Graph Report - workloop  (2026-11-30)

## Corpus Check
- 118 files · ~61,594 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 894 nodes · 2821 edges · 41 communities (30 shown, 11 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5d21394d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- isDatabaseConfigured
- chat/route.ts
- PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker
- workspace-data.ts
- recurring.ts
- useWorkspace
- theme-provider.tsx
- web/package.json
- share-links.ts
- types.ts
- dependencies
- constants.ts
- src/index.ts
- ai-draft-cards.tsx
- compilerOptions
- db
- scripts
- TaskDetailDrawer
- shared/package.json
- tasks
- types.ts
- settings/page.tsx
- compilerOptions
- scripts
- eslint.config.mjs
- v1/health/route.ts
- manifest.json
- PublicReviewShare
- cn
- PublicProjectShare
- allowBuilds
- RecurringPage
- next.config.ts
- postcss.config.mjs
- AiDraftCardKind
- @aws-sdk/s3-request-presigner
- tailwind-merge

## God Nodes (most connected - your core abstractions)
1. `isDatabaseConfigured()` - 107 edges
2. `fail()` - 106 edges
3. `getDb()` - 105 edges
4. `ok()` - 82 edges
5. `authErrorResponse()` - 80 edges
6. `resolveApiAuth()` - 71 edges
7. `next` - 60 edges
8. `fromZodError()` - 54 edges
9. `drizzle-orm` - 51 edges
10. `created()` - 34 edges

## Surprising Connections (you probably didn't know these)
- `WorkspaceBootstrapData` --references--> `ApiKeyDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `WorkspaceBootstrapData` --references--> `NotificationDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `WorkspaceBootstrapData` --references--> `RecurringRuleDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `LlmWireMessage` --references--> `AiChatMessageRole`  [EXTRACTED]
  apps/web/src/lib/ai/llm-client.ts → packages/shared/src/types.ts
- `LlmWireMessage` --references--> `AiToolCall`  [EXTRACTED]
  apps/web/src/lib/ai/llm-client.ts → packages/shared/src/types.ts

## Import Cycles
- None detected.

## Communities (41 total, 11 thin omitted)

### Community 0 - "isDatabaseConfigured"
Cohesion: 0.10
Nodes (103): dynamic, POST(), dynamic, GET(), DELETE(), GET(), POST(), POST() (+95 more)

### Community 1 - "chat/route.ts"
Cohesion: 0.06
Nodes (49): buildDraftReadySummary(), dynamic, getToolStatusMessage(), maxDuration, POST(), runAgenticChat(), aiConversations, aiMessages (+41 more)

### Community 2 - "PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker"
Cohesion: 0.05
Nodes (38): 10. Security, Privacy & Non-Functional Requirements, 11. Phased Execution Roadmap, 1.1 Problem Statement, 1.2 Core Product Principles, 1. Executive Summary, Problem Statement & Core Principles, 2. Core User Flows (Locked), 3.1 High-Level Architecture, 3.2 TypeScript Monorepo Layout (`/home/rizalkurnia/Projects/workloop/`) (+30 more)

### Community 3 - "workspace-data.ts"
Cohesion: 0.06
Nodes (35): dynamic, WorkspaceLayout(), parseApiJson(), sortProjectsByName(), WorkspaceContext, WorkspaceContextValue, WorkspaceProvider(), getLocalDevUser() (+27 more)

### Community 4 - "recurring.ts"
Cohesion: 0.11
Nodes (36): POST(), POST(), REMINDER_PREFIX, WorkloopDb, notifications, recurringRules, taskReminders, verifyCronRequest() (+28 more)

### Community 5 - "useWorkspace"
Cohesion: 0.21
Nodes (16): ArchivePage(), BoardPage(), ProjectDetailPage(), BentoTaskRow(), isTodayLocal(), TodayPage(), formatDueShort(), PRIORITY_CLASSES (+8 more)

### Community 6 - "theme-provider.tsx"
Cohesion: 0.21
Nodes (9): inter, jetbrainsMono, metadata, RootLayout(), applyDomTheme(), ThemeContext, ThemeContextValue, ThemeMode (+1 more)

### Community 7 - "web/package.json"
Cohesion: 0.11
Nodes (24): devDependencies, dotenv-cli@^8.0.0, drizzle-kit@^0.31.4, eslint@^9.26.0, eslint-config-next@15.3.6, tailwindcss@^4.1.6, @tailwindcss/postcss@^4.1.6, @types/node@^22.15.0 (+16 more)

### Community 8 - "share-links.ts"
Cohesion: 0.17
Nodes (21): POST(), shareLinks, generatePersonalApiKey(), hashSecret(), checkPinRateLimit(), clearPinFailures(), createPinCookieValue(), extractClientIp() (+13 more)

### Community 9 - "types.ts"
Cohesion: 0.06
Nodes (31): aiChatRequestSchema, aiFeedbackSchema, aiToolCallSchema, createApiKeySchema, createProjectSchema, createRecurringRuleSchema, createRevisionItemSchema, createRevisionRoundSchema (+23 more)

### Community 10 - "dependencies"
Cohesion: 0.09
Nodes (22): dependencies, @aws-sdk/client-s3@^3.780.0, clsx@^2.1.1, drizzle-orm@^0.44.2, firebase@^13.4.0, lucide-react@^0.511.0, next@^15.3.6, postgres@^3.4.7 (+14 more)

### Community 11 - "constants.ts"
Cohesion: 0.07
Nodes (27): AI_ALL_TOOLS, AI_DRAFT_CARD_KINDS, AI_DRAFT_TOOLS, AI_DUE_RANGES, AI_FEEDBACK_RATINGS, AI_READ_TOOLS, AI_REVIEW_CHANNELS, AI_WORKLOAD_RANGES (+19 more)

### Community 12 - "src/index.ts"
Cohesion: 0.17
Nodes (7): NotificationsPage(), TYPE_LABELS, WEEKDAYS, PRESET_COLORS, ProjectShareState, lucide-react, react

### Community 13 - "ai-draft-cards.tsx"
Cohesion: 0.09
Nodes (13): AiDraftCardList(), ReviewMessageCard(), handleCopy(), RevisionItemsCard(), handleApply(), hasEdits(), submitAiCorrectionFeedback(), TaskBriefCard() (+5 more)

### Community 14 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 15 - "db"
Cohesion: 0.11
Nodes (18): container_name, environment, healthcheck, image, ports, restart, volumes, POSTGRES_DB (+10 more)

### Community 16 - "scripts"
Cohesion: 0.12
Nodes (17): devDependencies, turbo@^2.5.4, engines, node, name, packageManager, private, scripts (+9 more)

### Community 19 - "shared/package.json"
Cohesion: 0.15
Nodes (14): dependencies, zod@^3.25.0, devDependencies, typescript@^5.8.0, exports, typescript, zod, name (+6 more)

### Community 20 - "tasks"
Cohesion: 0.13
Nodes (14): dependsOn, inputs, outputs, cache, persistent, dependsOn, $schema, tasks (+6 more)

### Community 21 - "types.ts"
Cohesion: 0.05
Nodes (40): AiFeedbackRating, AiReadToolName, ApiKeyScope, ReminderKind, RevisionDecision, AiChatDonePayload, AiChatRequestInput, AiDraftCardDto (+32 more)

### Community 22 - "settings/page.tsx"
Cohesion: 0.14
Nodes (7): SETTINGS_TABS, SettingsPage(), handleEnableWebPush(), SettingsTab, getFirebaseClientConfig(), isFcmClientConfigured(), requestWebPushToken()

### Community 23 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 25 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:generate, db:migrate, db:push, db:studio, dev, lint (+2 more)

### Community 26 - "eslint.config.mjs"
Cohesion: 0.22
Nodes (6): compat, __dirname, eslintConfig, __filename, @eslint/eslintrc@^3.3.1, @eslint/eslintrc

### Community 27 - "v1/health/route.ts"
Cohesion: 0.14
Nodes (19): @supabase/ssr@^0.6.1, GET(), LoginPage(), handleSubmit(), handleSignOut(), AuthHttpError, isLocalDevAuthEnabled(), resolveBearerJwt() (+11 more)

### Community 28 - "manifest.json"
Cohesion: 0.25
Nodes (7): background_color, description, display, name, short_name, start_url, theme_color

### Community 29 - "PublicReviewShare"
Cohesion: 0.20
Nodes (3): PublicReviewSharePage(), PublicReviewShare(), ReviewShareState

### Community 30 - "cn"
Cohesion: 0.12
Nodes (10): ProjectsPage(), AiDrawer(), handleSubmit(), sendPrompt(), AppShell(), NAV_ITEMS, NewTaskModal(), ProjectModal() (+2 more)

### Community 33 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, @firebase/util, protobufjs, packages

### Community 44 - "AiDraftCardKind"
Cohesion: 0.29
Nodes (7): AiDraftCardKind, AiReviewChannel, RecurringCadence, AiReviewMessageDraftCard, AiRevisionItemsDraftCard, AiTaskBriefDraftCard, RecurringRuleDto

## Knowledge Gaps
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `isDatabaseConfigured` to `chat/route.ts`, `next.config.ts`, `recurring.ts`, `useWorkspace`, `theme-provider.tsx`, `web/package.json`, `share-links.ts`, `app/page.tsx`, `dependencies`, `src/index.ts`, `settings/page.tsx`, `v1/health/route.ts`, `cn`?**
  _High betweenness centrality (0.086) - this node is a cross-community bridge._
- **Should `isDatabaseConfigured` be split into smaller, more focused modules?**
  _Cohesion score 0.0967337807606264 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `isDatabaseConfigured` to `chat/route.ts`, `workspace-data.ts`, `recurring.ts`, `web/package.json`, `share-links.ts`, `dependencies`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `chat/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06377204884667571 - nodes in this community are weakly interconnected._
- **Why does `TaskDetailDrawer()` connect `TaskDetailDrawer` to `src/index.ts`, `useWorkspace`, `cn`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker` be split into smaller, more focused modules?**
  _Cohesion score 0.05128205128205128 - nodes in this community are weakly interconnected._
- **Should `workspace-data.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05552617662612375 - nodes in this community are weakly interconnected._