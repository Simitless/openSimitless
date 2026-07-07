# Migration: simitless-pro → Platform

Complete inventory of the legacy codebase (simitless-pro: ~98K lines, Meteor
2.8 / Blaze / MongoDB) and port status. This file is the single source of
truth for migration progress — update it in every PR that ports something.

Legend: ✅ ported & verified · 🚧 in progress / partial · ⬜ not started ·
🚫 will not port (obsolete or replaced by platform architecture) ·
🔒 stays closed-source (not in this repo)

## Milestones → PRs

| # | Milestone | Status | PR |
|---|---|---|---|
| 0 | Scaffold: monorepo, plugin SDK, DB planes, Docker | ✅ | #1 |
| 1 | Auth: Better Auth (email/password + sessions), membership enforcement, login UI, tests + CI | ✅ | #2 |
| 2 | Field-type client contract + schema designer + entries table UI | ✅ | #4 (recreated #3) |
| 3 | Field-type batch 1: 15 new kinds + ConfigEditor contract | ✅ | #5 (landed on main via #6) |
| 3b | Field-type batch 2: 11 more kinds (28 total) + normalize/generateDefault SDK hooks | ✅ | #7 |
| 3c | Field types needing infra: relations (`objectselect`…), `userselect`/`userstags` (SDK data context), files, `latlngmap` | ⬜ | with M9/later |
| 4 | Perspectives (views), dashboards, graphs: ViewPlugin SDK contract, cards/kanban/calendar plugins, filter builder → SQL, stats endpoint, recharts widgets | ✅ | #8 |
| 5 | Import/export (CSV via plugin toText/deserialize) + workflow engine (triggers, createEntry/updateEntry/webhook actions, {{fieldId}} templates) | ✅ | #9 |
| 6 | ~~Mongo → Postgres ETL for legacy production data~~ | 🚫 fresh start — no legacy data carried over (decision 2026-07-06) | |
| 7 | Notifications (in-app + realtime bell), emails (nodemailer, log fallback), invitations (token links, accept page) | ✅ | #10 |
| 8 | Calculations engine: `calculation` field kind, formula parser/evaluator, 44-function library, SDK `compute` hook; types PATCH/DELETE | ✅ | #11 |
| 9 | Files/uploads (local storage driver, file/image/audio/video kinds), map location (OSM embed), barcode (CODE128) | ✅ | #12 |

## 1. Platform core

| Legacy | What it is | New home | Status |
|---|---|---|---|
| `.meteor/`, build scripts | Runtime & build | Turborepo + tsx + Vite + Docker | ✅ |
| `database/collections/tools` | Collection setup, indexes | SQL migrations + Drizzle schemas | ✅ |
| DataManager dynamic per-type collections | Per-type Mongo collections | Single partitioned `entries` table | ✅ |
| `security/accounts` (accounts-password) | Login, register, password reset | Better Auth email/password + sessions (fresh start — no legacy hash compat) | ✅ M1 |
| `security/` roles & per-field permissions (`tools/fieldLocker`) | Authorization | Membership enforced on all workspace routes (owner/member recorded); granular roles + field ACL later | 🚧 M1 |
| `invitations/` | Invite users to workspace/app | control-plane table, 14-day tokens, email + in-app notification, accept page, revoke; members panel UI | ✅ M7 |
| `workspace/` (main, drawer, billing, sliders) | Workspace mgmt UI + billing | `routes/workspaces.ts` + list/create UI (M2); settings UI ⬜, billing 🔒 | 🚧 |
| `database/collections/applications.js` | Apps registry | `routes/applications.ts` + list/create UI (M2) | ✅ |
| `database/collections/types.js` + `tools/systemfields.js` | User schema tree + field registry | `types` table + plugin registry + minimal schema designer UI (M2; flat fields — nesting later) | 🚧 |
| `data/input/` (data.js, methodsData, updateDataFunctions) | Entry CRUD, bulk edit | `routes/entries.ts` + table UI with inline edit via plugin Input/Cell (M2); ⬜ bulk ops, detail view | 🚧 |
| `tools/history` + `*_history` collections | Audit trail | `entries_history` (or temporal tables) | ⬜ |
| `editlocks` collection | Concurrent-edit locks | WS-based presence/locks | ⬜ |
| `tools/quotas` | Plan limits | control-plane quotas | ⬜ (with billing) |
| `tools/searchsource` | Custom search | Generated tsvector + GIN (better) | ✅ |
| `keepactive`, `tools/userStatus`, `userconnections` | Presence | WS presence | ⬜ |
| `tools/timesync`, `tools/deployDate`, `reload` | Meteor-isms | not needed | 🚫 |
| `router/` (flow-router + SSR) | Routing | TanStack Router (code-based routes) | ✅ M2 |
| `locales/i18n` + per-module `*.i18n.json` (EN/FR) | i18n | i18next (or equivalent), reuse JSON keys | ⬜ |
| `montiapm`, `raven` | Monitoring | OpenTelemetry + Sentry | ⬜ |
| `tools/serverstats`, `platformstats` | Platform metrics | control-plane stats | ⬜ |
| `admin/` | Admin panel | separate admin routes/UI | ⬜ |
| `tools/geoip`, `infoCollectionBot` | Visitor analytics | reassess (privacy) | 🚫 for now |

