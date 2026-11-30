# Graph Report - workloop  (2026-11-30)

## Corpus Check
- 114 files · ~55,234 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 804 nodes · 2719 edges · 41 communities (31 shown, 10 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a2c23742`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- isDatabaseConfigured
- chat/route.ts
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
- cn
- ai-draft-cards.tsx
- compilerOptions
- db
- scripts
- TaskPriority
- TaskDetailDrawer
- shared/package.json
- tasks
- workspace-context.tsx
- SettingsPage
- compilerOptions
- theme-provider.tsx
- scripts
- eslint.config.mjs
- ai/health/route.ts
- manifest.json
- PublicReviewShare
- AiDrawer
- task-queries.ts
- PublicProjectShare
- allowBuilds
- RecurringPage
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
8. `fromZodError()` - 50 edges
9. `drizzle-orm` - 50 edges
10. `created()` - 34 edges

## Surprising Connections (you probably didn't know these)
- `DraftToolResult` --references--> `AiDraftCardDto`  [EXTRACTED]
  apps/web/src/lib/ai/tools.ts → packages/shared/src/types.ts
- `DrawerMessage` --references--> `AiFeedbackRating`  [EXTRACTED]
  apps/web/src/components/ai-drawer.tsx → packages/shared/src/constants.ts
- `DrawerMessage` --references--> `AiReadCitationDto`  [EXTRACTED]
  apps/web/src/components/ai-drawer.tsx → packages/shared/src/types.ts
- `WorkspaceContextValue` --references--> `TaskStatus`  [EXTRACTED]
  apps/web/src/components/workspace-context.tsx → packages/shared/src/constants.ts
- `WorkspaceContextValue` --references--> `DeviceTokenDto`  [EXTRACTED]
  apps/web/src/components/workspace-context.tsx → packages/shared/src/types.ts

## Import Cycles
- None detected.

## Communities (41 total, 10 thin omitted)

### Community 0 - "isDatabaseConfigured"
Cohesion: 0.11
Nodes (93): dynamic, POST(), DELETE(), GET(), POST(), POST(), GET(), DELETE() (+85 more)

### Community 1 - "chat/route.ts"
Cohesion: 0.07
Nodes (56): buildDraftReadySummary(), dynamic, getToolStatusMessage(), maxDuration, POST(), runAgenticChat(), aiConversations, aiMessages (+48 more)

### Community 2 - "PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker"
Cohesion: 0.05
Nodes (38): 10. Security, Privacy & Non-Functional Requirements, 11. Phased Execution Roadmap, 1.1 Problem Statement, 1.2 Core Product Principles, 1. Executive Summary, Problem Statement & Core Principles, 2. Core User Flows (Locked), 3.1 High-Level Architecture, 3.2 TypeScript Monorepo Layout (`/home/rizalkurnia/Projects/workloop/`) (+30 more)

### Community 3 - "workspace-data.ts"
Cohesion: 0.15
Nodes (22): getLocalDevUser(), DEMO_API_KEYS, DEMO_DEVICE_TOKENS, DEMO_NOTIFICATIONS, DEMO_PROJECTS, DEMO_RECURRING_RULES, DEMO_SHARE_LINKS, DEMO_TAGS (+14 more)

### Community 4 - "recurring.ts"
Cohesion: 0.12
Nodes (36): POST(), POST(), REMINDER_PREFIX, WorkloopDb, deviceTokens, notifications, recurringRules, taskReminders (+28 more)

### Community 5 - "useWorkspace"
Cohesion: 0.36
Nodes (12): ArchivePage(), BoardPage(), BentoTaskRow(), isTodayLocal(), TodayPage(), formatDueShort(), PriorityText(), StatusBadge() (+4 more)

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
Nodes (48): aiChatRequestSchema, aiFeedbackSchema, aiToolCallSchema, createApiKeySchema, createProjectSchema, createRecurringRuleSchema, createRevisionItemSchema, createRevisionRoundSchema (+40 more)

### Community 10 - "dependencies"
Cohesion: 0.08
Nodes (24): dependencies, @aws-sdk/client-s3@^3.780.0, @aws-sdk/s3-request-presigner@^3.780.0, clsx@^2.1.1, drizzle-orm@^0.44.2, lucide-react@^0.511.0, next@^15.3.6, postgres@^3.4.7 (+16 more)

### Community 11 - "constants.ts"
Cohesion: 0.07
Nodes (27): AI_ALL_TOOLS, AI_DRAFT_CARD_KINDS, AI_DRAFT_TOOLS, AI_FEEDBACK_RATINGS, AI_READ_TOOLS, AiDraftCardKind, AiDraftToolName, AiDueRange (+19 more)

### Community 12 - "cn"
Cohesion: 0.16
Nodes (15): NotificationsPage(), TYPE_LABELS, DrawerMessage, QUICK_PROMPTS, NAV_ITEMS, NewTaskModal(), ThemeContext, ThemeContextValue (+7 more)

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
Cohesion: 0.27
Nodes (11): WEEKDAYS, ProjectShareState, ReviewShareState, PRIORITY_CLASSES, STATUS_CLASSES, TASK_PRIORITIES, TASK_PRIORITY_LABELS, TaskPriority (+3 more)

### Community 19 - "shared/package.json"
Cohesion: 0.15
Nodes (14): dependencies, zod@^3.25.0, devDependencies, typescript@^5.8.0, exports, typescript, zod, name (+6 more)

### Community 20 - "tasks"
Cohesion: 0.13
Nodes (14): dependsOn, inputs, outputs, cache, persistent, dependsOn, $schema, tasks (+6 more)

### Community 21 - "workspace-context.tsx"
Cohesion: 0.20
Nodes (16): dynamic, WorkspaceLayout(), parseApiJson(), WorkspaceContext, WorkspaceContextValue, WorkspaceProvider(), EmailProvider, ApiKeyScope (+8 more)

### Community 22 - "SettingsPage"
Cohesion: 0.17
Nodes (7): firebase@^13.4.0, SettingsPage(), handleEnableWebPush(), getFirebaseClientConfig(), isFcmClientConfigured(), requestWebPushToken(), firebase

### Community 23 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 24 - "theme-provider.tsx"
Cohesion: 0.29
Nodes (6): inter, jetbrainsMono, metadata, RootLayout(), applyDomTheme(), ThemeProvider()

### Community 25 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:generate, db:migrate, db:push, db:studio, dev, lint (+2 more)

### Community 26 - "eslint.config.mjs"
Cohesion: 0.22
Nodes (6): compat, __dirname, eslintConfig, __filename, @eslint/eslintrc@^3.3.1, @eslint/eslintrc

### Community 27 - "ai/health/route.ts"
Cohesion: 0.17
Nodes (14): @supabase/ssr@^0.6.1, dynamic, GET(), GET(), isLocalDevAuthEnabled(), getSupabasePublicConfig(), SupabasePublicConfig, PUBLIC_PREFIXES (+6 more)

### Community 28 - "manifest.json"
Cohesion: 0.25
Nodes (7): background_color, description, display, name, short_name, start_url, theme_color

### Community 30 - "AiDrawer"
Cohesion: 0.29
Nodes (3): AiDrawer(), handleSubmit(), sendPrompt()

### Community 31 - "task-queries.ts"
Cohesion: 0.27
Nodes (9): taskTags, ListTasksFilter, DEFAULT_TAG_PRESETS, ReminderKind, TaskSource, RevisionItemDto, TaskDetailDto, TaskDto (+1 more)

### Community 33 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, @firebase/util, protobufjs, packages

## Knowledge Gaps
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `isDatabaseConfigured` to `chat/route.ts`, `next.config.ts`, `recurring.ts`, `AppShell`, `web/package.json`, `share-links.ts`, `app/page.tsx`, `dependencies`, `cn`, `theme-provider.tsx`, `ai/health/route.ts`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Should `isDatabaseConfigured` be split into smaller, more focused modules?**
  _Cohesion score 0.11232725262576009 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `isDatabaseConfigured` to `chat/route.ts`, `workspace-data.ts`, `recurring.ts`, `web/package.json`, `share-links.ts`, `dependencies`, `task-queries.ts`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Should `chat/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06971153846153846 - nodes in this community are weakly interconnected._
- **Why does `TaskDetailDrawer()` connect `TaskDetailDrawer` to `cn`, `useWorkspace`, `AppShell`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker` be split into smaller, more focused modules?**
  _Cohesion score 0.05128205128205128 - nodes in this community are weakly interconnected._
- **Should `recurring.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11517165005537099 - nodes in this community are weakly interconnected._