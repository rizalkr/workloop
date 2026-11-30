# Graph Report - workloop  (2026-11-30)

## Corpus Check
- 124 files · ~69,486 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 929 nodes · 3029 edges · 39 communities (31 shown, 8 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 6 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `97f27888`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- isDatabaseConfigured
- chat/route.ts
- PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker
- workspace-context.tsx
- recurring.ts
- src/index.ts
- theme-provider.tsx
- web/package.json
- share-links.ts
- workspace-data.ts
- dependencies
- constants.ts
- schemas.ts
- ai-draft-cards.tsx
- compilerOptions
- db
- scripts
- task-queries.ts
- TaskDetailDrawer
- shared/package.json
- tasks
- types.ts
- settings/page.tsx
- compilerOptions
- useWorkspace
- scripts
- eslint.config.mjs
- manifest.json
- keyboard-provider.tsx
- cn
- allowBuilds
- RecurringPage
- next.config.ts
- postcss.config.mjs
- AiDraftCardKind

## God Nodes (most connected - your core abstractions)
1. `isDatabaseConfigured()` - 107 edges
2. `fail()` - 106 edges
3. `getDb()` - 105 edges
4. `ok()` - 82 edges
5. `authErrorResponse()` - 80 edges
6. `resolveApiAuth()` - 71 edges
7. `next` - 63 edges
8. `fromZodError()` - 54 edges
9. `drizzle-orm` - 51 edges
10. `useLocale()` - 45 edges

## Surprising Connections (you probably didn't know these)
- `WorkspaceBootstrapData` --references--> `TaskDetailDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `WorkspaceBootstrapData` --references--> `TaskDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `WorkspaceBootstrapData` --references--> `RecurringRuleDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `WorkspaceBootstrapData` --references--> `ApiKeyDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `LlmWireMessage` --references--> `AiChatMessageRole`  [EXTRACTED]
  apps/web/src/lib/ai/llm-client.ts → packages/shared/src/types.ts

## Import Cycles
- None detected.

## Communities (39 total, 8 thin omitted)

### Community 0 - "isDatabaseConfigured"
Cohesion: 0.09
Nodes (107): dynamic, POST(), DELETE(), GET(), POST(), POST(), GET(), DELETE() (+99 more)

### Community 1 - "chat/route.ts"
Cohesion: 0.05
Nodes (55): buildDraftReadySummary(), dynamic, getToolStatusMessage(), maxDuration, POST(), runAgenticChat(), dynamic, GET() (+47 more)

### Community 2 - "PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker"
Cohesion: 0.05
Nodes (38): 10. Security, Privacy & Non-Functional Requirements, 11. Phased Execution Roadmap, 1.1 Problem Statement, 1.2 Core Product Principles, 1. Executive Summary, Problem Statement & Core Principles, 2. Core User Flows (Locked), 3.1 High-Level Architecture, 3.2 TypeScript Monorepo Layout (`/home/rizalkurnia/Projects/workloop/`) (+30 more)

### Community 3 - "workspace-context.tsx"
Cohesion: 0.09
Nodes (6): dynamic, WorkspaceLayout(), parseApiJson(), sortProjectsByName(), WorkspaceContext, WorkspaceProvider()

### Community 4 - "recurring.ts"
Cohesion: 0.13
Nodes (31): POST(), WorkloopDb, notifications, recurringRules, base64UrlEncode(), CachedToken, getFcmConfig(), getGoogleAccessToken() (+23 more)

### Community 5 - "src/index.ts"
Cohesion: 0.15
Nodes (15): WEEKDAY_VALUES, LocaleContext, LocaleContextValue, ProjectShareState, ReviewShareState, formatDueShort(), PRIORITY_CLASSES, PriorityText() (+7 more)

### Community 6 - "theme-provider.tsx"
Cohesion: 0.13
Nodes (12): inter, jetbrainsMono, metadata, RootLayout(), SettingsTab, LocaleProvider(), normalizeLocale(), applyDomTheme() (+4 more)

### Community 7 - "web/package.json"
Cohesion: 0.11
Nodes (24): devDependencies, dotenv-cli@^8.0.0, drizzle-kit@^0.31.4, eslint@^9.26.0, eslint-config-next@15.3.6, tailwindcss@^4.1.6, @tailwindcss/postcss@^4.1.6, @types/node@^22.15.0 (+16 more)

### Community 8 - "share-links.ts"
Cohesion: 0.17
Nodes (20): POST(), shareLinks, generatePersonalApiKey(), hashSecret(), checkPinRateLimit(), clearPinFailures(), createPinCookieValue(), extractClientIp() (+12 more)

### Community 9 - "workspace-data.ts"
Cohesion: 0.08
Nodes (40): @supabase/ssr@^0.6.1, GET(), LoginPage(), handleSubmit(), handleSignOut(), WorkspaceContextValue, getLocalDevUser(), isLocalDevAuthEnabled() (+32 more)

### Community 10 - "dependencies"
Cohesion: 0.08
Nodes (24): dependencies, @aws-sdk/client-s3@^3.780.0, @aws-sdk/s3-request-presigner@^3.780.0, clsx@^2.1.1, drizzle-orm@^0.44.2, lucide-react@^0.511.0, next@^15.3.6, postgres@^3.4.7 (+16 more)

### Community 11 - "constants.ts"
Cohesion: 0.06
Nodes (31): AI_ALL_TOOLS, AI_DRAFT_CARD_KINDS, AI_DRAFT_TOOLS, AI_DUE_RANGES, AI_FEEDBACK_RATINGS, AI_READ_TOOLS, AI_REVIEW_CHANNELS, AI_WORKLOAD_RANGES (+23 more)

### Community 12 - "schemas.ts"
Cohesion: 0.06
Nodes (31): aiChatRequestSchema, aiFeedbackSchema, aiToolCallSchema, createApiKeySchema, createProjectSchema, createRecurringRuleSchema, createRevisionItemSchema, createRevisionRoundSchema (+23 more)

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

### Community 17 - "task-queries.ts"
Cohesion: 0.21
Nodes (12): ListTasksFilter, DEFAULT_TAG_PRESETS, ReminderKind, RevisionDecision, TaskSource, TaskStatus, AttachmentDto, RevisionItemDto (+4 more)

### Community 19 - "shared/package.json"
Cohesion: 0.15
Nodes (14): dependencies, zod@^3.25.0, devDependencies, typescript@^5.8.0, exports, typescript, zod, name (+6 more)

### Community 20 - "tasks"
Cohesion: 0.13
Nodes (14): dependsOn, inputs, outputs, cache, persistent, dependsOn, $schema, tasks (+6 more)

### Community 21 - "types.ts"
Cohesion: 0.06
Nodes (35): AiFeedbackRating, AiReadToolName, ApiKeyScope, AiChatDonePayload, AiChatRequestInput, AiDraftCardDto, AiFeedbackInput, AiFeedbackResultDto (+27 more)

### Community 22 - "settings/page.tsx"
Cohesion: 0.15
Nodes (7): firebase@^13.4.0, SettingsPage(), handleEnableWebPush(), getFirebaseClientConfig(), isFcmClientConfigured(), requestWebPushToken(), firebase

### Community 23 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 24 - "useWorkspace"
Cohesion: 0.28
Nodes (9): ArchivePage(), BoardPage(), ProjectDetailPage(), BentoTaskRow(), isTodayLocal(), TodayPage(), StatusBadge(), TagPill() (+1 more)

### Community 25 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:generate, db:migrate, db:push, db:studio, dev, lint (+2 more)

### Community 26 - "eslint.config.mjs"
Cohesion: 0.22
Nodes (6): compat, __dirname, eslintConfig, __filename, @eslint/eslintrc@^3.3.1, @eslint/eslintrc

### Community 28 - "manifest.json"
Cohesion: 0.25
Nodes (7): background_color, description, display, name, short_name, start_url, theme_color

### Community 29 - "keyboard-provider.tsx"
Cohesion: 0.11
Nodes (16): PublicProjectSharePage(), PublicReviewSharePage(), EscapeLayerEntry, KeyboardContext, KeyboardContextValue, KeyboardProvider(), handleKeyDown(), PublicProjectShare() (+8 more)

### Community 30 - "cn"
Cohesion: 0.15
Nodes (18): NotificationsPage(), ProjectsPage(), AppShell(), CommandPalette(), handleInputKeyDown(), runItem(), PaletteItem, ESCAPE_PRIORITY (+10 more)

### Community 33 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, @firebase/util, protobufjs, packages

### Community 44 - "AiDraftCardKind"
Cohesion: 0.29
Nodes (8): AiDraftCardKind, AiReviewChannel, RecurringCadence, TaskPriority, AiReviewMessageDraftCard, AiRevisionItemsDraftCard, AiTaskBriefDraftCard, RecurringRuleDto

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `isDatabaseConfigured` to `chat/route.ts`, `next.config.ts`, `recurring.ts`, `src/index.ts`, `theme-provider.tsx`, `web/package.json`, `share-links.ts`, `workspace-data.ts`, `dependencies`, `app/page.tsx`, `useWorkspace`, `keyboard-provider.tsx`, `cn`?**
  _High betweenness centrality (0.093) - this node is a cross-community bridge._
- **Should `isDatabaseConfigured` be split into smaller, more focused modules?**
  _Cohesion score 0.09172870140612076 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `isDatabaseConfigured` to `chat/route.ts`, `recurring.ts`, `web/package.json`, `share-links.ts`, `workspace-data.ts`, `dependencies`, `task-queries.ts`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Should `chat/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05228105228105228 - nodes in this community are weakly interconnected._
- **Why does `TaskDetailDrawer()` connect `TaskDetailDrawer` to `useWorkspace`, `src/index.ts`, `cn`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker` be split into smaller, more focused modules?**
  _Cohesion score 0.05128205128205128 - nodes in this community are weakly interconnected._
- **Should `workspace-context.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09333333333333334 - nodes in this community are weakly interconnected._