## 2. Field & display types (74 codes in `tools/systemfields.js`)

Each becomes a field-type plugin (`plugins/field-*`) or a view plugin
(`plugins/view-*`). Legacy metadata to preserve per type: `storeAs`,
`isArray`, filter operators, sort modes, stats panels (`statsAble`),
importability, bulk-editability, init settings.

**Scalar inputs**:
`text` ✅ · `number` ✅ · `email` ✅ · `url` ✅ · `textblock` ✅ ·
`checkbox` ✅ · `toggle` ✅ · `checkicon` ✅ · `color` ✅ ·
`money` ✅ (currency config; `VATRates` later) · `richtext` ✅ (TipTap,
server-side sanitize-html via `normalize`) · `slider` ✅ · `order` ✅ ·
`postal` ✅ · `identicode` ✅ · `identitext` ✅ (auto-generated via
`generateDefault`, prefix config) — remaining ⬜: `webcontent` · `button`

**Date & time**:
`date` ✅ · `datetime` ✅ · `time` ✅ · `duration` ✅ · `timezone` ✅ —
remaining ⬜: `startend` (event) · recurrence (`tools/recurrenceConfig`)

**Geo**: `latlng` ✅ (numeric inputs) · `latlngmap` ✅ (M9 — OSM embed
preview cell; interactive Leaflet editing ⬜)

**Selects**: `valueselect` ✅ · `dropdownselect` ✅ (options via ConfigEditor)
— remaining ⬜: `userselect` (needs SDK data context) · `carouselselect` ·
`namedselect` · `indexselect` · `buttonselect` · `multinamedselect` ·
`valuesuggest`

**Tags**: `tags` ✅ — remaining ⬜: `userstags` · `categoriestags`

**Votes/ratings**: `rating` ✅ (max via ConfigEditor) · `voting` ✅ ·
`cumulvote` ✅ (aggregate only — per-user vote tracking returns with
presence/user-state work)

**Files**: `file` ✅ · `image` ✅ · `audio` ✅ · `video` ✅ (M9 — local-disk
storage driver + @fastify/multipart upload, 20MB limit; SDK Input context
provides uploadFile; S3 driver & signed URLs ⬜)

**Relations** — ⬜ (needs link semantics + backlinks in JSONB):
`objectselect` · `multiselect` · `objectsuggest` · `namedlink`

**Containers / display variants of object nodes** — these are *views over
children*; the SDK ViewPlugin contract landed in M4 with `table` ✅
(built-in) · `cards` ✅ · `kanban` ✅ (group-by ConfigEditor) ·
`calendar` ✅ (month grid, date-field ConfigEditor) — remaining ⬜ (each is
now a small view plugin): `tableh` · `agenda` · `cardssm` · `tree` ·
`kanbanlist` · `indexlist` · `checklist` · `bulletlist` · `orderlist` ·
`map` (M9, Leaflet) · `panel` · `gallery` · `cardgallery` ·
`minicardgallery` · `folder` · `audiolist` · `videolist` · `fullcontent` ·
`discussion` · `gant`

**Stats panels** (`data/input/client/actions/stats/`, 14 types) — ⬜:
text, html, average, range, deviation, distrib, domainDistrib, gps, color,
date, duration, timeDistrib, file, array

## 3. Data features

