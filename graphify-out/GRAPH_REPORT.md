# Graph Report - workloop  (2026-11-30)

## Corpus Check
- 118 files · ~60,748 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 884 nodes · 2822 edges · 47 communities (38 shown, 9 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3e412b69`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- isDatabaseConfigured
- llm-client.ts
- PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker
- workspace-data.ts
- recurring.ts
- useWorkspace
- AppShell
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
- tools.ts
- TaskDetailDrawer
- shared/package.json
- tasks
- types.ts
- settings/page.tsx
- compilerOptions
- workspace-context.tsx
- scripts
- eslint.config.mjs
- ai/health/route.ts
- manifest.json
- PublicReviewShare
- ai-drawer.tsx
- chat/route.ts
- PublicProjectShare
- allowBuilds
- recurring/page.tsx
- next.config.ts
- postcss.config.mjs
- prompts.ts
- loadWorkspaceBootstrap
- ai/health/route.ts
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
- `ReviewShareState` --references--> `TaskPriority`  [EXTRACTED]
  apps/web/src/components/public-review-share.tsx → packages/shared/src/constants.ts
- `WorkspaceBootstrapData` --references--> `RecurringRuleDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `WorkspaceBootstrapData` --references--> `ApiKeyDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `ReviewShareState` --references--> `TaskStatus`  [EXTRACTED]
  apps/web/src/components/public-review-share.tsx → packages/shared/src/constants.ts
- `WorkspaceBootstrapData` --references--> `TagDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts

## Import Cycles
- None detected.

## Communities (47 total, 9 thin omitted)

### Community 0 - "isDatabaseConfigured"
Cohesion: 0.10
Nodes (103): dynamic, POST(), DELETE(), GET(), POST(), POST(), GET(), DELETE() (+95 more)

### Community 1 - "llm-client.ts"
Cohesion: 0.17
Nodes (21): buildLLMHeaders(), checkLLMHealth(), formatOpenAICompatibleMessages(), formatQwenFastApiMessages(), getLLMApiKey(), getLLMModelName(), getLLMProvider(), getLLMServiceUrl() (+13 more)

### Community 2 - "PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker"
Cohesion: 0.05
Nodes (38): 10. Security, Privacy & Non-Functional Requirements, 11. Phased Execution Roadmap, 1.1 Problem Statement, 1.2 Core Product Principles, 1. Executive Summary, Problem Statement & Core Principles, 2. Core User Flows (Locked), 3.1 High-Level Architecture, 3.2 TypeScript Monorepo Layout (`/home/rizalkurnia/Projects/workloop/`) (+30 more)

### Community 3 - "workspace-data.ts"
Cohesion: 0.11
Nodes (22): notifications, DEMO_API_KEYS, DEMO_DEVICE_TOKENS, DEMO_NOTIFICATIONS, DEMO_PROJECTS, DEMO_RECURRING_RULES, DEMO_SHARE_LINKS, DEMO_TAGS (+14 more)

### Community 4 - "recurring.ts"
Cohesion: 0.11
Nodes (38): POST(), POST(), REMINDER_PREFIX, WorkloopDb, recurringRules, taskReminders, taskTags, verifyCronRequest() (+30 more)

### Community 5 - "useWorkspace"
Cohesion: 0.31
Nodes (13): ArchivePage(), BoardPage(), BentoTaskRow(), isTodayLocal(), TodayPage(), formatDueShort(), PRIORITY_CLASSES, STATUS_CLASSES (+5 more)

### Community 6 - "AppShell"
Cohesion: 0.44
Nodes (6): LoginPage(), handleSubmit(), AppShell(), handleSignOut(), createBrowserSupabaseClient(), isSupabaseClientConfigured()

### Community 7 - "web/package.json"
Cohesion: 0.11
Nodes (24): devDependencies, dotenv-cli@^8.0.0, drizzle-kit@^0.31.4, eslint@^9.26.0, eslint-config-next@15.3.6, tailwindcss@^4.1.6, @tailwindcss/postcss@^4.1.6, @types/node@^22.15.0 (+16 more)

### Community 8 - "share-links.ts"
Cohesion: 0.17
Nodes (20): POST(), shareLinks, generatePersonalApiKey(), hashSecret(), checkPinRateLimit(), clearPinFailures(), createPinCookieValue(), extractClientIp() (+12 more)

### Community 9 - "types.ts"
Cohesion: 0.06
Nodes (30): aiChatRequestSchema, aiFeedbackSchema, aiToolCallSchema, createApiKeySchema, createProjectSchema, createRecurringRuleSchema, createRevisionItemSchema, createRevisionRoundSchema (+22 more)

### Community 10 - "dependencies"
Cohesion: 0.09
Nodes (22): dependencies, @aws-sdk/client-s3@^3.780.0, clsx@^2.1.1, drizzle-orm@^0.44.2, firebase@^13.4.0, lucide-react@^0.511.0, next@^15.3.6, postgres@^3.4.7 (+14 more)

### Community 11 - "constants.ts"
Cohesion: 0.07
Nodes (27): AI_ALL_TOOLS, AI_DRAFT_CARD_KINDS, AI_DRAFT_TOOLS, AI_DUE_RANGES, AI_FEEDBACK_RATINGS, AI_READ_TOOLS, AI_REVIEW_CHANNELS, AI_WORKLOAD_RANGES (+19 more)

### Community 12 - "src/index.ts"
Cohesion: 0.14
Nodes (10): NotificationsPage(), TYPE_LABELS, ProjectsPage(), NAV_ITEMS, NewTaskModal(), PRESET_COLORS, ProjectModal(), cn() (+2 more)

### Community 13 - "ai-draft-cards.tsx"
Cohesion: 0.15
Nodes (16): AiDraftCardList(), ReviewMessageCard(), handleCopy(), RevisionItemsCard(), handleApply(), hasEdits(), submitAiCorrectionFeedback(), TaskBriefCard() (+8 more)

### Community 14 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 15 - "db"
Cohesion: 0.11
Nodes (18): container_name, environment, healthcheck, image, ports, restart, volumes, POSTGRES_DB (+10 more)

### Community 16 - "scripts"
Cohesion: 0.12
Nodes (17): devDependencies, turbo@^2.5.4, engines, node, name, packageManager, private, scripts (+9 more)

### Community 17 - "tools.ts"
Cohesion: 0.18
Nodes (11): buildDraftCard(), DraftToolResult, executeReadTool(), isUuid(), ReadToolExecutionResult, toCadence(), toOptionalIsoDate(), toOptionalString() (+3 more)

### Community 19 - "shared/package.json"
Cohesion: 0.15
Nodes (14): dependencies, zod@^3.25.0, devDependencies, typescript@^5.8.0, exports, typescript, zod, name (+6 more)

### Community 20 - "tasks"
Cohesion: 0.13
Nodes (14): dependsOn, inputs, outputs, cache, persistent, dependsOn, $schema, tasks (+6 more)

### Community 21 - "types.ts"
Cohesion: 0.06
Nodes (37): AiFeedbackRating, AiReadToolName, ApiKeyScope, AiChatDonePayload, AiChatRequestInput, AiDraftCardDto, AiFeedbackInput, AiFeedbackResultDto (+29 more)

### Community 22 - "settings/page.tsx"
Cohesion: 0.08
Nodes (17): inter, jetbrainsMono, metadata, RootLayout(), SETTINGS_TABS, SettingsPage(), handleEnableWebPush(), SettingsTab (+9 more)

### Community 23 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 24 - "workspace-context.tsx"
Cohesion: 0.12
Nodes (3): WorkspaceContext, WorkspaceContextValue, EmailProvider

### Community 25 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:generate, db:migrate, db:push, db:studio, dev, lint (+2 more)

### Community 26 - "eslint.config.mjs"
Cohesion: 0.22
Nodes (6): compat, __dirname, eslintConfig, __filename, @eslint/eslintrc@^3.3.1, @eslint/eslintrc

### Community 27 - "ai/health/route.ts"
Cohesion: 0.24
Nodes (9): @supabase/ssr@^0.6.1, getSupabasePublicConfig(), SupabasePublicConfig, PUBLIC_PREFIXES, updateSession(), createServerSupabaseClient(), config, middleware() (+1 more)

### Community 28 - "manifest.json"
Cohesion: 0.25
Nodes (7): background_color, description, display, name, short_name, start_url, theme_color

### Community 29 - "PublicReviewShare"
Cohesion: 0.22
Nodes (6): PublicReviewSharePage(), PublicReviewShare(), ReviewShareState, TaskStatus, AttachmentDto, RevisionRoundDto

### Community 30 - "ai-drawer.tsx"
Cohesion: 0.13
Nodes (5): AiDrawer(), handleSubmit(), sendPrompt(), DrawerMessage, QUICK_PROMPTS

### Community 31 - "chat/route.ts"
Cohesion: 0.19
Nodes (13): buildDraftReadySummary(), dynamic, getToolStatusMessage(), maxDuration, POST(), runAgenticChat(), aiConversations, aiMessages (+5 more)

### Community 32 - "PublicProjectShare"
Cohesion: 0.22
Nodes (3): PublicProjectSharePage(), ProjectShareState, PublicProjectShare()

### Community 33 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, @firebase/util, protobufjs, packages

### Community 34 - "recurring/page.tsx"
Cohesion: 0.17
Nodes (4): ProjectDetailPage(), RecurringPage(), WEEKDAYS, PriorityText()

### Community 41 - "prompts.ts"
Cohesion: 0.18
Nodes (5): DAY_NAMES, getJakartaNowContext(), JakartaNowContext, pad2(), WORKLOOP_TOOL_SCHEMAS

### Community 42 - "loadWorkspaceBootstrap"
Cohesion: 0.28
Nodes (8): dynamic, WorkspaceLayout(), parseApiJson(), sortProjectsByName(), WorkspaceProvider(), getLocalDevUser(), loadWorkspaceBootstrap(), maskDeviceToken()

### Community 43 - "ai/health/route.ts"
Cohesion: 0.48
Nodes (5): dynamic, GET(), GET(), isLocalDevAuthEnabled(), isSupabaseServerConfigured()

### Community 44 - "AiDraftCardKind"
Cohesion: 0.50
Nodes (4): AiDraftCardKind, AiReviewChannel, AiReviewMessageDraftCard, AiRevisionItemsDraftCard

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `isDatabaseConfigured` to `next.config.ts`, `recurring.ts`, `useWorkspace`, `AppShell`, `web/package.json`, `share-links.ts`, `app/page.tsx`, `dependencies`, `ai/health/route.ts`, `src/index.ts`, `settings/page.tsx`, `ai/health/route.ts`, `chat/route.ts`?**
  _High betweenness centrality (0.086) - this node is a cross-community bridge._
- **Should `isDatabaseConfigured` be split into smaller, more focused modules?**
  _Cohesion score 0.09873138444567016 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `isDatabaseConfigured` to `workspace-data.ts`, `recurring.ts`, `web/package.json`, `share-links.ts`, `dependencies`, `tools.ts`, `chat/route.ts`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker` be split into smaller, more focused modules?**
  _Cohesion score 0.05128205128205128 - nodes in this community are weakly interconnected._
- **Why does `TaskDetailDrawer()` connect `TaskDetailDrawer` to `recurring/page.tsx`, `src/index.ts`, `useWorkspace`, `AppShell`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Should `workspace-data.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1103448275862069 - nodes in this community are weakly interconnected._
- **Should `recurring.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10821256038647344 - nodes in this community are weakly interconnected._