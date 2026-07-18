# Architecture correspondence — legacy → Platform

Mapped 2026-07-18 from a full inventory of the legacy codebase
(`simitless-pro-master/src/imports/`). Three uses:

1. **Parity checklist** — every legacy module has a row; nothing gets lost.
2. **Plugin roadmap driver** — the "Plugin" column tracks the M44 goal:
   *everything swappable/expandable through open source*.
3. **UI-fidelity spec** — §3 records the legacy control layouts (dropdowns,
   button order/grouping) that the new UI must reproduce (ROADMAP M43
   follow-up 8).

Legend: ✅ already a plugin · 🧩 plugin target (M44 phase) · ⚙️ core (fine
as core) · ⬜ not ported yet · 🔒 stays closed-source (pro repo) ·
➕ new side exceeds legacy.

## 1. Module correspondence

| Legacy module (src/imports/…) | What it was | New equivalent | Plugin |
|---|---|---|---|
| `components/client/` layout, header drawer, breadCrumbs, editDrawer | Shell: header + left nav drawer, breadcrumbs + [⋮] app menu, right `?edit=` slide panels | `router.tsx` Shell, `Breadcrumbs`, `EditDrawer`, left nav drawer (M43) | ⚙️ (follow-ups: [⋮] hub, `?edit=` deep links, record modal) |
| `data/input/client/objects/inputs/fields/*` (~60 editors) registered in `tools/systemfields.js` | Scalar field editors | `plugins/field-*` — 52 kinds on the FieldType SDK contract | ✅ |
| `data/input/client/objects/*` (24 display renderers, `canBeMain` gated) | Table/cards/kanban/map/tree/… views | 21 ViewPlugins + built-in table | ✅ |
| `titledData` → `overrideTypeSettings` dropdown | Per-type display switcher (transient override, eligibility-gated) | View dropdown in `EntriesArea` (M43b) | ⚙️ — gaps: `eligibleDisplayAs` gating, per-type default `as`, `noViewSwitch` flag |
| `app/client/views/*` + `viewsSettings.js` (10 app main views: lists, sun, mobile, data, type, dash, puzzle, tab, accordion, buttons) | The app's landing arrangement | `@simitless/app-views` — all 10 kinds on the `AppViewPlugin` SDK; `applications.main_view` stores the choice (M44 P3, #48) | ✅ |
| `data/graph/` (6 d3 chart kinds, wizard editor) + `data/dash/` (grid of graphs) | Graphs & dashboards | Dashboards + stat/graph widgets on ECharts, 10 graph types (M40) ➕ types, ➖ wizard | 🧩 M44 P2 `WidgetPlugin` |
| `data/perspective/` | Saved searches ("perspectives") + drawer | Perspectives + sharing (M4/M15) | ⚙️ (views inside are plugins) |
| `data/calculation/` (editor, inventory, calcHistory, server process) | Computed fields | `field-calculation` plugin, ~140 functions, transitive recompute ➕ | ✅ |
| `data/import/` (CSV wizard) | Data import | `ImportPanel` + `importRows` + AI mapping (M36) | 🧩 M44 P3 `ImporterPlugin` |
| `data/export/` (CSV only) + `exportAppDataToFile` | Data export | `@simitless/exporters` (CSV + JSON) on the `ExporterPlugin` SDK; `?format=` routes + `/meta/exporters` (M44 P1a, #49) ➕ | ✅ |
| `data/transform/` (transform models: `pdfable/printable/basicable`, tag engine, barcodes) | Document templates | `doc_templates` + `renderDocTemplate` + CODE128 (M25) | 🧩 M44 P2 `DocumentRendererPlugin` |
| `data/input/client/actions/stats/*` (16 stat kinds) | Per-column statistics | Stats panels SDK extension point (M15) | ✅ |
| `data/input/client/actions/*` (bulk select/email/copy) | Bulk record actions | Bulk update/delete/email (M16) | ⚙️ (pluggable bulk actions = nice-to-have) |
| `workflows/` (see §2) | Automation | Engine ➕ (triggers/actions beyond legacy), no visual editor ➖ | 🧩 M44 P1 actions/triggers; M45 editor |
| `emails/server/mailer.js` (template registry, SendGrid transport) | Platform emails | `emailTemplates.ts` registry EN/FR + nodemailer (M23) | 🧩 M44 P2 `EmailTransportPlugin` |
| `data/input/.../editEmailSend` + `sendSMTPEmails` | Send-as-user record emails via app SMTP | Per-app SMTP + bulk templated email (M22/M16) | ⚙️ |
| `tools/history/` + `usershistory` collection | Record change history | `entries_history` + restore (M17) + hash chain ➕ (M41) | ⚙️ |
| `tools/fieldLocker/` + `editlocks` | Collaborative edit locks | Soft locks + presence (M16) | ⚙️ |
| `tools/searchsource/` | Search backend | tsvector per row + global ⌘K search ➕ (M42) | ⚙️ |
| `notifications/`, `invitations/` | In-app notifications, invites | M7 (bell, invitation tokens, accept page) | ⚙️ |
| `workspace/` (workspacemain, editworkspace, …) | Workspace container & settings | Workspace pages + settings (M18/M30) | ⚙️ (edit-drawer variant = M43 follow-up 4) |
| `workspace/models/` (template marketplace: publish/search/use app models) | App template catalog | ⬜ M21 (mechanic ready; waits on the mongodump) | ⬜ |
| `user/` profile/preferences/security | Account | Account page (M18/M23/M31) | ⚙️ |
| `user/billing/`, `payments/` (Stripe), `sell/` (landing, marketplace, pricing, product, prospects, stripeOAuth), `invoices` | Monetization | Excluded from this repo by decision | 🔒 |
| _(platform marketing/landing)_ | The commercial front page | Open repo ships a generic `/welcome` (M32, #50) with a **neutral mark**; the branded Simitless landing (registered logo, pricing, marketing carousel) lives in the 🔒 commercial repo and overrides it via the M47 composition hooks | ✅ open / 🔒 branded |
| _(commercial composition)_ | Loading proprietary code into a build | **M47 hooks** (#51): web `@commercial` Vite alias + `apps/web/src/commercial.ts` stub (`commercialClientPlugins`, `CommercialLanding`), overridden by `SIMITLESS_COMMERCIAL_WEB`; server `loadCommercialPlugins` dynamic-imports `SIMITLESS_COMMERCIAL_SERVER`. Open build = no-op; a pro build injects the closed repo without forking | ✅ |
| `admin/` | Platform admin console | `/admin` UI + stats/activity/emails (M20) | ⚙️ |
| `app/legal/`, `app/licence/` | Per-app T&C and content licence texts | ⬜ small backlog item | ⬜ |
| `tools/barcode/`, `tools/maps/` (opencage), `tools/uploadZone/` (S3), `tools/tinymce/`, `colorPicker` | Utilities | `field-barcode` ✅, geo plugin + Nominatim ⚙️, local/S3 storage driver ⚙️, tiptap `field-richtext` ✅, `field-color` ✅ | mixed |
| `tools/installable/` (PWA), `appColors` | Install prompt, per-app colors | ⬜ backlog #10, M43 follow-up 5 | ⬜ |
| `security/systemRoles.js` + accounts | Auth, roles, rights | Better Auth + viewer<member<admin<owner + field ACL (M1/M18) | ⚙️ |
| `keepactive/`, `tools/userStatus/` | Presence keepalive | WS presence (M16) | ⚙️ |
| `startup/server/dataQuality/` | Cron cleanup + quota checks | Scheduler (croner) + quotas (M20) | ⚙️ |

**Collections ↔ tables**: applications, types, workflows, dashboards,
perspectives, invitations, notifications, workspaces map 1-to-1;
`graphs`→dashboard widgets; `transformmodels`→`doc_templates`;
`emailhistory`→`email_log`; `errorlogs`→Sentry/logs;
`webhookslogs`→`webhooks_log`; `platformstats`→`platform_stats`;
`usersActions`→`user_actions`; `usershistory`→`entries_history`;
`calcHistory`→in-engine recompute; `editlocks`→memory/Redis locks;
`invoices`/`landings`/`products`/`prospects`→🔒.

## 2. Workflows — what legacy actually had (decisive for M45)

From `workflowConfig.js` + `client/edit|view/`:

- **Finished**: manual trigger only; two step types — `create` (silent
  record insert) and `edit` (interactive form step with validation);
  single `next`-linked chains (no branching); an SVG **flowchart render**
  (flowchart.js — linear top-to-bottom, clickable nodes, green "+"
  insert-between nodes); a 3-tab slide-in editor (Define/Settings/Use)
  with per-step input/output variable mapping ("from previous step" /
  "define here").
- **Stubbed/disabled**: `datatrigger`, `datacheck`, `pagecheck`,
  `filecheck` triggers; `type`, `context`, `user`, `valid`, `notify`,
  `email` step types — designed (variable schemas exist) but commented
  out.

The new engine already **exceeds** the legacy on automation (entry
created/updated + schedule + manual triggers; createEntry/updateEntry/
webhook/AI actions, `{{fieldId}}` templates, run history) but lacks two
legacy ideas worth porting in M45:

1. the **flowchart view with insert-between nodes** (linear chain is
   fine — that is all legacy had, and it is cognitively simple);
2. **interactive steps** (legacy `edit` step = human-in-the-loop runs:
   a workflow can pause on a form the user fills). The new engine is
   fully automatic today.

## 3. UI-fidelity spec (extracted layouts — reproduce these)

**List/type screen toolbar** (`titledData`), left→right:
1. Perspectives (telescope dropdown: saved searches, save/clear/default)
2. Graph button (if visualizations enabled)
3. **Display-variant dropdown** (`overrideTypeSettings`) — table icon +
   caret; options filtered by `eligibleDisplayAs` (only views whose
   required sub-fields exist), each with icon + name, the type default
   marked; selection is a *transient* per-viewer override
4. Print
5. Export (cloud-download dropdown: "all data" / "this view")
Then a second group: Import ⬆, **Create record** (primary).
Small screens: collapse 1–5 behind a search toggle + "…" more-options.
Far right: tree/folder dropdown (parent/child type navigation).

**Single-record header** (`data` template): left group Save (dropdown
when PDF/export models exist) → Print (dropdown when printable models) →
Delete → "⋯" ellipsis (History, About, Help, QR, Edit type). Right:
barcode. Footer: "Go to" drop-up (app/parents/type/full-screen) +
prev/next.

**Type display defaults** live in the type editor (`selectMainView`
writes the type's `as`); the toolbar switcher only overrides per session.
New-side gap: our view choice is per-session only — the per-type default
exists via perspectives/default but not as a type property.

**General rules** (user directive): dropdowns where legacy used
dropdowns; grouped button clusters in the same order; primary action
(create) rightmost in its group; overflow behind "…" on small screens.

## 4. Plugin-boundary inventory (drives M44)

Legacy already isolated these behind registries — the new SDK should
expose each as an extension point: field editors ✅ · view renderers ✅ ·
stats panels ✅ · app main views (`AppViewsConfig`) ✅ · chart kinds
(`GraphConfig.graphTypes`) 🧩 · dashboard widget kinds 🧩 · exporters ✅ ·
document renderers (`transformmodels`) 🧩 · email transports + template
registry 🧩 · workflow triggers (`WorkflowConfig.triggers`) 🧩 · workflow
step/action types (`WorkflowConfig.stepTypes`, with in/out variable
schema and per-step config UI) 🧩 · calculation operators (internal to
the calculation plugin today) · import sources 🧩 · bulk record actions ·
payment providers 🔒 · geocoding providers · storage backends · rights
policy.