| Legacy | Detail | Status |
|---|---|---|
| `data/perspective/` | Saved views: filters + display config per type, sharing, publications | ✅ M4 (perspectives table + save/apply UI); sharing/publications ⬜ |
| `data/dash/` | Dashboards (dashEdit/dashList/dashView), widget grid | ✅ M4 (dashboards table, stat + graph widgets, `/stats` aggregation endpoint) |
| `data/graph/` | 6 d3 graph types: lineNumbers, lineDate, discreteBar, multiBarNumbers, multiBarDate, pie | 🚧 M4 — bar/line/pie via recharts; graph configs live in dashboard widgets (no separate graphs collection) |
| `data/calculation/` | Formula engine: **215 functions**, 12 categories (data, static, filters, logics, text, dates, geodata, numbers, money, boolean, array, object), calcHistory collection | 🚧 M8 — expression evaluator (safe parser, no eval) + `calculation` kind recomputed on write via SDK `compute` hook; **44 of 215 functions** (text/numbers/logic/dates/arrays core). Missing: cross-entry data fns (objects/backlinks/parent), geodata, sentiment, money-fx, calcHistory. Function registry is additive |
| `data/transform/` + `transformmodels` | Data transformation models, tag matching | ⬜ M8 |
| `data/import/` | CSV import wizard: format→params→typeId→joint mapping steps (papaparse) | ✅ M5 — browser parse + column→field mapping UI, plugin deserialize server-side, per-row errors (max 5000 rows) |
| `data/export/` (dataOut) | CSV/JSON export, jsPDF, jszip | 🚧 M5 — CSV via plugin toText; PDF/zip exports ⬜ |
| `data/input/filterTools.js` | Filter builder (per-field-type operators → queries) | ✅ M4 — plugin-declared operators → parameterized SQL over JSONB (`filters.ts`) + builder UI |
| `workflows/` | Engine: triggers (manual live; datatrigger/datacheck/pagecheck/filecheck were planned), steps `create`/`edit` with typed in/out variable wiring, step editor UI | ✅ M5 — triggers manual/entryCreated/entryUpdated, actions createEntry/updateEntry/webhook with `{{fieldId}}` templates, one-level cascade guard, editor UI. Legacy typed step-wiring UI simplified to action list; bulk import does not fire triggers |
| `tools/dataManager` | Legacy dynamic collection accessor | 🚫 replaced by entries table |
| `tools/barcode` (+ zxing, jsbarcode, qrcode) | Barcode scan/generate | 🚧 M9 — `barcode` kind generates CODE128 (jsbarcode); camera scanning (zxing) & QR ⬜ |
| `tools/maps` | Leaflet + leaflet-draw | 🚧 M9 — OSM embed preview; interactive Leaflet ⬜ |
| `tools/uploadZone` + Slingshot + aws-sdk | Uploads | ✅ M9 — local-disk driver, multipart endpoint, static serving, prod volume; S3 driver ⬜ |
| `tools/math`, `fraction-calculator` | Math helpers | with M8 |

## 4. Communication

| Legacy | Detail | Status |
|---|---|---|
| `notifications/` | In-app notifications | ✅ M7 — control-plane table, user-targeted WS delivery, bell UI with unread count/mark-read |
| `emails/server` + nodemailer + emailhistory/emailsent | Transactional email, templates | 🚧 M7 — nodemailer via SMTP_URL (log transport fallback), invitation template; send-history persistence ⬜ |
| `data/input/client/actions/editEmailSend` | Email from entries (bulk) | ⬜ after M7 |
| `webhookslogs` | Outbound webhooks | ⬜ (fits plugin SDK) |

## 5. Business / closed-source (kept out of this repo)

`payments/` (Stripe subscriptions, invoices) · `sell/pricing` ·
`sell/marketplace` + `products` · `sell/landing` + `landings` ·
`sell/prospects` + prospects CRM · `sell/stripeOAuth` · quotas enforcement
tied to plans — all 🔒. The open core must run fully without them.

## 6. Legacy Mongo collections → new schema

| Legacy collection | New home |
|---|---|
| users (Meteor) | control: `users` (+ Better Auth tables) — M1 |
| workspaces | control: `workspaces` ✅ |
| invitations | control: `invitations` — M7 |
| applications | data: `applications` ✅ |
| types | data: `types` ✅ |
| per-type data collections (DataManager) | data: `entries` ✅ |
| perspectives | data: `perspectives` — M4 |
| dashboards, graphs | data: `dashboards`, `graphs` — M4 |
| workflows | data: `workflows` — M5 |
| calcHistory, transformmodels | data — M8 |
| editlocks, usersActions, usershistory, userconnections | data/control — later |
| notifications, emailhistory, emailsent | control — M7 |
| errorlogs, platformstats, globalValues | control/observability — later |
| invoices, products, landings, prospects | 🔒 closed-source repo |
| webhookslogs | data — with webhooks |
| `*_history` variants | history mechanism — later |

## 7. Client app (UI)

Legacy: ~315 Blaze templates.

Done in M2 ✅: app shell & navigation (workspaces → apps → tables), minimal
schema designer (flat fields on root tables), entries table with inline
create/edit/delete via plugin Input/Cell components, full-text search,
authenticated + membership-scoped realtime invalidation.

Still ⬜: nested type trees & display variants (legacy `appModelPanel`,
`modelSearchWizard`), entry detail view, filter builder UI, perspective
switcher, dashboard UI, workflow editor, import wizard, settings screens
(workspace/profile/billing), onboarding (`modelWelcomeIntro`, tours), i18n
EN/FR, dark theme, mobile (legacy had Cordova; responsive web first).

## 8. Ops

| Item | Status |
|---|---|
| Dev & prod Docker environments | ✅ |
| Mongo → Postgres ETL (incl. users & password hashes) | 🚫 fresh start |
| Tests (legacy: mocha; new: Vitest + Playwright) | 🚧 Vitest unit tests started (M1) |
| CI (typecheck, tests, builds) | ✅ GitHub Actions (M1) |
| Backups, monitoring docs | ⬜ |
