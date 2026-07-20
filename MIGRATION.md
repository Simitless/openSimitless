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
| 4 | Perspectives (views), dashboards, graphs: ViewPlugin SDK contract, cards/kanban/calendar plugins, filter builder → SQL, stats endpoint, recharts widgets | ✅ | #8 |
| 5 | Import/export (CSV via plugin toText/deserialize) + workflow engine (triggers, createEntry/updateEntry/webhook actions, {{fieldId}} templates) | ✅ | #9 |
| 6 | Legacy data ETL — **scope revised 2026-07-07**: customer accounts & customer data stay 🚫 (fresh start), but the **~100 app models migrate** → M21 | 🚫 customers / ⬜ models (M21) | |
| 7 | Notifications (in-app + realtime bell), emails (nodemailer, log fallback), invitations (token links, accept page) | ✅ | #10 |
| 8 | Calculations engine: `calculation` field kind, formula parser/evaluator, 44-function library, SDK `compute` hook; types PATCH/DELETE | ✅ | #11 |
| 9 | Files/uploads (local storage driver, file/image/audio/video kinds), map location (OSM embed), barcode (CODE128) | ✅ | #12 |
| 10 | **Data model depth** — nested sub-tables (entries.parent_id, designer, cascade delete), relations with backlinks (`objectselect`, `objectsuggest`, `multiselect`; `namedlink` → M14), SDK data context (entry/member lookup + Cell resolvers), `userselect`/`userstags`/`categoriestags`, entry detail view with sub-records & backlinks | ✅ | #14 |
| 11 | **Cross-entry calculations** — `parent()`/`ref()`/`refs()` over a host-resolved ComputeContext, dependency recompute on referenced-entry/parent change (one hop, capped — calcHistory equivalent), function library grown to ~135 (text/numbers/logic/dates/arrays/geodata/money/objects) | ✅ | #15 |
| 11b | Calc remainder: `sentiment()`/`sentimentlabel()` (EN+FR lexicon, negators), `backlinks()` reverse-reference aggregation in formulas (host resolve + recompute of referenced targets), save-time transforms on text (uppercase/lowercase/capitalize/trim/slug) and number (round/floor/ceil/abs) fields, transitive recompute (3 hops, cycle-safe); + stats for color/duration/gps/file/tags/html kinds, threaded discussion replies (self-relation reply field) | ✅ | #25 |
| 12 | **Views batch 1**: list family (`indexlist`, `checklist`, `bulletlist`, `orderlist`), gallery family (`gallery`, `cardgallery`, `minicardgallery`, `cardssm`), `tableh`, `agenda`, `kanbanlist`, `audiolist`, `videolist` — 16 views total | ✅ | #16 |
| 13 | **Views batch 2**: `tree` + `folder` (SDK ViewContext: sub-tables + child fetching), interactive Leaflet `map` (CircleMarkers + popups), `discussion` (createdBy attribution via members), `gant` (any start/end date-field pair; `startend` feeds it in M14) — **21 views, all 24 legacy display variants now covered** | ✅ | #17 |
| 14 | **Field types completion**: `startend` (event pair), select variants (`carouselselect`, `namedselect`, `indexselect`, `buttonselect`, `multinamedselect`, `valuesuggest`), `webcontent`, `button`, `namedlink`, barcode camera scanning (zxing, lazy-loaded) + QR/EAN-13 formats — **51 kinds; every legacy field code covered**. Recurrence rules deferred → M14b | ✅ | #18 |
| 14b | Recurrence rules (`recurrenceConfig`): `startend` values carry `{freq daily/weekly/monthly/yearly, interval, until}`; recurrence editor in the input, ↻ badge in cells; SDK `expandSpanOccurrences` expands occurrences in calendar (startend now selectable) + agenda (next 90 days) | ✅ | #25 |
| 15 | **Stats panels** — SDK `Stats` extension point + panels for text (fill/top values), numbers (avg/range/σ/histogram), selects & booleans (distrib), email (domainDistrib), date/datetime (timeDistrib), rating; **perspective sharing** — control-plane capability tokens, unauthenticated read-only endpoint + `/p/:token` page. Remaining stats kinds (gps/color/duration/file/array/html) additive per-plugin | ✅ | #19 |
| 16 | **Collaboration**: soft edit locks (TTL 30s, in-memory — Redis for multi-node → M20), presence (online members via WS sockets, dots in members panel), per-user votes (`entry_votes` table, aggregate stored on the entry, vote buttons on detail page), bulk select + update/delete, bulk templated email (`editEmailSend`) | ✅ | #20 |
| 17 | **History & audit**: `entries_history` pre-change snapshots on every write path (single, bulk, cascade) with restore-any-version on the detail page; `user_actions` activity log; `webhooks_log` + `email_log` persistence. `errorlogs` → server logs + Sentry (M20) | ✅ | #21 |
| 18 | **Security & settings**: role hierarchy viewer<member<admin<owner (viewers read-only; admin manages members/settings; owner deletes/grants owner, last-owner protected); per-field ACL `config.acl.read/write` (fieldLocker) enforced on every read+write path; password reset + email verification via Better Auth; account + workspace settings screens (rename, member roles, leave/remove, delete workspace incl. data purge) | ✅ | #22 |
| 19 | **Polish & reach**: i18n EN/FR (context provider, browser-detected, persisted, header switcher; ~110 keys across shell/auth/settings/members/entry/app chrome — FR vocabulary aligned with legacy files), onboarding (workspaces welcome card + dismissible app quick tour), dark theme (class strategy, light/dark/system toggle, token remap for legacy surfaces), mobile pass (wrapping header/toolbars, no horizontal overflow at 375px) | ✅ | #23 |
| 20 | **Ops & scale**: S3-compatible storage driver (aws4fetch) with presign-redirect URLs, zip export (per-table CSVs) + PDF entry sheet (pdfkit), scheduled workflow trigger (cron, croner, minute scanner), Sentry via SENTRY_DSN, Redis lock store via REDIS_URL, entry quota (MAX_ENTRIES_PER_WORKSPACE), platform admin (`/admin` UI + stats/activity/emails endpoints gated by ADMIN_EMAILS), `docs/OPERATIONS.md` (env, backups, scaling). OTel + Playwright e2e → M20b | ✅ | #24 |
| 20b | **Ops follow-ups**: OpenTelemetry traces (NodeSDK auto-instrumentation via OTEL_EXPORTER_OTLP_ENDPOINT); Playwright e2e suite (tests/e2e — sign-up→workspace→app→table→field→record smoke, servers auto-started, CI job with Postgres service + chromium); multi-instance scheduler dedup (per-minute Redis lock, single-instance unchanged) | ✅ | #34 |
| 21 | **App-model catalog migration + template gallery** (open-source seed content): ETL of the **68 legacy `model:true` applications** from the production mongodump → `.simitless.json` definitions (v1) in a new AGPL package `@simitless/templates` (`scripts/build-catalog.mjs`). Legacy `as` field-codes → new plugin kinds (full mapping; 0 unknowns), any container (`sub`) → object table incl. view-typed tables (checklist/kanbanlist/gallery…), `panel` groups flattened, relations (`link`) → `objectselect`/`multiselect` `targetTypeId` (remapped on import), select `values`/`labels` → `config.options`, `req`→required, `unit`, `defVal`. Screened: schema only — no records, no S3 icons (emoji instead), computed-field formulas dropped (41). Server `GET /api/templates` + `/:slug`; **template gallery** on the workspace page (search, 68 cards) → instantiate via the existing import (ids remapped). 174 tables / 862 fields across 68 templates. Verified live: gallery → pick → app created + navigated (Book collection: Books table, Title required). Backlog: per-table saved views→perspectives, formula porting, non-EN locales | ✅ | |
| 22 | **Customer emailing (CRM-style)**: per-app SMTP settings (`applications.smtp`, migration 0007; admin-only endpoints, password never echoed, blank keeps stored) with verify + test-send; `entries/email` sends through the app's server **as the acting user** (their name/address + reply-to) with a discreet self-copy, legacy 50ms pacing, per-mail `email_log` records; settings panel on the app page; platform-transport fallback when unconfigured | ✅ | #26 |
| 23 | **Platform email parity** (legacy `Mailer.templatesList`/`emails.i18n.json`): template registry with EN/FR subjects+bodies and shared HTML layout (invitation, reset, verification, notification, quota, broadcast) picked by the user's `locale` (control migration 0006, mirrored from the web language switch); notification-to-email delivery honoring per-user `email_prefs` with signed one-click unsubscribe links + preferences on the account page; quota-alert emails to owners (1/day throttle); `POST /admin/broadcast` honoring the product opt-out; HTML record emails (sanitized, checkbox in the bulk bar); mailto/copy-addresses fallbacks (legacy defaultEmailButtons/copyEmailBulk) | ✅ | #30 |
| 24 | **App & account management completion** (2026-07 audit): application rename/icon/**delete** with full purge (shared `modules/purge.ts`, also backs workspace delete), app definition **export/import as JSON** with complete id remapping incl. relation targets & formulas (the M21 template mechanic), default perspective per table (migration 0008, ★ toggle, auto-applied), manual "recalculate all" per table, **account deletion** (GDPR; sole-member workspaces purged, last-owner-of-shared blocked), client errors keep their status codes | ✅ | #28 |
| 25 | **Document templates / mail-merge** (legacy `transformmodels` + `renderModel`): `doc_templates` table (migration 0009); sanitized HTML bodies with `{{fieldId}}` tags + `{{#each:containerId:templateId}}` blocks over sub-tables or relation fields (depth 3, row-capped); kind-aware rendering (images, file links, color swatches, checkmarks, richtext raw, everything else escaped toText); printable HTML page per record; editor panel with tag-insert buttons; 📄 links on the entry page. Barcode-image rendering → M27 note | ✅ | #29 |
| 26 | **Public apps & access flows** (legacy `open`/join): public apps at `/open/:ws/:appId` (data migration 0010 — open/passphrase/openSubmit flags, admin UI + public link) with viewer-scrubbed read-only tables and **guest submissions** through the normal validation pipeline; **join requests** (control migration 0007) with request→notify-admins→approve/reject→member flow and settings-page panel; **per-app access restriction** (`restricted_to` allow-list enforced by a cached `requireAppAccess` preHandler on every app-scoped route + hidden from listings — legacy role groups simplified); **geocoding** (address→coordinates via OSM Nominatim, `context.geocode` in the SDK, address search in geo field inputs). Passphrase stored plaintext like legacy — hashing noted in M27 | ✅ | #31 |
| 27 | **Minor parity backlog**: barcode-as-image (CODE128 SVG server-side via jsbarcode+xmldom) in documents for barcode/identicode fields; open-app **passphrase hashing** (HMAC, plaintext never stored); **per-app custom CSS** (migration 0011, sanitized, injected into app + public pages); **workspace icons** (stored in settings, shown in lists); **storage quota** (MAX_STORAGE_MB_PER_WORKSPACE, local driver); **webhook-log cleanup** (admin endpoint + button); **daily platform-stats history** (control migration 0008, lazy snapshot + /admin/stats/history); **version in /api/health**. Marked 🚫: multiple emails per account (Better Auth is single-email by design; change-email supported), workflow run state/cancel (engine executes actions immediately — no long-running runs to cancel) | ✅ | #32 |
| 28 | **Map shapes** (legacy leaflet-draw): new  field kind storing GeoJSON Polygon/LineString (validated: point count, lng/lat ranges, 2000-pt cap; CSV round-trip via JSON); click-to-draw Leaflet input (polygon/line modes, undo/clear, live preview); shapes of all geoshape fields rendered on the map view (purple polygons/lines with popups, included in centering) — 52 field kinds total | ✅ | #33 |
| 29 | **i18n locale expansion**: 12 UI locales — en, fr, de, es, pt, sco, gd, cy, hu, sv, nb, fi (typed dictionaries, English fallback per key, parity/placeholder tests; header picker select; browser detection incl. no/nn→nb, ga→gd; locale stored server-side for emails). English variants (US/UK/AU/IE/intl) share  — no current string differs and dates/numbers already follow the browser locale; the partial-dictionary mechanism supports variant overrides when one diverges. Celtic/Scots translations are machine-authored first passes flagged for native review. Emails remain EN/FR (other locales fall back to EN) | ✅ | #36 |
| 30 | **Self-hosted management** (open-source-safe; keeps pro/billing code out of this repo): /admin gains user and workspace administration — accounts list w/ workspace counts + force-delete (same ownership rules as self-deletion, shared modules/accounts.ts), workspaces list w/ member+entry usage, **per-workspace entry quota overrides** (workspaces.settings.quotaEntries, cached, wins over the env default) and force-purge | ✅ | #37 |
| 31 | **Anonymous guest accounts** (legacy auto-created accounts): Better Auth anonymous plugin (control migration 0009 users.is_anonymous) — “Just try it” on the sign-in page starts a guest session; signing up later links the account and **migrates workspace memberships + authored workspaces** (onLinkAccount); “Claim your account” section on the account page | ✅ | #37 |
| 47 | **Commercial composition hooks** (build-time, no fork): web `@commercial` Vite alias → tracked stub (`commercialClientPlugins`, `CommercialLanding`), overridden by `SIMITLESS_COMMERCIAL_WEB` (branded landing replaces `/welcome`, extra client plugins register); server `loadCommercialPlugins` dynamic-imports `SIMITLESS_COMMERCIAL_SERVER` at boot. Open build = no-op; verified a pro build bundles the branded landing from the sibling `Simitless/Commercial` repo. The commercial repo (branded landing shipped; tariff simulator + quota/invoicing next) is 🔒 separate | ✅ | #51 |
| 32 | **Platform welcome page** (open-source, first pass): public `/welcome` — concept carousel of demo models, how-it-works (tables/fields/views/dashboards/automations/AI), CTA (sign in + anonymous try), **neutral placeholder mark** (the registered logo + branded marketing + pricing stay 🔒 in the commercial repo, which overrides this — a trademark must not ship in AGPL; self-hosters replace the mark). Live template demos wire to the real gallery once M21 lands. Product landing pages (legacy sell/landing) remain 🔒 | ✅ (first pass) | #50 |
| 33 | **Personal API tokens**: control migration 0010 (, hash-stored) —  authenticates the whole REST surface (same permissions/validation/audit as sessions, last-used tracking, sessions-only minting, account-page management) | ✅ | #38 |
| 34 | **MCP server** (, MIT): stdio Model Context Protocol server with 13 tools over workspaces/apps/schemas/records incl.  (whole app in one call) — verified with a full agent session building a relational app with a working formula | ✅ | #38 |
| 35 | **Integrated AI assistant** (docs/AI.md Phase 1): per-workspace AI provider (Anthropic or any OpenAI-compatible/local endpoint; key write-only), “Build with AI” prompt → dry-run schema preview → approve → import, “Ask AI” over the selected table (field-ACL-scrubbed, injection-framed); + import remap fix for short placeholder ids + transactional import | ✅ | #40 |
| 36 | **AI in the builder** (docs/AI.md Phase 2): NL→formula (dry-evaluated before returning), “Suggest fields” in the schema designer (invalid kinds/duplicates filtered), CSV import mapping proposal, NL→workflow drafts (schema-validated, created disabled for review) — all dry runs; writes go through the normal audited endpoints | ✅ | #41 |
| 37 | Learning system: NN/Bayesian field-suggestion + template retrieval + schema critic trained on definitions (docs/ROADMAP.md) | ⬜ | |
| 38 | **Agents as users**: scoped API tokens (control migration 0011 — per-workspace and/or read-only, enforced across the whole surface incl. workspace listing/creation; scope picker + badges on the account page) closing risk workstream R1; workflow **AI action** (prompt template over the triggering record → answer written to a chosen field via the workspace provider, injection-framed) | ✅ | #43 |
| 39 | External data connectors: `ConnectorPlugin` SDK + http-json connector (SSRF-guarded) + `connectors` table/routes + sync (auto-map by field name) + schema-drawer UI. Backlog: scheduled sync, CSV/RSS/iCal/SQL, upsert modes | ✅ P1 | |
| 40 | **Charting engine → Apache ECharts** (single engine, config unchanged): thin `EChart` wrapper (modular imports, container-resize, dark-theme sync via the class toggle), dashboards route lazy-split (main bundle 1.79→1.21 MB), graph types grown 3→10 (bar, hbar, line, area, pie, donut, rose, funnel, treemap, gauge) — all from the same 1-D grouped stats; recharts removed | ✅ | #42 |
| 41 | **App locking, auditability & certification** (data migration 0012): owner-only `schema`/`full` locks with SHA-256 configuration fingerprint + attestation (platform version, locker, timestamp); 423 guards across every config surface per level, full-lock = append-only records; hash-chained `entries_history` (per-workspace, tamper-evident); live intact check; one-file **audit bundle** export; settings UI | ✅ | #44 |
| 42 | **Global search** (⌘K): `GET /api/search` across every member workspace — apps/tables by name + records via the existing per-row tsvector; respects M38 token scopes, restricted apps and field ACL; header palette with debounce, grouped context labels, navigation to the app or straight to the record | ✅ | #45 |
| 43 | **UX parity shell** (first pass, legacy IA mapped from `layout.html`/`editDrawer`/`breadCrumbs`): light-theme bug fixed (transparent body rendered black on dark-preference browsers — explicit light base + `color-scheme`); breadcrumbs under the header; app page rebuilt data-first with a **left nav drawer** (tables + app menu, hamburger on mobile) and **right edit drawers** hosting schema/documents/email/settings — no more stacked panels. Follow-ups in docs/ROADMAP.md | ✅ | #46 |
| 43b | **UI fidelity pass 1 + architecture correspondence**: view-kind strip → legacy-style display dropdown, Export/Import/Recalculate grouped under one Data menu; **docs/ARCHITECTURE.md** — full legacy→new module correspondence (parity checklist, M44 plugin targets, extracted toolbar/button-order spec, legacy workflow reality: manual trigger + create/edit steps + flowchart.js render only); M44 plugin-ization + M45 workflow-editor/n8n-bridge direction recorded in docs/ROADMAP.md | ✅ | #47 |
| 44 P3 | **App main views as plugins** (legacy AppViewsConfig): `AppViewPlugin` SDK extension point + registry; `@simitless/app-views` package with all 10 kinds (lists, sun, mobile, data, type, dash, puzzle, tab, accordion, buttons); data migration 0013 `applications.main_view` (carried through export/import with id-remap, lock-guarded); app page renders the configured main view as the landing (selecting a table opens its data screen); Home-view picker + per-view config editors in app settings; dashboard rendering extracted to a shared lazy chunk so `dash` reuses it without bloating the main bundle | ✅ | #48 |
| 45a | **Visual workflow editor** (legacy parity — the graphical flowchart + step editing that had gone): `WorkflowFlowchart` renders trigger → steps → End as a vertical flowchart with clickable step nodes, green **insert-between** "+" nodes, reorder (↑↓), remove, and inline per-step config; **existing workflows are now editable** (Edit → loads into the flowchart → Save). Also fixed a latent bug: the API client sent `Content-Type: application/json` on bodyless DELETEs → Fastify 400 (broke every UI delete); now conditional. Remaining workflow work: action/trigger **plugins** (P1b), interactive human-in-the-loop step, inbound webhooks | ✅ | #53 |
| 44 P1a | **Exporters as plugins**: `ExporterPlugin` server contract + registry (`{kind, label, exportTable, exportApp?}`, host provides a `toText` resolver); `@simitless/exporters` package (CSV + JSON, table + app scope; platform zips per-table when an exporter has no `exportApp`); generic `/export?format=` + `/export-app?format=` routes (legacy `/export.zip` kept as a CSV alias); `/meta/exporters`; the Data menu lists available formats dynamically so a new exporter package appears with no UI change | ✅ | #49 |
| 51 | **Workspace profile parity** (legacy workspace edition form; part of the [PARITY-AUDIT](docs/PARITY-AUDIT.md) fill, phase 2 "workspaces"): main postal address, website, support contact and default-language fields on the workspace settings page (new **Profil** section, admin-gated), all stored in `workspaces.settings` JSONB via a generalised settings-merge in the PATCH route (icon + profile keys, no migration). Welcome-page concept counts now derived live from the plugin registry (`listFieldTypes()` added to the SDK) so "52 field types / 22 views" can never drift from the build | ✅ | #54 |
| 53d | **Type-edition UI discoverability + field editing** (legacy `editAppTypeItem` wrench flow, adapted to the modular model): a **🛠 Fields & settings** button on every table's data screen opens that table's schema drawer directly (the type-edit surface was previously only reachable via the app-menu "Schema" item on the selected/first table). `SchemaPanel` gains **table rename**, **editable existing fields** (click a field chip → edit name / required / unique / pattern / **access rights** → save via the previously-unused `updateType`; delete via new `deleteType`) — before, fields could only be added/deleted. The type-level rights (viewable/editable-by, own-records) + portal-visible toggle already lived here (M53c/M55/M48); now they're reachable per-type from where you look at the data. Verified live: button opens drawer, editing a field's "editable by → admins" persists `config.acl.write`. The full per-capability-per-role rights matrix (legacy `rightsPanel`) remains **M56** | ✅ | #67 |
| 48c | **Portal hardening**: public signup is **rate-limited** (per-IP, 50 / hour (classroom-friendly) → 429); portal **data access requires a verified email** (`/portal/me` returns a `verified` flag; the data routes 403 with `needsVerification` until then, and the page shows a "verify your email" notice with tables hidden); portal users can **edit** their own records inline (per-row Edit → field inputs → Save via the M48a update route). Verified live: 6th signup → 429, unverified→notice / verified→data, inline edit renders + saves | ✅ | #66 |
| 48b | **External end-user portal — UI page**: public chromeless route `/portal/:ws/:app` (`PortalPage`). Signed-out / non-portal visitors get a **sign-up / log-in** card (sign-up → the M48a portal endpoint; log-in → Better Auth); portal users get their app (name, brand accent, welcome message) with each **portal-visible** table as a records screen — their **own** records only, plus an Add form built from the field plugins' `Input`s. `/portal/me` now returns each table's fields. Verified live: UI sign-up → data view (Plants table, own-records-empty), Add form renders + submissions run the full validation pipeline (a pattern constraint correctly rejected a bad value). Completes M48 external portals | ✅ | #65 |
| 48a | **External end-user portals — backend** (the prospect-blocker: apps whose own users sign up securely; new capability, ROADMAP M48). Control migration 0012 `app_grants` links a **Better Auth** user to one app as an external "portal" user with **no workspace membership** — so every existing workspace/app route already denies them; isolation comes from grant + RLS, not hand-rolled auth. New `/portal/:ws/:app` routes: public **signup** (gated by `applications.config.portalSignup`; creates the account via `auth.api.signUpEmail` — audited password/session/verification — + the grant, forwards the session cookie), `/me`, and own-records list/create/update scoped to **portal-flagged tables** (`type.config.portal`) with `created_by = me` enforced. Maker UI: portal toggle in app settings + "portal-visible" per-table checkbox. Verified live: signup→grant→session, own-data CRUD, and isolation (portal user → workspace route **403**, non-portal table **403**). Portal end-user **UI page** = 48b | ✅ | #65 |
| Mβ | **Rich-text multi-cursor collaboration** (beyond legacy — Google-Docs-style; [docs/COLLAB-EDITING.md](docs/COLLAB-EDITING.md)): the `richtext` field (TipTap/ProseMirror) now runs a shared **Yjs** document with live multi-user cursors (`@tiptap/extension-collaboration` + `-collaboration-cursor`). Sync relays over the **existing Fastify WS** — a new `/ws/collab/:room` route mounts `y-websocket`'s schema-agnostic sync server (auth + workspace-membership gated; room = `${workspaceId}.${digest(entry×field)}`, kept short because WS-upgrade routing caps the path length). The stored value stays sanitized **HTML** (serialised on change → normal save/history/exports); the first client seeds a fresh room from it. Rich-text fields opt out of the Mα pessimistic lock; other kinds keep it. `FieldInputContext.collab` carries the per-field room. Verified live with two tabs: edits merge bidirectionally through the server. All deps MIT/AGPL-compatible; self-hosted sync, no paid backend | ✅ | #64 |
| Mα | **Field-level edit locks** (restores legacy `tools/fieldLocker`; see [docs/COLLAB-EDITING.md](docs/COLLAB-EDITING.md)): focusing a field acquires a per-(entry × field) lock, renewed while focused, released on blur/unmount; peers see a **🔒 Name** tag and the field goes read-only (`<fieldset disabled>`). Ephemeral in-memory + 30 s TTL (`fieldLocks.ts`), broadcast over the realtime bus (`locks` scope) so presence is live; snapshot endpoint for initial state; viewers can't hold locks. Applied in **EntryPage/EntryFormPanel** and the **inline table editor** — fixing the M16 regression (per-**entry** lock, EntryPage only). 5 unit tests. Verified live: acquire → snapshot → release, and focusin → lock | ✅ | #63 |
| 54b | **Data-list group-by** (legacy data-lists "Group"; PARITY-AUDIT phase 5): the table view gains a **Group by** field selector — rows are sorted by the chosen field and rendered in contiguous sections under a group-value header (relation/user values resolved to labels). Client-side over the loaded page. Wired the previously-modelled-but-unused grouping concept | ✅ | #61 |
| 55 | **Owner-based row permissions / RLS** (legacy "own data" rights; PARITY-AUDIT phase 4): a type's `config.rowLevel.read/write` restricts **members and viewers** to the records they created (`entries.created_by`) — admins and above always see everything. `ownRowsOnly` helper enforced in the entries route: list adds a `created_by = me` filter; detail/update/delete 403 on someone else's row. This is the **row-level-security primitive the external-portal work (M48) reuses** (a portal end-user owns only their rows). Schema designer: "members see/edit only their own records" toggles. 14 acl unit tests (3 new). Verified live: config persists, owner is never restricted | ✅ | #60 |
| 49 | **Custom domains** (serve an app from the customer's own hostname; pairs with M48 portals): `custom_domains` control table (control migration `0014`) + `modules/domains.ts` (hostname normalise/validate, challenge token, **ownership verification** by DNS TXT `_simitless-challenge.<domain>` **or** HTTP well-known `/.well-known/simitless-domain-challenge`, SSRF-guarded). App-scoped routes claim (`app.edit` cap, returns token + DNS/HTTP instructions) / list / **verify** / delete; a **public** `GET /api/public/domain` resolves the request `Host` (or `?host=`/`?domain=`) → `{workspaceId, appId}` for **verified** domains only (**404** otherwise, so it doubles as a reverse-proxy on-demand-TLS `ask`). App-settings **Custom domains** UI (add → shows both challenge methods → Verify → ✓/pending badge → remove). TLS/proxy is a deploy concern — Caddy `on_demand_tls` recipe in [OPERATIONS.md](docs/OPERATIONS.md). 7 unit tests (incl. HTTP happy-path against a local server; 163 total). Verified live: claim→token+instructions, verify-unverifiable→400+detail, verified→`Host`/`?host` resolves the right app, unknown→404, delete→gone | ✅ | |
| colmenu | **Table column-header menu + discoverable saved views** (legacy `columnLabel`/`dataColumns`/`dataSort` parity — the per-column options menu had vanished): every table column title is now a dropdown (`ColumnMenu` in `EntriesTable`) with **↑/↓ sort** (client-side over the loaded page, active arrow shown on the header), **group by this field**, **hide column** (restore via a "👁 N hidden" toolbar chip), and **🛠 edit field** (opens the schema drawer). The column menu is **portaled to `document.body`** with fixed positioning (legacy used Popper `data-boundary="window"` for the same reason) so the table's `overflow-x-auto` can no longer clip it — verified it extends below the table edge and stays fully visible; closes on outside-click / Escape / scroll (capture) / resize. The perspective system was consolidated into a single legacy-style **🔭 Views** telescope dropdown (replacing the scattered chips + save-input + separate share/default buttons): lists saved views (load, ★ set-default, 🔗 share, 🗑 delete inline) + 💾 Save current view (prompt) + ↺ Clear filters; the trigger shows the active view's name. Then added the two most-visible missing toolbar controls from the legacy `searchedData` spec: a **multi-field "Sort by" chip row** (legacy `dataSort`/`dataSortItem` — each key a chip with click-to-toggle-direction + remove, "＋ add sort" dropdown; column-menu sort upserts into it) and a **"Show N per page" selector** (legacy `dataPaginate` — all/10/25/50/100/150, overrides the table's default page size). Verified live: menu no longer clipped, sort chips toggle/add, page-size selector works. Added an **AND/OR boolean filter combinator** (legacy `dataFilter` — the "or/and search"): filters now combine as **all (AND, default)** or **any (OR)** via a "Match all/any" selector (shown with ≥2 filters), persisted in the view (`config.filterMatch`) and applied server-side (`?match=any` → `or(...)`, else `and(...)`; backwards-compatible). Verified server-side: A AND B → 0, A OR B → 2. **Server-side sort + pagination** now done (the non-negotiable large-table differentiator): the entries route takes `?sort=[{fieldId,dir}]` (ORDER BY the JSONB value — numeric kinds cast to numeric, others `lower()`, NULLS LAST, `updatedAt` tiebreaker) and `?offset=` (LIMIT/OFFSET); the table drives them from its sort state + a page cursor (fetch pageSize+1 to detect "next" without a COUNT) with Prev/Next controls. Verified: asc/desc correct & numeric, paging correct. Backlog toward full toolbar parity: **nested** filter groups (this is top-level AND/OR; legacy nests), a **columns dropdown** (legacy data/metadata split + select-all/none), **display-type icons**, unify the split toolbar into one hybrid icon-led bar, and perspective **edit-existing** + **share-to-users** (keep the "perspective" name) | ✅ | |
| colmenu2 | **Collection toolbar parity — batch 2** (finishing the `colmenu` backlog toward the full legacy `searchedData` bar): **(1) full-count paginator** (legacy `dataNavigation`/`dataPaginate`) — the resolved entries route now returns a `total` `COUNT(*)` over the filtered set (keeps the million-row differentiator; the pageSize+1 "hasMore" trick is gone), and a reusable `Pagination` renders at **both top and bottom** with the record/result count + current row range (singular/plural aware), first/prev/next/last chevrons, and a **free page-number text field** (type any page, Enter/blur to jump). **(2) Unified icon-led toolbar** — the two-row bar collapses into one wrapping row: display · perspective · filter · utilities; the display picker is now an **icon dropdown** (a representative glyph per view kind via a central `VIEW_ICONS` map) and the utilities (fields 🛠 / stats Σ / import-export ⇅) are icon-only with tooltips (per "more icons, less text"). **(3) "Views" renamed "Perspective"** in the UI (user preference — the data is the star). **(4) Perspective edit-existing** — a ✏️ rename that also **overwrites** the saved perspective with the on-screen filters/sort/display (legacy wrench; `updatePerspective` PATCH). **(5) Columns dropdown** (legacy `dataColumns`) — replaces the "N hidden" chip with a proper menu: a **Data** section (checkbox per field + All/None) and a **Metadata** section toggling the system columns **Created / Modified / ID** (rendered as muted columns from the entry envelope); menu stays open across ticks; editor rows pad trailing cells to stay aligned. **(6) Nested AND/OR filter groups** (legacy nested `dataFilter`, replacing the flat top-level AND/OR): a recursive filter **tree** — `core` `filterNodeSchema`/`filterTreeSchema` (via `z.lazy`) + `isFilterGroup`; `server` `translateFilterTree` walks it and combines each group with `and()`/`or()` (entries route + public route prefer `filterTree`, flat `filters`+`match` kept for back-compat); `web` recursive `FilterGroupBuilder` (+condition/+group, per-group match selector, indented nesting with AND/OR connectives) in a toggle panel with a live count; perspectives save the tree (+ flattened flat form when single-level) and migrate legacy flat filters on load. Verified live on a 98-row set: pagination total + jump + chevrons; display icons; columns data/metadata split; flat filter 98→13; **nested** `Author=A AND (Title contains 9)` → 2 correct rows. **Follow-up polish** (this batch): fixed the dropdown chevron wrapping under the label (Dropdown trigger → `inline-flex`, fixed `h-8`) and normalised toolbar control heights; added **All/None to the metadata** column group; **perspective sharing to workspace members** — new `perspectives.created_by` + `is_shared` (data migration `0016`), the list route returns my own + shared (+ legacy owner-less) with an `isMine` flag, a `POST …/shared` toggle (legacy `public`), and the dropdown now splits **Your perspectives / Shared with the workspace** with owner-gated ★ default / ✏️ edit / 👥 share-toggle / 🔗 public-link / 🗑 delete; **perspective edit** reworked from an unreliable `window.prompt` to an **inline rename input** (Enter/✓/blur → PATCH, overwriting the saved filters/sort/display). Verified live: share toggle persists `is_shared`, inline rename persists, chevrons aligned, metadata All/None. **Terminology** (final piece): user-facing "table" → **"data type"** (the owner-creator's own term — "table" is a display type, not the storage), swept across the schema designer (Data type / Sub-types), collection chrome, welcome page, portal and workflow builder, plus the `app.*` i18n keys in **all 13 locales** (EN + FR in full; the four core keys in the other 11). "Table" is kept only where it names the table *display type*; code identifiers unchanged. i18n key-parity test green | ✅ | |
| icons | **Icon system for workspaces & apps** (legacy parity), three tiers in priority order: (1) **upload your own image** — via the existing workspace file store (`api.uploadFile`), URL stored in `settings.iconUrl` / `config.iconUrl` (a new key in each JSONB bag — it doesn't fit the 16-char `icon` column); (2) **ready-made placeholder** — the 6 workspace + 6 app custom-designed icons migrated from the legacy platform (© Simitless, CC-BY, webp, ~190 KB) bundled at `apps/web/public/placeholder-icons/`, referenced as `img:<cat>/<n>`; (3) **emoji**, as before. `EntityIcon`/`IconPicker` (`icons.tsx`, `IconValue = {icon, imageUrl}`) render and pick across all three (upload button + placeholder grid + emoji field + clear). Wired into workspace + app settings; rendered in the workspace list, app list, app header and breadcrumbs. Verified live: pick a placeholder → `img:workspace/3` persists & renders; upload an image → `settings.iconUrl`/`config.iconUrl` persists & renders everywhere (no raw-ref leak). Product icons wait for the resale feature | ✅ | |
| 56 | **Custom roles + granular rights engine** (legacy `rightsPanel`; PARITY-AUDIT last item — **Option A, additive capability grants**): a shared capability registry in `@simitless/core` (18 capabilities across workspace/app/data scopes + per-role floors + `effectiveCapabilities(role, grants)`; billing/selling are commercial — declared, hidden in the open UI, never enforced by an open guard). `custom_roles` table + `workspace_members.custom_role_id` (control migration `0013`); a custom role adds extra capabilities on top of a chosen **base role** (additive — never a reduction). `requireWorkspaceMember` resolves `request.capabilities`; new `requireCapability(key)` guard; member-management / workspace-edit-delete / app-edit-delete guards migrated from bare role to capabilities (behaviour-preserving without a custom role). Roles CRUD + assignment routes, `/meta/capabilities`, a **Custom roles** admin panel (capability grid by scope) + per-member custom-role dropdown. 6 resolver tests (156 total green). Verified live: a plain member is denied `app.edit`; granting an "App Manager" role (base member + `app.edit`) lets them edit the app while `app.delete` stays denied — granular & additive, exactly like legacy. Backlog: per-type/per-app scoped overrides, finer guards on schema/dashboard/workflow edit | ✅ P1 | |
| 54 | **Type & field functional settings** (legacy type/field settings; PARITY-AUDIT phase 4/5 — the functional subset): object **default page size** (`config.pageSize` → the entries list `limit`, wired through `EntriesArea`/`EntriesTable`) and **field default value** (`config.defaultValue` pre-fills absent values on create in `prepareEntryData`, ahead of plugin `generateDefault`, normalised by the field kind). Schema designer: page-size input in Type settings + a `default` input per field. Verified live: empty create pre-filled with the default; `pageSize=2` list returns 2. The large cosmetic long tail (≈30 hide-* header/listing toggles, popup-mode, read-only-first, unit display, field positioning) is **deferred** — recorded in ROADMAP as low-value polish | ✅ | #59 |
| 53c | **Type-level rights override + display colour** (legacy per-type user-rights panel; PARITY-AUDIT phase 4): the object type's own `config.acl.read/write` (min role) now gates its records — enforced in every entries handler (list, detail, create, update, delete) via `typeAccessDenied`, distinct from and layered over field ACL. Schema designer gains **viewable-by / editable-by** selects + a **display colour** (`config.color`) that tints the record title and shows as a dot in the app nav. 11 acl unit tests (4 new). Verified live: config persists, owner access unaffected (200), colour dot renders | ✅ | #58 |
| 53b | **Richer constraints** (legacy field constraints; PARITY-AUDIT phase 4): server-enforced **unique values** (`config.unique` → `uniqueConstraintErrors` queries other entries of the type on create/update, scalar values only), **regex/pattern** (`config.pattern`, invalid stored patterns never block saves) and **conditional-required** (`config.requiredIf`: AND-list of `{fieldId,op,value}` conditions — the field is required only when they all hold). Evaluated in `validateEntryData` + `conditionHolds`; schema designer gains `unique` checkbox + `pattern` input, and field chips show ⭑ (unique) / ⁓ (pattern). 9 validate unit tests (4 new). Verified live: pattern reject 422, first insert 201, duplicate 422 | ✅ | #57 |
| 53a | **Data licences** (legacy `app/licence`; PARITY-AUDIT phase 4/10): a licence catalogue (`apps/web/src/licences.ts` — 13 licences in Open/Free/Custom groups with the permissions matrix + deed URLs). App-level default (`config.licence`) picked in a new **Data licence** settings section; **per-type override** in the schema panel (`type.config.licence`); the effective licence (type override ▸ app default) shows on each record (`LicenceBadge`) and as a **Data licence** entry in the app menu. Added the missing `updateType` web API wrapper (server PATCH existed, unused). Carried through export/import via app `config` + type `config`. `app.dataLicence` i18n in all 12 locales | ✅ | #56 |
| 52 | **App-edition parity** (legacy App Edition screen; PARITY-AUDIT phase 3 "apps"): data migration 0014 adds an `applications.config` JSONB options bag (merged on PATCH so partials never wipe it; carried through export/import for clone/template). App settings gain **description** + an **Appearance & landing** section — brand colour, hide-breadcrumbs / hide-footer / use-app-icon toggles, Terms & Conditions link, public welcome message. AppPage renders the brand accent + colour, description, and a **Terms & Conditions** entry in the app menu; the public/open page shows the brand accent + welcome message. Deferred (noted in ROADMAP): QR-code menu item (needs `qrcode` in the web bundle), shell-level breadcrumb hiding, per-app translations, and guest user-data collection (→ M48 portals) | ✅ | #55 |

**Feature-complete v1.0 = M0–M23 done; full legacy parity = through M31 (all ✅ except M21/M32, which need the legacy model dump)**
(see also [docs/FEATURES.md](docs/FEATURES.md), the current-feature inventory
with test coverage, produced by the 2026-07 method-by-method audit) (minus 🚫 obsolete and 🔒
closed-source rows). Every ⬜ elsewhere in this file maps to one of the
milestones above — if something has no milestone number, that's a bug in
this document.

Scope note (2026-07-07): the earlier "fresh start" decision is narrowed —
it covers **customer accounts and customer data only**. The app-model
catalog (~100 templates) is platform content and migrates via M21.
Whether the catalog ships as open seed content or stays a private
deployment asset is an open product decision.

## 1. Platform core

| Legacy | What it is | New home | Status |
|---|---|---|---|
| `.meteor/`, build scripts | Runtime & build | Turborepo + tsx + Vite + Docker | ✅ |
| `database/collections/tools` | Collection setup, indexes | SQL migrations + Drizzle schemas | ✅ |
| DataManager dynamic per-type collections | Per-type Mongo collections | Single partitioned `entries` table | ✅ |
| `security/accounts` (accounts-password) | Login, register, password reset | ✅ M1/M18 — Better Auth email/password + sessions; forgot/reset-password flow + email verification (send-on-signup, resend) wired to sendMail (fresh start — no legacy hash compat) |
| `security/` roles & per-field permissions (`tools/fieldLocker`) | Authorization | ✅ M1/M18 — viewer/member/admin/owner hierarchy enforced server-side; field ACL (`acl.read`/`acl.write`) scrubs reads and rejects locked writes (single, bulk, restore) |
| `invitations/` | Invite users to workspace/app | control-plane table, 14-day tokens, email + in-app notification, accept page, revoke; members panel UI | ✅ M7 |
| `workspace/` (main, drawer, billing, sliders) | Workspace mgmt UI + billing | ✅ M2/M18 — list/create + settings screen (rename, member role management, leave, owner delete with data purge); billing 🔒 |
| `database/collections/applications.js` | Apps registry | `routes/applications.ts` + list/create UI (M2) | ✅ |
| `database/collections/types.js` + `tools/systemfields.js` | User schema tree + field registry | `types` table + plugin registry + schema designer with nested sub-tables (M10) | ✅ |
| `data/input/` (data.js, methodsData, updateDataFunctions) | Entry CRUD, bulk edit | `routes/entries.ts` + table UI (M2), detail view + nesting + refs (M10), bulk select/update/delete (M16) | ✅ |
| `tools/history` + `*_history` collections | Audit trail | ✅ M17 — `entries_history` snapshots (created/updated/deleted/restored), restore endpoint + detail-page History section |
| `editlocks` collection | Concurrent-edit locks | ✅ M16/M20 — advisory TTL locks (acquire/renew/release endpoints, edit-page banner); in-memory by default, Redis store via REDIS_URL for multi-node |
| `tools/quotas` | Plan limits | ✅ M20 — per-workspace entry quota enforced on create/import (env); plan/billing enforcement 🔒 |
| `tools/searchsource` | Custom search | Generated tsvector + GIN (better) | ✅ |
| `keepactive`, `tools/userStatus`, `userconnections` | Presence | ✅ M16 — online members from authenticated WS sockets, presence events, members-panel dots |
| `tools/timesync`, `tools/deployDate`, `reload` | Meteor-isms | not needed | 🚫 |
| `router/` (flow-router + SSR) | Routing | TanStack Router (code-based routes) | ✅ M2 |
| `locales/i18n` + per-module `*.i18n.json` (EN/FR) | i18n | ✅ M19 — lightweight React context i18n (typed keys, EN/FR, params, auto-detect + switcher); plugin-internal strings still EN (follow-up sweep) |
| `montiapm`, `raven` | Monitoring | 🚧 M20 — Sentry via SENTRY_DSN + structured Fastify logs; OTel traces → M20b |
| `tools/serverstats`, `platformstats` | Platform metrics | ✅ M20 — `/api/admin/stats` aggregates users/workspaces/apps/entries/emails across data planes |
| `admin/` | Admin panel | ✅ M20 — `/admin` page (stats cards + activity feed), ADMIN_EMAILS-gated endpoints |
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
`generateDefault`, prefix config) · `webcontent` ✅ M14 (sandboxed iframe
cell) · `button` ✅ M14 (config-driven label + URL template)

**Date & time**:
`date` ✅ · `datetime` ✅ · `time` ✅ · `duration` ✅ · `timezone` ✅ ·
`startend` ✅ M14 ({start,end} pair, feeds gantt/calendar) — recurrence
(`tools/recurrenceConfig`) ✅ M14b

**Geo**: `latlng` ✅ (numeric inputs) · `latlngmap` ✅ (M9 — OSM embed
preview cell; interactive Leaflet editing → M13)

**Selects** — all ✅: `valueselect` · `dropdownselect` · `userselect` (M10)
· M14: `buttonselect` · `carouselselect` (prev/next cycler) · `namedselect`
+ `multinamedselect` ("value | label" options) · `indexselect` (stores the
option index) · `valuesuggest` (datalist suggestions)

**Tags**: `tags` ✅ · `userstags` ✅ M10 · `categoriestags` ✅ M10

**Votes/ratings**: `rating` ✅ (max via ConfigEditor) · `voting` ✅ ·
`cumulvote` ✅ — per-user tracking ✅ M16 (`entry_votes`, users can change
their vote, aggregate recomputed on cast)

**Files**: `file` ✅ · `image` ✅ · `audio` ✅ · `video` ✅ (M9 — local-disk
storage driver + @fastify/multipart upload, 20MB limit; SDK Input context
provides uploadFile; S3 driver & signed URLs → M20)

**Relations**: `objectselect` ✅ · `objectsuggest` ✅ · `multiselect` ✅
(M10 — config.targetTypeId, search picker via SDK data context, labels
resolved server-side, backlinks endpoint) · `namedlink` ✅ M14 ({url, name}
labelled web link)

**Containers / display variants of object nodes** — these are *views over
children*; the SDK ViewPlugin contract landed in M4 with `table` ✅
(built-in) · `cards` ✅ · `kanban` ✅ (group-by ConfigEditor) ·
`calendar` ✅ (month grid, date-field ConfigEditor) ·
✅ M12: `tableh` · `agenda` · `cardssm` · `kanbanlist` · `indexlist` ·
`checklist` (check-field ConfigEditor) · `bulletlist` · `orderlist` ·
`gallery` · `cardgallery` · `minicardgallery` (image-field ConfigEditor) ·
`audiolist` · `videolist` (media-field ConfigEditor) —
✅ M13: `tree` · `folder` (expand to sub-table children via ViewContext) ·
`map` (interactive Leaflet; leaflet-draw shapes ⬜ later) · `discussion`
(chronological thread, author attribution; threaded replies → M16) ·
`gant` (start/end date-field pair ConfigEditor) —
`panel` ✅ · `fullcontent` ✅ (M10 — entry detail view with sub-records
and backlinks)

**Stats panels** (`data/input/client/actions/stats/`, 14 types) — 🚧 M15:
SDK `Stats` component per kind, rendered in the entries stats strip over
the current result set. ✅ text · average/range/deviation (numbers) ·
distrib (selects, booleans, tags-style) · domainDistrib (email) ·
date/timeDistrib (datetime) · rating — ⬜ additive: gps, color, duration,
file, array, html. Server-side aggregation for large tables → M20

## 3. Data features

| Legacy | Detail | Status |
|---|---|---|
| `data/perspective/` | Saved views: filters + display config per type, sharing, publications | ✅ M4 + M15 — public share tokens (control plane), read-only `/p/:token` page applying the perspective's own filters, rotate/revoke |
| `data/dash/` | Dashboards (dashEdit/dashList/dashView), widget grid | ✅ M4 (dashboards table, stat + graph widgets, `/stats` aggregation endpoint) |
| `data/graph/` | 6 d3 graph types: lineNumbers, lineDate, discreteBar, multiBarNumbers, multiBarDate, pie | 🚧 M4 — bar/line/pie via recharts; graph configs live in dashboard widgets (no separate graphs collection) |
| `data/calculation/` | Formula engine: **215 functions**, 12 categories (data, static, filters, logics, text, dates, geodata, numbers, money, boolean, array, object), calcHistory collection | 🚧 M8+M11 — safe evaluator, `calculation` kind via SDK `compute` hook; **~135 of 215 functions** incl. geodata (haversine), money/VAT, objects; cross-entry `parent()`/`ref()`/`refs()` with dependency recompute (one hop, 200-row cap). Remaining → M11b: sentiment, `backlinks()` in formulas, transitive chains |
| `data/transform/` + `transformmodels` (`renderModel`) | **Document templates / mail-merge**: user-authored templates with field tags, nested sub-templates, per-record rendering (invoices, labels) | ✅ M25 (value transforms ✅ M11b; barcode-as-image in documents → M27) |
| `data/import/` | CSV import wizard: format→params→typeId→joint mapping steps (papaparse) | ✅ M5 — browser parse + column→field mapping UI, plugin deserialize server-side, per-row errors (max 5000 rows) |
| `data/export/` (dataOut) | CSV/JSON export, jsPDF, jszip | ✅ M5/M20 — CSV via plugin toText; app zip export (per-table CSVs, fflate) + entry PDF sheet (pdfkit, field-ACL aware) |
| `data/input/filterTools.js` | Filter builder (per-field-type operators → queries) | ✅ M4 — plugin-declared operators → parameterized SQL over JSONB (`filters.ts`) + builder UI |
| `workflows/` | Engine: triggers (manual live; datatrigger/datacheck/pagecheck/filecheck were planned), steps `create`/`edit` with typed in/out variable wiring, step editor UI | ✅ M5 — triggers manual/entryCreated/entryUpdated, actions createEntry/updateEntry/webhook with `{{fieldId}}` templates, one-level cascade guard, editor UI. Legacy typed step-wiring UI simplified to action list; bulk import does not fire triggers |
| `tools/dataManager` | Legacy dynamic collection accessor | 🚫 replaced by entries table |
| `tools/barcode` (+ zxing, jsbarcode, qrcode) | Barcode scan/generate | ✅ M9+M14 — CODE128/EAN-13 (jsbarcode) + QR (qrcode) via format ConfigEditor; camera scanning (zxing, lazy-loaded) in the Input |
| `tools/maps` | Leaflet + leaflet-draw | 🚧 M9/M13 — OSM embed cell + interactive Leaflet map view; leaflet-draw shapes ⬜ |
| `tools/uploadZone` + Slingshot + aws-sdk | Uploads | ✅ M9/M20 — storage driver interface: local disk or S3-compatible (S3_BUCKET switches; presign-redirect route keeps stored URLs permanent + membership-checked) |
| `tools/math`, `fraction-calculator` | Math helpers | 🚧 M8; long tail → M11 |

## 4. Communication

| Legacy | Detail | Status |
|---|---|---|
| `notifications/` | In-app notifications | ✅ M7 — control-plane table, user-targeted WS delivery, bell UI with unread count/mark-read |
| `emails/server` + nodemailer + emailhistory/emailsent | Transactional email, templates | ✅ M7/M17/M23 — transport + `email_log`; EN/FR template registry w/ HTML layout, notification emails w/ prefs + unsubscribe, quota alerts, admin broadcast |
| `data/input/client/actions/editEmailSend` + `sendSMTPEmails` (app.smtp) | Email from entries (bulk), per-app SMTP, send-as-user | ✅ M16/M22 — bulk bar Email action w/ {{fieldId}} templates (cap 100); per-app SMTP + send-as-user + self-copy + test-send (M22). Rich-text body + mailto/copy fallbacks → M23 |
| `webhookslogs` | Outbound webhook logs | ✅ M17 — `webhooks_log` records status/error per workflow webhook call |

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
| calcHistory | data — ✅ M11/M11b (recompute) |
| transformmodels | document templates — ⬜ M25 |
| editlocks, userconnections | data/control — M16 |
| usersActions, usershistory | ✅ control `user_actions` — M17 |
| notifications, emailhistory, emailsent | control — M7 ✅ / send history M17 |
| errorlogs, platformstats, globalValues | control/observability — M17/M20 |
| invoices, products, landings, prospects | 🔒 closed-source repo |
| webhookslogs | data — M17 |
| `*_history` variants | history mechanism — M17 |

## 7. Client app (UI)

Legacy: ~315 Blaze templates.

Done in M2 ✅: app shell & navigation (workspaces → apps → tables), minimal
schema designer (flat fields on root tables), entries table with inline
create/edit/delete via plugin Input/Cell components, full-text search,
authenticated + membership-scoped realtime invalidation.

Done since ✅: filter builder + perspective switcher + view plugins (M4),
dashboard UI (M4), workflow editor (M5), import wizard (M5), members panel,
invite accept page, notification bell (M7).

Still ⬜: nested type trees designer (legacy `appModelPanel`,
`modelSearchWizard`) → M10, entry detail view → M10, settings screens
(workspace/profile) ✅ M18 (billing 🔒), onboarding (`modelWelcomeIntro`,
tours) ✅ M19 (welcome card + quick tour), i18n EN/FR ✅ M19, dark theme
✅ M19, mobile (legacy had Cordova; responsive web first) ✅ M19.

## 8. Ops

| Item | Status |
|---|---|
| Dev & prod Docker environments | ✅ |
| Mongo → Postgres ETL (incl. users & password hashes) | 🚫 fresh start |
| Tests (legacy: mocha; new: Vitest + Playwright) | 🚧 ~90 Vitest unit tests; Playwright e2e → M20b |
| CI (typecheck, tests, builds) | ✅ GitHub Actions (M1) |
| Backups, monitoring docs | ✅ M20 — `docs/OPERATIONS.md` (env reference, storage, scheduler, monitoring, scaling, backups, admin) |
