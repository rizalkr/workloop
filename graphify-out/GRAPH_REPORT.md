# Graph Report - workloop  (2026-11-30)

## Corpus Check
- 130 files · ~75,960 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 1003 nodes · 3281 edges · 45 communities (37 shown, 8 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 6 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4356fc73`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- isDatabaseConfigured
- chat/route.ts
- PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker
- workspace-context.tsx
- recurring.ts
- src/index.ts
- RecurringPage
- web/package.json
- share-links.ts
- schemas.ts
- dependencies
- constants.ts
- types.ts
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
- AiByokPreset
- allowBuilds
- tools.ts
- next.config.ts
- postcss.config.mjs
- notifications.ts
- task-queries.ts
- fcm.ts
- TaskPriority

## God Nodes (most connected - your core abstractions)
1. `isDatabaseConfigured()` - 115 edges
2. `getDb()` - 113 edges
3. `fail()` - 112 edges
4. `ok()` - 88 edges
5. `authErrorResponse()` - 86 edges
6. `resolveApiAuth()` - 71 edges
7. `next` - 66 edges
8. `fromZodError()` - 58 edges
9. `drizzle-orm` - 53 edges
10. `useLocale()` - 47 edges

## Surprising Connections (you probably didn't know these)
- `WorkspaceBootstrapData` --references--> `RecurringRuleDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `WorkspaceBootstrapData` --references--> `TaskDetailDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `WorkspaceBootstrapData` --references--> `TaskDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `WorkspaceBootstrapData` --references--> `ApiKeyDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts
- `WorkspaceBootstrapData` --references--> `DeviceTokenDto`  [EXTRACTED]
  apps/web/src/lib/workspace-data.ts → packages/shared/src/types.ts

## Import Cycles
- None detected.

## Communities (45 total, 8 thin omitted)

### Community 0 - "isDatabaseConfigured"
Cohesion: 0.10
Nodes (103): dynamic, POST(), DELETE(), GET(), DELETE(), GET(), POST(), POST() (+95 more)

### Community 1 - "chat/route.ts"
Cohesion: 0.11
Nodes (16): buildDraftReadySummary(), dynamic, getToolStatusMessage(), maxDuration, POST(), runAgenticChat(), aiConversations, aiMessages (+8 more)

### Community 2 - "PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker"
Cohesion: 0.05
Nodes (38): 10. Security, Privacy & Non-Functional Requirements, 11. Phased Execution Roadmap, 1.1 Problem Statement, 1.2 Core Product Principles, 1. Executive Summary, Problem Statement & Core Principles, 2. Core User Flows (Locked), 3.1 High-Level Architecture, 3.2 TypeScript Monorepo Layout (`/home/rizalkurnia/Projects/workloop/`) (+30 more)

### Community 3 - "workspace-context.tsx"
Cohesion: 0.12
Nodes (8): dynamic, WorkspaceLayout(), parseApiJson(), sortProjectsByName(), WorkspaceContext, WorkspaceContextValue, WorkspaceProvider(), EmailProvider

### Community 4 - "recurring.ts"
Cohesion: 0.25
Nodes (17): POST(), POST(), REMINDER_PREFIX, recurringRules, taskReminders, verifyCronRequest(), addLocalDays(), computeNextRunAt() (+9 more)

### Community 5 - "src/index.ts"
Cohesion: 0.08
Nodes (21): inter, jetbrainsMono, metadata, RootLayout(), SettingsTab, AiByokSettings(), AiByokSettingsProps, LocaleContext (+13 more)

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
Cohesion: 0.08
Nodes (25): dependencies, @aws-sdk/client-s3@^3.780.0, @aws-sdk/s3-request-presigner@^3.780.0, clsx@^2.1.1, drizzle-orm@^0.44.2, lucide-react@^0.511.0, next@^15.3.6, postgres@^3.4.7 (+17 more)

### Community 11 - "constants.ts"
Cohesion: 0.05
Nodes (36): AI_ALL_TOOLS, AI_BYOK_PRESET_META, AI_BYOK_PRESETS, AI_DRAFT_CARD_KINDS, AI_DRAFT_TOOLS, AI_DUE_RANGES, AI_FEEDBACK_RATINGS, AI_PROVIDER_SOURCES (+28 more)

### Community 12 - "types.ts"
Cohesion: 0.05
Nodes (43): AiDraftCardKind, AiFeedbackRating, AiReadToolName, AiReviewChannel, RevisionDecision, AiChatDonePayload, AiChatMessageRole, AiChatRequestInput (+35 more)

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
Cohesion: 0.14
Nodes (20): GET(), LoginPage(), handleSubmit(), handleSignOut(), getLocalDevUser(), isLocalDevAuthEnabled(), createBrowserSupabaseClient(), isSupabaseClientConfigured() (+12 more)

### Community 19 - "shared/package.json"
Cohesion: 0.15
Nodes (14): dependencies, zod@^3.25.0, devDependencies, typescript@^5.8.0, exports, typescript, zod, name (+6 more)

### Community 20 - "tasks"
Cohesion: 0.13
Nodes (14): dependsOn, inputs, outputs, cache, persistent, dependsOn, $schema, tasks (+6 more)

### Community 21 - "workspace-data.ts"
Cohesion: 0.10
Nodes (21): notifications, DEMO_API_KEYS, DEMO_DEVICE_TOKENS, DEMO_NOTIFICATIONS, DEMO_PROJECTS, DEMO_RECURRING_RULES, DEMO_SHARE_LINKS, DEMO_TAGS (+13 more)

### Community 22 - "settings/page.tsx"
Cohesion: 0.15
Nodes (7): firebase@^13.4.0, SettingsPage(), handleEnableWebPush(), getFirebaseClientConfig(), isFcmClientConfigured(), requestWebPushToken(), firebase

### Community 23 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 24 - "useLocale"
Cohesion: 0.18
Nodes (18): ArchivePage(), BoardPage(), NotificationsPage(), ProjectDetailPage(), WEEKDAY_VALUES, BentoTaskRow(), isTodayLocal(), TodayPage() (+10 more)

### Community 25 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:generate, db:migrate, db:push, db:studio, dev, lint (+2 more)

### Community 26 - "eslint.config.mjs"
Cohesion: 0.22
Nodes (6): compat, __dirname, eslintConfig, __filename, @eslint/eslintrc@^3.3.1, @eslint/eslintrc

### Community 27 - "ai-drawer.tsx"
Cohesion: 0.17
Nodes (7): AiDrawer(), DrawerMessage, ChatMarkdown, ChatMarkdownProps, isSafeLinkUrl(), renderInline(), sanitizeStreamingMarkdown()

### Community 28 - "manifest.json"
Cohesion: 0.25
Nodes (7): background_color, description, display, name, short_name, start_url, theme_color

### Community 29 - "keyboard-provider.tsx"
Cohesion: 0.09
Nodes (17): PublicProjectSharePage(), PublicReviewSharePage(), EscapeLayerEntry, KeyboardContext, KeyboardContextValue, KeyboardProvider(), handleKeyDown(), PublicProjectShare() (+9 more)

### Community 30 - "cn"
Cohesion: 0.16
Nodes (16): ProjectsPage(), AppShell(), CommandPalette(), handleInputKeyDown(), runItem(), PaletteItem, ESCAPE_PRIORITY, useEscapeLayer() (+8 more)

### Community 31 - "llm-client.ts"
Cohesion: 0.06
Nodes (56): dynamic, GET(), dynamic, PUT(), dynamic, POST(), handleSubmit(), sendPrompt() (+48 more)

### Community 32 - "AiByokPreset"
Cohesion: 0.67
Nodes (4): AiByokPreset, AiProviderSource, AiHealthDto, AiUserSettingsDto

### Community 33 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, @firebase/util, protobufjs, packages

### Community 34 - "tools.ts"
Cohesion: 0.18
Nodes (11): buildDraftCard(), DraftToolResult, executeReadTool(), isUuid(), ReadToolExecutionResult, toCadence(), toOptionalIsoDate(), toOptionalString() (+3 more)

### Community 41 - "notifications.ts"
Cohesion: 0.40
Nodes (8): buildEmailHtml(), escapeHtml(), getConfiguredEmailProvider(), isMailerConfigured(), sendTransactionalEmail(), dispatchNotification(), EMAIL_ENABLED_TYPES, resolveOwnerEmail()

### Community 42 - "task-queries.ts"
Cohesion: 0.29
Nodes (7): WorkloopDb, tags, taskTags, ListTasksFilter, ReminderKind, TaskReminderDto, server-only

### Community 43 - "fcm.ts"
Cohesion: 0.43
Nodes (7): base64UrlEncode(), CachedToken, getFcmConfig(), getGoogleAccessToken(), isFcmServerConfigured(), isUnregisteredFcmError(), sendFcmPushToOwner()

### Community 44 - "TaskPriority"
Cohesion: 0.29
Nodes (8): RecurringCadence, TaskPriority, TaskSource, TaskStatus, AiTaskBriefDraftCard, RecurringRuleDto, TaskDetailDto, TaskDto

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `isDatabaseConfigured` to `chat/route.ts`, `next.config.ts`, `recurring.ts`, `src/index.ts`, `app/page.tsx`, `web/package.json`, `share-links.ts`, `dependencies`, `ai/health/route.ts`, `useLocale`, `ai-drawer.tsx`, `keyboard-provider.tsx`, `cn`, `llm-client.ts`?**
  _High betweenness centrality (0.084) - this node is a cross-community bridge._
- **Should `isDatabaseConfigured` be split into smaller, more focused modules?**
  _Cohesion score 0.0967337807606264 - nodes in this community are weakly interconnected._
- **Why does `TaskDetailDrawer()` connect `TaskDetailDrawer` to `useLocale`, `cn`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `chat/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11076923076923077 - nodes in this community are weakly interconnected._
- **Why does `server-only` connect `task-queries.ts` to `isDatabaseConfigured`, `chat/route.ts`, `tools.ts`, `recurring.ts`, `web/package.json`, `share-links.ts`, `notifications.ts`, `dependencies`, `fcm.ts`, `ai/health/route.ts`, `workspace-data.ts`, `llm-client.ts`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `PRD: Workloop — Personal Task, BI Schedule & Versioned Revision Tracker` be split into smaller, more focused modules?**
  _Cohesion score 0.05128205128205128 - nodes in this community are weakly interconnected._
- **Should `workspace-context.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11904761904761904 - nodes in this community are weakly interconnected._