# Decisions — what each piece of work decided, and why

**A record, not a plan.** Every section below was written when the work
shipped, and says what it decided at the time: the alternative that was
rejected, the bug that made the decision, the limit that was accepted on
purpose. [ROADMAP.md](ROADMAP.md) is the forward-looking half — what is
planned and what is still open.

**Read it as history.** A section dated 2026-08 describes the platform of
2026-08. Where a later piece of work changed something, the later section
says so; the earlier one is left as it was, because a record that gets
quietly edited is a record nobody can trust. For what is true *now*, read
[FEATURES.md](FEATURES.md) — which has a test keeping its numbers honest.

**Append-only.** New work adds a section at the top of its era rather than
rewriting an old one. Correcting a factual error is fine; rewriting a
decision to look better in hindsight is what this file exists to prevent.

Split out of ROADMAP.md on 2026-08-23, when that file reached 5,517 lines and
the fifty-three shipped sections had buried the four open ones.

## M48 — External end-user accounts (app portals)

_Added 2026-07-18. The gap that lost real prospects: they didn't want internal
tools, they wanted to build apps for **their own external users** who sign up
and see only their own data. This moves Simitless from "internal-tools builder"
(Airtable-like) into the **customer-portal / membership-app** market (Softr,
Glide, Stacker, Bubble) — a strategic expansion, likely a premium/commercial
capability._

### The core new concept: a second class of identity

Today all identities are **makers** (platform `users` → workspace `members`,
counted as seats, with maker roles viewer<member<admin<owner). An app portal
needs **end-users**: customers of the app the maker built, who are NOT workspace
members, don't count as seats, never see the admin surface, and only touch their
own rows.

- New `app_users` (end-user) identity, scoped to a workspace/app, with its own
  auth — **separate namespace and token audience from maker sessions and from
  M38 API tokens** (an end-user token must grant zero platform access).
- Do **not** reuse the member role system (seat/permission confusion). Extends
  the M26 "open apps" primitive (public read + open submit) from anonymous into
  **authenticated, personalized** public apps.

### Row-level security (the hard part)

End-users must see/edit only their own data. Postgres-native RLS is impractical
for the shared JSONB multi-tenant model, so enforce at the **query layer**:

- Mark a type "user-owned"; pick its **owner field**. On end-user create, stamp
  `owner = current end-user`. On read/update/delete, inject
  `WHERE data->>ownerField = :endUserId` server-side (never trust client
  filters — classic IDOR risk, re-check ownership on every access).
- Beyond ownership: **relationship visibility** ("rows where customer = me"),
  **org/team scoping** (end-users belong to an org, see the org's rows), and
  maker-defined **visibility rules** (a filter expression evaluated per
  end-user — reuses the existing filter→SQL engine). Field ACL already lets the
  maker hide internal fields from end-users.

### Auth methods & sign-up modes

- Email/password + **email verification**, **magic link / passwordless**
  (low-friction consumer apps), **OAuth** social (Google/Apple…), later
  **OIDC/SSO** federation (BYO auth for B2B portals).
- Sign-up modes the maker picks per app: **open self-signup** (with captcha +
  rate limiting against bots), **invite-only**, or **approval/moderated**.

### Maker experience (no-code)

Per-app: enable end-user accounts → choose auth methods + sign-up mode → mark
user-owned types + owner fields + visibility rules → pick the **portal view**
end-users see (ties into the M44 AppViewPlugin work — a "portal" app view) →
an end-user management screen (list/invite/suspend/export).

### Security & compliance

Token isolation (end-user ≠ maker ≠ API token); server-side row enforcement on
every path; captcha + rate limit on public signup; email verification;
per-end-user **field ACL**; and **GDPR for end-users as data subjects** —
self-service data export/delete, consent, since the maker is now a data
controller over their customers.

### Pricing implication

End-users are **not seats** — they're app consumers. Price by **MAU** (monthly
active end-users) like Softr/Glide/Memberstack: a generous included MAU
allowance per paid tier, metered beyond. Feeds the tariff model (a new axis) and
is a natural Business/commercial gate.

### Phasing

1. ~~**MVP portal**~~ — ✅ shipped: portal sign-up (email/password, out-of-band
   verify when SMTP is set, rate-limited, enumeration-safe), app grants
   (isolated from maker roles/seats), portal-visible tables, own-rows
   row-level security, portal page with per-field inputs.
2. **Richer access** — ✅ P2 shipped: **magic-link passwordless sign-in**
   (Better Auth plugin; portal-scoped request route with neutral responses +
   `/claim` on landing), **maker visibility rules** per table
   (`portalAccess`: own rows / filter with `{{me.email}}`/`{{me.id}}`/
   `{{me.name}}` substitution / all rows, plus a submissions toggle — all
   enforced server-side), and an **end-user management screen** (list +
   revoke in app settings), and **GDPR self-service export/erasure**
   (2026-08-15). The judgement that shaped the second: the **maker is the
   data controller** and the platform is the processor, so an end-user must
   not be able to take the maker's records out of their books. Export
   (art. 15/20) is therefore unconditional and self-service — my account
   facts plus the rows I *created*, ACL-scrubbed as a viewer, translations
   included; rows I merely *see* under access mode "all" are the maker's
   data and are deliberately excluded, since handing them over under the
   banner of subject access would be a leak dressed as a right. Erasure
   (art. 17) always ends the grant, and defaults to **detach**: the rows
   survive with `created_by` severed, so they stop being attributable to a
   person through the identity system. `config.portalErasure: "delete"` is
   the maker's opt-in to true deletion. The response says the honest limit
   out loud — detaching does not reach personal data the maker modelled
   *inside* a row, and only they can decide whether their records may lose
   it. The platform account is never touched: it may hold other portals.
   **Organisations and end-user roles shipped 2026-08-15**, which empties
   this item. Until then every end-user was an island: a table was visible
   as own-rows, a maker-written `{{me.*}}` filter, or all — so a supplier
   company with three staff had no honest option, since own-rows hides
   colleagues from each other and "all" publishes every other customer's
   rows to them. `portal_orgs` is the missing middle, scoped to ONE app's
   portal (the same company reaching two apps is two organisations — the
   reasoning that put the language preference on the grant), and
   `portalAccess.mode: "org"` shares records inside it. The rule that
   matters is the fallback: **an end-user in "org" mode who belongs to no
   organisation sees their OWN rows, never everybody's** — a missing org is
   an absence of information, and absence must not widen access, which is
   the direction this class of bug always goes. It is spelled out in
   `ownerIdsForScope` rather than left to a `??` that would have read as
   "no restriction" to the caller. Roles (`admin` | `member`) are read
   defensively — only the exact string "admin" is admin, so the pre-feature
   `"portal"` default needs no migration and an unknown value never grants
   power — and the role's reason to exist is that an org **admin** can see
   who is in their organisation: once records are shared inside a group,
   somebody has to be able to see who that includes, and the roster is a
   different fact from the records. Deleting an organisation leaves its
   people their access (`ON DELETE SET NULL`): losing the group is not
   losing the relationship. (OAuth social login shipped as B28.)
3. **Enterprise/white-label:** OIDC/SSO federation; **custom domains (M49)**;
   per-portal branding (commercial); webhooks on end-user events.

---

## M39 — External data connectors (aggregation & analysis)

Bring outside data into normal Simitless tables so everything already built
(formulas, dashboards, views, workflows, ask-your-data AI) applies to it.

**Shipped (P1, this milestone):**
- `ConnectorPlugin` SDK extension point (`kind`, `label`, `fetchRows(config)`)
  on the same `PluginRegistry` as field types / views / exporters.
- `@simitless/connector-http` — the **http-json** connector: fetches a JSON
  array (optional `arrayPath` dot-selector), SSRF-guarded (blocks localhost,
  loopback, private, link-local and `.internal`/`.local` hosts), 15 s timeout.
- `connectors` data-plane table + migration `0015_connectors.sql`; routes
  under `/workspaces/:w/applications/:a/connectors` (list / create / delete /
  `:id/sync`), admin-gated, app-access enforced.
- **Sync**: source keys → field ids by case-insensitive **name** match, then
  the normal `prepareEntryData` + `validateEntryData` path; appends as new
  records (MAX 2000/sync), returns `{fetched, inserted, failed, errors}`.
- UI: a **Data connectors** section in the type schema drawer (kind picker,
  URL + array-path inputs, connector list with *Sync now* + delete).

**✅ Shipped (P2):**
- **Scheduled sync** — `config.schedule` (a cron expression, the same field
  shape as a workflow's `schedule` trigger) syncs a connector automatically
  instead of only on a click. `modules/connectors/scheduler.ts` is a
  parallel scanner built on exactly the primitive the original notes named:
  a 60 s scan + Redis `NX` per-minute lock for multi-instance dedup,
  identical in shape to `modules/workflows/scheduler.ts`. It does not share
  code with the workflow scanner — connectors don't need a firing *window*
  (a workflow schedule trigger fires once per matching minute; a connector
  only needs "has enough time passed since it last ran," which its own
  `lastSyncAt` already answers precisely, with no separate in-memory
  bookkeeping to lose on a restart).
- **Upsert by key** (`config.matchFieldId`) — a repeated sync of the same
  source value updates that record instead of appending a duplicate, the
  same upsert-by-key shape M45's inbound webhooks use. Validated against
  the table's own fields on create *and* update, the same check inbound
  hooks make against their `matchFieldId`.
- **`csv-url`** — the second connector kind (`@simitless/connector-http`,
  alongside `http-json`): fetches a URL through the same SSRF guard, parses
  the body as CSV instead of JSON. `PATCH .../connectors/:id` is new too —
  needed so changing a schedule or match field doesn't require a
  delete-and-recreate that would reset `lastSyncAt` (making the very next
  scan think the connector had never run).
- e2e coverage: **P1 had none at all** — `sync`'s route logic had never run
  against a real server. `tests/e2e/specs/connectors.spec.ts` covers CRUD,
  PATCH-merges-into-config, both new validations, admin-gating, and that a
  sync the SSRF guard refuses is never recorded as having run (mirroring
  `workflow-ssrf.spec.ts`'s refusal-only pattern — a *successful* fetch
  can't be exercised in this suite for the same reason the webhook action's
  can't: the guard refuses every address a test controls, on principle).
  The sync planner's mapping/upsert decisions (`modules/connectors/sync.ts`)
  and the scheduler's due-to-fire math are pure functions with their own
  unit tests, run without a database.

**✅ Shipped (P3 — credentialed sources, import-from-competitors):**
- **Credential resolution threaded into sync** — `ConnectorPlugin.fetchRows`
  stayed a pure `config → rows` function; `syncConnector`
  (`modules/connectors/secrets.ts`, `resolveConnectorSecrets`) resolves any
  `{secret:NAME}` reference in a top-level string config value against the
  workspace credential store *before* calling it, the same "resolve at fetch
  time, never through configs" rule `enrich.ts` already used for enrichment
  fields — a connector plugin never sees ciphertext, and `connectors.config`
  (stored as plain, unencrypted JSON) never holds a raw key. `http-json` and
  `csv-url` gained this for free — a `url` can now embed `{secret:NAME}` too.
- **`ConnectorPlugin.configFields`** — the same split `WorkflowConfigField`
  made for workflow actions/triggers: a connector declares what it needs
  (`{key, label, kind: "text"|"url"|"secret", required?, help?}`) and the
  **Data connectors** editor (`SchemaPanel.tsx`) renders it generically
  instead of the old hard-coded url/arrayPath form. `kind: "secret"` prompts
  for a `{secret:NAME}` reference rather than a raw value. `/meta/connectors`
  now returns each kind's `configFields` alongside `kind`/`label`.
- **`@simitless/connector-airtable`** — the **airtable** kind: paginates a
  base's table via Airtable's REST API (`offset`-based, 100 records/page,
  capped at 20 pages), each record flattened to `{id, ...fields}`. Config:
  `baseId`, `table`, `apiKey` (a personal access token, `kind: "secret"`).
- **`@simitless/connector-notion`** — the **notion** kind: pages a database
  query (`start_cursor`-based, same 20-page cap), each of Notion's ~20
  type-tagged property shapes (title, select, multi_select, date, formula,
  rollup, relation, people, files, …) flattened to a plain scalar/string —
  `flattenNotionProperty` handles the common cases with a `null` fallback
  for anything unrecognised, unit-tested directly since it needs no network.
  Config: `databaseId`, `apiKey` (an internal integration token).
- `safeFetchText` (`@simitless/connector-http`) gained an optional
  `method`/`body` — needed for Notion's POST-based query endpoint — with
  every existing 1–2 arg call site unchanged (defaults to a bare GET).
- **`@simitless/importer-excel`** — the second `ImporterPlugin` (M44 Phase
  3) kind, alongside CSV: parses `.xlsx`/`.xls` client-side (SheetJS),
  formatted-text cells coerced to the same `string[][]` shape CSV produces,
  so every downstream step (fuzzy + AI column mapping, per-column
  converters, the `/import` call) is unchanged. The **Import / export data**
  dropdown (`EntriesArea.tsx`) now lists every registered importer instead
  of a single hard-coded "Import CSV" button.
- Genuinely still backlog: RSS/Atom, iCal, read-only SQL (Postgres/MySQL),
  S3/bucket and Google Sheets sources; mirror mode (delete rows vanished
  from the source, off by default); synced-table read-only flagging; M36
  auto-mapping suggestions for the connector source→field UI (still
  case-insensitive name match only — Excel/CSV's *file* mapping already got
  AI suggestions in M36, this is specifically the connector picker's).

## M40 — Charting engine upgrade (Apache ECharts) — ✅ shipped (#42)

Shipped as designed: single-engine swap behind the unchanged widget
config; `EChart` wrapper (modular imports, resize, dark-theme sync);
dashboards route lazy-split; graph types grown 3→10 (bar, hbar, line,
area, pie, donut, rose, funnel, treemap, gauge). The "still open for
later" list has since closed — scatter shipped with B31's x/y mode, and
the rest is **M40 P2 (2026-08-14)**, below. Original rationale kept
below that.

### M40 P2 — two dimensions, a toolbox, and sizes (2026-08-14)

The leftover list was gated on one server fact: the stats endpoint could
group by exactly one field. `groupBy2` (+ its own `groupUnit2` for
datetime bucketing, sharing B35 P3's zone rules) turns buckets into cells
— `{key, key2, value}` — and two decisions ride with it:

- **`sort`/`dir` are ignored in cell mode, deliberately.** They order a
  bar list; a grid's axes have exactly one honest order, the keys' own
  (chronological for date buckets). "Largest first" on a heatmap would
  shuffle both axes per cell value and draw noise. The e2e sends
  `sort=value` and asserts it changed nothing.
- **A blank dimension is the `—` bucket, not a dropped row** — same rule
  as 1-D grouping, pinned by a test, because a heatmap whose total
  disagrees with its table reads as corruption.
- Cells cap at 200 by default, 400 ceiling (20×20) — the point where a
  dashboard card stops being readable anyway.

On top of that, the two 2-D types: **heatmap** (dense axes built
client-side — the server sends only combinations that exist, and a
sparse column must not collapse the grid) and **sankey** (flows between
the two dimensions). The sankey carries one guard worth naming: the two
fields can honestly produce the same label ("yes" flowing into "yes"
between two booleans), ECharts keys nodes by name, and a self-loop makes
its layout throw — so right-side node names carry a zero-width space.
Both shapes are pure functions (`twoDee.ts`) with unit tests; the render
path only draws.

**The toolbox**: every chart can save itself as an image; axis charts
(bars, lines, heatmap) also get rubber-band zoom with restore — a zoom
you cannot leave is a trap, so restore rides with it. Pie-family, gauge
and sankey get export only: dataZoom on a chart with no axes is a dead
button.

**Size presets**: one stored knob (`config.size` — s/m/l/xl) read twice.
The plugin's half sets the canvas height; the host's half makes `xl`
span the dashboard grid's full row, because the grid is the host's
layout and the canvas is the widget's. The picker sits in the shared
add-widget form beside title and table — a size is a concern every
widget kind shares, not a per-kind option.

Value-weighted cells need no extra machinery — `agg=sum` + `fieldId`
weights a heatmap's cells or a sankey's flows by any numeric field, the
same way it already weighted bars. Deliberately not built: heatmap or
sankey on the x/y raw-points mode — B31's series shape has no second
category axis, and the two modes answer different questions.

### M40 P3 — the 2-D histogram (2026-08-15)

P2's heatmap charts two *categorical* fields, one cell per combination
that exists. The 2-D histogram asks the other question — how a pair of
*measurements* is distributed — and it is a separate feature rather than
"heatmap, but the fields are numbers", because binning is where the
decisions live:

- **The edges are computed once, in JavaScript, and bound into the SQL.**
  One CTE could bin and count in a single round trip, but then the edges
  would exist twice — arithmetic in SQL, labels in JS — and the first
  change to a rounding rule would silently mislabel every bar.
  `histogramAxis` decides `min`/`width`, the query is handed those two
  numbers, and `binExpr` mirrors `binIndexOf`. Two queries (bounds, then
  counts) is the price and it is worth paying.
- **The maximum is clamped into the last bin.** `floor((max - min) /
  width)` is exactly `count` — one past the end — so the single largest
  record would otherwise vanish from its own chart. The e2e picks values
  that put both maxima on that edge.
- **The grid is emitted complete, zeros included.** The renderer builds
  each axis in first-seen order, so sparse cells give a y axis reading
  3, 5, 1. Density fixes the order *and* the gaps: an empty bin between
  two full ones is information about the distribution.
- **Cells are counts, not `agg`.** That is the cost of the dense grid: an
  empty bin holds zero records honestly, but its *average* of some third
  field is undefined and this shape has nowhere to say so. A binned
  heatmap weighted by a third measurement is a real chart and a later
  one; it needs a way to draw "no value" first.
- **Bounds come from rows that have both fields.** A record carrying only
  x would otherwise stretch the x range into a column nothing can fall
  in. The e2e includes exactly such a record, two orders of magnitude out
  of range, and asserts the labels ignore it.
- Bins are 2..20 per axis (default 10), so the full grid stays under the
  400 cells P2 already settled on as a card's readable ceiling.

Degenerate cases collapse rather than crash: identical values give a zero
range, which becomes a single bin holding everything — the honest picture
of that data, and not a division by zero.

Before: recharts 2.15, used in exactly one file (`DashboardsPage.tsx`),
three chart types (bar/line/pie) at fixed size. The graphing system was
the platform's thinnest feature relative to legacy ambitions.

Decision (2026-07-17): **swap the engine to Apache ECharts rather than
offering both.** Rationale: the widget config schema (`graphType`, `agg`,
`groupBy`…) is engine-neutral and stays stable; maintaining two renderers
doubles surface for zero user value; recharts' composable-React advantage
is irrelevant since our charts are config-driven, which is exactly
ECharts' model (option object in, chart out).

What ECharts unlocks: many more chart types (stacked/area, scatter,
heatmap, treemap, sunburst, sankey, gauge, radar, candlestick, calendar,
geo/choropleth), built-in zoom/brush/toolbox/export-PNG, canvas rendering
for large series, theming (dark mode), SSR-free tree-shakeable modular
imports, Apache-2.0 license. Cost: bundle weight (mitigate: modular import
+ lazy route chunk — dashboards are already a separate page), imperative
API (mitigate: one small `<EChart option={…}>` wrapper component).

Plan: wrapper component + port the three existing types 1:1, then add
stacked bar, area, scatter, heatmap, gauge as new `graphType` values; add
per-widget size presets; dark-theme sync with the existing theme toggle.

## M41 — App locking, auditability & certification path — ✅ shipped (#44)

Shipped as designed (differences from the sketch: the history chain is
per-workspace, since history rows don't carry an app id — still
tamper-evident, noted in the bundle; Ed25519 signing of attestations and
the no-hard-delete *retention* toggle independent of full-lock remain
open follow-ups, as does the per-jurisdiction certification process
itself — 🔒 pro). Original design kept below.

For regulated domains (accounting, medical, quality management) an app must
be **provably unchanged** and its data **provably untampered**. Design
sketch (2026-07-17):

- **App lock**: owner freezes the configuration (schema, formulas,
  workflows, ACL, views). Locked apps reject every config write; unlocking
  is itself an audited, owner-only event. Levels: `schema-lock` (structure
  only) and `full-lock` (config + workflow + ACL).
- **Configuration digest**: canonicalize the app definition (the M24
  export format, stable ordering, ids normalized) → SHA-256 → the app's
  **configuration fingerprint**, displayed in settings and stamped into
  every export. Any drift is detectable by recomputing the digest.
- **Attestation record**: on lock, store `{definition digest, platform
  version, plugin versions, locker, timestamp}`; optionally signed with an
  instance Ed25519 key so third parties can verify offline.
- **Tamper-evident history**: extend `entries_history` with hash chaining
  (each row stores `hash(prev_hash + row_content)`) → an append-only chain
  whose head can be notarized/exported periodically. Combined with a
  no-hard-delete retention mode per app.
- **Audit bundle export**: one archive = definition + digest + attestation
  + chain head + platform version manifest — what you hand an auditor.
- **Certification path**: the platform provides the *technical evidence*;
  actual certification (e.g. France NF203/NF525 for cash-register/
  accounting software, Germany GoBD, or a future SOC-2 style trust report
  for hosted) is a per-jurisdiction process built on these primitives.
  Likely a 🔒 pro service on top of open primitives.

## M43 — UX parity shell — ✅ first pass shipped (#46), follow-ups open

The legacy IA (mapped 2026-07-18 from `layout.html`, `header*`,
`breadCrumbs`, `editDrawer`/`editApp`, `appType`) layers everything over
the data screen: left global nav drawer, breadcrumbs + per-app [⋮]
shortcut menu, right slide-in edit panels driven by `?edit=` query
params, record detail as a centered modal (`?type=&data=`).

Shipped in the first pass: explicit light theme base (bug fix),
breadcrumbs, left drawer (tables + app menu), right edit drawers for
schema/documents/email/settings.

**UX follow-ups**, audited 2026-08-08 before building — four of the six
had shipped under other headings, which is why this list is now mostly
ticks:
1. ✅ Record detail as a centered modal over the table — shipped with
   B15's popup cascade (`EntryPopup.tsx`).
2. ✅ **Deep-linkable drawers** (2026-08-08) — `?edit=schema|documents|
   email|settings`. Not the router's typed search params but plain
   `URLSearchParams`, the way B17's `?ppv=` already works: one mechanism
   for "state in the query string" rather than two fighting over the same
   URL. **Panels push a history entry and view state replaces one** — Back
   should close the drawer you opened, and should not step back through
   every table you clicked on the way here.
3. ✅ **Breadcrumb [⋮] menu + table crumb** (2026-08-08). Both needed the
   same thing and arrived together: the breadcrumb lives in the shell,
   above every page, so it cannot see a `useState` inside one. The table
   is now `?table=` and the panels `?edit=`, which is also what makes each
   of them a link somebody can send.
4. ✅ **Workspace settings as a drawer** over the workspace page
   (2026-08-08), with `/w/:id/settings` still its own address — the panel
   was extracted from the page rather than moved, so both render the same
   component instead of two that must be kept saying the same thing.
5. ✅ Per-app colours — shipped (`appColors.ts`, brand colour → palette).
6. ✅ Configurable app main views — shipped with M44's `AppViewPlugin`
   (`application.mainView.kind`, picked in app settings).

   *Found while building 2 and 3:* `pushState` does not fire `popstate` —
   that event is for the **user** navigating — so two components sharing a
   parameter never see each other's writes. The breadcrumb menu changed
   the URL while the drawer stayed shut. `urlState.ts` is therefore a
   subscribed store: every write announces, and `popstate` feeds the same
   channel, so Back is indistinguishable from a write.
7. ✅ **Global left drawer** (2026-08-14) — the condition ("if the header
   row gets crowded") was settled by B53's phone walk: search, theme,
   language, feedback, invitations, the bell, the account name and sign-out
   wrapped into three rows on a 390px screen, so roughly a hundred pixels of
   every phone screen was chrome before any of the app appeared. Below `sm`
   the header now keeps the menu button, the wordmark and the bell, and the
   rest lives in `NavDrawer`; at `sm` and above nothing changed.

   Two decisions worth the words. The **bell stays out of the drawer**: its
   whole job is to carry a badge, and a badge nobody sees until they open a
   menu is not a badge. And the controls are **rendered twice** — once in the
   drawer, once in the header — rather than once and moved: a drawer that is
   merely CSS-hidden still holds focusable controls and a second ⌘K handler,
   which is a worse bug than a duplicated list of five elements. Escape
   closes it in the capture phase and stops there, the way `HelpTip` does,
   so dismissing the menu never also discards the form behind it.
8. ✅ **UI fidelity pass** (user directive 2026-07-18, closed 2026-08-15):
   reproduce legacy control choices, with the correspondence map as the
   ledger. M43b did the view-picker dropdown and grouped the data actions;
   what remained was the map's own named gaps on the `titledData` row —
   **`eligibleDisplayAs` gating and the per-type default `as`** (the third,
   `noViewSwitch`, had already shipped with B15's chrome toggles and the
   note was stale). Both shipped: `ViewPlugin.requires` declares what a
   view needs from a table (each required role fillable by any listed
   child kind — `"object"` names a sub-table, which is what the NEW tree
   view actually consumes, unlike legacy's self-relation), the pure
   `isViewEligible` filters the picker and the schema panel's new
   **"Default view"** select alike, and `table.config.defaultView` is how
   the table opens for everyone — the switcher stays a transient override,
   exactly legacy's split between configuration and whim. The menu is
   gated, the render is not: a perspective naming a kind whose field was
   later deleted still opens rather than crashes, legacy's own posture.
   Requirements were read from each plugin's real field filters, not
   legacy's narrower lists, where the plugin had deliberately widened
   (calendar takes date|datetime|startend where legacy wanted startend
   alone). 14 view kinds carry declarations; the rest are always eligible,
   which is also the safe default for a third-party package built before
   the field existed.

## M44 — Everything-is-a-plugin (SDK extension-point completion)

Direction set 2026-07-18 by the user: *most elements should be plugins —
app main views, dashboards, workflows, documents, emails, even export —
swappable and expandable through open source.* When this was written only
field kinds (56), table views (23) and stats panels rode the plugin SDK;
app views, exporters and connectors have since joined them. Remaining
extension points, phased by value:

**Phase 1 (unblocks the workflow story + export variety):**
- ✅ **`WorkflowActionPlugin` shipped** — the engine's action switch is a
  registry; the four built-ins (createEntry, updateEntry, webhook, ai)
  ship as `@simitless/workflow-actions`, each declaring its `configFields`
  and served from `GET /meta/workflow-actions` so a deployment can be asked
  what it can do. Opens: email-action, Slack/Matrix, connector-sync…
  (The *editor* still renders its picker and per-step form from a hard-coded
  list — `configFields` is the contract it will render from, and doing so is
  M45's job. Correcting an earlier version of this line, which read as though
  it already did.)

  The contract passes **capabilities, not access**: a plugin never sees the
  database, the network or the AI provider. It gets `createEntry`,
  `updateEntry`, `postWebhook` and `ai`, each of which carries the check the
  built-in used to perform inline — the normalize+validate write pipeline, the
  SSRF guard, the AI budget. Two of those are red-team findings, and putting
  them in the host rather than the plugin is what stops a third-party action
  from being a fresh hole.

  It also made the actions testable: they had no unit tests, because as a
  `switch` they needed a database, a registry, an event bus and a network to
  run at all. Against the contract a fake context is a few lines, and there
  are now 11.
- ✅ **`WorkflowTriggerPlugin` shipped** — the trigger side of the same idea.
  *When* a workflow runs was never a list anywhere: it was
  `workflow.trigger.kind !== eventKind` in the entry-write path and
  `kind !== "schedule"` in the once-a-minute scan, with `manual` existing by
  matching neither. `@simitless/workflow-triggers` ships the four; a trigger is
  event-driven (`events` + optional `matches`), time-driven (`isDue`), or
  neither — which is the whole definition of manual, and needs no special case.
  `GET /meta/workflow-triggers` serves them with `configFields`. Opens: inbound
  webhook, a record reaching a state, a connector finishing a sync…

  **The same change made both registries reachable.** `workflowTriggerSchema`
  and `workflowActionSchema` pinned `kind` to an enum of the built-ins, so a
  deployment that installed a Slack-action package could *dispatch* it and
  never *save* a workflow using it — the request died at the schema, and a
  strict trigger object dropped its settings besides. `kind` is now a bounded
  string checked against the registry at the route, which rejects the same
  nonsense, accepts what the deployment installed, and can say what that is.
  The AI draft route checks the same way (a hallucinated kind is a 422 "try
  rephrasing", not a 400 at Save) and its prompt is now taught the registry's
  vocabulary instead of a list frozen at build time.

  It also gave the trigger side its first tests. `scheduler.test.ts` called the
  cron helper directly, so it passed whether or not the scan used it; there was
  nothing at all on event matching. The cron cases moved to the plugin
  unchanged, and what replaced them tests the scan's *decision*.
- ✅ **`ExporterPlugin` shipped (#49)** — server contract + registry;
  `@simitless/exporters` ships CSV + JSON (table & app scope, platform
  zips per-table when no `exportApp`); routes take `?format=`; the Data
  menu lists formats from `/meta/exporters`. A new format (XLSX, a feed,
  a push to another platform) is now a standalone package — the "multiple
  export systems" the user asked for. (PDF stays entry-scoped via doc
  templates; an entry-scope exporter hook is a later add.)

**Phase 2:**
- ✅ **`WidgetPlugin` shipped (dashboards)** — `stat`/`graph`, the two the
  platform has always had, as the first plugins on the contract, in
  `@simitless/widgets`. A widget fetches its own data (a `stats`
  capability, the same shape `FieldInputContext.searchEntries` already
  uses) rather than receiving it as a prop — the host cannot know in
  advance what a third-party kind needs (an aggregation, a URL, nothing),
  so unlike `ViewPlugin`/`AppViewPlugin` this contract can't pre-fetch for
  it. The host still owns the shared card chrome (border, title) and the
  add-widget form's kind/title/table pickers; each kind's own
  `ConfigEditor` handles the rest. Client-only, like `ViewPlugin` — no
  server registry, so `dashboardWidgetSchema.kind` is a bounded string the
  server stores opaquely rather than an enum, and `typeId` is now optional
  (a markdown or iframe widget needs no table; `stat`/`graph` require one
  via their own `needsType: true`).

  A real constraint the conversion had to solve: `stat`/`graph`'s only
  dependency, echarts, is heavy, and every other client plugin registers
  eagerly at app startup via `plugins.ts` — doing the same here would put
  echarts in the main bundle for every page, not just the two that render a
  dashboard. `apps/web/src/widgetsPlugin.ts` is a side-effect-import shim
  registered only from the two already-lazy-loaded dashboard modules; a
  built-web check confirmed the main chunk is unchanged (1,686.70 kB vs a
  1,686.37 kB baseline) and echarts stayed in the lazy `dashboardRender`
  chunk. Custom widget kinds (markdown, iframe, pivot) are now possible.
  e2e `dashboard-widgets.spec.ts` — dashboards had none before this.
- ✅ **`DocumentRendererPlugin` shipped** — the {{fieldId}}/{{#each:…}} tag
  syntax, as `@simitless/doc-templates`'s `fieldTags` renderer. Unlike the
  other Phase 2 items, a document template has no per-item kind picker
  (M45's editor lets a maker choose each step's kind; a dashboard widget
  picks its own) — a deployment runs one template syntax, so the registry
  exposes `documentRenderer()` (whichever registered first) alongside the
  normal keyed `getDocumentRenderer(kind)`, and a self-hoster wanting a
  different syntax swaps which package `plugins.ts` lists.

  `renderDocTemplate` used to be one recursive function owning both the tag
  syntax and the database work behind it — loading the record, mapping a
  field's kind to markup, resolving what a container names (a sub-table vs a
  relation field), the depth (3) and row (200) caps that stop a
  self-referencing template from recursing forever. Splitting them via
  `DocumentRenderContext` (`fieldHtml`, `renderEach`) is what makes an
  alternative syntax possible without reimplementing any of that — the same
  "capabilities carry their guards" shape `WorkflowActionContext` used, so a
  third-party renderer cannot skip the depth cap by construction.

  The conversion had **no existing test to catch a regression against** —
  `docTemplates.test.ts` covered only `sanitizeTemplateBody` (unaffected,
  stays host-side) and `bulk-doc.spec.ts` covered one field-substitution
  case. `doc-render-parity.spec.ts` (11 cases: unknown-field-left-verbatim,
  both `{{#each}}` forms, five field-kind renderings, missing-template,
  missing-record, the depth cap) was run against the unmodified engine
  first, then again unchanged after — same result both times. Two guards
  mutation-tested: collapsing the renderer's undefined-vs-empty distinction
  for an unknown field (would have blanked instead of left it visible) and
  disabling the host's depth cap, both caught. `@simitless/doc-templates`
  also got the first unit tests this logic has ever had — impossible before
  since it needed a live database to run at all.
- ✅ **`EmailTransportPlugin` shipped** — `sendMail` used to be nodemailer
  wired straight into `email.ts`; delivery is now `@simitless/email-smtp`
  (SMTP via `SMTP_URL`/`EMAIL_FROM`, read from its own environment rather
  than the host's typed config — a future SES/Mailgun/Postmark transport
  needs its own distinct credentials regardless, so there is no single
  "email config" shape for the host to own on a plugin's behalf). One
  deployment runs one active transport, the same "first-registered-wins"
  choice document rendering makes — nothing in a stored record ever picks
  a transport per-item, so there is no per-item kind to route on.

  The host kept what every transport shares: the log-only fallback (via a
  new `isConfigured()` capability, so a feature — portal magic-link
  sign-in — can ask "can we actually deliver?" before offering an
  email-dependent flow, the same question `Boolean(env.SMTP_URL)` used to
  answer) and the `email_log` audit trail. `sendMail`'s signature and all
  seven call sites are unchanged.

  `sendMail`'s three outcomes (logged/sent/failed) had zero test coverage
  before this — `email.sendMail.test.ts` is new, run against the
  unmodified nodemailer code first and unchanged again after the refactor
  to prove parity; `@simitless/email-smtp` has its own unit suite.

**Phase 3:**
- ✅ **`AppViewPlugin` shipped (#48)** — legacy `AppViewsConfig` parity:
  all 10 kinds (lists, sun, mobile, data, type, dash, puzzle, tab,
  accordion, buttons) in `@simitless/app-views`, keyed by kind so third
  parties can add/replace. `applications.main_view` stores the choice;
  the app landing renders the configured view. (M43 follow-up 6 done.)
- ✅ **`ImporterPlugin` shipped** — CSV import used to be `Papa.parse` called
  directly inside `ImportPanel.tsx`; parsing is now `@simitless/importer-csv`,
  registered client-side (`ClientPluginRegistry.getImporter(kind)`) the same
  way field/view plugins are. Everything downstream of parsing (fuzzy
  column-mapping, per-column converters, nested-parent resolution, the AI
  mapping suggestion, the `/import` POST) was already format-agnostic and is
  unchanged.

  This corrects this section's original framing: an importer and a
  `ConnectorPlugin` are *not* the same kind of extension point. A connector
  (Airtable, Notion) needs a server round-trip — it holds remote credentials
  and fetches rows the browser cannot reach directly, so it belongs on
  `PluginRegistry` (server). A file importer only needs to turn a `File` the
  user already has into `{ header, rows }`, entirely client-side, like a
  `ViewPlugin` or `WidgetPlugin` — sharing `ConnectorPlugin`'s server registry
  would mean a round-trip the CSV case never needed. They stay two separate
  contracts; a second importer (Excel, most likely) is the next one to prove
  the extension point rather than a one-off.

Loading stays build-time (self-hosters add packages to the workspace);
runtime/marketplace loading of untrusted plugins remains backlog #11.

## M56 P3 — the grants that did nothing (2026-08-17)

A custom role is sold as a base role plus **additive** capabilities, and the
screen offers "Edit records" as a tick an admin can give a viewer-based role.
Ticking it did nothing. Two separate reasons, and the second is the
interesting one:

1. **No route consulted the `data.*` capabilities.** They were declared,
   catalogued and rendered, and no `requireCapability` named them — the same
   omission the audit found for `dashboard.edit` and `workflow.edit`.
2. **Even guarded, they could not have worked.** `requireWorkspaceMember`
   refuses every non-GET from a below-member role before any route guard
   runs. So the grant was dead twice over, and fixing only the first half
   would have looked like a fix while changing nothing.

The write capabilities (`data.create`, `data.edit`, `data.delete`,
`data.import`) now guard the seven routes that perform them — including the
three that are edits in disguise: restoring a snapshot, recalculating
computed fields, and renumbering a manual-order field all rewrite records.

**The read-only rule stands down narrowly.** Only for a route that *declares*
the capability it needs, and only when the member holds it. A mutating route
that declares nothing is still refused outright, so a grant of `data.edit`
buys record edits and cannot be spent on workspace settings or anything else
that never opted in. That containment is why the declaration is per-route
rather than "does this role hold any write capability at all" — the loose
version would turn one data grant into a skeleton key.

`requireDataCapability` returns the guard and the declaration together,
because they are one fact and two places to state it is two places to get it
wrong.

**`data.view` and `data.export` stay unguarded, and that is now the honest
answer rather than an omission.** Every role floor from `viewer` upwards
already holds both, and grants are additive only — so a guard on a read route
could never refuse anybody. It would be a check that always passes, wearing
the costume of a control. What actually gates reading is `entryReadAccess`:
the type ACL, row-level security and the field scrub. Removal is the type
ACL's job, which `capabilities.ts` already says in as many words.

That leaves five of twenty-eight capabilities unguarded, each with a stated
reason, and `capabilities.test.ts` fails the build if that set moves.

## M56 — Custom roles + granular rights engine — ✅ shipped P1 (Option A)

**Shipped:** the additive capability-grants model (Option A below).
- Shared capability registry in `@simitless/core` (`CAPABILITIES`, per-role
  floors `ROLE_CAPABILITIES`, `effectiveCapabilities(role, grants)`); 18
  capabilities across workspace / app / data scopes, 2 of them commercial
  (billing, selling — declared but hidden in the open UI and never enforced by
  an open guard).
- `custom_roles` table + `workspace_members.custom_role_id`
  (control migration `0013_custom_roles.sql`). A custom role = a named set of
  extra capabilities on top of a chosen **base role**; effective set is always
  a superset of the base role's (additive — never a reduction).
- `requireWorkspaceMember` resolves `request.capabilities`; new
  `requireCapability(key)` guard factory. Representative guards migrated from
  bare-role to capability checks (member management → `workspace.manageMembers`,
  workspace edit/delete → `workspace.edit`/`workspace.delete`, app edit/delete
  → `app.edit`/`app.delete`) — behaviour-preserving for members without a
  custom role.
- Roles CRUD routes + member assignment; `/meta/capabilities`; a **Custom
  roles** admin panel in workspace settings (capability grid by scope) + a
  per-member custom-role dropdown. 6 resolver unit tests.
- Verified live: a plain member is denied `app.edit`; granting an "App Manager"
  custom role (base member + `app.edit`) lets them edit the app, while
  `app.delete` stays denied — granular, additive, exactly as legacy `rightsPanel`.

**P2 shipped — the guard sweep finished.** P1 migrated a *representative* set
of guards and left the rest on `requireRole`. That left the feature half-built
in a way easy to miss: a rank check is something a custom role can never
satisfy, so a workspace could define an "App Manager" holding `app.edit` and
that person still could not touch connectors, backups, AI settings, per-app
SMTP, the portal or the audit bundle. Custom roles shipped a promise the guards
did not keep.

**There are now zero `requireRole` calls in the route layer.** Eight new
capability keys carry the guards that were left: `app.lock`, `app.audit`,
`app.smtp`, `portal.manage`, `connector.manage`, `backup.manage`,
`ai.configure`, `page.share`.

The property that makes this non-breaking is the **floors**: each key sits at
the rank that guarded it before, so nobody's access moves and the only new
ability is a custom role granting it. `app.lock` keeps an **owner** floor
rather than admin — locking is what makes a certificate mean something (M41),
and an admin floor would quietly widen who can freeze *and unfreeze* a
certified configuration. That is the one place where "it was owner-guarded, so
the floor is owner" is a decision rather than a transcription, so it has its own
test. The floors are locked by unit tests asserting each key is reachable at
its old rank and **not** at the rank below — the failure that would otherwise
hand a member an admin power without any route test noticing.

**Scoped overrides shipped (2026-08-07)** — the first backlog item, and the
one the sweep existed to unblock: scoping a capability per app is meaningless
while the guard underneath reads rank.

Both P1 and the sweep were still all-or-nothing across the workspace. "App
Manager" meant *every* app, forever, including the ones nobody has made yet.
Legacy had per-type rights panels, and the shape people actually want is
narrow: edit the CRM's schema, delete records in Invoices but not in Payroll.

`custom_roles.scoped_capabilities` (control migration `0033`) holds
`{ "app:<id>": ["schema.edit"], "type:<id>": ["data.delete"] }`. It stays
**additive**, like every other grant in this model: a scope says *where* a
grant applies, never what the base role already allows. Removing an access is
the type ACL's job — conflating the two would give a workspace two mechanisms
that disagree about the same table.

Four things worth keeping:

- **The workspace-wide set is checked first.** For the overwhelming majority of
  members `requireCapability` is still one `Set.has` and nothing else; the
  scoped path is only entered by someone who actually has scoped grants.
- **A grant on a table covers its fields.** Editing a field is editing that
  table's schema, so the guard resolves the named type's parent — one indexed
  read, and only when the direct ids did not already match. It also reads
  `body.parentId`, because adding a field names its table there and nowhere
  else. A rights panel that granted "schema.edit on Invoices" and then refused
  the field editor would be lying about what it granted.
- **The guard authorises the id the handler will use.** App from the path; type
  from the path, then `?typeId=`, then the body — which is exactly how each
  family of routes addresses a table. A request cannot name one table to get
  past the check and touch another, because it would be touching the one it
  named. Any future route that derives its target from somewhere else must not
  be guarded by a type-scoped capability, and that invariant is written above
  the function that depends on it.
- **A scoped grant is still a grant.** The privilege-escalation check walks
  scoped grants too: "app.lock, but only in this one app" is still handing out
  `app.lock`, and narrowing the scope must not become the way around a check
  that exists precisely to stop that.

The column is read back through `normaliseScopedGrants` rather than trusted —
it is JSONB that travels through imports and backups, and a guard is the wrong
place to discover that an unknown capability key or a malformed scope was
written into it. Malformed scopes are also refused at the *edit*, so somebody
who thinks they made a grant has not silently made nothing.

**Backlog (P3+):** a capability audit view. Billing/selling capabilities
activate with the commercial layer.

_Original design note:_

The last item of the [PARITY-AUDIT](PARITY-AUDIT.md) fill. It
reshapes the core role model, so it wanted an explicit decision rather than an
autonomous refactor. After M51–M55 the platform already has a deep,
multi-layer permission model: 4 workspace roles (viewer<member<admin<owner),
per-app allow-list (`restrictedTo`), field ACL, **type-level ACL** (M53c),
**owner-based RLS** (M55) and data licences. Legacy additionally had **named
custom roles** that bundle **granular capability toggles** (view/edit workspace,
manage rights, create apps, edit billing/selling, delete…) at workspace and app
scope.

Two ways to close the gap:

- **Option A — Capability grants, additive (recommended).** Keep the 4 built-in
  roles as the floor and add an optional `roles` table (control plane) +
  `member.customRoleId`. A custom role is a named set of boolean capabilities;
  the effective capability = built-in-role floor OR any granted capability.
  Enforcement reads capabilities instead of bare role rank at each guard
  (`requireCapability("app.create")` etc.). Non-breaking: existing rows keep
  working (no custom role = today's behaviour). Billing/selling capabilities are
  🔒 commercial and only appear when the commercial layer is present.
  Effort: medium — one migration, a capability registry, a roles admin UI, and a
  sweep replacing `requireRole` with `requireCapability` where finer control
  matters.

- **Option B — Full RBAC replacement.** Replace the 4 fixed roles with fully
  user-defined roles everywhere. Maximum fidelity, but a breaking change to the
  model, the seed data, every guard and the members UI. Higher risk, larger blast
  radius, and most real workspaces never needed more than the 4 roles + ACLs.

**Recommendation:** Option A. It captures the legacy granularity people actually
used (per-capability grants) without destabilising the model that M18/M26/M53c/M55
already layer on. Decide the scope (which capabilities to expose first) before
building.

## M49 — Custom domains — ✅ shipped P1+P2

Serve an application (its portal / open page) from a customer's own hostname —
the natural pairing with M48 external portals and the resale story.

**Shipped:**
- `custom_domains` control table (migration `0014`) + `modules/domains.ts`:
  hostname normalise/validate (strips scheme/port/path, rejects
  internal/loopback names), a challenge token, and **ownership verification**
  by either a **DNS TXT** record (`_simitless-challenge.<domain>`) or an
  **HTTP well-known** file (`/.well-known/simitless-domain-challenge`),
  SSRF-guarded against private/loopback hosts.
- App-scoped routes (claim / list / verify / delete; claim + verify gated by the
  M56 `app.edit` capability) + a **public** `GET /api/public/domain` that
  resolves the request `Host` (or `?host=` / `?domain=`) to `{workspaceId,
  appId}` for **verified** domains only, **404** otherwise.
- App-settings **Custom domains** UI (add → both challenge methods shown →
  Verify → verified/pending badge → remove).
- 7 unit tests (incl. the HTTP happy path against a local server).

**Deployment (not app code):** TLS termination + Host-preserving reverse proxy.
Because the public resolver 404s unknown hosts, it doubles as a proxy on-demand-
TLS `ask` endpoint (Caddy `on_demand_tls` recipe in
[OPERATIONS.md](OPERATIONS.md)) so certificates are only issued for verified
custom domains.

**Shipped (P2):** **periodic re-verification + auto-expiry** — a daily sweep
re-runs the challenge against every verified domain; a failure is recorded with
its reason and the domain keeps working for `DOMAIN_RECHECK_GRACE_DAYS`
(default 7) before losing `verified_at`, at which point it stops resolving and
stops being authorised for certificates. Closes the case where a lapsed
registration leaves a hostname permanently trusted for whoever registers it
next. **Cookie/session scoping** is settled too: the CORS + `trustedOrigins`
allow-list is now computed from the verified domains (60s TTL, invalidated on
change) instead of a static env list, and cookies stay **host-only** — a
session on one customer's hostname is not replayable on the platform's host or
on another customer's. Origins match exactly; nothing is reflected or
wildcarded. See OPERATIONS.md §Custom domains.

**Backlog (P3+):** apex/CNAME guidance; workspace-wide (multi-app) domains; a
one-click DNS check in the UI (currently the owner clicks Verify/Re-check);
notifying the owner by email when a domain starts failing rather than only
showing it in App settings; CSP; and aligning the per-app SMTP sender domain
(M22) with the custom domain (SPF/DKIM). White-label branding pairs here
(commercial).

## M60 — Notebook pages (Notion-like documents inside an app)

_Proposed 2026-07-27. An app today is tables, views, dashboards and workflows —
structured data with no place to put prose. Every real app has prose around it:
what this app is for, how to fill this table, the runbook, the meeting notes,
the customer-facing help page. Today that lives in someone else's Notion, which
means the context and the data drift apart._

**P1 shipped (2026-08-03).** The `page` type kind, tree navigation and
title/body editing are built and land alongside this note; embeds and P2/P3
are not — see "What's actually built" below and the phasing table for what
comes next.

### What's actually built (P1)

A `page`-kind type is created on demand — the first time a maker clicks
"+ New page" in an app's sidebar, not when the app itself is created, so an
app with no notebook pays nothing for the feature. `isEntryHoldingKind()`
(`packages/core/src/domain.ts`) is the widened test — `types.kind ===
"object"` used to be the only "this owns a physical `ent_<id>` table" check
in the codebase; it is now one of two, and every call site that cared
(`typeTables` create/drop, `typeScope`'s cross-type queries, purge, backups,
app-bundle import/export, the field-indexes catalog, field-kind-conversion's
"is this actually a field" guards) was found and widened rather than
special-cased per caller — the same sweep shape M61 used for `OBJECT_KIND`
itself.

**The one place a page type genuinely isn't a table:** a table's entries
nest under an entry of the *enclosing* type (`types.parentId`); a page's
entries nest under a *sibling* entry of its own type — the tree the sidebar
draws. `routes/entries.ts`'s create-time nesting check, the delete route's
cascade BFS and its per-descendant ownership check each needed a page-shaped
branch beside their existing table-shaped one. The cascade change surfaced a
real bug before it shipped: the row-level-security check skipped the bucket
keyed by the type being deleted (reasoning "the root entry was already
checked"), which is true for a table but not for a page tree, where that
same bucket holds every descendant page too — fixed to exempt only the root
id, not the whole bucket. `notebook-pages.spec.ts` pins the cascade, the
ownership fix and the create-time validation.

Each new page type gets exactly two built-in child fields, auto-created
server-side in the same request that creates the container: a `text` Title
and a `richtext` Body — nobody configures them, and P1 has no SchemaPanel
surface for a page type at all. Editing a page reuses `EntryFormPanel`
unchanged, so collaboration, field locks and field ACL apply with no new
code; the richtext body gets the same Yjs collab room any table's richtext
field would.

Search: pages ride the same `tableTypeIdsOf*` queries every other cross-type
sweep uses, so once `isEntryHoldingKind` included them, ⌘K found them for
free — the only addition was tagging the hit `kind: "page"` instead of
`"entry"` so the palette can label it. The M62 Cell wire boundary is
unaffected — a page's `data` is `{kind, value}` cells exactly like any
record's.

**Not built in P1:** the embeds table below (this is still the differentiator
and the next slice — see phasing), a `notebook` app main view, drag-to-reparent
(a page's parent is fixed at creation; moving one means deleting and
recreating it for now), and sharing/portals (P2). UI strings landed in
English only; the other eleven locales fall back to it (existing, intended
behaviour — see `i18n/index.tsx`).

### The core idea: a page is a record

Do **not** add a parallel document store. A notebook page is an **entry of a
built-in type kind** (`kind: "page"`) with a title and a rich-text body. That
single decision inherits, for free, machinery that would otherwise all need
rebuilding for documents:

- **versioning** — `entries_history` already snapshots every change, hash-linked (M41)
- **collaboration** — `field-richtext` is already TipTap + Yjs with multi-cursor
- **sanitisation** — the richtext field already sanitises HTML server-side on write
- **translations** — M58 per-record i18n makes a page multilingual with no new work
- **permissions** — workspace roles, M56 capabilities and field ACL apply unchanged
- **backups / export / import** — pages travel inside the app definition and snapshots
- **search** — the `search` tsvector puts pages in the ⌘K palette next to records
- **workflows** — "when a page changes" is just an `entryUpdated` trigger

### Embeds are the feature

Prose that can only sit *beside* the data is a wiki; prose that can *contain*
live data is what makes Notion useful. The plugin contract already exposes the
exact hooks needed — `AppViewContext.renderTable(typeId)` and
`renderDashboard(dashboardId)` (see `packages/plugin-sdk/src/client.ts`) — so an
embed is a TipTap node holding `{kind, id}` and rendered through the host:

| embed | renders |
|---|---|
| `table` | a live table view, filterable in place |
| `perspective` | a saved view — the filtered/sorted slice the author meant |
| `dashboard` / `widget` | a chart or a stat, live |
| `record` | one record's fields inline |
| `page` | a link with hover preview, and a backlink on the target |

*(A `record` embed of a page is how the second half of that last row shipped:
backlinks are on the record, so embedding a page gives its target a backlink
without a separate `page` kind. The hover preview is the part still missing.)*

**Security note, decided now rather than later:** an embed must be resolved
**server-side against the current viewer's permissions**, never trusted from
the stored document. A page authored by an admin can reference a table the
reader may not see, and a page is shareable (below) — so the embed node is a
*request* to render, and the answer is "not visible to you" whenever the
ordinary ACL says so. Getting this wrong turns a docs feature into a data leak.

### Where pages appear

- A **Pages** section in the app sidebar, tree-structured (a page's `parentId`
  is another page — the nesting already exists on entries).
- A **`notebook` app main view** (M44 AppViewPlugin), so a wiki can *be* the
  app's landing screen rather than a side panel — the natural front page for a
  handbook-shaped app.
- **Shareable** through the primitives that already exist: open apps (public
  read) make a public help centre or changelog; portal visibility rules (M48)
  make a customer-facing knowledge base scoped per end-user. This is arguably
  the commercial hook — "your app comes with its own documentation site".

### P2 shipped — embeds (2026-08-04)

A page body can hold a **live table, a saved perspective or a dashboard**,
inserted from the editor's toolbar. This is the slice the section above calls
"the feature": prose that can only sit *beside* the data is a wiki.

**The document holds a reference and nothing else** — two data attributes on
an empty `div`, no cached rows. A page therefore cannot go stale, cannot be
edited into saying something the data does not, and cannot leak a row it
happened to contain when it was written. Copy-paste and M58 translation move
the reference rather than a frozen copy, so a translated page embeds the same
live table.

**Where the security note landed.** The rule was decided before the feature
existed — resolve against the current viewer, never trust the document — and
it needed two doors, because an embed is authored HTML that survives export,
marketplace install and anyone who can write the field:

- *The sanitiser* (`plugins/field-richtext/src/index.ts`) **rebuilds** every
  embed from its own parse rather than passing it through, so what gets stored
  is exactly a kind from the closed set plus a structurally valid id. A `style`,
  a `class`, an unknown kind, a malformed id: gone, not repaired. Naming the
  attributes in an allowlist would not have been enough — `sanitize-html`
  allowlists names and has no opinion about values.
- *The host* (`apps/web/src/components/PageEmbeds.tsx`) resolves each id against
  lists the API already filtered for this reader, and renders "not available
  here" **without fetching anything**. That last part is the point: a component
  that fetched first and rendered the refusal afterwards would still answer
  "does this id exist?" by how it failed.

Everything the resolved component then loads goes through the ordinary API
under the ordinary ACL; the host check only removes the class of leak where the
document itself names something the reader was never meant to reach.

**The kind set is exactly what this build renders.** The embed table above also
lists `record` and `page`; they are not in `EMBED_KINDS` because they are not
built — a record needs a picker, a page link needs backlinks on the target —
and a kind the sanitiser accepts but nothing renders is a node that survives a
save and then shows as a hole. They join the set when they join the renderer.

**Two smaller decisions.** The format travels by *context*
(`EmbedHostProvider`, mirroring B35's zone and B34's date format): a field type
that imported the app's data screens would invert the dependency the plugin
boundary exists to keep, and the same `richtext` field in an ordinary table has
no host and behaves exactly as before. And an embedded `EntriesArea` takes its
view from the document rather than from `?ppv=`, and never writes it back —
two embedded views on one page would otherwise fight over the URL of the page
that merely contains them.

**Found while testing, fixed separately:** a page's body renders from its Yjs
collaboration room, which survived a reload, so a body changed *through the
API* was not visible to a client rejoining a room it had already opened. It
predated embeds — it was true of any richtext edit made outside the editor —
which is why `page-embeds.spec.ts` asserts persistence by reading the record
back over the API instead of trusting the screen.

Chasing it turned up three defects on that path, all now fixed (see
`docs/COLLAB-EDITING.md` §3 and `collab-staleness.spec.ts`):

- **Rooms were immortal.** `y-websocket` evicts a document only when a
  persistence layer is registered, and none was — so the map grew for the life
  of the process and every stale room was an unreconciled second copy of a
  value that lives in Postgres.
- **The room's socket was dropped and rebuilt constantly**, because the
  provider was keyed on an object the caller rebuilds every render, and the
  document was created by `useMemo` but destroyed by a separate cleanup — so a
  remount bound the editor to an already-destroyed document.
- **The join dropped Yjs' opening sync message**, because the route did its
  session and ACL lookups inside the socket handler rather than before the
  upgrade. `provider.synced` then stayed false forever. This failed quietly —
  edits still flowed — but seeding a room from stored HTML asks exactly that
  question, so a record could open into an empty editor and the first keystroke
  would save the emptiness over it.

### Phasing

1. **P1 — pages** — the `page` type kind, tree navigation, rich-text body
   reusing the existing editor, `table`/`perspective`/`record` embeds with
   server-side ACL resolution, search integration. *(Embeds moved to P2 and
   shipped there; `record` embeds deferred — see above.)*
2. **P2 — embeds ✅**, **public page publishing ✅**, **comments +
   `@`-mentions ✅ (2026-08-08)**, **backlinks ✅ (2026-08-08)** and **portal
   page publishing ✅ (2026-08-08)** — which completes the milestone. The
   stale-room note above belonged to this slice and is fixed.

   **Comments are on a *record*, which is how a page gets them.** A page is a
   record, so one table, one route and one panel serve the notebook's "should
   this section stay?" and the CRM's "chased them again on Tuesday".
   `entry_comments` is shaped like `entries_history` — one table per workspace
   carrying `type_id`, because M61 means a row id alone does not say which
   table holds the record. Deliberately not a sub-table of records, which is
   where legacy's discussion view keeps its messages: a comment is metadata
   *about* a record rather than data belonging to the app, so it must not
   appear in the schema designer, count against the record quota, or turn up in
   an export.

   **Who may say something.** Reading a thread needs what reading the record
   needs, and writing one needs the same. That is weaker than the rule for
   *editing*: a member who may read an admin-write table can still say "this
   price looks wrong", which is the point — anyone who could edit it would have
   fixed it. It is weaker than the workspace's read-only role too, deliberately:
   a `viewer` **can** comment — Notion-style "can comment, cannot edit" —
   because read-only is about the app's *data* rather than about having a voice,
   and the people given that role (reviewers, clients, stakeholders) are exactly
   the ones whose remarks a record is waiting for. The three comment routes
   declare `config: { viewersMayWrite: true }`, which is the single thing that
   lifts `requireWorkspaceMember`'s refusal — a route declaration rather than a
   URL sniffed inside the guard, so `grep viewersMayWrite` finds every exception
   there is. Nothing else about the role moves: a viewer still cannot create a
   record, edit one, or touch the schema, and a read-only API token is refused
   earlier, in `requireUser`, whatever role its owner holds.

   **Backlinks are the other end of a reference, and the word means two
   things.** The platform already answers "what points here?" for *relations* —
   `/entries/:id/backlinks`, walking the relation fields that target this table,
   which is also what the `backlinks()` formula aggregates. That is data: a
   column somebody designed, holding an id. This slice adds the other sense, a
   reference somebody *wrote*: a record embedded in a page body, a record
   `@`-mentioned in a comment. Nothing in the schema declares it and no field
   holds it, so it is served as **"linked from"** rather than "referenced by"
   and shown in its own section, because "what does this belong to?" and "who
   has written about this?" are different questions.

   **Written down when the reference is written**, in `entry_links`, because
   reading it the other way round means scanning every table in the app for the
   id — one sequential scan per type since M61 gave each of them their own. The
   index is *derived*, like `entries_history` and the orphan-file marks: losing
   a row costs a backlink rather than data, `rebuildEntryLinks` recomputes an
   app's from the bodies that are the truth, and indexing never fails a save.

   **The body has the last word.** Every row from a body is confirmed against
   that body on read, using the record this route already loaded to build the
   label — so it costs nothing, and it makes the index wrong in one direction
   only: a write path that skips indexing can lose a backlink, but none can
   invent one. That matters because the platform has write paths that rewrite a
   record without being about prose at all (a connector's upsert, a CSV import).
   Wiring every one of them would be a list to keep in step for ever; confirming
   against the body is a rule that holds however the list changes.

   **A link is re-checked against the reader, never the writer.** The index was
   written by whoever wrote the reference, and their permissions are not the
   reader's — so each candidate goes through the source's own type ACL and
   row-level rule before it is named, and anything that fails is dropped
   silently. That is also why the panel is a list rather than a count: "linked
   from 12 pages" computed before filtering leaks the existence of the eleven a
   reader cannot open.

   **Mentions are stored text, not markup**: `@[Ada](user:usr_01…)` carries the
   label and the id together, so renaming somebody does not rewrite what was
   said about them, while the id is what a notification resolves against. A
   record mention carries its type too, for the same reason a record embed does.
   Text rather than HTML because a body reaches an email, an export and a
   terminal, none of which want markup they would have to trust.

   **Portal pages: the third door, and the only one that needs an account.**
   A page can now leave the workspace three ways, and they are three rather than
   one because each answers a different question about *who*: a **share** hands
   a stranger an unguessable URL, a **landing** puts one page at the app's own
   front door, and a **portal page** is read by the end-users who signed in to
   that app's portal (M48). The third is the customer-facing knowledge base this
   milestone opened by promising — "your app comes with its own documentation
   site" — and what a portal reader gets that a stranger cannot is the page
   itself: it has no public token, so the grant is the only way to it.

   The list lives on the app (`config.portalPageIds`) for the same reason
   `landingPageId` does: which pages the portal shows is a property of the
   portal, one read builds its whole navigation, and the ids ride the existing
   export/template/backup remapping. Deliberately **not** a flag on the page
   type, which is the shape a *table* uses (`config.portal`) — a type-level flag
   would publish the whole notebook, and the notebook is where a maker keeps
   their runbooks next to their help pages. The granularity has to be the page.

   Reading goes through `loadPublicPage`, the same function the token route and
   the landing use, so the composition rule below reaches the third door
   unchanged: **an embed draws live data only if the thing embedded is published
   in its own right.** Putting a page in the portal grants prose and nothing
   else, which is what stops it becoming a second, weaker way to republish a
   table to everyone who signed up. And it is deliberately **not** gated on a
   verified email, unlike the portal's data routes: verification guards records,
   while the page a maker most wants an unverified reader to see is often the
   one explaining verification.

   **The rule publishing follows — a page share grants prose, not data.**
   A page body can embed live data, and the tempting implementation resolves
   those embeds as the page's *author* so the published page looks the way its
   author sees it. That would mean publishing a how-to guide silently
   republished every row the author could read. Instead publishing composes
   existing grants: an embed shows live data **only if the thing embedded is
   already published in its own right**. An embedded perspective resolves to
   its own `perspective_shares` token and serves the rows that perspective's
   filter allows — the filter that was already the authorization boundary for
   its own public link. Publishing the page adds no access; it arranges access
   somebody granted deliberately.

   A `table` or `dashboard` embed therefore never renders publicly, and that is
   a decision rather than a gap: a whole table has no filter standing between
   it and a stranger, which is precisely why perspective shares exist. The
   route to publishing table data is the one that already exists — make a
   perspective, share it, embed that. See `modules/pageShareEmbeds.ts` and
   `page-publishing.spec.ts`, which tests the boundary from outside, over the
   HTTP surface an attacker would actually use.
3. **P3 — authoring depth** — **record embeds ✅ (2026-08-07)**, page templates
   (`doc_templates` is adjacent and may merge), AI drafting ("write the
   how-to for this table" — pages also become corpus for ask-your-data), and
   only if genuinely needed, a block-level model instead of one document body.

   **Record embeds, and the two reasons they were deferred.** The first was
   known: a record needs a **picker**, because it is the one embeddable thing
   that cannot be a list — a table has a handful of perspectives and as many
   records as it has records. So it arrives by search: `EmbedHost` gained an
   optional `searchRecords`, answered by the same global search ⌘K uses, which
   is already scrubbed by field ACL and honours restricted apps. The author is
   offered exactly the records they may see, with no second permission path to
   keep in step with the first.

   The second was found by building it. Since **M61 gave every type its own
   table, a row id alone names nothing findable** — resolving it would mean
   scanning every type in the app. So a record embed carries `data-embed-type`
   as well, and that is a change to the *stored shape*, not a new option in an
   existing menu: `parseEmbedAttrs` requires it for `record` and drops it for
   every other kind (an attribute nothing reads is one that will eventually
   disagree with the id beside it), the sanitiser allowlists it, and a record
   embed without a resolvable table is dropped rather than repaired — it is
   not a malformed embed but an unanswerable one.

   **Publicly inert, for free and on purpose.** `publicEmbedTokens` is a
   perspective-only allowlist, so `record` never publishes the moment it
   exists — the same decision `table` and `dashboard` already carry, and for
   the same reason: a single record has no filter standing between it and a
   stranger. Pinned with a test so it keeps holding.

   The renderer is deliberately **not** `EntryDetail`: that is a screen, with
   sub-tables, history and actions, and a page holding three of them would be
   three screens stacked inside a document. What a reader wants where prose
   says "see this order" is the order, compactly, with a link through.

### Open questions — decided for P1

- **One body or blocks? → One body, as planned.** P1 shipped a single
  rich-text body per page reusing the existing editor. Still true that a
  block model is a different-sized project; revisit before any P3 block work.
- **Does `doc_templates` merge into this? → Not decided, still open.** P1
  didn't touch `doc_templates`; the overlap question is deferred to whichever
  of P2/P3 gets there first.
- **Storage interaction with the per-type storage rework → confirmed fine.**
  M61 landed first as sequenced, so a page's Body is a `richtext` field on an
  ordinary per-type table exactly like any table's richtext field — no new
  TOAST behaviour, because nothing about a page's storage shape differs from
  a table's.
- **Does a page count against the entry quota? → Yes.** `isEntryHoldingKind`
  widened `countEntriesOfTypes`' input alongside every other cross-type sweep,
  so a page counts exactly like a table row. Taken as the simplest option per
  the original lean; revisit if "documentation competes with the data quota"
  turns out to matter in practice.

## M50 — Permissions / constraints / licences parity audit (2026-07-18 findings)

Cross-referenced the legacy rights model + `appType*Constraints` + `app/licence`
against the new codebase. Results:

**Migrated ✅**
- Workspace roles viewer<member<admin<owner (M18) — `requireRole`, viewers
  read-only.
- App access allow-list (`restrictedTo` + `requireAppAccess`, M26).
- **Field-level ACL** (`config.acl.read/write` = min role, enforced on every
  read+write via `scrubEntryData`/`lockedFieldErrors`; designer UI in
  SchemaPanel) — M18.
- **Ownership tracing**: `entries.created_by` stamped on create,
  `entries_history.changed_by` per change (attribution). M13/M17.
- **Transformation templates** = **document templates** (`doc_templates`,
  `renderDocTemplate`, {{tag}} + barcodes, PDF/print, M25) — same feature.
- Field constraints: `required`, `minLength`/`maxLength`, per-kind `validate()`,
  save-time transforms (M18/M11b).

**Gaps — all four closed (audited 2026-08-16; the list had gone stale)**

Every item below was still marked ⬜ long after its code landed, and reading
the list rather than the source is a good way to rebuild something that
already exists. Corrected, with where to look:

- **Type-level permission override** ✅ — `config.acl.read/write` on an object
  type is a role floor for its records (`typeAccessDenied`, `acl.ts`), the
  port of legacy's per-type rights.
- **Owner-based row permissions** ✅ — `config.rowLevel.read/write` restricts
  a member to the records they created (`ownRowsOnly`); admins and above are
  never restricted. This is the shared RLS layer the note asked for: M48's
  portal scoping is built on the same primitive.
- **Data licences** ✅ — shipped with the M50 gap and B25's auto-generated
  T&C page; see LEGACY-COVERAGE.md's "Legal" row.
- **Richer constraints** ✅ — `unique` (and the code-lookup that reads it),
  `config.pattern` through the SDK's ReDoS-guarded `safePatternTest`, and
  conditional/cross-field rules plus object cardinality through valFilt
  (`constraints.ts`).

What was genuinely missing was **enforcement on some surfaces, not the
rules**. Three of them, all closed 2026-08-16:

- the dashboard **stats endpoint** applied none of the three controls, so a
  chart could read a column, a table, or somebody else's rows that a list
  would have refused (`stats-acl.spec.ts`);
- **document templates** rendered every field of a record into printable
  HTML with none of them, singly and 200 at a time — the most direct read on
  the platform, and the last one anybody thinks to check (`document-acl.spec.ts`);
- **ask-your-data** scrubbed fields but not the type ACL or row-level
  security, so a member could put a model in front of records the API would
  not have handed them.

The pattern in all three: the rule was written once and correctly, and the
surface that skipped it was the one nobody thought of as a *read*. A chart, a
print, a question. `entryReadAccess` is the answer to that — including
`readAccessOfType` for a walk that discovers its tables as it goes, which a
document template's recursion does at every level.

## M45 — Workflows: visual editor + the n8n question

Decision (2026-07-18 analysis): **keep the native engine, make it
pluggable (M44 P1), build the visual editor, and BRIDGE to n8n rather
than embed it.**

- Embedding n8n is off the table for an open-source platform: n8n is
  fair-code (Sustainable Use License, not OSI), embedding/white-labeling
  requires a paid agreement, and multi-tenant hosting of it is an
  enterprise feature. A hard dependency would compromise both the AGPL
  story and self-hosting simplicity (per-workspace n8n containers).
- Node-RED (Apache-2.0) is embeddable but brings a foreign runtime and
  IoT-shaped UX; Windmill/Activepieces have similar licensing or
  operational caveats. None integrates with entry-level triggers,
  {{fieldId}} templates, field ACL, quotas and audit the way the native
  engine already does.
- ✅ **Bridge instead, shipped and documented**: the outbound `webhook`
  action + inbound webhooks (promoted from backlog #4 into this milestone) +
  REST/MCP make n8n a first-class *optional sidecar*: Simitless trigger →
  n8n webhook → any of n8n's 400 nodes → writes back via inbound webhook or
  REST token. Power users get n8n; the platform stays self-contained. The
  worked recipe lives in [docs/INTEGRATIONS.md](INTEGRATIONS.md).

  Both primitives already existed (outbound `webhook` action, inbound
  per-table webhooks with their own e2e coverage in
  `inbound-hooks.spec.ts`) — what this closed was the actual gap: inbound
  webhooks had **no maker-facing UI at all**. The only way to mint one was
  to call `POST .../inbound-hook` directly, which is not how a maker wiring
  up n8n works. The schema panel now has an **Inbound webhook** section
  (map incoming JSON keys to fields, pick a match field, mint/rotate/revoke
  — the same shape as the existing public create link), covered by a new
  `inbound-hooks-ui.spec.ts` that drives the panel through a real browser
  and confirms the URL it shows actually works. No published
  `n8n-nodes-simitless` community node exists — INTEGRATIONS.md says so
  rather than implying one does.
- **Visual editor** (legacy parity — the legacy steps editor was itself
  unfinished): a canvas/steps UI over trigger → action chains, rendering
  each step's plugin config editor; the M36 NL→workflow drafter plugs in as
  "draft, then refine visually".

  ✅ **The step editor's forms are plugin-driven.** `WorkflowFlowchart` had
  its trigger and action pickers, and every per-step field, hard-coded to
  the four built-ins of each — so `configFields` (M44 P1) existed on the wire
  and nothing read it: an installed third-party action was dispatchable and
  savable, but invisible in the editor. Both pickers and every field now
  render from `GET /meta/workflow-actions`/`workflow-triggers`, generically
  by the field's `kind` (`type`/`field`/`template`/`record`/`url`/`cron`) —
  a shared `ConfigFieldControl`, used by both the trigger controls and the
  action step editor. Caught a second gap while building it: `data` (the
  `{fieldId: template}` map createEntry/updateEntry take) was declared
  `kind: "template"`, the same as a single-string field like `ai.prompt` —
  harmless while both were hard-coded editors, but a generic renderer needs
  the distinction, so `record` (declared, unused until now) is now the real
  kind for a whole-map field.

  ✅ **The vertical chain now runs on a react-flow canvas.** `WorkflowFlowchart`
  kept its exact interaction model — click a step to edit inline, "+" to
  insert, ↑↓ to reorder — since the engine only ever runs a strictly linear
  chain (no branching/DAG), so a general graph-layout library bought nothing.
  What changed is the host: trigger/insert/action/end nodes render on an
  `@xyflow/react` canvas with pan and zoom, each node's on-screen height
  measured live (`ResizeObserver`) to compute the next node's Y position,
  rather than a fixed-height guess. Free-form drag-to-reorder is deliberately
  out of scope — the ↑↓ buttons already do that job unambiguously, and
  letting a maker drop a step at an arbitrary Y coordinate would just have to
  be snapped back onto the linear chain anyway. One real gotcha, since it'll
  bite the next person to add an interactive custom react-flow node in this
  codebase: react-flow sets `pointer-events: none` on a node's DOM wrapper
  whenever the node is neither `selectable` nor `draggable` nor given an
  `onClick` (its rationale: a non-interactive node shouldn't swallow clicks
  meant for the pan/zoom pane beneath it) — exactly the flags this canvas
  sets, since dragging/selecting nodes isn't part of the design. Every node
  here is full of real buttons and selects, so each one's `style` explicitly
  overrides `pointerEvents: "all"` back on, the same fix react-flow's own
  docs give for interactive content inside an `<EdgeLabelRenderer>`. The
  route (`/w/:workspaceId/a/:appId/workflows`) is lazy-loaded
  (`lazyRouteComponent`, mirroring the M40 dashboards route's ECharts split)
  so `@xyflow/react` never lands in the main bundle for a workspace that
  never opens Workflows. The n8n bridge above is done too.

## M57 — Guided workflow wizards (legacy workflows, re-read from source) — ✅ P1+P2 shipped

_From the 2026-07 legacy source review ([LEGACY-COVERAGE.md](LEGACY-COVERAGE.md)
§4). Legacy "workflows" were **human-guided wizards** — a person is walked
through an ordered sequence of forms — not automations. Only the `manual`
trigger and `create`/`edit` steps were ever live. The new automation engine
already exceeds everything legacy shipped; this milestone builds the part that
never got re-created._

**Shipped (P1):** `wizards` + `wizard_runs` tables (migration 0026);
create/edit steps with silent creates, per-step field selection and prefill
wiring (`def` literals / `prev` copies from an earlier step's record);
definition-time validation (unique step ids, edit targets must be earlier
create steps of the same type); run journal with strict in-order advance
(records go through the ordinary entry routes — single enforcement point —
and advance verifies existence + type before journalling); cancel keeps the
position; viewers can't start; runner + steps editor in the Workflows page
(welcome → stepper on EntryFormPanel → exit text); pure-logic unit tests +
an e2e spec over the full flow. Resume-from-runs-list shipped in the P2
follow-up: a per-wizard Runs panel (status, kept position, records
touched, timestamps) where active runs reopen at their position and
cancelled runs re-activate first via `POST …/runs/:id/resume`
(cancelled-only, viewer-refused — done runs stay done).

**✅ P2 shipped, all three items:**

- **The M45 visual editor renders wizards.** `WizardEditor`'s hand-rolled
  `<ul>` of `StepEditor` rows moved onto the same `@xyflow/react` canvas M45
  built for workflows — new `wizard-start`/`wizard-step`/`wizard-end` node
  types (plus the shared `insert` node, now factored into
  `flowCanvasKit.tsx` alongside `useReportedHeight`/`useMeasuredHeights`,
  since two canvases now need the same linear-chain layout machinery). A
  strict improvement, not just a reskin: the old list editor had no
  reordering at all; the canvas gets the same ↑↓ buttons `WorkflowFlowchart`
  already had.
- **A `notify` step kind** — a templated email (`{{fieldId}}`, resolved
  server-side against every record the run has produced so far, later
  steps winning a field-id collision), sent via the same `sendMail()`
  every other transactional email uses. No form is shown; like a silent
  create step, it fires automatically the moment it's reached. It's
  server-executed rather than client-reported like create/edit — there's no
  client-produced record to verify, so the `/advance` route resolves the
  template and sends *before* journalling, and a failed send (502) leaves
  the run on the same step rather than journalling a lie. Deliberately not
  built as a `WorkflowActionPlugin` (M44's own `email-action` is still an
  open item, unrelated) — a wizard step's execution model (client-reported,
  server-verified) is different enough from the workflow engine's
  (server-dispatched by kind) that sharing the plugin registry would have
  meant bridging two different trust models for one field.
- **Per-wizard start/cancel restriction.** Two new workspace-wide
  capabilities, `wizard.start`/`wizard.cancel` (M56), replace the old ad-hoc
  `role === "viewer"` checks on start/resume — and, closing a real gap the
  ad-hoc checks never covered, give *cancel* an explicit check for the first
  time (previously enforced only incidentally by `requireWorkspaceMember`'s
  blanket "viewers are read-only" rule, with no room for a custom role to
  grant *just* wizard access without also granting general data-write
  capabilities). Layered under that floor, a per-wizard `restrictedTo`
  allow-list (migration 0032) mirrors `applications.restricted_to` (M26)
  exactly: NULL = every member with the capability, an array narrows that to
  specific users (+ admins, who always bypass) — the M56 capability system
  itself is workspace-wide only, so "per-wizard" needed this second,
  resource-scoped layer on top, which `requireWizardAccess` (`auth/
  wizardAccess.ts`) enforces after the capability check.

Spec references: `legacy/simitless-pro/src/imports/tools/workflowConfig.js`,
`imports/workflow/` (runner, `workflow_run` collection).

- **Definition**: a wizard = welcome text → ordered steps → exit text. Step
  kinds v1: `create` (fill a new record of type X; optional `silent` auto-run
  with defaults) and `edit` (edit fields of a record chosen or produced
  earlier). Each step declares which fields it shows.
- **Variable wiring** (the clever part of the legacy model): a step input can
  come from the wizard defaults (`src: def`) or a previous step's output
  (`src: prev`); legacy also had sibling constraints
  (`requireMatchSiblingInherited`, `requireSiblingSet`) and helpers
  (`getFromEarlierSteps`, `getLastDefinedValue`) — port the semantics, not the
  code.
- **Validation gate**: "validate to next step" — the step's record must pass
  uniqueness/constraint validation before advancing (reuse the entry
  validation pipeline).
- **Run journal**: a `workflow_runs` row per execution — `execOrder[]`,
  per-step output (created/edited entry ids), done/doneBy timestamps;
  cancelling keeps the current position so a run can resume.
- **Rights**: view/start/cancel per wizard (M56 capabilities).
- UI: a "Run" button per wizard; full-screen stepper rendering the normal
  entry form scoped to the step's fields. The M45 visual editor renders
  wizards and automations side by side.

## M58 — Per-record multilingual content — ✅ P1 shipped

_Legacy stored translatable **data** as `i18n.<lang>.<field>` on each record,
with a resolution chain (requested lang → app default → any) and a separate
"editing language" switch + per-field completeness colouring
(green/amber/red). The new platform translates the UI (12 locales) but data
had no language dimension._

Spec references: `legacy/simitless-pro/src/imports/db/` (i18n resolution),
`components/client/translationSwitch.js`, `tools/client/validationColors/`.

**Shipped (P1):** sibling `entries.i18n` jsonb (migration 0027, lang →
fieldId → value) so filters/search/formulas over the default-language `data`
are untouched; `config.i18n: true` marks a field translatable (schema-panel
checkbox on text-family kinds); app declares `config.contentLangs` (chips in
app settings). Writes validate patch semantics (declared langs only,
translatable fields only, values through the field's own validator, null
clears) and obey field write-ACL; reads scrub translations with the same
field read-ACL as data. Entry page: Translations section with per-language
tabs + completeness colouring (green/amber/grey) and default-fallback hints.
Public open pages resolve `?lang=` server-side (declared langs only, blank
translations fall back) and the open-app meta reports `contentLangs` for a
visitor switcher. Unit tests (merge/resolve/scrub) + e2e (store/patch/clear,
refusals, public resolution, ACL scrub). The public page's visitor-facing
language switcher shipped with the B25 follow-up: a pill row on open apps
(shown only when the app declares content languages), explicit choice >
`?lang=` in the URL > the UI language when declared; the choice is written
back to `?lang=` so links stay shareable. Two P2 follow-ups shipped:
exports append one "Field (lang)" column per translatable field and
declared language (ACL-scrubbed; blanks stay blank); select-family
fields may carry `config.optionLabels[lang][value]` (edited per
language next to the field in the schema panel) and the public read path
displays stored values as their translated labels — display-only, stored
values and the submit form keep the default-language options. **The
translated tsvector shipped 2026-08-14** — beyond legacy, which never
searched translations: the per-row generated vector now concatenates
`data`'s and `i18n`'s (`simple` config is already language-agnostic, so
one combined column and one GIN index rather than a second of each), so
⌘K, the in-table q and the relation picker all find a record by a word
that exists only in its French title. Existing schemas are rebuilt by
data migration 0038, rehearsed against a real database in
`searchI18nMigration.test.ts` — including the before-state, since a
fresh schema replays the migration over zero tables and would never
exercise the drop-and-readd path production takes. The ACL rule keeps
holding in both directions: ⌘K's oracle suppression now reads scrubbed
translations too (a record found by its readable French title must not
be suppressed as a false hidden-field match), and the in-table degraded
path for roles with hidden fields matches each readable field's
translations via a bound jsonpath — so a hidden field's translation is
not a searchable side channel, pinned by `record-i18n.spec.ts`. **The
portal language preference shipped 2026-08-15, closing M58's last open
line.** It lives on the app grant, not the account — content languages
are declared per app, so "my language" is an answer per portal: the same
person can read one supplier's portal in French and another's in Welsh.
The server re-resolves it on every read (explicit `?lang=` > stored
preference > default, with `""` meaning "the default, out loud" so a
shared link shows what its sender saw), re-validated against what the
app declares NOW — a maker withdrawing a language must not leave stale
preferences half-applying it. `toWire` gained the `lang` option to do
the resolving at the wire boundary, and its ordering test caught a live
leak on the first run: `resolveEntryData` writes every translated key
into the map, so handing it unscrubbed i18n **resurrected a hidden field
out of its translation** — including on the open surface, where an
anonymous `?lang=` read had been receiving admin-only fields' French
values since the option-label follow-up shipped. Both call sites now
scrub the translations with the same rule as the data, pinned by
`wire.test.ts` and `portal.spec.ts`.

## M59 — Field-kind conversion (data migration) — ✅ shipped

_Legacy `data/dataMigration/` shipped an N×N converter matrix over ~20 storage
kinds with per-conversion args (number format, join separator, radix, cutOff)
and lossy-conversion warnings. Before this, changing a field's kind kept raw
values uninterpreted._

Spec references: `legacy/simitless-pro/src/imports/data/dataMigration/`.

**Shipped:** `POST types/:id/convert` — dry-run preview (counts +
before/after samples) then a batched sweep (500/batch, per-row history via
the hash-chained audit log) that flips the kind only after the data is
converted. No hand-written N×N table: keep the value if the target kind
validates it as-is, else round-trip source `toText` → target `deserialize` →
validate; anything else is dropped and *counted as lossy up front* (the UI
requires a confirmation when drops > 0). Computed, file and reference kinds
are excluded on both sides (their values aren't plain data). Generic config
(required/unique/readOnly/acl/default) survives; kind-specific config is
reset. Converting **into a select-family kind seeds its options list from the
data** (distinct values, capped at 100, split per item for multi-valued
kinds) — without this, a fresh select config has no options and every value
would drop. Schema-panel UI: kind picker → Preview → Convert (preview shows
the seeded options). Unit tests over the conversion matrix + an e2e spec
(lossy text→number, text→select seeding, dry-run isolation, refusals).
Per-conversion args shipped in the P2 follow-up (legacy format/joint/
radix): comma-decimal numbers incl. thousands separators, a custom list
separator normalised before parsing, and whole-number radix (2–36,
round-trip-verified so out-of-base digits never mis-parse) — applied
between the source's `toText` and the target's parser, offered
contextually in the converter UI (numeric targets get comma-decimals +
radix, list targets get the separator) and honoured by both the dry-run
preview and the option seeding.

**Still open: converting file fields — and the reason turned out to be bigger
than M59.** Reading the code to build it found that *nothing in this platform
ever deleted an uploaded object*: `StorageDriver` had `put` and `presignGet`
and no `remove`, so purging a workspace dropped its rows and left every file
where it was, forever. A cost problem and a retention problem — a workspace
deleted at somebody's request left their files on disk — quite apart from
blocking this converter.

**Both shipped 2026-08-07.** The primitive is mark-and-sweep (see "Orphaned
storage objects" below), and the converter now sits on it: a file field
converts **away** and its objects are marked, which is the effect legacy got
by deleting inline.

**One direction only, and that is a decision.** `toText` on a file gives its
name, which is a reasonable thing to keep as text; no amount of text becomes
an uploaded object, so converting *into* a file kind is refused. That splits
the old `UNCONVERTIBLE_KINDS` in two: computed and reference kinds stay
excluded both ways (their values are not plain data), file kinds are
source-only.

## Orphaned storage objects — ✅ shipped (2026-08-07)

`orphan_objects` (control migration `0034`) records a storage key whose owning
row is gone; the nightly retention pass deletes them. **Mark-and-sweep rather
than deleting inline**, for two reasons pulling the same way: a delete
somebody asked for must not fail because object storage is briefly
unreachable — the row is theirs to lose, the cleanup is ours to retry — and a
mistake in the *marking* stays recoverable while the rows are still there,
where an inline delete would already have happened.

Four things worth keeping:

- **The grace period is a correctness rule, not a tuning knob.** A deleted
  record can be rolled back from `entries_history`; a restored row pointing at
  files deleted the same second would be worse than the leak this fixes.
  `ORPHAN_GRACE_DAYS` (7) is how long an object waits.
- **No foreign key to `workspaces`.** The commonest reason to mark an object
  is that its workspace is being purged, and a cascading FK would delete the
  very rows recording what to clean up.
- **`storageKeyOf` refuses rather than guesses.** It is the one function here
  that can destroy data, so it recognises only the two URL shapes `put`
  actually writes, anchored end to end, and re-checks the segments *after*
  percent-decoding — `%2e%2e` passes any pattern written against the raw
  string and is `..` by the time it reaches a filesystem. Anything else is
  "not ours to delete". The local driver then re-checks that the resolved path
  is under the uploads root: checking twice on a delete path costs nothing.
- **Marking never throws**, the rule `logAction` already follows — a failed
  bookkeeping write must not fail the delete it describes. The worst case is
  an orphaned file, which is precisely the state everything was in before.

The sweep rides the existing nightly retention job rather than a cron of its
own (same kind of work; a second scheduler is a second thing to notice has
stopped), but is **not** opt-in the way the retention windows are: leaving
deleted files on disk forever was a bug, not a policy somebody chose.

**Wired:** record deletion and its cascade, bulk delete, app purge, workspace
purge, and M59's file-field conversion.

The two purges differ, and the difference is forced. A **workspace** purge
marks one `<workspaceId>/` **prefix**: it happens while the rows naming those
files are being dropped, so enumerating them would mean reading what is about
to cease to exist — and both drivers already keep a workspace's objects under
that one prefix. An **app** purge reads the urls out of the tables first —
but only from tables that actually hold a file field, which is why an app
with no uploads pays nothing.

Files are foldered per app now (below), so `<ws>/<app>/` names an app's
objects and the row scan *looks* replaceable by a second prefix mark. It is
not, and the reason is `orphanVerdict`: a prefix is deleted unconditionally,
which is safe only because the one thing minting prefixes is a workspace being
destroyed — nothing survives that could still reference them. An app's
workspace lives on, and a url copied into another app (an import, an API
client) would be deleted out from under a record still showing it. The scan
marks keys, and the sweep re-checks each against the live set.

`removePrefix` is the driver's second delete primitive: `rm -r` under the
uploads root locally, and a paged list-then-delete on S3 (paged because a
workspace can hold more than one page of objects, and a partial listing would
leave the rest behind silently). Both refuse a prefix that resolves to the
uploads root itself — an empty or malformed prefix must never become "delete
every workspace's files".

## Foldered file storage — ✅ shipped (2026-08-08)

Uploads were flat: `<workspaceId>/<uuid>-<original name>`, one directory per
workspace holding every object it ever had. The key said nothing about what a
file was or what it belonged to, so "how much is this app storing", "export
everything under this table" and "what is this?" were all questions about the
filesystem that only the database could answer. Done now, deliberately, while
there was no production data — flattening a tree later is trivial, rebuilding
one from flat keys is not.

```
<workspaceId>/<appId>/<typeId>/<name>-<8 hex>.<ext>   a record's file
<workspaceId>/<appId>/<name>-<8 hex>.<ext>            an app's own asset
<workspaceId>/<name>-<8 hex>.<ext>                    a workspace asset
```

Four decisions worth keeping:

- **The record id is not in the path**, and this is the one place the shape
  falls short of what you would draw on a whiteboard. A file is uploaded from a
  form *before* the record is saved — on a create there is no entry id yet. The
  only way to get one in is a staging area plus a move once the record lands,
  which changes the stored URL after the fact, and stored URLs are already
  embedded in rich-text bodies, exports, notifications and share pages by then.
  The rewrite pass over all of those is a far bigger risk than the tidiness
  buys. So the table is as deep as it goes, and the random suffix — not the
  entry id — is what keeps two uploads of `scan.pdf` apart.
- **Depth varies rather than padding.** An app icon has no table and a
  workspace icon has no app; a placeholder segment would put a lie in the path
  to buy a fixed depth that nothing needs. `<ws>/<app>/` already covers an
  app's own assets and all of its tables.
- **The uploader's name survives, standardised.** Folding to lowercase ASCII
  with one separator (`Facture n°3 (final).pdf` → `facture-n-3-final-…pdf`)
  is what makes a bucket listing or a restored directory legible at all — and
  it removes the percent-encoding the old names needed in every URL they
  appeared in. Accents fold rather than drop, so `Résumé` is `resume`, not
  `r-sum`. A name with no ASCII in it falls back to `file`; the suffix still
  makes it unique.
- **The parser stayed narrow and grew a loop.** `storageKeyPartsOf` now
  accepts one to three segments below the workspace, decodes **per segment**
  before checking it (a `%2f` decoded before the split would invent a folder
  boundary), and still refuses everything else. A property test closes the
  circle: whatever a user names a file, the key built from it must be one the
  parser reads back — otherwise the object could never be deleted.

The flat shape is still read and still deletable, because URLs written under it
name real objects. Nothing produces it any more and there is no migration:
old objects keep their old keys, which is exactly what "the parser accepts
both" is for.

## M62 — Typed field values (`defineFieldType`) + data quality

_Two halves of one idea, designed together in
[DESIGN-FIELD-TYPES.md](DESIGN-FIELD-TYPES.md) (decisions in §10, settled
2026-07-28). Legacy predates TypeScript; this platform has it and currently
throws it away at the field boundary — `FieldValue = unknown`, `FieldConfig`
carries an index signature, and there are 41 hand-written runtime narrowings
across the plugins._

### Shipped ahead of the rest: the formula catalogue

Independent of M61 — it lives entirely inside `field-calculation` and never
touches the record-data path — so it went first.

All 286 callable names now declare argument types, arity and a return type in
`signatures.ts`, in a compact spelling (`"text, number? -> text"`) that fails
the build on a typo. The evaluator enforces them: arity everywhere including
the lazy special forms, argument types wherever coercion would otherwise invent
an answer, and results against what was declared. `returnTypeOf()` reads a
formula's type from its root, which is what `resultKind` is derived from.
Plugin-contributed functions may declare a signature and get the same checks.

Leniency is unchanged and deliberately so — `sum("3", 4)` is still 7, and a
blank cell is never a type error. What changed is that `round("abc")` says so
instead of answering 0.

### P1 — the declaration

Each kind declares its value schema, its config schema and its hooks in one
`defineFieldType` call; both types are **inferred** from the schemas, so a
plugin author writes no annotations and a mistyped config key becomes a
compile error instead of a silent `unknown`. Three declaration forms, because
not every kind can name its type (design §3b): fixed, config-derived, and
**reference-derived** for kinds whose value comes from another field — those
pin the resolved kind into their config so the dependency is recorded rather
than implied. The third form turned out **not** to be needed by
`field-calculation`, its presumed customer: a formula is maker-editable, so
parsing stored values against its inferred result kind would blank a column on
every read the moment the formula changed. `resultKindOf` is exported as
advisory metadata instead, and the form waits for a kind whose value is
*supplied* against another field's type.

**Where it stands:** `defineFieldType` has shipped with the fixed and
config-derived forms, and all 28 plugins (56 kinds) are on it. Three
rules came out of the doing and are written up in the design's header: a
refinement belongs in the value schema unless `normalize` is what makes it
true; membership of a maker-editable options list is a rule rather than a
shape — deriving the schema from that list would blank stored values on every
read the moment an option is deleted; and a constraint belongs in the schema
only when a value violating it should read as absent *everywhere*, which is why
the object kinds keep theirs as rules and read through a looser schema than
they write. Parsing the config before every hook also fixed a reachable 500:
`options` could arrive as a string and `namedselect` called `.map` on it inside
`validate`.

`Cell` (`{ kind, value }`) **replaces** the raw value on the host's data paths
rather than sitting beside it. That is the same sweep as M61's §9b refactor,
so this is sequenced **after** it — two rewrites of the record-data path in
flight at once is how silent mistakes happen. Then one plugin per commit; the
registry holds old-style and new-style plugins side by side during the
transition.

The OpenAPI document gains a component per kind and a discriminated `Cell`
(design §6), so consumers get a real tagged union. The components have shipped —
56 value and 56 config schemas, `EntryData` on the entry endpoints and
`FieldConfig` on the type endpoints, 117 named schemas where there was one. The
discriminator has not, and the reason sharpened the case for the sweep: with no
`kind` on the wire the union has to be `anyOf`, because 56 kinds share only 22
distinct value shapes and a `oneOf` would reject every value the API serves. A per-app generated client
is explicitly **out of scope** — the platform does not generate per-app UIs or
SDKs, and that limitation is accepted.

### P2 — data quality, surfaced in the table

Typing the values makes it possible to *know* a stored value is wrong; this
half is what a user does about it. When a maker edits a field's config, values
that no longer validate are ~~**migrated where possible**~~ — see the
correction below — and where migration cannot preserve meaning, the value is
**marked, not dropped and not thrown at the reader**.

**Correction (2026-08-01): "migrated where possible" has no customers for a
config change.** The claim was that the M59 conversion machinery, which does
migrate on a *kind* change, extends to a config change. Run against one it
answers "not possible" every time, and that is structural rather than a gap in
the plugins. Measured across the realistic edits — an option removed or
renamed, a rating max lowered, slider bounds narrowed, a `maxLength` added,
`maxTags` lowered — every edit that strands a value reports no migration; the
ones that migrate cleanly are the ones where nothing was stranded.

The reason is worth writing down: a **kind** change bridges two representations
of the same fact, so `toText` and `deserialize` translate between them (`"42"`
↔ `42`). A **config** change narrows what is acceptable *without saying what the
value should become instead*. Deleting "draft" from a dropdown does not say
which remaining option that record meant, and nothing but the person editing
the field could know.

So the platform does the other half of the sentence — mark, don't drop — and
adds what was actually missing: **the maker is told what an edit will strand
before they save it**, with an example, and told plainly that nothing is
deleted.

**Where it stands: P2 is built.** `GET /entries/issues?typeId=…` answers with
issues grouped **per field and per rule** plus the record ids to jump to, and
the table carries the quiet indicator — a chip that appears only when there is
something to say, opening to one line per rule, each of which narrows the table
to the records that break it.

The narrowing goes through the ordinary list route (`?ids=`) rather than the
filter machinery, and that is forced rather than chosen: validity is a plugin
predicate, so "records with issues" cannot be a filter condition. Going through
the list pipeline is what keeps the ACL, the paging and the cell wrapping right
without restating any of them.

Two things it settled. **Validity cannot be a SQL predicate** — `plugin.validate`
runs arbitrary code against the config — so this is a scan, and a scan behind a
number rendered on every view has to be bounded. Measured end to end on a
50k-row table with five fields: 48–105 ms for the 10,000-row cap, 228–309 ms
for the whole table, roughly linear at ~5 µs a row. At 2M rows an unbounded
sweep would be ~10 s. Postgres is not the bottleneck — `count(*)` over the same
rows is 7 ms; it is transferring and parsing 43 MB of JSONB. Past the cap the
answer is a lower bound and says so, exactly as `boundedCount` does.

**The report is a read, so it obeys read rules.** Fields are narrowed by the
field ACL and rows by row-level security before the scan: "your hidden salary
column has 37 bad values" is a disclosure about the data, not just the schema.

Shape of the feature:

- an **issue count beside the table** — a quiet indicator, not a modal
- a **filter in the table header** — "records with issues", so the existing
  filter/search/sort machinery is the browsing UI rather than a new screen
- issues listed **per field and per rule**, so "37 records have an invalid
  email" is one line rather than 37
- fixes applied with **tools that already exist**: filter to the issue, then
  bulk edit, convert, or clear

Reads must never throw: `Cell` gets an invalid member carrying the raw value
and the reason, so a bad value degrades its own cell and nothing else. Same
lesson as the numeric-cast 500 fixed in #137 — one unparseable row must not
take down the request.

**Why it belongs with P1:** an invalid-value report is only as good as the
definition of valid, and today there isn't one. P1 writes the definitions down;
P2 is what makes them worth having to someone who is not a programmer.

## The selection lift — one ticked set, shared by every view — ✅ shipped (2026-08-07)

_Closes the SDK gap recorded three times over (B32's folder tiles, B32's
discussion composer, B18's Stats follow-up): `ViewProps` had no selection API._

**The bug was where the state lived.** `selected` was `useState` inside
`EntriesTable`. Everything downstream of that followed: a gallery could not
draw a tick because it had nothing to read; the Stats panel, which renders one
level up in `EntriesArea`, could not answer "what do these four add up to?"
because the ticks were one level down; and switching display type dropped the
selection on the floor, because switching display type unmounts the table.

None of those are three bugs. They are one placement error seen from three
directions, and the fix is to put the selection where it belongs: **a selection
is a property of the records, not of the thing drawing them.** It now lives in
`EntriesArea`.

**What that buys, concretely.** Ticks survive a switch from table to gallery
and back. Statistics describe the ticked records when any are ticked — the
panel says so, and offers "Describe all" to step back out. The bulk bar renders
over a plugin view too, so a tick in a card view is actionable rather than
decorative.

**What deliberately did not change.**

- *Filter-to-selection stays a table concern.* Narrowing to an id list is
  something a paged table can do; a kanban grouped by status or a calendar laid
  out by date cannot honour it. `BulkBar` takes the toggle as optional and
  omits the button when the surface can't narrow, rather than offering a button
  that does nothing.
- *The two entry queries stay separate.* `EntriesTable` reads its own page with
  its own sort and search; `EntriesArea` reads the resolved set for views and
  Stats. Merging them is a bigger change with its own failure modes, and the
  lift did not need it.
- *A sub-table keeps its own ticks.* `EntriesTable` takes the selection as an
  optional pair of props and falls back to local state, which is what an
  `EntryDetail` sub-table gets — those ticks belong to that one nested list.

**Two resets, both deliberate.** The selection clears when a *perspective* is
applied (it brings its own filters, so the record set changes wholesale — the
table used to be remounted here, which had the same effect) and when the maker
picks a different table in the nav. That second one is a hazard the lift
created: `AppPage` swaps the `table` prop instead of remounting, so without an
explicit reset a bulk delete would have fired against ids from the table you
just left. It is adjusted during render rather than in an effect, so no frame
draws a bulk bar over records that are no longer on screen.

**A selection can reach past what a view loaded** — select-all-matching returns
every matching id while the view holds one page. Stats therefore describes the
intersection and *says* it is doing so ("of 2,000 — the rest are on other
pages") rather than presenting a smaller number as the whole answer. The rules
live in `apps/web/src/selection.ts`, pure and unit-tested, so "ticked" means
the same thing in the table, in a plugin view and in the panel.

**Still not ported:** legacy's bulk create-by-upload (drop many files, get one
record each). That is the *other* half of the same SDK gap — a create
affordance — and is untouched here.

## valFilt — cross-field constraints ✅ shipped

_Design note read from the legacy source 2026-08-07; built the same day. The
note asked one question before anything could be queued, and the answer it
argued for is the one that shipped._

**What it is.** `type.valFilt` was an array of `{_id, constFilt, reqFilt}`
(`app/client/edition/appTypeDataConstraints.js`): *if* a record matches
`constFilt`, it must also match `reqFilt`. "If Status is Closed, Closed Date
must not be empty." Both halves are ordinary filter sets, built with the same
filter UI as everything else — the elegant part of the legacy design, and kept.

Here it is `table.config.constraints`, an array of `{id, name?, when?, must,
message?}`. Legacy's bare `constFilt`/`reqFilt` pair beside the array — the
unconditional "every record must match this" — is the same shape with `when`
left out, because an empty filter matches everything on both sides. One form
instead of two that have to be kept in step.

**The question the note asked.** A constraint validates a record on write, when
the record is not in the database yet, and `filters.ts` only knew how to compile
a filter to SQL. Either evaluate in SQL (a round trip per write, against a row
that does not exist, so a CTE over the candidate values) or write an in-memory
evaluator — a second implementation that has to agree with the SQL one about
everything B35 worked out: that `eq` on a bare date means that whole day in the
effective zone, that `gt` on a day means after all of it, that a `startend`
comparison means overlap.

The note's own condition on choosing the second: *"the honest way to do it is to
derive both from one shared per-operator specification and test them against
each other over generated values, rather than writing the evaluator against the
filter UI's semantics and hoping."* That is what `filterOps.ts` is. Every
operator is one entry with two spellings side by side — `sql` and `test` —
`filters.ts` and `evaluateFilter.ts` are both thin walks over it, and
`filterDifferential.test.ts` runs 96 cases twice, once as a `WHERE` clause
against a real Postgres and once in memory, over rows holding what real tables
hold: absent keys, empty strings, text left in a numeric column by an import,
half-filled spans. Mutation-checked in both directions — making an absent value
answer "false" instead of "unknown" breaks 8 cases, dropping the LIKE escaping
breaks 2.

**Three-valued logic, not two.** `NULL` is not `false`. `WHERE NOT (span
overlaps …)` drops a row with no span, so an evaluator that collapses unknown to
false one level too early *accepts* the record the query then refuses to show.
Unknown collapses exactly once, where `WHERE` collapses it.

**Where the two readers cannot agree**, documented at the top of `filterOps.ts`
rather than discovered later: text ordering is the database's collation and JS
is code units (unreachable for instants, which are fixed-width ASCII);
`ILIKE` folds case with the database's ctype; `numeric` is arbitrary precision
and a JS number is a float64; jsonb re-renders what it stores. The differential
suite steers around exactly these, visibly.

**Enforced by every write path**, because `validateEntryData` takes the rules as
a *required* argument. There are eleven ways a record gets written — the API,
the guest form, the portal, a create link, an import, a connector sync, an
inbound webhook, a workflow, a collaborative cell edit, a bulk update, a history
rollback — and a rule that eight of them enforce is not a rule. The compiler now
asks each of them, including the next one somebody adds.

**Cardinality** (`appTypeObjectConstraints`) ships alongside as
`table.config.childCount` on a sub-table, and is deliberately asymmetric: `max`
is enforced on the create that would exceed it, `min` on the **delete** that
would drop below it. Enforcing a floor on create is the tempting reading and is
unimplementable — a record exists before its children do, so "an order needs at
least one line" would refuse every order. Cascades are exempt: a rule about how
many children a parent has says nothing about a parent that is going away. Both
the single and the bulk delete check it, since a rule one path enforces is one
you get around by ticking two boxes.

**Two bugs found on the way**, both 500s reachable through an ordinary filter
because whether a comparison is boolean or numeric is decided by the submitted
value's JSON type rather than the column's kind. `eq` with a boolean operand
compiled to a bare `(data->'k')::boolean`, which Postgres answers with "cannot
cast jsonb string to type boolean" as soon as any scanned row holds a string;
and `contains` built its LIKE pattern unescaped, so `%` and `_` typed into a
search box were wildcards — searching for "50%" returned "50" followed by
anything, and nothing said so.

**Not built:** existing records are not re-checked when a rule is added. A rule
refuses new writes; data that predates it stays as it is, and finding it is what
the filter builder is for — build the rule's inverse as a view. Folding
constraint violations into the M62 issue report is the natural next step and is
one scan away.

## B49 — The autofocus that claimed locks ✅ shipped (2026-08-13)

`realtime-fanout.spec.ts` had been the suite's one intermittent failure since
it was written, and every previous look at it treated it as a flaky *test*:
the timeout went from 10s to 20s, a warm-up request was added for the second
instance's cold start, and the pre-launch sweep listed it as the last red
before launch. It was none of those things. It was reporting a real defect,
in the one way it could.

**What it was.** `useAutofocusRef(enabled = true)` in the plugin SDK defaulted
to focusing. Every field plugin passes the prop straight through
(`useAutofocusRef(autoFocus)`), so a field Input rendered *without* the prop
got `undefined` → the default → focus. Three surfaces render field Inputs
without it: the record form (`EntryFormPanel`), the record detail
(`EntryDetail`) and the public portal form (`PortalPage`). Opening any of
them therefore focused every field in turn as it mounted, and the last one to
mount kept the cursor — which is the page-load focus jump the hook's own
doc comment says never happens, and which `lint/a11y/noAutofocus` exists to
prevent. The one call site that meant it (the formula builder's search box)
now asks for it explicitly.

**Why a lock spec was what caught it.** B44 claims a field's edit lock on
focus. So opening a record to *read* it claimed a lock on its last field, for
the full 30-second TTL, and colleagues saw a 🔒 on a field nobody was typing
in. In the fan-out spec that field was Beta — the field the spec then tries
to lock through the other instance. The route answers a refused claim with
`200 {acquired:false}` (an advisory lock somebody else holds is an answer,
not an error) and publishes nothing, correctly. The spec asserted only
`ok()`, so the refusal passed, and the failure surfaced 20 seconds later as a
missing chip — pointing at the fan-out, which had done nothing wrong. Whether
it failed came down to which of the mount-time acquire/release calls landed
last: three runs on an unmodified tree gave one pass and two failures.

**The fix** is the default, flipped to match native `autoFocus`: an input
that was not asked to take focus does not take it. The form deliberately does
not then autofocus its first field instead — a record is opened to read at
least as often as to edit, and claiming a lock on arrival is exactly the
behaviour being removed.

The spec keeps two new assertions, both about failing in the right place:
that a record just opened holds *no* locks at all, and that the claim under
test returns `acquired: true` rather than merely a 200.

## B47 — Who is working, and taking a field back ✅ shipped (2026-08-12)

B44 bought a real guarantee — nobody's uncommitted work is lost, and no
screen ever says "free" about a field that is about to change — by keeping a
*drafted* field's claim alive until its editor closes rather than until blur.
The bill for that arrives the first time somebody opens a form and goes to
lunch: the claim renews every 20 seconds, the 30-second TTL never fires, and
the field is held until that laptop closes. Nothing in B44 or B46 can end it,
because both are built to describe the situation rather than to intervene.

**The panel** (`WhoIsWorkingPanel`, in app settings, `app.edit`) answers the
question an admin actually has, which is the inverse of the one the avatar
stack answers: not "who else is on my screen" but "somebody is holding a
field I need, and I do not know who or where". One row per person per screen
— their name, a link straight to the record they are on, and the fields they
hold with the seconds left on each — and a Release button on every claim.
It is collapsed by default and polls only while open: it is the one screen
whose data is stale the instant it renders, and a five-second poll behind
every settings visit would be a tax on people not asking the question.

**Both stores were rekeyed to carry the workspace.** A lock key was
`flock:<entryId>:<fieldId>` and a presence place was `<typeId>`, which answer
"what is held on this record" and "who is on this screen" and nothing else.
The listing needs the opposite direction, and no prefix of either key could
give it: a global scan filtered by the app's tables would have been *correct*
— ids are unique — but it reads every tenant's keys to answer one tenant's
question. The ids moved into the keys instead, so both scans are scoped by
construction. No migration: both are TTL'd in tens of seconds, so a deploy
drops whatever claims were in flight, which is what a deploy does to them
anyway.

**The half that is easy to get wrong is the release.** Locks are advisory —
they gate the editor, not the write — so freeing a field without telling its
holder would leave that holder's form sitting on a draft it still intends to
save, and their next Save would land on top of whoever picked the field up.
That is exactly the clobber B44's touched-subset save removed, walked back in
through the admin door. So the release broadcasts the holder, `LockableField`
notices its own claim disappearing (it tracks having *observed* the claim as
its own, since "no holder" is also the state before the first acquire lands),
and the form drops that field's draft back to the stored value and says so in
a notice. The change is lost, visibly and deliberately: that is the honest
outcome when somebody with authority decides the field must be free, and a
silently-kept draft is the dishonest one. A revoked claim is also not renewed
— re-acquiring on the next 20-second tick would simply undo the admin — while
focusing the field again clears it, because that is a fresh and deliberate
intent to take the field.

The force-release is audited (`lock.forceReleased`, with the holder), and the
e2e runs the whole arc in two browsers: a colleague's abandoned draft, the
admin finding and freeing it, the holder's screen disarming, somebody else
committing a value, and the original holder's later Save landing without
touching it.

Deliberately not built: kicking a user out of the workspace from this panel
(that is the members screen, and conflating "free this field" with "revoke
this person" is how an admin does the second while meaning the first), and
any notification to the holder beyond the on-screen notice.

## B46 — Presence: who is on this screen ✅ shipped (2026-08-12)

The visible half of #12. B44 made the editing CLAIM visible — the 🔒 chip on
a field somebody is drafting — which only speaks once two people are already
in the same field. This is the earlier signal: an avatar stack of the people
simply *here*, so a maker knows before they start typing. It grants and
refuses nothing, deliberately: a presence indicator that blocked anything
would be a lock wearing a friendlier face.

**The store** (`modules/presence.ts`) follows the lock stores exactly —
ephemeral, TTL'd, in-memory by default and Redis when configured, which
with B45's fan-out makes an avatar stack correct across instances rather
than showing only the people who happen to share a node. A 45-second TTL
(longer than a lock's, since presence should survive a slow tab rather than
a walk away), a 20-second heartbeat while a screen is open, and an explicit
leave on unmount.

**One trap, caught by a unit test rather than by a user**: a table's place
string is a PREFIX of every record place inside it (`typ_1` vs
`typ_1:rec_1`), so the obvious prefix scan reports everyone reading any
record as viewing the table. The separator before the viewer id is `|`,
which no id contains, and `presence.test.ts` pins exactly that case.

**The place is derived server-side** from access-checked ids — the client
names a `typeId` (and optionally an `entryId`), never a place string — so
presence cannot be turned into a probe for another workspace's rows; the
e2e asserts the 404. Arrival is broadcast only when somebody actually
arrives: publishing on every heartbeat would turn a workspace-wide
invalidation into a 20-second metronome.

The e2e runs two browsers and asserts both halves, appearing and leaving.
Its timeouts are deliberately generous: arrival normally lands in under a
second over the push, but the hook also polls every 30s because a push can
be lost (the dev server's websocket proxy drops one now and then, and a
real deployment can too) — asserting only the push made the spec fail on a
transport artefact rather than on the feature, which is exactly the kind of
flake that teaches people to re-run a suite instead of reading it.

Deliberately not yet: cursor-level presence outside rich text. (Presence on
the record screen was the other one — see B50, below.) **Both are now
settled: B50 built the record screen, and B54 refused the caret and built
what the line was reaching for instead.**

## B63 — The first five minutes of self-hosting ✅ shipped (2026-08-23)

_[POSITION.md](POSITION.md) §2.2 named three gaps that block self-host
adoption and none of them was a feature: no packaged first run, no upgrade
story a stranger trusts, and a backup nobody had rehearsed. `docker-compose.prod.yml`
has been runnable for months — and it asks for a `POSTGRES_PASSWORD`, a
`BETTER_AUTH_SECRET` and a `DOMAIN` before it will start, which is three values
a person evaluating the platform has to invent, in a file they have not read,
before they have seen anything work._

**`scripts/self-host.sh` writes them.** POSIX `sh`, deliberately: a
self-hoster's first command should need Docker and nothing else. Using the
repo's own Node would mean `pnpm install` before `hello world`, which is a
worse first impression than the one being fixed, and it would make the script
useless to somebody who cloned only to run it.

**Never overwriting an existing value is the whole safety property**, and it is
not politeness. `POSTGRES_PASSWORD` is baked into the database volume at first
boot, so regenerating it on a second run produces a stack that cannot
authenticate against its own data — with the data still there, which is the
worst shape a failure can take. Rotating `BETTER_AUTH_SECRET` signs everybody
out and invalidates every pending verification link. Re-running has to be
boring, so `ensure` appends only what is missing, and treats `KEY=` in a
half-finished file as missing rather than as an answer.

The one exception is a setting passed explicitly this run. `--domain` moving a
deployment from `localhost` to a real name is a thing people do, and a flag
that quietly did nothing would be diagnosed as a TLS fault rather than as a
no-op — so `set_value` rewrites it, and the health check reads `DOMAIN` back
out of the file rather than trusting the argument, because those two must
agree.

**`docker info`, not just `docker compose version`.** The CLI answers with
Docker Desktop closed; the daemon does not. Asking now costs a second and the
answer is one sentence, where the same failure five minutes later arrives as a
wall of build output. (This was found here rather than reasoned about: this
sandbox has the Docker CLI and no daemon, so the check fired on its first run.)

**Upgrading is a restart, and that is a property rather than a simplification.**
Migrations run inside the server container *before it listens*, so a healthy
`/api/health` also means "the schema is current" — which is what lets
[SELF-HOSTING.md](SELF-HOSTING.md) §2 be two commands instead of a procedure.
Downgrading is stated as unsupported rather than left ambiguous: an old build
may not understand the schema it finds.

**The backup section is written to be run, not read.** It reads the variables
out of the operator's own `.env`, dumps through the running container so no
local `psql` is needed, and states the restore order (control → data → uploads)
with the reason: the control plane holds the routing table, so a data plane
restored first has nothing pointing at it. It also gives the rehearsal trick —
a second compose project name, so a restore drill cannot collide with the live
volumes. A backup nobody has restored is a hypothesis.

**What this deliberately does not do:**

- **No published image.** The first run still builds from source, which is
  minutes rather than seconds. That is the largest remaining piece of the
  self-host story and it needs a registry and a release process, not a script.
- **No first-run admin wizard.** The first account is an ordinary account;
  platform admin means `ADMIN_EMAILS` and a restart. That is defensible —
  admin is deployment-level and must not be something an account can grant
  itself — and it is still a worse tenth minute than it needs to be. Named in
  POSITION.md rather than quietly left.
- **No secret rotation.** The script writes secrets once and never touches
  them again; rotating one is a documented operation the platform does not
  have yet.

## November audit follow-up — dependencies, the editor, and CI (2026-11-13)

_`pnpm audit` reported 92 findings, 7 of them critical. It now reports 4
moderate ones, none high or critical. Along the way CI, which had not run since
the Actions minutes ran out in August, came back and was found to have drifted
from the repository._

What it decided, beyond "bump the versions":

- **Three kinds of dependency, three rules.** A patched release inside the
  major in use is taken. A fix that exists only in a newer major is taken for
  test-only packages (`vitest`, `happy-dom`) and for those the suite exercises
  (`nodemailer`, `echarts`, the OpenTelemetry bundle). A *transitive* package
  is pinned by a workspace override to the patched floor **within its current
  major, and never across one**: the generated list also wanted `@tiptap/core`
  3, `glob` 14 and `@hono/node-server` 2 under parents written for the old
  major, and forcing that is a side effect of a lockfile, not a decision.
- **`accounts.issuer` is optional again (migration 0055).** Better Auth
  1.7.0–1.7.2 keyed an identity by `(issuer, account_id)` and wrote the column;
  1.7.3 went back to `(provider_id, account_id)` and writes no issuer, so
  0049's `NOT NULL` would have failed every new sign-up on 1.7.20. Relaxed, not
  dropped: nothing reads the column, and keeping it leaves a way back. The
  e2e suite caught it; the unit suite could not have.
- **`xlsx` is vendored, not installed by URL (`vendor/`).** The npm package
  stopped at 0.18.5 (two high advisories); the patched build ships only from
  SheetJS's server. pnpm records no integrity hash for a URL tarball, so a URL
  install would trust whatever the host serves on the day and fail whenever it
  is down. A tarball in the repository is hashed in the lockfile. `exceljs`
  and `read-excel-file` were the alternatives: the first is slower to read and
  a rewrite, the second reads `.xlsx` only. The cost is that `pnpm audit`
  cannot see a vendored package, written down in `vendor/README.md`. Both
  Dockerfiles copy `vendor/` before `pnpm fetch`, which reads a `file:`
  dependency before the source is copied in.
- **TipTap 3 changes the library and not the data.** StarterKit 3 turns on
  `link`, `underline` and `trailingNode`; each would change what is stored, so
  each is held off. `immediatelyRender: false` stops the collaborative editor
  reporting its first sync as a state update during render. The embed insert
  keeps the selection where it was instead of placing it between top-level
  blocks. One console warning is allow-listed in the e2e guard, with its cause:
  `@tiptap/y-tiptap` resets the selection to position 0 on every load, which is
  not inside text on a page that starts with an embed. The `flushSync`
  allowance came out, since its own comment said this upgrade would make it
  unnecessary.
- **A suspended container keeps its disk and loses its processes.** Postgres
  was down at the start of most turns of a cloud session, which read as six
  failing server tests, or as every e2e spec dying in forty milliseconds. A
  `UserPromptSubmit` hook (`.claude/hooks/ensure-db.sh`) starts it when it is
  not running and costs a few milliseconds when it is.
- **CI runs what ships.** Its Postgres was Debian's `postgres:16`; dev and
  production run `postgres:17-alpine`. The two sort text differently (glibc's
  `en_US` ignores punctuation, musl sorts bytes), which `filterOps.ts` already
  documents as an accepted divergence, so `filterDifferential` failed on `-1.5`
  sorting after `1` and said nothing about what ships. The suite was made to
  run on production's database rather than the test being bent. The e2e job
  also gained the `redis-server` the Playwright config has started since
  September, and the CPU-bound OpenAPI test got a limit (60 s, one named
  constant) that a runner compiling the web build beside it can meet.
- **A test that fails for the wrong reason is not evidence.** "Two clients
  editing one field still see each other" failed on every run in the sandbox
  and read as a sync defect. Typed text went to the tab that was not in front
  and never reached the document; `bringToFront()` fixed the test and the
  product was unchanged.

What this deliberately does not do:

- **Four moderate findings stay open** (`@hono/node-server` via the MCP SDK;
  `glob` and `minimatch` via the OpenTelemetry GCP detector). Each waits on a
  release from its parent.
- **No stacked pull requests.** Three changes were opened as a chain, each
  based on the one below. When the bottom one merged and its branch was
  deleted, GitHub closed the next, and the two above it merged into the
  branch beneath them, not into `main`. They are one pull request now.

## September audit — the fix pass (2026-09-26)

_The commercial build (Commercial repo) and the platform underneath it were
audited on 2026-09-25; the audit, with a per-item status, is
`docs/AUDIT-2026-09.md` in the Commercial repo. This is the Platform half of
the first fix pass, on branch `claude/simitless-commercial-audit-pnkbme`._

What it decided, beyond "fix the finding":

- **Sanitise at every door, and again on the way out.** The critical finding
  was stored XSS through the v1 importer, which wrote values without the
  field plugin's `normalize`. Fixing that one door was not enough — changing a
  field's kind turned out to be a second — so every bulk write now goes
  through one helper, `writePaths.test.ts` fails on a write path without it,
  and rich text is sanitised again at render with the same allow-list.
- **Guard the connection, not the URL.** The SSRF guard resolved a name,
  checked it, then let `fetch` resolve it again. Tenant-directed requests now
  go through a small `http`/`https` client whose `lookup` refuses private
  addresses at connect time (undici's equivalent is not importable without a
  new dependency). Operator-configured URLs stay trusted; a tenant URL on a
  private address needs `ALLOW_PRIVATE_TENANT_ENDPOINTS`.
- **A verified address, not a matching one.** Platform admin by
  `ADMIN_EMAILS` now requires the account to have verified that address;
  without SMTP, `pnpm admin:verify` does it and asks the account's password.
  Ordinary sign-in still does not require verification — a deliberate limit,
  because SMTP-less self-hosts and the e2e suite both depend on it.
- **An app id is only meaningful inside its workspace.** The cross-workspace
  listing bug had siblings in perspectives, workflows, dashboards, wizards,
  doc templates, connectors, comments and share tokens; `requireAppAccess`
  now 404s an app outside the workspace (for admins too) and checks any
  `typeId` a request names belongs to the app.
- **One commercial contract, versioned.** `@simitless/plugin-sdk/commercial`
  declares the host context both repos compile against; a module built for
  another major is refused at boot, and a deployment that once had an install
  gate refuses installs if it boots without one.
- **A hop count trusts private peers only.** Fastify 5.12 dropped numeric
  `trustProxy`; `TRUST_PROXY=1` now means one hop, from a private or loopback
  peer, so a client that bypasses the proxy still cannot pick its address.
- **Workspace migrations are a deploy step, and now the deploy runs it.**
  The server keeps migrating only the control plane at boot; the prod compose
  runs a one-shot `migrate` before the server starts. The docs had said the
  opposite.

Left open on purpose, each for its own change: the per-workspace connection
pool (P-A1), the sitemap and scheduler fan-out, a job queue, tiptap 3 and
echarts 6 (the remaining dependency advisories), and replacing `xlsx`.

Full suite: 553/553 in 13.0 min from a fresh database, error log empty.
Unit tests: 2,019 across 25 packages. Baseline before the pass was 545/546 in
21.3 min, run while six fix branches were being built on the same machine; its
one failure was the sitemap spec timing out.

## B180 — Themes ✅ shipped (2027-01-02)

Every app looked like the same app. `brandColor` changed the buttons and the links,
`customCss` changed anything for whoever writes CSS, and there was nothing between the
two. A maker now picks one of twelve ready-made themes, or starts from one and chooses
its colours, borders, corners, depth, spacing and letters, with the app beside them
wearing each choice as it is made.

**A theme is choices and not CSS** (`packages/plugin-sdk/src/theme.ts`). Choices can be
checked; they follow the app into an export, a template or a copy; and they cannot
carry anything but a theme. What they come to is worked out where it is drawn
(`apps/web/src/appTheme.ts`), so a better rule for a border reaches every app that
already has one.

**The main colour is not in the theme.** It is `brandColor`, which was there first. Kept
twice, the two would one day differ. An app that had one keeps it when a theme is taken
off.

**No screen was rewritten.** They are written with Tailwind utilities, which read their
colours, corners, spacing and fonts from CSS variables; a theme is another set of values
for the same variables. What did not go through one has a rule under `.app-theme` in
`styles.css`: borders with no colour of their own take the colour of the text, `rounded`
is written by hand, and the dark mode pass was hex throughout. Each of those now reads
the theme's variable and falls back on the value it had, so an app with no theme looks
as it did.

**The whole page wears it**, not the element that holds the app. Dialogs, menus and the
page's own background are outside that element. So the platform's header is in the app's
colours while the app is open, and back in its own on the workspace's page.

**Every place an app is seen**: its pages, its public page and landing, its portal and
the portal's sign-in card, a shared view, a shared page and a form behind a link. The
last three answered with nothing of the app's settings but one flag; they now also say
what it looks like, which is the brand colour and the theme and nothing else. The
passphrase screen of a public app stays plain: nothing about the app is told before it.

**Text that could not be read is corrected, not refused.** A pale brand colour is meant,
and its links are that colour made darker until they read, 4.5 to 1 on every background
they are drawn on. A unit test tries a few hundred bad combinations, and an end-to-end
test measures the twelve themes on a real screen in both modes.

**Backgrounds have to be light**, and that is refused. Dark mode belongs to the reader
and is worked out from the theme, so a dark background would give them the same answer
twice. The builder makes the colour lighter and says so; the API says why.

**Fonts come with the build.** Six, all under the SIL Open Font Licence, fetched only
when an app wears them. A font service would be told who opens the app.

**The reader's own settings win.** Somebody who asks for more contrast gets borders back
in a theme that has none, so "none" is drawn see-through rather than left out.

Not done: charts and the coloured tags of a record keep their own colours; an app that
is dark for everybody; one theme for a whole workspace; sharing a theme. White on a
mid-tone tag is under 4.5 to 1, with or without a theme, and was before this.

## B179 — Records that are issued, and an invoicing app ✅ shipped (2027-01-02)

The first step of invoicing (ROADMAP B179): numbers with no gaps, records that are
fixed once they are out, credit notes, payments, a document to print. Nothing is sent
to an approved platform yet.

**Issuing is a rule of a table and not a feature of invoices.** A table says which field
holds the number, which the date, how a number starts, and which fields may still change
afterwards. A delivery note or a contract can use it too. A built-in invoice type was
rejected: every business has its own fields on one.

**A record is issued when it has a number.** There is no status beside it, because two
places that say so can disagree.

**The next number is the highest there is, plus one**, read under a lock in the
transaction that writes it. A counter leaves a gap each time a write is refused; counting
the records gives a number twice as soon as one is deleted. Dates go up with the numbers:
not after today, not before the last one issued.

**An issued record is refused everywhere a record can be written**: a form, a cell, a bulk
edit, a workflow, a sync, a portal, a webhook, a vote. It cannot be deleted, the rows of
its nested tables are fixed with it, and a field or table that holds issued values cannot
be removed or converted. An import may bring numbers of its own, since a business that
moves here has invoices already, and the series goes on from the highest.

**Its formulas keep what they came to**, except those the rule leaves open. The address of
a customer who moves must not change last year's invoice; what is left to pay must. A rule
about fields that are fixed is not asked again, or the credit note that used up an invoice
would from then on break "no more than is left of it".

**Lines are one field, not a sub-table.** A sub-table makes a record per line. A quote
copied into an invoice would be a dozen writes that can stop half way, and an invoice's
total a formula over rows saved one at a time. Tax is rounded once for each rate. Formulas
read `getfield({{lines}}, "total")`, `"net"` or `"tax"`.

**One record is made from another by copying into a form.** A list of related records can
say what a new one takes from the record it is on. It opens filled in and is saved by
whoever reads it, which is also how part of a quote is invoiced: remove the other lines.

**A definition now carries the documents its records are printed as**, so that a copied or
restored app can still print an invoice. Their HTML is sanitised when it comes in.

Two faults of every form were found on the way. Leaving a field and coming straight back
could be read as an administrator taking it, which threw the draft away. And a save the
server refused was sent again at once, for as long as the form was open.

Limits. A maker can take the rule off, or restore an earlier configuration; both are in
the configuration history, and this is not a seal that proves nothing was altered. An
administrator who erases a portal customer with their records erases issued ones too.
Reminders are a date somebody fills in, and a PDF is made by printing the document. What
the app prints has not been checked by an accountant (#556). Invoices imported with their
numbers keep the formulas that read other records empty.

## B178 — A record's page, arranged ✅ shipped (2027-01-02)

A record was one column: its fields, then whatever else, one under another. Somebody
who prepares a call reads a company's deals, invoices, contacts and last exchanges at
once, and had to scroll or leave. A maker can now place blocks in up to three columns
and a strip across the top: fields, key figures, the records of another table that
point at this one, nested tables, timeline, comments, history, references.

**Nothing changes until somebody arranges it.** Without a layout the page is what it
was, and one click goes back to it.

**The layout is in the table's config**, so it is exported, copied and put back with
the table. It is read, never trusted: a block whose field or table has since gone is
dropped and the rest is shown. A nested table the layout does not mention is still
drawn beneath, and a fields block that names none takes every field no other block
shows, so what is added later has somewhere to appear.

**The records that point here are not the table screen made small.** That one has a
search, a selection, saved views and an address; six on a page would be six toolbars.
A list here shows, adds and leads on. What is added is linked to this record, and
starts with what the list's filter asks for: something added under "To do" and then
shown elsewhere looks lost.

**Key figures are fields.** Totals over other records are calculations (`backlinks()`),
which a list, a filter and a dashboard can use too. A second way of totalling, only
for this page, was rejected.

**Columns follow the room the page has, not the window**: the same record is read in
a popup.

With it: a multiple link can be filtered on "contains this record"; compact rows are
an option of a list, kept by a saved view; and a form names the records already linked
where it showed the start of their ids.

Limits: no map or chart block, blocks are ordered with arrows and not by dragging, and
while a record is edited its fields are one form above the blocks.

## B177 — Notion, the third service kept in step 🚧 not yet tried on a real account (2027-01-02)

`@simitless/connector-notion` could bring a database in. It can now be kept in step
with one, links between its databases included (B176).

**Nothing is added to Notion's lists of choices.** Written a name it does not know,
Notion adds it to the select's options; a misspelling here would become a choice for
everybody there. So a value that is not one of them is refused, by name. A new choice
is made in Notion.

**An answer cut short is never taken for the whole.** Notion gives twenty-five links of
a relation, and ends a query at ten thousand pages without an error. The rest of a
value is asked for, and a longer table is refused.

**A period is one date here, its start.** When that is changed, the end that was there
stays if it still comes after; otherwise it goes.

**A database can hold several data sources**, each with its own columns. With one,
the database's ID is enough; with several, the message names them and the maker gives
the ID of one. A setting for it was rejected, being empty for nearly everybody.

**Two versions of Notion's interface are used.** Bringing rows in stays on the one it
was written for, which still answers, so nothing changes for whoever uses it.

Limits: text goes as plain text, so a formatted one that is changed here loses its
formatting there; people, files and what Notion works out are only brought in. An
emptied status goes back to Notion's default. Tested against a stand-in written from
Notion's documentation.

## B176 — Links between records are kept in step 🚧 not yet tried on a real account (2027-01-02)

"This contact works at that company" stayed behind when contacts and companies were
both kept in step: a service names records by its own ids, which mean nothing here.

**The other table's own sync is the dictionary.** Each connector already remembers
which record there is which record here (B173), so a link can travel exactly where the
table it leads to is kept in step with the same service as well. Without that a run
refuses to start and says so. Matching the other table by name was rejected: two
companies called the same would be linked at random.

**A link is compared as the part of it both sides can name**, and what only one side
knows is put back whenever that side is written. Without that, a contact linked to a
company not brought in yet would lose it in the service the first time anybody here
added a second one. When the missing company arrives, its link follows at the next run.

**When both sides changed a list of links, both sets are kept**, whoever is preferred.
The cost: a link taken off on one side while another was added on the other comes back.

**A field for one record is left alone when the service has several**, and the run says
so. Choosing one would also have removed the others there.

**HubSpot**: links from contacts, companies, deals and tickets to each other, offered
as columns. Only the difference is written, so a link that stays keeps its label
("Primary") there. A new one is unlabelled. Links to custom objects are not offered.
**Airtable**: a linked-record column works as it is.

Limits: links to people (owners) still do not travel; a link column from a table to
itself works in Airtable and not in HubSpot. HubSpot does not document what it answers
for a record with no links: an error that says there are none is taken for that, and
any other stops the run. Order within a list is not kept.

## B175 — A template that is an app ✅ shipped (2027-01-02)

The sixty-eight templates are tables and fields: whoever makes an app from one is
looking at eleven empty lists. `sales-and-tenders` is the first with views, a
dashboard, formulas and **records**, and it is also the first time the map, the
matrix, the comparison and the revenue plan (B169 to B172) stood in one app.

**Example records travel in the definition, under `entries`, and nothing writes
them there.** An export is an app's configuration, and a file that quietly carried
its records would be a leak with a download button. The key is absent, not empty,
when there are none, so no existing digest changes. They go through the same
normalising, defaults and numbering as any record, and their formulas are worked
out once all of them are in. A thousand at most: this is a demonstration, not a way
to move an app's data, which is what a backup is for.

**Their dates are distances from today** (`@today-30`, `@today+2T09:30`, `@month-1`),
because a demonstration of sales dated last spring shows everything late. `@me` is
whoever makes the app.

**They can be left out**, with a tick in the gallery, for the day it is for real.

**Every template is now checked against the code that installs it**: that it is
accepted, that no field refuses a value, that each link reaches a record of the
right table, and that no view or widget has a filter the server would refuse. Such
a filter shows as a list that never fills and says nothing of why; this template had
two.

What using it as one app turned up, and is fixed here:

- a **number on a dashboard ignored its filters**, and had no way to set any: "late
  invoices" counted them all;
- a number on a dashboard is grouped, and has the currency of what it adds up;
- a **calculation can be shown as an amount** (`currency` in its settings). Only how
  it looks: the stored value is the number it was;
- a **card on a board can say more than its title**, and a board can be made from a
  button select, which is what a stage usually is.

What it turned up and is not: a record's page shows what points at it as names only,
and nothing can be put beside it. That is the next record.

## B174 — HubSpot, the second service kept in step 🚧 not yet tried on a real account (2026-12-31)

`@simitless/connector-hubspot`: contacts, companies, deals, tickets and custom
objects, brought in or kept in step. It was also the test of B173's claim that a
service only moves records. It held but for one thing, and that is now the host's.

**A chosen column has to exist, and that is checked before anything is read.**
HubSpot leaves a property it does not know out of its answer without a word, and
sends `null` for one that is empty. Take the two for the same thing and a property
somebody deletes in HubSpot empties the field here, on every record, at the next
run. So a service may say what columns it has (`columns`), a run refuses to start
on one that is gone or cannot be written, and the plugin itself throws when an
answer lacks what it asked for.

**The same list is what the maker picks from.** A property's internal name is
`firstname` and nobody should have to know. A field named like a property's label
gets it filled in; the rest are offered as one types.

**Values are converted by the property's declared type**, since HubSpot sends text
for all of them: a number, a yes or no, several choices. Choices travel as their
internal value and not their label, which is somebody's to reword; a named choice
field ("value | label") shows them properly.

**A one-way sync asks for the properties the table's fields are named after.** A
contact has hundreds and HubSpot sends only those asked for. `fetchRows` is now
told the table's field names, which spared a setting listing them again.

**The version is in the path**, `2026-09`: supported until March 2028, when this has
to be moved on. The older `v3` paths have no end date and are no longer what
HubSpot documents.

Limits: 20,000 records; owners do not travel, and links do since B176; two people HubSpot has merged leave one record here unlinked until its match
value is met again. Tested against a stand-in written from HubSpot's documentation,
which does not say what a duplicate address is answered with, or what an update's
answer holds (so the plugin reads the record again when a column is missing).

## B173 — A table and a service, kept in step 🚧 the engine and Airtable (2026-12-31)

A connector could bring rows in. A team moving here from another tool, or working
in both, needs the other half: what is changed here goes there, and what is
changed there comes here. It was asked for as one thing for every service, so the
work is split that way.

**The service moves records; the host decides.** A connector plugin may now offer
`twoWay`: read them all, add one, change one. What changed, on which side, who
wins, what is tried again and what is reported is in one place
(`modules/connectors/merge.ts`, pure, and `twoWay.ts`), so the second service is a
page of code and cannot get those wrong in its own way. Airtable is the first.

**What is remembered is what each side held, not what they agreed on.** Services
store things their own way: a number rounded, a space taken off, an unticked box
left out of the answer. Against one agreed value such a side has "changed" on
every run, and the two correct each other for ever. Each side is compared with
itself. The memory is digests, not values: enough to see a change, and no second
copy of somebody's data to outlive the record.

**Only what a run looked at is remembered as agreed.** The answer to an update
carries the whole record, so also an edit somebody made a second ago in a column
the run never touched. Taken for agreed, that edit is lost without a trace.

**No deletion is spread.** A record gone from one side stops being synced and
stays on the other, and is not added again. Spreading deletions was rejected: one
slip, or one empty answer from a service having a bad minute, would become a loss
on both sides.

**Two records are first recognised by a field of the maker's choosing**, which has
to go both ways. It is also what makes a run safe to stop anywhere: a record the
service saved and whose link was never written is met again by that value. So one
with no such value is not sent, and values several records share are left out and
counted, not guessed at.

**When both changed the same field, the setting says who wins**, field by field, and
the service does unless told otherwise: what is overwritten here is in the record's
history, and what is overwritten there may be nowhere.

**The first run can be looked at before it happens.** It writes to somebody's other
system, so there is a preview that reads both sides and writes neither.

**Who may turn it on**: a member who manages connectors *and* can see every record
and field involved. A run acts for nobody and sees everything, so without that a
restricted member could read the rest in the service.

Limits, on purpose: every run reads both sides whole (10,000 Airtable records,
20,000 here), since "changed since" is a different thing in every service and is an
optimisation of this; 200 records are sent per run and the rest follow; links,
people, files and rich text do not travel; a table inside another cannot be synced;
and a change goes out at the next run, not as it is made. If a value is changed in the
service in the second between being read and being written over, ours stands.

Not proven against Airtable itself: the plugin is tested on the requests it makes
and on answers written from Airtable's documentation. That `null` empties a column
is not said there and is the first thing to check with a real base.

Found on the way and fixed on its own: a one-way sync that updated a record emptied
every field the source does not have.

## B172 — A revenue plan is a field ✅ shipped (2026-12-31)

"If ten try it each month and a third stay, what do we make by next summer, and
are we behind?" was answered in a spreadsheet beside the app, and compared with
the invoices by hand.

**A plan is one field of a record**, kind `plan`, and not a page or a widget. A
record that holds one is a scenario, so naming it, copying it, sharing it,
restricting it and seeing who changed it are what records already do. A dashboard
widget was the alternative; its viewers cannot save anything, and its scenarios
would have needed a table of their own.

**It keeps the assumptions and not the result.** The result is worked out where it
is shown (`project.ts`), so the two cannot disagree. What was planned in August is
kept by copying the record, or found in its history.

**A plan starts in a month and stays there.** One that always starts today is
always on target. The months behind it are compared with a table of the reader's
choosing: a date, and an amount summed by month under the reader's own access. The
month that is running is shown and left out of the total, since it would always
look like a shortfall.

**Money is counted twice, on purpose.** *Recurring* is what a month is worth.
*Invoiced* is what arrives: a trial for its length and a year for the year, on the
day it starts. A year already paid when the plan begins is spread, because nothing
says when it renews. Fractions of a customer are kept; rounding each month would
lose most of a small company's growth.

**Not done:** comparing new customers with those who really joined, several plans
on one chart, and reading the assumptions off past records.

## B171 — Answers to a request, side by side ✅ shipped (2026-12-31)

A company asks six suppliers for a price and has until eleven. What it needs at
nine is who has not answered, and at half past ten which answer to take. The
requests, the suppliers and the quotes were all storable; no view put them
together, since every view draws one table.

**The view sits on the answers and is led by the requests.** The table of answers
has the numbers. The request nobody has answered matters most and has no answer
to be found through, so the server lists requests first (`/entries/compare`):
the open ones, nearest deadline first, those without a deadline last.

**Who should answer is a field of the request** (a field of several links to the
suppliers' table). Anybody named there and not heard from is listed as waiting,
with no record; the first thing said about them makes it. Making one record for
each when the request is opened was the alternative, and leaves empty records for
every supplier who was never rung.

**A number is an answer, whatever the state says.** People type the price and
forget the state. The states that also need nothing more, a refusal, are ticked in
the view's settings.

**The best of each column is marked and the rest say how far off they are**, which
is what there is to say on the phone. The lowest is best unless the view says
otherwise. A total over several columns is a calculated field, and compares
like any other.

**The choice is written on the request**, as a link to the answer or to who gave
it. A link to an answer is found by itself; one to a supplier could as well be
the usual supplier, so it has to be picked.

A day as a deadline ends when that day is over where the reader is. An answer the
filter hides is still counted as heard, so its supplier is not chased. Each of the
tables is read under its own rules; under an own-records rule, somebody else's
answer cannot be mentioned, so its supplier is listed as waiting.

At most 100 requests and 5,000 answers, and it says when there is more.

**Not done:** notes of each call in the list (the record has comments and a
timeline), and sending the request for a price from here (B166 does, from the
suppliers' table).

## B170 — A grid of two tables, filled in place ✅ shipped (2026-12-31)

Which supplier has an account open at which site is a question with two tables
on its sides and a third in the middle. Simitless could hold all three and could
only show the third, as a list, and a list of accounts does not say which are
missing.

**The matrix view sits on the table in the middle.** One of its fields goes down,
one across, a third is in each square. A side is a single link or an option
field; several links are refused, because one record would stand in several
squares and changing one would change the rest.

**The headings are every record that could be there, used or not**, so it has a
route of its own (`/entries/matrix`) and does not draw the page of records it was
handed. A square with no record in it can be clicked, and answering makes the
record. "Choose rows by" keeps the rows of one parent, one customer's sites.

**A record the filter leaves out is said to be there.** Drawn as empty, the
square would invite somebody to make it a second time. It comes back without its
value, only that it exists.

**Two records in one square are both shown.** The grid does not forbid it: a
unique rule on the table is what does, and quietly picking one would hide the
mistake.

**What cannot be typed in a square opens in the record's form**: links, files,
rich text. An option, a number, a date, a line of text and a tick are changed
where they stand. A refusal is shown and the square keeps what was typed. A row
or a column can be given one option at once, on the records it already has and the
filter leaves; it does not fill the empty squares, since that could make hundreds
of records in one click.

Each of the three tables is read under its own rules. At most 300 rows by 60
columns, and it says when there is more.

The map asks again when its table changes by a signal the matrix needed as well
(`context.changed`); it used to infer it from the page of records, which is the
same page when the record that changed is on another.

**Not done:** a third side, totals of numbers (the pivot does those), and dragging
a value across squares.

## B169 — A map of everything, and what is near ✅ shipped (2026-12-31)

The map drew the records it was handed, which is one page of them, in one blue.
A map of the first two hundred customers is a wrong map, and it does not say so.

**It asks for its own dots**, all of the table's that pass the filter, as an id, a
label, a point and the value that colours it (`/entries/places`). At most 5,000,
and it says when it stopped there. A page somebody shared has no session to ask
with, so it still draws what it was handed.

**Other tables can be drawn over the first**, each with its own location field and
colours, and ticked on and off: customers by stage with the depots that serve
them. The filter narrows the view's own table only, since it is about that
table's fields. Every table is read under its own rules.

**Dots that would overlap become one with a number.** The grouping is a square
grid of the screen, thirty lines rather than a dependency, and the same records
make the same groups at a zoom however the map was dragged.

**"What is near"** takes a record or any point, and lists what is within so many
kilometres, nearest first, across every table that is ticked. Those distances are
straight lines, and the list says so.

**By road needs a router this deployment names** (`ROUTER_URL`, OSRM's API). It
is empty by default and the button is then absent. OSRM's public server is a
demonstration that asks not to be built on, so writing it in as the default would
put every self-hosted copy on it. The server asks and not the browser: what
leaves is two points and not whose they are.

**Not done:** a route through several stops, and drawing the time it takes to
reach places instead of the distance.

## B168 — A record's timeline ✅ shipped (2026-12-31)

What happened around a customer was in four places on their record: a history
of who changed it, a comment thread, a list of records that point at it, and, for
emails, nowhere. The timeline is one list of all of it, newest first.

**Emails are kept with the record they were about**, in a table of the
workspace's own. `email_log` could not serve: it is the operator's, in the
control database, and does not know which record a message concerned. One row per
record covered, so a grouped email (B166) shows on each of its invoices. A
workflow's refused email is kept too, with the reason, which is what B167 said was
only in the server's log. Emails sent before this are not there. They go when the
record is deleted.

**A linked record is placed by a date its table chooses** (`timelineDate`): one
of its date fields, the day it was added, or not at all. A call logged on Friday
about Tuesday belongs on Tuesday, and a year of calls imported in one morning
would otherwise all sit on that morning.

**Each source is read for one page and merged in the server.** One statement over
all of them would join as many tables as the app has, each with rules of its own;
asked one at a time, each goes through the code its own screen uses. The page
ends at a time *and* an id, because an import gives hundreds of rows one time.

**It shows nobody anything new.** A change to a hidden field is not named, a
table's read rule and own-records rule apply to its rows, and a date field the
reader may not see does not place a record. An email was filled from the record as
its sender saw it, so a reader with any field hidden is told there was one and not
what it said, unless they sent it.

An edit says what each field was and became. Relations, long texts and
passwords are named without their values, and computed fields are left out: the
server moves those with no history row, so the difference would be pinned on
whoever edited the record next.

The section is closed until opened and then stays open from record to record: it
asks every linked table, which is not a cost to put on every record view. History
stays below it, for restoring a version.

**Not done:** replies. Mail that arrives is not read by the platform.

## B167 — A workflow can send an email ✅ shipped (2026-12-31)

`sendEmail` takes an address, a subject and a message, each with `{{field}}`
written as the field reads (a money field with its currency), and may attach the
files of one of the record's fields. With B164 that is "each morning, remind
everybody whose invoice is overdue".

**With the app's own mail server it goes to anybody, as the workflow's author**,
who is the person a reply should reach. **Without one it goes only to people in
the workspace.** The only server left then is the platform's, and a workflow can
send a thousand messages a run on a schedule: on a shared host that puts every
tenant's sending reputation in the hands of any one of them. The rule was put on
the workflow and not on the email from a selection, which a person sends by hand
and a hundred at a time.

One address a message. A list typed into a record would be one message whose
readers all see each other.

**Not done:** grouping, as B166 does for a selection. A run "for each customer"
can write to each, but cannot list that customer's invoices in the message.

## B166 — One email for several records, and files with it ✅ shipped (2026-12-31)

Emailing a selection sent one message per record, so a customer with five
invoices got five, and none of them could carry the invoice.

**Grouped is a choice on the send.** Records are gathered by address, whatever
its capitals. What is between `{{#each}}` and `{{/each}}` is written once per
record; `{{count}}` and `{{sum field}}` speak for all of them. A grouped email
whose body has no such block is refused: it would describe the first record and
say nothing of the others. The repeated and unrepeated parts are filled apart, so
a `{{…}}` typed into a record stays text.

**Files come from two places:** uploaded with the message, for everybody, or
from a file field of each record, for its own address. They are read from
storage when a message's turn comes, 15 MB a message, and all or nothing: a
file that is gone fails that email, by name, and no other. A file field also
accepts a web address; those are refused rather than fetched, which would be a
request made to wherever somebody typed.

A failure in the middle of a batch sent through the platform's server used to
end it with an error and no word of who had been written to. It is now counted
and named, and the rest go.

**Not done:** a document template as a PDF attachment. Templates are printed by
the reader's browser; the server has nothing that makes a PDF.

## B165 — Every way to a record asks what the plain one asks ✅ fixed (2026-12-31)

Bulk edit, bulk delete and bulk email take their ids in the request, and none
of the three asked who was asking. A member held to their own records could
change, delete or email everybody's by naming them; a role refused writing to a
table could bulk-edit it; and an email's `{{field}}` was filled from the whole
record, so a field hidden from a role could be mailed out by it. Each was
reproduced before it was fixed.

They now go through `selectionAccess`: the table's rule refuses the request, the
own-records rule narrows every query over the selection, the write included,
and an email is filled from the record as its sender may see it. A selection
that reaches too far is narrowed rather than refused, and the count in the
answer says how far it went.

**Four more, found by reading the routes that reach a record some other way.**
A record's history was readable by anybody who had its id, and restoring a
snapshot edited a record its editor could not have edited. An import ignored
the table's write rule and its locked fields. And "referenced by" listed the
names of records from tables the reader may not open. Each now asks what the
plain route asks.

A deleted record's history is not shown to a role held to its own records:
nothing is left that says whose it was.

## B164 — A workflow can run for each record that matches ✅ shipped (2026-12-31)

"Every morning, for every overdue invoice" could not be said. A scheduled run
has no record, so its steps had nothing to read, nothing to update and nothing
to ask a condition of. B60 named this as what was still missing.

**The loop is around the workflow, not a step in it.** A trigger that brings no
record of its own (a schedule, a manual run) may carry `each`, a filter over its
table, and the whole chain of steps runs with each matching record in turn as
the triggering record. A loop *step* holding other steps was rejected: it would
nest a shape that is deliberately a flat list, and every step, condition and
placeholder would have to learn which record it now means. This way they all
work as they are, third-party actions included. An event trigger refuses
`each`: it has a record already.

**What is decided when.** The list of records is taken before the first step
runs, because the steps usually make records stop matching, and paging through
a set that shrinks skips every other page. Each record is read again at its
turn and asked the filter again, so one that was paid meanwhile is left alone.

**The guards.** A filter that cannot be read runs for nothing rather than for
the whole table. A run takes on at most 1,000 records, oldest first, and says
in the log when there were more. A workflow whose last run is still going is
skipped, or refused with a 409 when run by hand. A manual run takes on only the
records the person asking may see, as a run on one record does.

**The scan does not wait for it.** It runs one workflow after another, for
every workspace; a thousand webhooks in the middle would hold up everybody
else's schedule. A run by hand answers at once too, with how many records it was
started for.

**Not done:** a step that runs once per row of a related table within one run,
and a run journal; what a step refused is still only in the server's log. Which
records were already dealt with is not remembered either: a workflow should
change what its filter looks at, or it finds them again the next day. A server
stopped part-way does not resume; the next run finds what is left.

## B163 — A total is right whatever wrote the records it adds up ✅ shipped (2026-12-31)

_Found by the same prototype: one of its calculated prices was wrong and
stayed wrong._

**Why.** Two faults in the background pass that works out other records'
formulas after a write.

- **The written record was never worked out again.** It was marked as visited
  from the start, because its save had just computed it. But that was before
  the records it reads had heard of it: a quote measured against the best
  quote was measured against the best one without it.
- **Only the API's create and update ran the pass at all.** A payment that was
  deleted, imported, sent by a webhook, made by a workflow, a portal customer,
  a public form or a connector left its invoice's balance as it was. So did
  one moved to another invoice, for the invoice it left.

**What changed.** The written record can be reached like any other, once, when
something it reads has changed. Every path that writes records calls the
pass, and an update or a delete says what the record held before, so that what
it used to point at is worked out too. A path that writes many passes them
together after the last one, and an app with no such formula costs one query.

**Deliberately not done.**

- **Enrichment and drag-to-reorder do not call it.** A formula that reads
  another record's fetched value or its position still waits for a save.
- **The limits stand:** three hops, 200 dependent records for each write.
- **Nothing already stored is repaired.** Recalculating a table (its own
  button) does that; doing it for every workspace on upgrade would be a long
  write nobody asked for.

## B162 — An invented id is only an id where an id can be ✅ shipped (2026-12-31)

_Found importing a definition written by hand, on the way to checking a
customer's app could be rebuilt here._

**Why.** An imported definition's ids are swapped for real ones by replacing
text in the whole serialised definition. That is right for the ids the
platform mints. It is wrong for the ones the documentation tells an author to
invent, "anything unique in the payload": a table called `tr` turned
`"required":true` into broken JSON and the import answered 500; one called
`cot` turned the field "Nb cotations" into "Nb typ_…ations", and nothing said
so. An AI choosing readable ids is the likeliest author to meet it.

**What changed.** An id under sixteen characters is replaced only as a whole
value, a whole key, a `{{token}}` or a quoted argument; never in a name, a
kind, a choice, or the format's own keys. Longer ids are replaced as before,
and a definition with only those takes the old path untouched.

**Rejected.** *Refusing short ids*: every example in the skill uses them, and
they are what makes a definition readable. *A list of every config key that
holds an id*: plugins add keys, and one missed is a broken relation.

**Left.** An invented id spelled like a plugin's own config key can still
rename that key. It would take an id such as `groupByFieldId`.

## B161 — A filter can say "today" ✅ shipped (2026-12-31)

_Found by checking whether a sales team's own CRM could be rebuilt here. Its
two most-used screens are lists of what is late: overdue invoices, and
prospects whose next message is due._

**Why.** A filter could only name a calendar date, so "overdue" was right on
the day it was written and wrong from the next one. Typing `today` was worse
than a refusal: the comparison is over text and every letter sorts after every
digit, so `lt today` returned the whole table, an invoice due in fourteen
months included, and looked like a filter that worked.

**What changed.**

- **`today`, `yesterday`, `tomorrow`, and `today` plus or minus a number of
  days** are operands on a date, a date & time, an event and a calculation.
  The words are the ones B89 gave a field's default.
- **They are resolved in `planLeaf`,** before anything else looks at the
  operand. That is the one place both readers of a filter pass through, so
  views, dashboards, portals, public pages, record rules and workflow
  conditions all have it, and the SQL and the evaluator cannot disagree about
  which day it is.
- **Whose today** is the rule B35 already set: the field's pinned zone, else
  the zone the question is asked in.
- **The filter builder and a widget's filters pick a day** rather than take
  text, through one control in the SDK. `between` can be built for a date,
  which the single text box never allowed. A widget offered a date the
  operators of text, one of which the server refuses.
- **A word that is not a day is refused** on a date or a date & time, with the
  forms that are accepted. A saved view holding such a word goes from the
  wrong rows to an error, which is the point.
- **An empty calculated date is not before anything.** A formula says "none"
  with an empty string, which sorts before every date, so a finished item was
  overdue for ever.

**Deliberately not done.**

- **Weeks and months** (`this month`). They need a first day of the week and
  a rule for the month before 31 March, and nothing has asked yet.
- **The word is not reserved on text.** `eq "today"` on a text field finds the
  word. On a calculation it means the day, because a formula's type often
  cannot be known; `contains` still finds the word.
- **Calculated values themselves still age.** A formula that calls `today()`
  is stored when its record is saved, and is as old as that save. A filter
  that says `today` over a stored date is how to ask the question instead.
- **The control is in English,** as the whole filter builder is. Translating
  it is one piece of work, not this one's.

## B160 — A guest is told how to keep their work ✅ shipped (2026-12-26)

_Issue 543, found walking through simitless.com as a stranger. B159 went to
#542, claimed first._

**Why.** "Try this template free" works well: a guest session, a workspace,
the app, in about two and a half seconds, with no account. The demo page
promises "claim it later and keep everything", and the app then never said
how:

- the header read "Anonymous" beside "Sign out";
- the claim form was a section of the Account page, reachable only by
  clicking "Anonymous";
- "Sign out" asked nothing. A guest has no address and no password, so
  signing out was the end of the workspace.

A visitor who liked what they built had to guess how to keep it. One who
did not guess could lose it with a single click that looked harmless.

**What changed.**

- **A banner in the signed-in shell, for a guest session only.** It says the
  work is kept once they create an account, and links to the claim form
  (`/account#claim`). That form now carries the id, scrolls into view and has
  the cursor in its first field.
- **Signing out of a guest session asks first.** The question says that the
  workspace cannot be come back to. Saying no leaves everything as it was.
  This uses `window.confirm`, like every other destructive question in the
  app.

**Deliberately not done.**

- **The banner cannot be dismissed.** It is one line. Closing it would hide
  the only way to keep the work from somebody who has not yet understood they
  need it. It goes on its own when the account is claimed, because the
  session stops being a guest's.
- **No claim form in the banner itself.** The Account page's form already
  works, and moving the workspaces over is Better Auth's anonymous-link hook.
  A second form would be a second place for that to break.
- **No expiry warning.** Guest workspaces are not deleted on a timer today,
  so there is nothing true to warn about.

**Tests.** `templates-public.spec.ts` goes from the demo page into a guest
workspace and checks four things:

- the banner shows;
- dismissing the sign-out question keeps the session;
- the banner's link lands on the claim form with the cursor in the email
  field;
- claiming makes the banner and the form go, and the workspace is still
  there.
## B159 — Mail never holds up the request that sends it ✅ shipped (2026-12-26)

_Issue 541, found in the first stranger's walk through simitless.com._

**Why.** On 2026-12-26, ws4 could not reach its SMTP server. Every sign-up,
every sign-in from a new device and every password reset on simitless.com
then took exactly two minutes to answer. The account was created at once,
but the sign-up form showed a disabled button for those two minutes. Hardly
anybody waits that long for a form they have just met.

Two defaults combined:

- **nodemailer's time limits** suit a batch job: two minutes to connect,
  thirty seconds for the greeting, ten minutes of silence on an open socket.
- **The mail was awaited inside the request.** Better Auth's verification,
  reset and magic-link hooks, and the new-device and unusual-sign-in warnings
  (B58, B60), all held the request open until the mail server answered.

**What changed.**

- **The platform's SMTP transport** (`plugins/email-smtp`) connects within
  10 s, gets its greeting within 10 s and allows 30 s of silence. Those are
  defaults: nodemailer merges `SMTP_URL`'s query over them, so a relay that is
  genuinely slow can be given longer without a release.
- **`sendInBackground`** (`modules/email.ts`) sends without making the caller
  wait. The auth hooks and both sign-in warnings use it. A failure is already
  in `email_log`, since `sendMail` records before it throws, and the helper
  adds a line to the server log.

**Why the sign-in mails and not every mail.** Their senders' answers do not
depend on them. "Your account is made", "if that address has an account, a
link is on its way" and "you are signed in" are all true whether the mail
leaves now or not at all. Sending them in the background also takes one
signal away from an attacker: a reset request for an address with an account
no longer takes measurably longer than one for an address without.

The mails whose outcome is reported back stay awaited, and the new time limits
bound them: the admin's test send, an invitation the inviter is told was sent,
a portal's notifications. There, "did it go?" is the answer.

**Deliberately not done.**

- **No queue or retry.** A mail that fails is recorded as failed, as before.
  A durable outbox is a separate piece of work, with its own questions (who
  retries, for how long, and what a reset link that arrives an hour late means).
- **An application's own SMTP (`modules/appSmtp.ts`) is unchanged.** It mails
  records on a maker's behalf, the maker is the one waiting, and nothing on a
  sign-in path uses it. It may want the same time limits later.

**Tests.**

- `plugins/email-smtp/src/timeouts.test.ts` uses a real nodemailer against a
  socket that never greets. The send fails in under five seconds, and the
  URL's query overrides the default.
- `app.mailNeverBlocks.test.ts` drives sign-up and a reset request through the
  real app, Better Auth and the database, against the same kind of socket with
  a fifteen-second greeting allowance. Both answer in milliseconds. On the old
  hooks, each took ten seconds and failed the test.

## B158 — A tenant's origin is trusted on its own host only ✅ shipped (2026-12-22)

_Issue 539, found while reviewing B156 for the commercial deployment's
simitless.net. B158 because #538 named B157 in its claim before it took B151,
the number its plan already held; a number is not reused._

**Why.** One list answered "may a page on this origin carry a session?" for
the whole instance: every verified custom domain and, since B156, every
workspace's host on the apps domain. CORS (`credentials: true`), Better
Auth's `trustedOrigins` and both WebSocket checks all read it. So a page on
workspace A's domain was a trusted origin for requests to the platform's host
and to workspace B's domain. Nothing could use that yet, because each step of
such an attack ran into something else:

- **No session cookie would go.** Every session cookie is `SameSite=Lax`, so a
  cross-site `fetch` from A's domain carries none of B's, nor the platform's.
- **No tenant script could run.** Hosts on the apps domain are same-site to
  one another until the Public Suffix List lists the domain, so Lax cookies do
  travel between them. But every response there is ours, and a tenant's HTML is
  sanitised.

The isolation between tenants rested on those two facts, each one feature away
from false: a cookie that has to be `SameSite=None`, or a block of custom HTML.
The allow-list was the line meant to hold, and it was the one that did not.

**The rule.** The platform's own origins (`CORS_ORIGIN`, `WEB_URL`,
`BETTER_AUTH_URL`) are trusted on every host, as before. A tenant's origin is
trusted only for a request that arrived on that same host: its `Origin` names
the host in the request's `Host`. `originTrusted` and `sameHost` in
`modules/domainOrigins.ts` are the whole of it, pure and unit-tested, and all
three consumers ask them:

- **CORS:** through `@fastify/cors`'s `delegator` rather than its `origin`
  function, because the answer now depends on the request and not only on the
  origin.
- **The WebSocket upgrades:** `webSocketOriginAllowed`, given the host.
- **Better Auth:** `trustedOrigins(request)` returns the platform's origins and
  the tenant origins of the host the request came to. The bridge in `app.ts`
  hands Better Auth a request on the platform's own URL, so the real host
  travels in `x-simitless-request-host`. The bridge sets that header and never
  forwards it from a caller, as it already does for the client address and
  the session's scope.

**Why "its own host" and not "its own workspace".** A workspace check would
need every route to name its workspace before CORS has run, and a lookup per
request. The host is enough:

- the web app talks to the host that served it and to nothing else;
- the hand-over (B134) crosses hosts by navigation, which no origin check sees;
- a session made on a tenant's host is already confined to that host's
  workspace (B130).

Own host plus B130 is own workspace.

**What it needs from a deployment.** A proxy that keeps `Host`. Custom domains
have needed that from the start, since the server tells sites apart by it, and
the shipped Caddyfile and the dev server both keep it. A proxy that rewrote it
would have broken every custom domain long before this change.

**Deliberately not done.**

- **Platform origins on a tenant's host.** They keep their trust everywhere. A
  page on the platform has no reason to call a tenant's host with credentials,
  and none does; narrowing it would change nothing that can be reached today,
  and it is the platform's own page.
- **Better Auth asked outside a request.** It gets the whole list, as before.
  No browser can cause that, so there is no origin to check, only redirect
  targets, and P-S9 has moved all of those onto the platform already.

**Tests.**

- Unit: `domainOrigins.test.ts` covers own host only, the platform everywhere,
  two apps-domain hosts, no host, and `sameHost` with default ports, suffixes
  and prefixes.
- e2e: `apps-domain.spec.ts` checks a workspace page against its own host, a
  sibling's and the platform's, by CORS preflight and by Better Auth's sign-out.
- Five existing e2e probes asked for a tenant origin's trust without saying
  which host it was asked on. They now send the page's own host, as a browser
  does. The B140 port test now differs between its two requests by the port
  alone.

## B156 — Published apps on a domain of their own ✅ shipped (2026-12-21)

_Issue 536, for Simitless/Commercial#10. B154 and B155 were held by open
pull requests when this was claimed._

**Why.** Everything a customer publishes was served on the platform's own
name: open pages, portals, shared views, create links. A phishing page one
customer builds is then reported, and flagged by browsers and mail filters,
as the platform's name, the one every other customer signs in and pays on.
GitHub Pages (`github.io`) and Vercel (`vercel.app`) keep published content
on a registrable domain of its own for this reason.

**What changes.** With `PUBLIC_APPS_DOMAIN` set, `<slug>.<apps domain>`
is a name for that workspace. It is everything a verified, workspace-wide
custom domain is:

- **One resolver.** `siteOfDomain` (`modules/hostSite.ts`) now answers "what
  is this host a name for" for both kinds of name. Every place that read
  `custom_domains` by host asks it instead: the request's site, the proxy's
  certificate `ask`, the hand-over and the check that a confined session's
  domain still names its workspace. So short addresses (B121), previews and
  sitemaps (B122), confinement (B130) and sign-in through the platform
  (B134) work on these hosts without a line of their own.
- **Origins by rule.** A workspace's host is a trusted origin. It is matched
  by rule rather than listed, since every workspace has one the moment it
  exists (`isAppsDomainOrigin`). Better Auth, which takes patterns, is given
  `https://*.<apps domain>`. The operator holds the apps domain, so unlike a
  custom domain no tenant can point it anywhere.
- **The platform's host moves public pages.** A crawler on
  `/open/<ws>/<app>…` or `/portal/…` gets a 301 to the short address on the
  workspace's host (`routes/seo.ts`). The web app moves a person, because
  the proxy serves those paths to it: the public lookup it already makes
  returns `appsOrigin`. Only public apps move: a private one is the same
  404, and where it would have gone is not said.
- **Links.** Those a maker is given (open page, portal, landing page, create
  link, shared view) name the workspace's host, from an `appsOrigin` on the
  workspace list. Canonical links name it; the platform's sitemap stops
  listing open apps.
- **Reserved slugs.** `www`, `mail`, `api`, `domains` and others are never
  given to a workspace: a new one becomes `mail-2`, and a rename to one is
  refused. They are reserved whether or not the setting is on, because a
  slug cannot be taken back once links use it. A workspace that held one
  keeps it, with no host under it.

**Rejected.**
- **Rows in `custom_domains` for every workspace:** a migration, a row to
  keep in step with every rename, and a list of origins that grows with the
  deployment, for a name the configuration already implies.
- **Past slugs on the apps domain:** a past slug can belong to another
  workspace now, and the host is where sessions are kept. Old links reach
  the current host through the platform's redirect, which resolves them.
- **A redirect in the proxy for people too:** the proxy would have to send
  the paths to the server, and a private app's address would answer with
  the server's 404 instead of the web app's page.
- **Taking the product off the apps domain:** a member who signs in there
  is confined to the workspace, as on a custom domain. Turning them away is
  a separate decision, and the sign-in is the platform's in either case
  (B134, B135).

**Not covered.** Certificates are on demand, one per workspace host.
OPERATIONS.md says when to move to a wildcard certificate and why the Public
Suffix List matters (Simitless/Commercial#11). The web app's redirect is
unit tested; the end-to-end spec drives the server with `Host` headers,
because the sandbox has no DNS for the apps domain.
## B154 — Every other writer of records, each decided ✅ shipped (2026-12-20)

_Issue 502, its second and last part. B153 did automations; this goes
through every other place that writes a record without a person in the app
doing it, and either makes it write history or says why it does not._

**Why.** The history is only as good as its gaps are known. The audit found
eight writers outside the app's own edit routes. Some changed records with no
row at all; one wrote a row with the wrong half of the snapshot.

**What writes history now.**

| Writer | Author (`changed_by`) | What is kept |
| --- | --- | --- |
| Connector sync | the connector, `con_…`, labelled with the connector's kind | a create's values; an update's values before, **only when a value moved** |
| Inbound webhook | `source:inbound-webhook` | a create's values; an update's values before |
| Public create link | `source:create-link` | the create's values |
| Portal create and edit | the customer's account | as for a member's create and edit, with the domain they came in on |

- **Unattended writers use `recordUnattendedHistory`**, which is B153's
  `recordAutomationHistory` renamed now that it has four callers: it takes
  the author and writes no custom domain, since none of them acts for a
  session. The portal acts for a signed-in customer and uses the ordinary
  writer.
- **Fixed tags for sources with no row of their own.** A webhook delivery
  and an anonymous form submission have no account, workflow or connector to
  name. `source:…` cannot be mistaken for a typed id (docs/IDS.md), and the
  history route answers `changedByKind` `webhook` or `form`. The drawer says
  "Inbound webhook" or "public create link".
- **A resend is not a change.** A source sends every record on every sync,
  and a row per unchanged resend would bury the changes under the ones that
  did not happen. The stored values are compared before and after,
  key-order-blind.
- **Kind conversion stored the wrong snapshot.** Its "updated" row held the
  converted record, so restoring it gave back what the conversion made and
  the value it dropped was gone for good. It now holds the record before,
  like every other "updated" row.

**What writes none, and why.**

- **Enrichment** fills a derived value from a provider, as a calculation
  does from other fields. Recomputing calculations writes no history
  either, and both would add a row per record per run.
- **CSV import** only creates, and each record already says who made it and
  when. A row each would double the size of a large import. It now writes
  one `entries.imported` activity entry with the counts instead, which it
  did not before.
- **Legacy import, backup restore and configuration rollback** replace a
  workspace or a table wholesale. Each already writes its own activity
  entry (`app.imported`, `backup.restored`, the configuration history), and
  a rollback drops tables the way deleting a type does.
- **Portal erasure** deletes or detaches a customer's records on request. In
  delete mode, writing a copy into history would keep exactly what the
  customer asked to have removed; detaching changes no values. That older
  history rows still hold copies is its own problem, filed as issue 533.

**Legacy.** History was written for value updates only, through
`data/input/server/methodsData.js`, with the person as `by`. Creates kept
none, and neither did the CSV import (`importData.js` calls
`insertNewData`). Legacy had no inbound webhooks or connectors, so there was
nothing to port for them.

**Rejected.**
- A row for every resent record: the reason the comparison exists.
- Naming the webhook or the create link by its secret: the secret is the
  credential, and the history is readable by every member.
- History rows for enrichment, to make "every change" literally true: a
  derived value is recomputed from what is already in the trail.
## B155 — An erasure that deletes records deletes their history too ✅ shipped (2026-12-21)

_Issue 533, found while deciding the writers of issue 502 (B154)._

**Why.** A portal user can end their relationship with an app (M48, GDPR
art. 17). Where the maker chose `portalErasure: "delete"`, the records the
person created were deleted, but their rows in `entries_history` were not.
Every edit to one of those records had kept the record as it was before. So
the history still held copies of what the person asked to have removed, and
any member who knew a record's id could read them. The records' comments,
links and files stayed too: the erasure deleted the rows and nothing that
hangs off them, unlike a member's delete.

**What changes.** In delete mode the erasure now also:

- **forgets their comments and links**, as a member's delete does;
- **deletes the history rows of the records it deletes**, and only those.
  The rest of the workspace's history is untouched (`purgeEntryHistory`,
  `modules/purge.ts`);
- **marks the files** held by the deleted records and by their history
  snapshots for the orphan sweep, which deletes them after the grace period
  unless something else still points at them;
- **records how many history rows went** in the erasure's activity entry
  (`portal.erased`, `historyRows`).

Detach mode is unchanged. The maker keeps the record, and its history, by
design: the person's link to it is what is severed.

**The hash chain.** The history chain (M41) runs across the whole workspace,
so deleting rows from its middle means its links can no longer be recomputed
end to end. That was already so: deleting an app deletes its tables' history
rows (`purgeApp`). Nothing in the platform recomputes the links; the audit
bundle gives the chain's head and its row count. So the chain is evidence
that the trail was not rewritten since that head, not proof that no row ever
left it. The rows an erasure removes are counted in the activity log, which
keeps that count explainable.

**Rejected.**
- **Tombstones in place of the rows** (data emptied, hash kept, a flag set):
  this keeps every link recomputable. But a tombstone still holds the
  record's id, its table and every moment it changed, which is still
  something about the person. And the chain is already not recomputable
  after an app deletion, so tombstones would buy consistency for one
  deletion and not the other.
- **Leaving the history and documenting it**: the erasure would not be one.

**Not covered.** Backups taken before the erasure still hold the records
until they rotate out. A member's own delete keeps the deleted record's
history: that is the audit trail of the maker's own data, and erasure is the
person's right, not the maker's. Personal data the maker modelled inside other
records is the maker's to remove, as the erasure's own response already says.
## B151 — An update check, off until the operator turns it on ✅ shipped (2026-12-21)

_Issue 504. Decided by the owner on 2026-12-15, when #505 held the number;
built on 2026-12-21. Everything from "What it is for" to "Rejected" is the
plan as the owner decided it, kept as written; what the build added or
settled follows it._

**What it is for.** An operator learns that a newer release exists, and
above all a security release, from the `/admin` screen they already read.
The project learns, as a side effect, roughly how many instances run which
version: it counts the checks, and only instances whose operator turned the
check on make any.

**The promise it changes, and the part it keeps.** B74's notice says
"Nothing in this platform reports back to us, and there is no switch for
that because there is nothing to switch off." After B151 there is a switch,
and it is off. The owner's terms: nothing automatic. No instance sends
anything until its operator sets the switch, and `self-host.sh` asks no
question about it at install. The notice lists the setting with the others
that are off until configured, and says in its last paragraph what the
check carries and what the project counts:

> There is no usage telemetry, no analytics and no licence check. The one
> thing that can reach this project is the update check (UPDATE_CHECK), and
> it is off. Turned on, it asks simitless.org once a day whether a newer
> release exists, sending the version you run; we count how many instances
> asked, per day and per version.

`/your-data` is about the browser, and the check runs on the server, so
that page's promise is untouched.

**What is sent.** One `GET` a day at a random minute, to `UPDATE_CHECK_URL`
(by default a `latest.json` published on simitless.org), with
`User-Agent: Simitless/<version>`. That is all: no instance id, no hostname,
no counts of workspaces or users, no cookie. A failed or slow check is
silent and tries again the next day. The answer is the latest version, its
date, whether it is a security release, and the address of its notes.

**What is kept on simitless.org.** For each day and each version, the
number of distinct instances that asked. Distinct means distinct requesting
addresses, told apart by a hash with a salt that changes every day and is
then thrown away, so no address can be recovered and no instance can be
followed from one day to the next. The access lines themselves go once the
day is counted. Instances behind one address count once and an instance
whose address changes during a day counts twice: the figure is an
approximation, and that is accepted.

**What it needs first: releases.** The server reports `0.1.0`, as it has
since the start, and the repository has no tags and no releases, so there
is nothing yet to compare with. Before the check: version numbers that
move with each release, a tag and release notes for each, and `latest.json`
published with every release. The check compares `SERVER_VERSION` with the
published version as semver.

**Where it shows.** `/admin`, beside the other settings it reports: the
running version, and the newer one with its notes when there is one,
marked when it is a security release. With the check off, `/admin` shows
it as off and names the setting, as it does for the other decisions an
operator has not made.

**Settings.** `UPDATE_CHECK`, off by default and parsed as strictly as
`SCHEMA_TELEMETRY` (anything other than a boolean stops the server at
boot), and `UPDATE_CHECK_URL`, so a fork can point at its own releases.
Both go in `.env.example`, which `config.test.ts` and the self-host notice
test already hold complete.

**How it is held to that.** A test starts the server with the check off and
fails on any outgoing request or timer the check would make; the notice
test keeps the setting's name true.

**Rejected.**

- **Asking in `self-host.sh`.** The owner wants nothing automatic, and a
  question at install counts installs, which say little about instances
  still running.
- **An instance id in the request.** It would let the count follow one
  instance across days, and the question asked (how many, which versions)
  does not need it.
- **On by default with a way out.** That breaks B74's promise for everyone
  who does not read the notice.
- **Umami.** It counts page views in a browser; an event counter bent out of
  it adds a dependency and answers no better.

**What the build settled.**

- **Releases.** `scripts/release.sh prepare X.Y.Z` bumps every
  `package.json` on a release branch, for a pull request;
  `scripts/release.sh tag X.Y.Z [--security]` tags `main` once it has
  merged, and `.github/workflows/release.yml` turns the tag into a GitHub
  release, refusing one that disagrees with `apps/server/package.json`. A
  security release carries `[security]` in its title. The first release is
  `v0.1.0`, the version every instance already reports. PUBLISHING.md has
  the steps.
- **`latest.json` is a script behind a file's name.** On simitless.org,
  `.htaccess` hands `/latest.json` to `latest.php`, which reads the
  project's GitHub releases (cached an hour) and counts the instances that
  ask. That answers this record's one open question: the count is kept by
  the script, not read from an access log, so there are no access lines of
  ours to delete. The host's own log is the hosting company's, and the
  site's README says how to stop it being archived. The daily figures are
  not published; that stays the owner's call.
- **`lastSecurity`.** The answer also names the newest release that fixed a
  security issue, so an instance two releases behind is told it is missing
  a fix even when the latest release is not itself a security one. Without
  it, "whether it is a security release" would only be true of whichever
  release happened to be last.
- **Distinct per address and version.** The daily hash covers the version
  as well as the address, so two instances behind one address on different
  versions count as two; the count is per version, and counting one of
  them under the other's version would be wrong.
- **The highest version, not the newest date.** A patch to an older line
  published after a newer release is not offered as the latest.
- **Every server checks for itself**, a minute after boot and then daily at
  a minute picked at boot, and keeps its answer in memory. No lock and no
  table: a shared answer would need both, and the count is of addresses, so
  a deployment behind one address is one instance either way.
- **An answer is not trusted.** One that does not parse, or a notes link
  that is not http(s), shows as a failed check; the link is rendered in
  `/admin`, where a `javascript:` address would run with an admin's
  session.
- **`/admin` never asks on the spot.** Opening the page must not be what
  makes the server contact anybody; it reads the last answer.

**Not done.** A readiness item for the check: the readiness screen's
`decide` items are the decisions that block a launch, and this one does
not, so it lives in its own "Version" section instead. The tests the plan
asked for are unit tests (`updateCheck.test.ts`): with the check off, no
fetch is made and no timer is set across three simulated days. A server
booted with it off is not inspected for outgoing requests end to end.

## B153 — A record's history keeps the changes automations make ✅ shipped (2026-12-20)

_Issue 502, its first part. The other writers that change records without
history (connector sync, enrichment, inbound webhooks, imports, portal
submissions, create-links, backup restore, config rollback) are left for
later pull requests, each decided on its own._

**Why.** A record's history is meant to hold every change to it. An
automation's create and update wrote the record and nothing else, so the
drawer showed a value changing with no entry in between, a restore could
reach only people's versions, and the hash chain (M41) gave no sign that
anything was missing, because it covers only what was written.

The legacy platform never had this gap, because its workflows never edited
a record unattended. Its "edit" step (`workflows/workflowConfig.js`) has no
action: it is a form a person fills in, written through the same methods
as any edit (`data/input/server/methodsData.js`), and those kept the
previous values with the person as `by`. Its "create" step called
`insertNewData`, which kept no history for anybody's create. Automations
here update records on their own, so the trail has to say so itself.

**What changes.**

- **The engine writes history** when an automation creates or updates a
  record, in the same shape a person's write has: a create keeps the new
  values, an update keeps the record as it was before, so that restoring
  the row undoes the automation. The update's row is written only once the
  versioned write has landed: a retry after losing a race leaves no row for
  a change that never happened.
- **The author is the workflow, by its id.** `changed_by` held an account;
  it now holds `wfl_…` for an automation's change. Ids are typed
  (docs/IDS.md), so the prefix says what the author is, and no column or
  migration was needed. The history route answers `changedByKind`
  (`person`, `automation` or `system`), with the workflow's name as the
  label. The drawer shows "workflow “name”", or "a deleted workflow" once
  it is gone.
- **No custom domain.** `recordAutomationHistory` writes `via_domain` as
  none instead of reading the request's (B142). An automation acts for no
  session: a scheduled run has none, and a run set off by a member's edit
  is the workspace's rule acting. That edit is its own row, with its own
  domain. The guard test from #493 now lists the engine among writers that
  act for no session, with this reason, and fails if a writer on that list
  starts reading the request's domain.

**Rejected.**
- Attributing the change to the member whose edit triggered the run: a
  scheduled run has no such member, and history would say a person set a
  value they never typed. (Legacy's attribution to a person was right for
  legacy, where a person did type it.)
- A separate `changed_by_workflow` column: it means a migration of every
  workspace schema to say what the id's prefix already says.

## B152 — A visitor at / meets the landing, where the build has one ✅ shipped (2026-12-15)

_Issue 506. Raised by the owner on 2026-12-15, the day simitless.com went
live: people arriving on the page see a login. B152 because #505 held
B151 when this was claimed._

**Why.** `/` with no session was the sign-in form in every build. That
suits the open build, whose deployment is somebody's internal tool and
whose visitors nearly all have accounts. A build with a branded landing
(M47) is a product with a public front: `/` is where a typed address, a
search result or an old link arrives, and the first thing a stranger met
there was a box asking for a password, with the page that says what the
product is one click away and unannounced.

**What changes.**

- **In a build with a landing, a signed-out visitor at `/` goes to
  `/welcome`.** `replace`, like the custom-domain front door, so Back does
  not bounce between the two. The decision is `sendsVisitorToLanding` in
  `frontDoor.ts`, a pure function the router calls.
- **The form is one parameter away.** `?signin=1` opens it, as `?signup=1`
  already did for the landing's "Start free". `SIGN_IN_HREF` is the one
  address every "Sign in" link uses: the public pages' header, the
  reset-password page's "go to sign in", the open-app page's "sign in to
  request access", and the open build's own welcome page.

**What does not change.**

- **The open build.** No landing, so `/` is the form, as before; the new
  links carry a parameter that changes nothing there.
- **A custom domain.** B109's front door decides first, and the landing is
  the platform host's alone (`hostTarget` must be empty).
- **Anybody signed in**, and the pages with something to say to a
  signed-out visitor before the form: an invitation, a claim, a hand-over.
- **Where sign-in, single sign-on and social providers return.** They come
  back to `/` signed in, so they reach the workspaces.

**Rejected.** A setting for it: the only builds that have a landing are the
ones that want strangers to read it, so the landing's presence is the
answer. Server-side redirect in the proxy: `/` serves the SPA to everybody,
and only the browser knows whether there is a session.

## B150 — A deleted app is taken out of the marketplace ✅ shipped (2026-12-04)

_Issue 501. The question B148 left open, decided by the owner on
2026-12-04. B150 because no open pull request held a number when this was
claimed._

**Why.** B148 made deleting an app delete what the control database held
about it, and left the app's marketplace listing where it was: a listing is
a snapshot other workspaces install from, and taking one down has a seller
and buyers in it. Leaving it was a decision as well, and a worse one. The
listing stayed in the marketplace, installable, under the name of a maker
who had been told the app and all of its data were gone. And nobody could
take it down: the one screen with the button is the settings of the app it
was published from.

**What changes.**

- **Deleting an app deletes its listing.** `purgeApp` does it, with the
  other control-plane rows and for the same reason they are last. It is the
  same delete that Unpublish does, so it makes no situation that pressing
  Unpublish first would not have made.
- **The question says so before the maker agrees.** "It is published in
  the marketplace as "Client tracker" and is taken down from there; apps
  already installed from it are kept." By the listing's title, which is what
  other people see and need not be the app's name. For an app that is not
  published the question says nothing of the marketplace. When the listing
  could not be read it says what is true either way, as it does for custom
  domains (`deleteAppQuestion.ts`).
- **It is written down as an unpublish.** The route logs
  `marketplace.unpublished` beside `app.deleted`, so that "who took this out
  of the marketplace" has one answer whichever way it happened. `purgeApp`
  returns what it took down and the route does the logging: an activity
  entry belongs to the request that asked.

**What does not change.**

- **Apps installed from the listing.** Each is a copy in its own workspace.
  They stay, and so does the row that says which listing each came from.
- **What a commercial build holds.** Its price and its buyers' purchases
  are in tables of its own, keyed by the listing's id with no foreign key
  to it. They stay as records of what was sold, as they do after an
  Unpublish today.

**Not in this, and named.**

- **Somebody who has paid and not yet installed** can no longer install: the
  listing is gone. That is also true after an Unpublish, and it is the
  commercial build's to answer (a refund, or a grace period), since only it
  knows a purchase exists.
- **`marketplace_installs` for the deleted app itself.** An app that was
  installed from somebody's listing, and is then deleted, leaves the row
  that says where it came from and what it cost. Nothing reads it once the
  app is gone. It is kept as the record of an install that may have been
  paid for; whether it should go is not decided here.
- **The confirmation is in English.** The app's settings panel is one of
  the screens not yet through the dictionaries (B69), and the question is
  built beside it in the same way. It moves when the panel does.

**The alternatives.**

- _Rejected: somewhere else to manage a listing whose app is gone._ It would
  keep the listing installable after its maker deleted the app, and a
  snapshot nobody can republish is a listing that can only go stale.
- _Rejected: hiding the listing and keeping the row._ A second state, read
  by every query that lists or installs, to preserve a row whose price and
  purchases are already kept elsewhere under its id.
- _Rejected: refusing to delete a published app until it is unpublished._
  One more step to reach the same place, and a refusal on a button marked
  "Delete this app".

**Tests.** `deleteAppQuestion.test.ts`: nothing about the marketplace for an
unpublished app; the listing's title and the kept copies for a published
one, last before the final sentence in every form of the question; the
hedged sentence when the listing was not read. `purge.test.ts`:
`marketplaceListings` is off the list of tables that outlive their app, so
the guard now requires the delete. End to end, `app-deletion.spec.ts`: two
published apps in one workspace and a copy of one installed elsewhere; the
question read in the browser and answered no, then yes; the listing 404 and
out of the browse list, not installable, the other app's listing untouched,
the installed copy and its provenance row still there, and one
`marketplace.unpublished` entry beside `app.deleted`. Run against the purge
as it was, it failed with the listing still served.

## B149 — A step-up proof ends with the session it is about ✅ fixed (2026-12-03)

_Issue 492. B149 because an open pull request held B148 when this was
claimed._

**Why.** `step_up_verifications` holds one row per session: that the
session proved itself, and when (B57). It was keyed by the session's token
and tied to nothing but the account. Signing out, a session expiring, one
being revoked and a hand-over replacing one (B143) each delete the row in
`sessions`, and each left the proof behind. Only erasing the account
removed it.

A leftover row could not be used: it is asked for by a live session's
token, and a token is not issued twice. It was a session token with a time
against it, kept for nothing, one more for every session that had ever
proved itself.

**What changes.** The row has a foreign key to its session
(`sessions.token`, which is unique) and is deleted with it. Migration 0061
first removes the rows whose session is already gone, then adds the
constraint.

- _Rejected: delete the proof wherever a session is ended._ Sessions are
  ended in at least five places, two of them inside the auth library. The
  sixth would be the one that forgot, and nothing would say so.
- _Rejected: a nightly sweep._ It would be right eventually and wrong in
  between, and it is more code than the constraint.

**One new way to fail, handled.** A proof can no longer be written for a
session that has gone, and that can happen in the ordinary run of things:
checking a password takes a moment, and the same person can sign out in
another tab while it is checked. The database's refusal is recognised by
the constraint's name (`sessionGone.ts`) and answered 401, as any request
without a session is. Anything else the database refuses is still an
error.

**Not in this.** Nothing here sweeps `sessions`. A session that expired
and was never asked for again can still be a row there, and its proof now
lasts exactly as long as that row and no longer. Whether expired sessions
want sweeping is a separate question, not looked into here.

**Tests.** Unit, `sessionGone.test.ts`: the refusal recognised through the
query builder's wrapping, not confused with the account's foreign key or
with another kind of failure, and the constraint's name held to the
migration's. End to end, `step-up.spec.ts`: two sessions of one account
both prove themselves; signing one out removes its proof and leaves the
other fresh; deleting the other's session removes the last; and a row for
a session that does not exist is refused. With the constraint dropped the
test failed at the sign-out, one proof orphaned. The migration was applied
by hand to a database holding an orphan and removed it.
## B148 — A deleted app takes its control-plane rows with it ✅ fixed (2026-12-03)

_Issue 491, noted as "not fixed here" when B147 shipped. B148 because no
open pull request held a number when this was claimed._

**Why.** An app lives in its workspace's own database, so a control-plane
table that names an app cannot have a foreign key to it. Nothing but
`purgeApp` removes those rows when the app goes. It removed custom domains
(B123) and portal invitations (B147) and nothing else, and four more tables
kept their rows until the whole workspace was deleted:

| Table | What stayed |
| --- | --- |
| `app_grants` | who had been let into the portal: account, role, organisation, language |
| `portal_orgs` | the portal's organisations |
| `prospects` | names, addresses and phone numbers the open page took from visitors |
| `page_shares` | the public tokens of its pages |

The first three are other people's details, kept for one purpose that has
gone. The confirmation says "ALL of its data".

**What changes.** `purgeApp` deletes all four, for that app in that
workspace, after the app's own row.

**Last, on purpose.** The two databases share no transaction, so the order
decides what a purge that fails half-way leaves. Data plane first leaves
rows about an app that is gone, which is what every deletion left before
this. The other order would leave a live app whose customers had lost their
access.

**The marketplace's two tables stay**, each for its own reason:

- `marketplace_listings`. A listing is a snapshot other workspaces install
  from. On a commercial build a price row and every buyer's purchase point
  at its id. Taking one down has a seller and buyers in it, and deleting a
  working copy of the app is not that decision.
- `marketplace_installs`. It says which listing an installed app came from.
  It is read for a live app and for a listing published from one, and a
  listing outlives its app, so this has to as well.

**Open, and the owner's to decide.** A listing whose app has been deleted
can only be unpublished through the API: the one screen with the button is
the deleted app's settings. Either deleting the app should unpublish it and
say so first, or a publisher needs somewhere else to manage it.

**So that the next table is not found by reading.** `purge.test.ts` reads
the control schema for every table with an `appId` and fails unless
`purgeApp` deletes from it or the test lists it, with a reason, as
outliving its app.

- _Rejected: a column-level `ON DELETE CASCADE`._ There is nothing to
  cascade from; the app's row is in another database.
- _Rejected: a sweep that looks for rows whose app is gone._ It would need
  every workspace's database to say which apps exist, and until it ran the
  rows would still be there.

**Tests.** `purge.test.ts` (the guard above, and that it is not satisfied
by a table that is only named). End to end, `app-deletion.spec.ts`: one
workspace, two apps each with a portal user in an organisation, a captured
visitor and a published page; one app deleted; the four tables empty for it
and unchanged for the other, the page's public address 404 for one and 200
for the other, and the person's account untouched. Run against the purge
as it was, it failed with all four rows still there.

## B147 — A maker lets a named person into a portal ✅ shipped (2026-12-03)

_Issue 469, the design proposed when B138 shipped; built as proposed, with
its five recommendations taken. B147 because no open pull request held a
number when this was claimed._

**Why.** A portal either accepts sign-ups or it does not. Where it does
not, the maker could list who had access, revoke it, and put somebody in an
organisation, and could not add anybody. B138's page for somebody with no
access says the portal is "by invitation", and nothing in the product could
invite. The way round was to switch sign-ups on, ask the customer to
register, and switch them off again; for as long as that took, anybody with
the address could let themselves in.

**What an invitation is.** A row keyed by an email address
(`portal_invitations`: workspace, app, address, and the organisation and
role it will be given). **There is no token on it.** It is an entry on an
allow-list, and what lets somebody in is proving the address, which signing
in already does. An emailed sign-in link, the door through the platform
(B134), a social sign-in: all of them arrive at the portal's one `claim`
holding a session, and `claim` now also redeems the invitation for an
address the account has **proved**. So there is nothing in an invitation to
steal or to forward, and no second way in to keep safe.

**The five things decided with the proposal.**

1. _Built._
2. _No expiry; revocable._ It is not a secret, so there is nothing for time
   to protect. An expiry would mostly mean a customer who took a month to
   open their mail being told no. It is taken back by deleting it.
3. _The address must be proved._ The verified sign-in address and verified
   secondary addresses count (`provenAddresses`), the rule a workspace
   invitation is listed by and for its reason: signing up with
   `cass@acme.com` is not being Cass. An address that is invited and not
   proved is answered exactly as one that is not invited, so that signing
   up with somebody's address does not find out whether it is on a list.
   The no-access page tells anybody whose address is unconfirmed, invited or
   not, that confirming it is what an invitation waits for.
4. _Emailed where the deployment can send mail, and the address shown
   either way._ The maker's panel shows the portal's address and says
   whether anybody is being written to. With no mail server the maker tells
   their customers, and the address is the whole of the message.
5. _Several at once._ A pasted list, up to 200 addresses a request
   (`parseAddresses`): one to a line, commas, semicolons, or as a mail
   program writes them with names beside. A list over the limit is refused
   whole, not cut short. Every address is answered for: invited, already
   invited, already has access, or not an address.

**One departure from the proposal's diagram: the email carries the portal's
address, not a sign-in link.** A sign-in link lasts five minutes here, and
an invitation is read the next morning. A link that lasted a week would be a
credential sitting in an inbox, which is what an invitation with no token on
it was designed not to be. So the link is the portal's address with the
invited address after the `#` (`invitationLink`); the sign-in card opens
with it filled in and on the emailed-link form, and one press sends the
five-minute link when its owner is there to use it. After the `#` so that
the address reaches no server's log. **Opening the link sends nothing**:
mail scanners open links, and a page that asked for a sign-in link on
arrival would have every invitation answered by a robot.

**Where the link points** (`portalAddressOf`). The portal's own domain where
the workspace has a verified one that is a name for the app: the app's
before the workspace's, and of several the one proved first. Otherwise the
platform. Written from what is stored and never from the request, so a
maker reading the panel on the platform's host is given the same address as
their customers use.

**Smaller rules.**

- Somebody who already has access is not invited: nobody would ever come to
  spend the invitation, and the list of who is still to arrive would be
  wrong.
- Naming an invited address again changes its organisation or role, to what
  was said and nothing else, and does not write to it again.
- Redeeming is one transaction whose `DELETE … RETURNING` decides it, so an
  invitation becomes one grant however many requests arrive together.
  Somebody invited at two of their addresses gets the earlier one's place
  and both are spent.
- An invitation is looked for before the sign-up rule, on an app that
  accepts sign-ups too: it carries an organisation and a role.
- An app with no portal refuses invitations (409): the email would point at
  a page that says there is nothing here.
- A portal that takes no sign-ups now sends a sign-in link to an invited
  address as well as to somebody with access. The answer is the same 202
  for everybody, as before.
- The sign-in link route compares addresses as they are stored. Typed with
  a capital, an address used to match neither an account nor, now, an
  invitation, and the person was answered 202 and sent nothing.
- Deleting the app deletes its invitations (`purgeApp`): they are other
  people's addresses, kept for one purpose.
- The invitation speaks for the workspace, not for the member who clicked:
  a customer knows the company and has usually never heard of whoever keeps
  its client list.

**Mail on a maker's word.** An invitation goes to an address its sender
chose, from the deployment's own mail domain. One workspace's invitations
may send 500 messages an hour; the budget is spent per message, and running
out stops the mail and nothing else (the invitation stands, is listed as
not emailed, and can be sent again). One invitation may be sent again three
times an hour. Messages go out after the request has answered, one after
another, and `last_sent_at` records the ones that left.

**Rejected.**

- _A token in the email that grants access by itself._ Forwarded, it lets
  in whoever holds it; it needs an expiry, a single use and a revocation of
  its own, and it is a second way in beside the one that already exists.
- _A long-lived sign-in link in the email._ Above.
- _Creating the account at invitation time._ An account nobody asked for,
  holding an address nobody proved, for every typing mistake in a pasted
  list.
- _Asking for the link automatically when the invitation is opened._ Above.
- _One invitation per request._ A client area is filled twenty at a time.

**Not done.** The maker cannot write their own words into the email. An
invited person is not reminded. An organisation's own admin cannot invite
into their organisation; only the workspace's admins can (`portal.manage`).
The email is in English or French, as every templated message is.

**A limit, on a portal that also takes sign-ups.** Somebody invited who
creates an account with a password there, instead of following the emailed
link, is let in by the sign-up rule before their address is proved: with no
organisation, and with their invitation left in the list as not yet
arrived. Nothing redeems it afterwards, because `claim` is asked only by
somebody with no access. The maker sets the organisation in the list of
portal users and revokes the leftover. The invitation's own link opens on
the emailed-link form, which is the path that does not do this.

**Proved by** `portal.spec.ts` › "a named person is let into a portal that
takes no sign-ups, and nobody else is", "what an invitation is refused for,
and what goes with a deleted app" and "the maker pastes a list, and the
person invited arrives with their address filled in", and
`custom-domain.spec.ts` › "an invitation names the portal's own domain, and
the address invited gets its link there". Each was run against six
deliberate breaks (an unproved address counting, no link for an invited
address, the organisation dropped on redeeming, the invitations left behind
by a deleted app, the domain ignored in the address, the card not filled
in) and failed on each. Unit: `portalInvitations.test.ts`,
`portalAccess.test.ts`, `portalInvites.test.ts`.

## B146 — Search keeps a date & time's UTC text, and says so ✅ decided (2026-11-30)

_#475, left open by B139. B146 because B144 and B145 are held by open pull
requests (#480, #481)._

**The question.** Since B139 a search that is a day also matches by the
day filter in the asker's zone, ORed with the text match. The text match
runs over the generated `search` column, which holds each date & time as its
UTC instant's text, so near midnight the UTC day matches too: from
Vancouver, `2026-08-05` finds a stand-up at 19:30 on the 4th
(`2026-08-05T02:30:00.000Z`). Should the index stop holding that text?

**What it would take, measured.** A filter on the value's shape works as a
generated column (it is immutable) and needs no list of fields, so it would
not churn with the schema: `jsonb_path_query_array` keeping every string that
is not exactly a stored instant, fed to `jsonb_to_tsvector`. On a table of
100,000 entry-shaped rows (text, two date & times, a date, a number, a
period; 104 MB with its index), in the local Postgres:

| | Today | Instants left out |
| --- | --- | --- |
| Rebuild the column, then the index | 2.8 s + 1.4 s | 2.5 s + 0.9 s |
| 20,000 inserts | 0.85 s | 0.68 s |
| Table and index | 104 MB | 77 MB |
| `2026-08-05` | 476 rows (date & times by UTC text, plus `date` fields) | 274 (`date` fields only; date & times come from the day filter) |
| `2026-08` | 14,058 | 8,494 (no date & time any more) |

So the change is cheap per row and makes the index smaller. But it is a
rewrite of every type table in every workspace, each locked while it runs,
the same class of migration as 0038 (M58 P2). And it takes something
away: a partial date (`2026-08`, `2026`) would no longer match any date &
time at all.

**Decided: keep the text, and say so.** The false match is confined to the
zone's offset around midnight, and the true match, finding what shows that
day, is already delivered by the day filter. Removing it would cost a
rewrite of every table and turn a partial date from roughly right (by UTC)
to never. The limit is stated in `FEATURES.md`'s full-text search row.

**When to revisit.** When a month or a year typed into search is read like a
day, as a range in the asker's zone. Then the instants' text adds nothing a
filter does not, the shape filter above can go in with nothing lost, and the
migration is the 0038 pattern with its rehearsal test.

**Proved by.** The numbers above, from a scratch database built and dropped
for the purpose; the script is in the pull request (#483).
## B145 — A formula reads a pinned date & time in its pin ✅ fixed (2026-11-30)

_#472, left open by B132. B145 because B144 is held by an open pull request
(#480)._

**What it was.** Since B132 a formula reads dates in the workspace's zone.
The evaluator sees values, not the fields they came from, so a date & time
pinned to `Europe/Paris` was read in it like any other: in a Vancouver
workspace, an opening time of 08:30 on 5 August in Paris (06:30Z) was
`day()` 4 and `hour()` 23 beside a cell saying Aug 5, 08:30. A pinned column
means its zone for everybody, and the formula was the one reader that did
not know.

**Now.** The host passes the row's pinned date & time fields with the zone
(`ComputeContext.pins`, built by `pinsOf`), on a write and in the trace
alike. Before evaluating, the plugin notes which stored instants came from a
pinned field, and `date()`, which every calendar reader uses, reads those in
their pin. `instant()` is unchanged, so `timestamp()` and `datediff()` of a
pinned value are the same moments as before.

**Why on the value.** The functions take values and nothing else, and an
addon's functions do too, so a pin cannot ride as an argument. A stored
instant is fixed-width to the millisecond, so a text that a pinned field
holds is, in practice, that field's. Where it is not, where an unpinned field
or a field with another pin holds the very same text, it is read in the
workspace's zone, the answer it had before.

**Rejected.** Turning a pinned value into a Paris wall clock before the
formula sees it. It is simpler, but the value then has no zone, so
`timestamp()` of it would be read in Vancouver and come out nine hours wrong.

**Not changed.** A value worked out from a pinned one (`dateadd`,
`startofday`) is a wall clock in the library's form and no longer knows its
pin. It keeps the Paris numbers, which is what `day()` and `hour()` of it
read, but an elapsed time measured on it is read in the workspace's zone.
Pins on a referenced record (`ref()`, `parent()`, `backlinks()`) are not
passed: the host sends this row's pins only. A workspace with no pinned date
& time computes exactly what it did.

**Proved by.** Unit `plugins/field-calculation/src/pinnedZone.test.ts`, under
three host zones: a pinned and an unpinned field in one row, elapsed time
exact, a chain, no pins as before, no pin leaking into the next evaluation,
and which instants carry a pin. `prepare.test.ts`: the host's pins reach the
formula, and `pinsOf` names only date & time fields with a known pin. e2e
`formula-pinned-zone.spec.ts`: in a Vancouver workspace, a Paris-pinned
opening stores `day` 5 and `hour` 8, an unpinned meeting `day` 4, and the
trace says 8. On main it stores 4 where the cell says the 5th.
## B144 — A hand-over is not a sign-in from a new device ✅ fixed (2026-11-30)

_Issue 479. A follow-up named when B134 shipped. The one other open pull
request held no number when this was claimed._

**Why.** Every session that is created is recorded as a sign-in (B58):
which browser it was, a line under "Devices" on the account, and an email
when the browser is one never seen before. A browser is known by a cookie,
and a cookie belongs to the hostname that set it. So the browser somebody
had used on the platform for a year arrived on each custom domain as a
stranger. The first time a member opened their company's domain, their
account listed a second device that was the same browser, and they were
emailed that a new device had signed in, seconds after they chose to go
there. A platform administrator's hand-over emailed every other
administrator too.

B58 does not email about an account's first device, and says why: a warning
that fires when nothing happened teaches people that it means nothing. This
was the same warning, firing once per domain.

**What.** A session made by the hand-over's accept route is not recorded as
a sign-in (`isSignIn`, `domainHandover.ts`, asked in the one hook where
every new session is recorded). The person signed in on the platform, and
that was recorded there with the browser it happened in. What the accept
route makes is a session for them on another hostname, and it is written
down as that: the `auth.handover` entry (B142).

**Only the hand-over.** An emailed link followed on a custom domain (B133)
is somebody signing in on that hostname, and is still recorded as one.

**Rejected.**

- _Carrying the platform's device cookie over to the domain_, so that the
  browser would be recognised there. That hostname is the tenant's, and the
  cookie is what makes a later sign-in to the account pass as a browser we
  know. It is worth little, and it is not theirs to hold.
- _Telling the accept route which device the platform saw, and recording
  the hand-over against it._ It would keep "last seen" a little fresher and
  put a device id in the hand-over's record for nothing else.
- _Recording it and not emailing._ The second line under "Devices" is the
  same false statement without the email.

**What this gives up.** A sign-in is also scored: a new network, another
country, a journey nobody could have made (B59, B60). A hand-over is no
longer scored. Nothing on the platform scores a session's later use either,
only its beginning, and the beginning of this one was the sign-in on the
platform.

**Proved by** `custom-domain.spec.ts` › "being handed over to a custom
domain is not a sign-in from a new device", which failed on the code as it
was (two devices after one hand-over), and by a line in "a portal's sign-in
link lands on its own domain" that an emailed link followed on the domain
is still recorded; with that path exempted as well, that line fails. Unit:
`domainHandover.test.ts`.

## B143 — A hand-over replaces the session that browser had ✅ fixed (2026-11-29)

_Issue 470. A follow-up named when B136 shipped. Nothing open held a number
when this was claimed._

**Why.** A browser signed in on a custom domain is handed over again
whenever its owner confirms it is them (B136): that is a hand-over, made on
purpose by somebody already signed in. The accept route made a new session
and set its cookie over the old one. The old session stayed in the table.
Nothing in that browser could use it or sign it out any more, and it stood
in the person's list of active sessions on the platform until it expired:
one more line per export, every line the same browser.

**What.** As the new session begins, the accept route ends the session the
browser's own cookie named, if it named one and that one is confined
(`endsWithHandover`, `domainHandover.ts`). It does so after every refusal
there is and before the cookie is replaced, so a hand-over that is refused
ends nothing. Failing to end it does not fail the hand-over.

**Only the one that browser presented.** The same person on the domain in
another browser keeps that session; a laptop being handed over does not sign
a phone out.

**Whoever's it was.** If the cookie named somebody else's session on that
domain, a shared computer, it ends too. The cookie is overwritten whoever it
was, and the browser that presents a session's cookie is entitled to end it:
that is what signing out is.

**Never a session for the whole account.** The accept route does not succeed
on the platform's own host (the cookie it checks is never set there), so one
should not arrive. If one did, ending it is not this route's to do.

**Rejected.**

- _Ending every session the person has on the domain._ Simpler to state and
  it would sign out their other devices each time they exported.
- _Marking the session they already have as proved, and making none._ Fewer
  sessions still, and a second path through the one route where a session
  is made from a code: an ordinary hand-over and a proved one would no
  longer be the same steps.
- _Leaving it to expiry._ Sessions last a week; the list is what a person
  reads to decide whether somebody else is in their account.

**Not done.** The proof recorded for the ended session
(`step_up_verifications`, keyed by its token) is left behind, as it is when
any session ends; the token it names is dead.

**Proved by** `custom-domain.spec.ts` › "a second hand-over ends the session
that browser had on the domain, and no other", which failed on the code as
it was; with the fix made to end the person's other sessions on the domain
as well, it fails on the second browser. Unit: `domainHandover.test.ts`.

## B142 — An audit entry says which custom domain it was made through ✅ shipped (2026-11-29)

_Issue 465. The part of the custom-domain sign-in design (issue 437) that
was agreed and not built. Nothing open held a number when this was claimed._

**Why.** A session made on a custom domain is confined to that domain's
workspace (B130). The tenant controls the hostname, so a session collected
there can be used by the tenant, inside their own workspace, which they own
and can read anyway. The design named what that buys them: a trail that
says a member did something. Its answer was to record the session's domain
on audit entries, so that what was done through `crm.acme.com` can be told
from what was done on the platform's own host, where the tenant holds
nothing. Neither the activity log nor a record's history said where an
entry came from.

**Now.** Both do. `user_actions.via_domain` and, in each workspace's
schema, `entries_history.via_domain` hold the custom domain the acting
session was made on; null for the platform's own host and for anything no
session did. A session arriving on a domain through the platform is itself
written down (`auth.handover`). The account's activity and a record's
history show "via {domain}" on the entries that have one.

**It rides with the request.** Fifty-five places write an activity entry
and eight write a record's history. A domain that each had to be handed
and pass on would be missing from the fifty-sixth. So each request is given
a store when it starts (`modules/requestContext.ts`), the domain is put in
it in the one place a session is resolved (`sessionOf`) and the one place
one is about to be made (the `/api/auth/*` mount), and the two writers in
`modules/audit.ts` read it. Nobody in between knows.

**From the session, never from the request.** The same confined session
carried to the platform's own host still writes "via" its domain, and a
request on the platform's host that names a domain in a header or a body
writes none. Within a request it only goes from none to a domain: a
request has one session, and something later in it finding "no scope" is
not news about the session already found. Outside a request there is no
store and the answer is none, which is right for a scheduled job.

**The first hook, in the callback form.** The store is entered with the
request's continuation as the thing to run inside it. An `async` hook would
return first and let the rest of the request continue outside the store,
and every entry would say "none" while every test of the store alone
passed.

**Not in the chain.** A record's history is hash-chained over the entry,
the action and the data. The new column is beside that and not in it: no
existing link changes and no future one does. A test holds
`chainHashOf` to that.

- _Rejected: pass the domain to each writer._ See the count above.
- _Rejected: put it in the activity entry's free-form `detail`._ A column
  can be asked for; a key that some entries have inside a blob cannot be
  indexed, and a record's history has no such blob.
- _Rejected: record the `Host` of the request._ That is the caller's to
  write. The question is what the session is, which the server decided
  when it made it.

**Not in this.** The platform administrators' activity screen gets the
field in its data and no column on screen. Work done later by a queue for
a request that has ended is not attributed to that request's domain.

**Tests.** Unit: `requestContext.test.ts` — the store per request, across
awaits and timers, not shared between two requests, not arguable back to
none, and four locks on the source (who may set it, that it is entered
first, that both writers read it, that the chain does not). End to end in
`custom-domain.spec.ts`: none on the platform's host; the hand-over
written down with its domain; a record made through the domain and edited
on the platform, with the two history entries saying so; the carried
session; a request that tries to name a domain; and the account's activity
in a browser. Removing the note in `sessionOf`, and the column from the
history write, each failed it.

## B141 — Re-reading the session does not cost a visitor what they typed ✅ fixed (2026-11-29)

_Issue 463. Found by following one failure of `two-factor.spec.ts`, reported
on pull request 461, to its cause. Nothing open held a number when this was
claimed._

**What it was.** Somebody signed out, on the sign-in page, typed their
address, went to another tab for their password, and came back to an empty
form. An error they had been reading was gone too.

Pages ask the session one thing before they draw: has it been read? Until
it has, a signed-in person and a stranger look alike, so the shell, the
portal, the invitation and the hand-over each draw "Loading…" while the
session is pending. The auth client's `isPending` does not mean "not read
yet". For somebody signed out it is true again on **every** re-read, and
the client re-reads on its own: when the tab becomes visible, when the
browser comes back online, when another tab signs in or out, and after
every step of a sign-in. Each of those blanked the page and built a new
one.

**The second-factor screen.** The sign-in that opens the challenge also
sets off a re-read, ten milliseconds later. So the challenge was drawn,
torn down and drawn again. A code typed into the first went into a field
that was then replaced by an empty one, and "Verify" did nothing and said
nothing, the field being required. The form already carried a workaround
for this very remount, a module-level flag so that it came back as the
challenge and not as a password form (B55). It saved the screen, and not
what was on it.

**How it was found.** `two-factor.spec.ts` failed once in a full run: after
the code and "Verify", the page still showed the challenge, the field
empty, no error. Sixteen repeats passed. A trace of twelve more showed why
they do: the test's typing landed about thirty milliseconds after the
re-read had come back, every time, which is a margin and not a guarantee.
Typing into the field in the very frame it first exists lost the code five
times in five, into a field that a second later was a different element.
A first experiment, delaying the re-read's answer, had shown nothing: it is
the start of the re-read that blanks the page, not its end.

**Now.** The question the pages mean is the one asked: has the session
been *answered once*? `useSession` in `auth-client.ts`, which every such
page reads through, reports "pending" until the first answer and not
again (`sessionRead.ts`). A re-read is then the auth client's business: if
it comes back with a session the page becomes the app, and if it comes
back with none, nothing has changed and nothing is redrawn.

- _Rejected: turning the client's re-reads off._ They are what makes a
  sign-in in one tab show in another, and a session ended elsewhere stop
  here. The re-read was never the fault; blanking the page for it was.
- _Rejected: fixing it page by page._ Four pages ask, and a fifth would
  have to remember.
- _Rejected: making the test wait before it types._ It would have passed,
  and the form would still have eaten a real person's code.

**Kept.** The module-level flag in the sign-in form, as a second line, with
its comment brought up to date. The first load is unchanged: nothing is
drawn until the session has been answered once, and a test watches a whole
page load for the sign-in form ever appearing to somebody signed in.

**Tests.** Unit: `sessionRead.test.ts`. End to end, `session-reread.spec.ts`:
an address and a half-typed password on the sign-in page survive the tab
coming back, in the very same fields; so does an error; so does an address
on a portal's card; and somebody signed in is never shown the sign-in form
while the session is first read. `two-factor.spec.ts`: a code typed in the
frame the challenge first exists is still there, in the same field, and
verifies. Four of those five failed on the code as it was; the fifth is the
guard on the other half and passed, as it should.

## B140 — A custom domain is an origin on the port the deployment is on ✅ fixed (2026-11-29)

_Issue 460. Found while testing B138. B139 is held by an open pull request
(458)._

**What it was.** A verified custom domain was allowed as an origin as
`https://{domain}`, and outside production also `http://{domain}`. A
browser's `Origin` names the port whenever it is not the scheme's default,
and the list is matched exactly. So it described a custom domain on 443 and
nowhere else. On a self-host at `:8443`, or a developer's `:5173`, a page on
a customer's domain was a stranger to the server that served it, in the
three places the list is read:

- the auth library turned away its sign-out, and the page reloaded still
  signed in: the portal's "Log out", the shell's "Sign out", and B138's
  "Sign out and use another account";
- the live-update socket was refused before the upgrade, so the page did
  not hear about changes;
- the co-editing socket was refused the same way.

Production on 443 was never affected, which is how it stayed hidden: the
end-to-end suite runs on a port, and until B138 no test signed out from a
page on the second host in a browser.

**Now.** The origins of a verified domain also include the domain *as the
deployment serves it*: at the platform's own scheme and port, read from
`WEB_URL`. A custom domain is served by the same proxy on the same listener
as the platform, which is the rule the hand-over already redirects by
(`domainOrigin`, B134); the two now agree because they are the same
function.

**One port, and https in production.** Only the platform's port is added.
Another port of the same name is another program, and the domain's owner
need not be the one running it. In production the added origin is `https`
or it is not added: a deployment configured with an `http://` address is a
mistake to be found, not a reason to trust a customer's domain in the
clear. On the standard port the list is exactly what it was.

- _Rejected: match a domain's origin on its hostname and ignore the port._
  That trusts every port of a customer's hostname, for cookies and sockets
  both.
- _Rejected: let the request's own `Host` say which port to trust._ The
  list answers "is this origin one of ours", and an answer taken from the
  request under question is not an answer.
- _Rejected: a setting for it._ The port is already known, twice: in
  `WEB_URL` and in the proxy's listener.

**Tests.** Unit: `domainOrigins.test.ts` — the standard port unchanged, a
self-host on 8443, the dev server, one port and no other, never `http` in
production, and the same list as a socket is matched against. End to end in
`custom-domain.spec.ts`, which runs on a port: the page's origin is
recognised and a neighbouring port's is not; a sign-out from that origin
ends the session and one from another port does not; in a browser, a
member's page on the domain opens its socket and its "Sign out" signs them
out; and B138's test now follows "Sign out and use another account"
through on the domain, which it could not before. The new test failed on
the server as it was.

**About the tests themselves.** The list is cached for a minute and these
tests prove a domain by writing to the database, which drops no cache. A
test that needs the origin now waits for it to be on the list. The older
sign-out assertion in the confinement test (B130) does not wait, and has
passed on the same hostname having been verified moments before; it is
left as it is, and named here.

## B139 — A day typed into search finds what shows that day ✅ fixed (2026-11-29)

_From the time-zone audit (#389): #402. B139 because B138 is held by an open
pull request (#456)._

**What it was.** A table's search matches the stored JSON's text through the
generated `search` column, and a date & time is stored as its UTC instant. A
stand-up at 19:30 on 4 August in Vancouver is `2026-08-05T02:30:00.000Z`, so
searching for `2026-08-04`, the day its cell shows, found nothing, and
`2026-08-05` found it. B35 listed the search index among the renderings that
go through `toText`; it never did (a note there now says so).

**Now.** A search that is exactly a day is also asked as a day filter over
every readable date & time and event field, by the filter planner's own rule
(B35 P2): the day in the asker's zone, else the workspace's, else UTC; for an
event, overlap. The text match is kept and the two are OR'd, so a date
written into a note or held in a `date` field is found as before. Hidden
fields stay out of both halves.

**Rejected.** Indexing the shown day. The index is a generated column, with
no zone to read a day in, and a day is somebody's: the same record is on the
4th in Vancouver and the 5th in Tokyo. Reading a day out of a longer search
("stand-up 2026-08-04") as a filter and the rest as words: that is a query
language, and the search box is not one; the filter bar does it properly.

**Not changed.** The generated index still holds the instant's own tokens,
so near midnight the UTC day matches as well: from Vancouver, `2026-08-05`
also finds the stand-up. Taking those tokens out would need the index to
leave date & times out, a migration of every workspace's tables, for a match
that is wrong only within the offset of midnight. The workspace-wide search
(`routes/search.ts`) is a prefix search across tables and is unchanged.

_(Done 2026-11-30, #474: the workspace-wide search asks a day the same way.
Each table's day conditions are built from its date & time and event fields,
loaded in one query per workspace, and a hit found by its day stands only if
a value the asker can read shows that day.)_

**Proved by.** Unit `searchDay.test.ts`: only a whole search that is a day,
only the fields that hold a moment, and the day read in the asker's zone.
e2e `search-shown-day.spec.ts`: `q=2026-08-04` with `x-time-zone:
America/Vancouver` finds the 19:30 stand-up, a workshop running across the
day and a note that says the date; without the header it finds the workshop
and the note and not the stand-up; a word is still a word. Before the change
the Vancouver search found the note alone: neither the stand-up nor the
workshop.

## B138 — A portal's sign-in card is for somebody who is not signed in ✅ fixed (2026-11-28)

_Issue 455. B137 is held by an open pull request (454)._

**What it was.** A portal's page asked one question, "is there a session,
and did reading my access work?", and drew the sign-in card on any no. That
folded three people into one.

- Somebody **not signed in**, whom the card is for.
- Somebody signed in whose access is **still being granted**. A portal that
  accepts sign-ups grants it on arrival: an emailed link (B133), the door
  through the platform (B134) and a social sign-in all land holding a session
  and no grant. For as long as granting took, they were shown a form asking
  them to sign in. An end-to-end test once passed ten runs in eleven by
  catching that moment.
- Somebody signed in who **has no access and will get none**: the portal is
  by invitation and this address was not invited. The card simply stayed. On
  a custom domain it was a loop, since the card's way in there is the door
  through the platform, which hands them straight back to the card.

**Now.** What the page draws is decided in one place, from what it knows
(`portalAccess.ts`), and the sign-in card is drawn for the first person
only.

| What is known | What is drawn |
| --- | --- |
| The session or the portal's description is still being read | nothing yet |
| There is no portal here | that, to anybody |
| Nobody is signed in, or the server no longer knows the session (401) | the sign-in card |
| Signed in, access not read yet; or refused (403) and not yet asked, or asking | nothing yet |
| Signed in, refused, and asking did not change it | which account, that it has not been let in here, and a way to sign out and use another |
| Signed in, and the page could not find out (no answer, or a 5xx) | that it could not be loaded, and a way to try again |
| Signed in, access read | the portal |

**Asking is one act, and its result is read before it is reported.** The
page asks to be granted access once, then reads the access again, and only
then records how the asking went. Between the grant and the second read
nothing is drawn, so there is no frame in which a granted person is told
they have no access.

**"Could not find out" is not "no".** A network failure used to be the
sign-in card as well. It would now have been "no access", which is a
statement about the person and would have been false; it is its own answer.

- _Rejected: keep the card for a signed-in person with no access, with a
  line above it._ The card's forms sign somebody in, and they are signed in.
  What they can usefully do is sign out, which is one button.
- _Rejected: a way to ask for access from that page._ There is nobody to
  send the request to: a portal by invitation has no route by which a maker
  lets an address in ahead of its owner. That is a gap in the product, and
  the page says what is true rather than promising it.

**Found on the way, not fixed here.** Signing out from a page on a custom
domain is refused when the deployment is reached on a port: the origins
allowed for a custom domain are built without one
(`modules/domainOrigins.ts`). It is the portal's existing "Log out" as much
as the new button, in development and on any self-host that is not on 443.

**Tests.** Unit: `portalAccess.test.ts`, every row of the table and the
rule that being refused is never the sign-in card. End to end in
`portal.spec.ts`: an arrival signed in at a portal that accepts sign-ups,
with the granting slowed and the whole visit watched for the card ever
being drawn; an arrival signed in at a portal by invitation, told so, then
signing out to the card; an app with no portal, signed in. In
`custom-domain.spec.ts`: somebody handed over from the platform to a portal
that has not let them in is told so, and is not offered the door again. The
first two failed on the page as it was.

## B137 — A recurring event repeats on its own clock ✅ fixed (2026-11-28)

_From the time-zone audit (#389): #394 and #395, one function. B137 because
B136 is held by an open pull request (#453)._

**What it was.** B35 made a rule step the wall clock rather than the instant,
so "every day at 09:00" stays at 09:00 through a change of clocks. But the
calendar and agenda passed the *reader's* zone, so a span, which stores no
zone, repeated on whoever was looking. A daily 09:00 in Los Angeles was 09:00
there after its clocks went back on 1 November for a reader in Los Angeles,
and 08:00 for one in Kolkata; an `until` ended on a different occurrence in
Tokyo. And each step added a month to the *previous* occurrence, so 31
January went to "31 February", which is 3 March, and stayed on the 3rd: no
February at all. 29 February yearly moved to 1 March for good. A third fault
turned up in the same loop: it gave up after a thousand steps counted from
the first occurrence, so a daily event begun in 2020 drew nothing in 2026.

**Now.**
- **A rule records its zone when it is written.** `normalize` stamps
  `recurrence.zone` with the zone a typed wall clock is read in (B110's
  second rule): the field's pin, else the writer's, else the workspace's. A
  zone once stamped is kept, so an edit from another zone does not move the
  event. An export writes it (`… (every 1 daily in America/Los_Angeles)`) and
  an import reads it back.
- **A rule repeats in one zone**, `recurrenceZone`: the pin, then the rule's
  zone, then the workspace's, then UTC; never the reader's. The views expand
  in it and only *show* each occurrence in the reader's zone. The workspace's
  zone reaches them through a context of its own (`useWorkspaceZone`, set by
  the same provider as the display zone), not as the display zone's
  fallback, because the display zone can be switched to Tokyo to check
  something and a schedule must not move with it.
- **Each occurrence is worked out from the start and its step number**
  (`occurrenceWall`), with the day clamped to the month's length, so a clamp
  is never carried forward: 31 January monthly is 31 Jan, 28 Feb, 31 Mar,
  30 Apr. This is how `generateSeries` reads a month (B43). Because an
  occurrence no longer depends on the one before, the loop starts just
  before the range instead of at the event's first occurrence.
- **One expansion.** It lives in the SDK's `recurrence.ts`, exported from
  both entry points; the field plugin's `expandOccurrences` had a copy with
  the same month-end fault, and is now that function.

**Rejected.** The workspace's zone for every rule, with nothing on the rule.
It is simpler, but a workspace's zone can be changed, and every event in it
would then move by the difference. A rule written in Los Angeles means Los
Angeles. Stamping the reader's zone in the browser editor instead of on the
server: the API, imports and n8n write rules too, and the server sees them
all.

**Not changed.** A rule stored before this has no zone and repeats in the
workspace's, the best guess left; it gets one the next time the record is
written. The gantt draws one bar per span and does not expand rules.

**Proved by.** Unit `packages/plugin-sdk/src/recurrence.test.ts`: the Los
Angeles change of clocks, the same occurrences in four zones, `until`, the
order of zones, the month end and 29 February, and an event begun in 2020.
`plugins/field-datetime/src/index.test.ts`: the stamp (writer's zone, pin,
kept once written, idempotent, not on an unreadable rule), a bad zone
refused, the round trip through text, and the plugin's expansion. e2e
`recurrence-own-clock.spec.ts`: in a Kolkata browser on 29 October, a
stand-up written from Los Angeles is at 21:30 on 31 October and 22:30 from 1
November, and 31 October monthly falls on 30 November and 31 December. On
main the rule stores no zone, and with that check set aside the stand-up
stays at 21:30 on 1 November.

## B136 — A proof of identity is given on the platform and handed to a custom domain ✅ fixed (2026-11-28)

_Issue 452. A follow-up noted in B135. Nothing open held a number when this
was claimed._

**What it was.** A member working on their workspace's own domain could not
export a table, download a backup or generate a document. Those routes ask
for a fresh proof that it is still the same person (B57): the password
again, a code, or a trip to the identity provider. A session made on a
custom domain is confined (B130) and may not call the route that takes the
proof; since B135 no password is taken on a custom domain at all. So such a
session could never be fresh. The prompt that normally stands in front of
the link did not open either, because the route that says whether a prompt
is needed was refused too, and the click landed on a tab of JSON saying
`recent verification required`.

**Now.** The proof is given where every credential is given, on the
platform, and comes back the way a sign-in does (B134).

1. On the custom domain the prompt is one sentence and one link. The link
   is the domain's `begin` route with `proof=1` and the page the person is
   on.
2. The platform's `/handover` page says which site asked, and puts up the
   prompt it uses for its own exports, by whichever method the account has.
3. `POST /api/handover` with `proof: true` makes a code only if the
   platform's own session is fresh, and marks the record kept beside the
   code. If it is not, the refusal is the one an export gives.
4. `accept` records the proof on the session it makes. The person is back
   on the page they left, and the same click goes through.

**Nothing the browser carries says "proved".** The mark is in the row kept
beside the code, written by the route that checked, and read back as a
proof only when it is exactly `true`. `proof=1` in an address is a request,
and the platform decides.

**A confined session may now read whether it needs a proof**
(`GET /api/me/step-up` joins the short list of routes open to it). That is
what lets the page put up a prompt in place of a refusal. Giving one, the
`POST`, stays closed.

- _Rejected: do the export on the platform's host._ It sends a member away
  from the domain their company gave them for the most ordinary of tasks,
  to a host where they may not be signed in.
- _Rejected: count a hand-over as a proof._ Somebody signed in on the
  platform a week ago is handed over without a question, and a week-old
  session is what the proof exists not to trust.
- _Rejected: resume the download automatically on return._ It would mean
  carrying a download's address through two redirects and acting on it
  unasked. The person comes back to the page and clicks again.

**What a collected code is worth.** As in B134, a session confined to the
tenant's own workspace; with a proof, one that may export that workspace's
data. The tenant owns it.

**Left as it is.** Each hand-over makes a new session on the domain and
leaves the previous one to expire. Somebody who has just signed in on the
platform's page is asked again straight away, as they are on the platform
itself: a sign-in is not a proof there either.

**Tests.** Unit: the record's proof and the two addresses in
`auth/domainHandover.test.ts`, with a lock on where the mark is set and
where it is recorded; `handover.test.ts` for the link and the page's
address. End to end in `custom-domain.spec.ts`: a session on the domain
reads that it needs a proof, cannot give one there and is refused the
export; a hand-over asking for a proof is refused while the platform's
session has none; in a browser, from the click through the platform's
prompt to the download; the same by hand with the exported data read; and
an ordinary sign-in from a proved platform session is not fresh. The
route's check and the plugin's recording were each removed in turn to see
the test fail.

## B135 — No password is asked for, or taken, on a custom domain ✅ shipped (2026-11-28)

_Step 4, the last, of the sign-in design (issue 437). Issue 450. Nothing
open held a number when this was claimed._

**What it was.** The sign-in page on `apps.acme.com` and the portal card on
`crm.acme.com` asked for a password. A custom domain is a hostname its
tenant controls: they proved they hold its DNS and they hold it still. A
session collected there is confined and ends (B130); a sign-in link or a
hand-over's code is confined and single use (B133, B134). A password is
neither. It opens the whole account and does not expire, and a page that
asks for it on a customer's domain teaches people that a customer's domain
is a right place to type it.

**Now, the pages.** Nothing on a custom domain asks for one.

- The sign-in page there is one door, **Sign in through {platform}**, under
  the domain's own name. No password, no sign-up form, no forgotten-password
  link, no guest button. Signing in and creating an account both happen on
  the platform, and the person comes straight back (B134).
- A portal's card there is the emailed link (B133) with the door beside it.
  A new customer gets in the same way: the link's route makes the account
  where the app accepts sign-ups. Where the deployment cannot send mail
  there is no form, and the door is the way in.
- A reset link opened on a custom domain, which only happens when the
  address is moved there by hand, asks for nothing and links to the same
  address on the platform.

**Now, the server.** A request that carries a password is refused on a
custom domain with a 403 that names the platform. This cannot stop a
password being *typed* on a tenant's hostname: a tenant who points the name
at their own server can put up any page, and what is typed there never
reaches this code. What it does is make "the real page never asks" a
property of the system: a form put back by mistake would not work, and
neither would a script written against a customer's domain.

**By what a request carries, not by its path.** For the auth library's
routes the rule is on the body: a top-level `password`, `newPassword` or
`currentPassword`. A list of paths would have to name sign-in, sign-up,
reset, change, the second factor's enrolment and account deletion, and then
be remembered when the library adds one. The fields are three.

- _Rejected: the same body rule on every route._ Outside the auth library a
  field called `password` is as often a mail server's, and a member has to
  be able to set that on their own domain. The platform's own routes that
  take the account's password are named instead (today one, the portal's
  sign-up), and `passwordHost.test.ts` reads the route files and fails when
  a schema gains a password nobody has classified.
- _Rejected: leaving it to the web app._ Then the rule is as true as the
  last change to a form.

**Order at the mount.** After the attempt limiter, so a guess sent to a
custom domain is counted like any other. After the refusal a confined
session already gets on the account's routes (B130), which says the more
exact thing to a session that may not manage the account at all.

**The pages wait to know where they are.** Whether a host is a custom
domain is asked of the server and kept for a few minutes. Until the first
answer the three pages draw nothing: the alternative is a password field on
screen for a moment on exactly the hostname that must never show one.

**What the previous step left conditional is now gone.** B134 hid the
passkey and single sign-on buttons on a custom domain while leaving the
form. The form is not drawn there, so those conditions were removed.

**What is still asked for there.** The passphrase of a passphrase-protected
open app, which is the app's and not an account's. The secrets a member
types into their own workspace's settings. The password-again prompt (B57)
does not open for a confined session: its status route is refused, and the
action goes on to be refused by the server, without a sentence of its own.
That missing sentence is a follow-up.

**Tests.** Unit: `auth/passwordHost.test.ts` (what carries a password, what
a refusal says, and three locks on the source). End to end in
`custom-domain.spec.ts`: sign-in with the right and the wrong password,
sign-up, a reset and the portal's sign-up each refused on the domain with
the same answer and nothing made; a reset request and a link request still
served there; the same requests on the platform's host unchanged; the
sign-in page at three addresses, the moved reset link and the portal's card
read for what they offer, with and without mail; and both pages on the
platform's host still asking. The mount's check and the page's branch were
each removed in turn to see the test fail. The earlier test that signed in
on the domain by password signs in through the hand-over.

## B134 — A custom domain is signed in to through the platform ✅ shipped (2026-11-28)

_Step 3 of the sign-in design (issue 437). Issue 448. Nothing open held a
number when this was claimed._

**What it was.** A password was the only way into an account that worked on
a customer's domain. A passkey is bound to the platform's name. Single
sign-on and a social provider finish with a redirect, and that redirect
lands on the platform on purpose (P-S9): a custom domain is a hostname its
tenant controls. So a member with a passkey could not sign in on
`apps.acme.com` at all, the single sign-on button there signed them in
somewhere else, and somebody already signed in on the platform signed in
again on every customer's domain by typing their password into a page on a
name the tenant can point anywhere.

**Now.** On a custom domain the sign-in page, and a portal's sign-in card,
offer **Sign in through {platform}**. The sign-in happens on the platform,
by any method, and its result is handed over:

1. `GET {domain}/api/auth/domain/begin` keeps a secret in a cookie on the
   domain and sends the browser to the platform's `/handover` page with the
   secret's hash, the domain's name and where the person was going.
2. The platform's page signs them in if they are not, then asks
   `POST /api/handover`. The answer is a redirect to the domain with a
   **code**, or a question to put to the person first.
3. `GET {domain}/api/auth/domain/accept?code=…` spends the code, checks the
   browser is the one that began, and makes a session on the domain.

**What the code is worth.** It crosses a redirect to a tenant's hostname, so
the tenant can collect it, exactly as they could a B133 link, and the answer
is the same one: the code is `sd1.{workspace}.{domain}.{secret}`, the mount
reads the session's scope from that text before it looks at the host, and
the session is confined to that workspace (B130) wherever the code is
presented. It is kept under its hash, lives sixty seconds, and is spent by
being presented, whatever happens next. The plugin then reads back the
session row it wrote and deletes it unless it is confined to the code's
workspace: the guarantee is checked on what was stored, not on what was
meant.

**Why the domain keeps a secret.** Without it anybody could finish a
hand-over they did not start. An attacker makes a code for their own
account and gets somebody to open the accept link; that person is now
working, on a domain they trust, in the attacker's account. So a code is
refused unless the browser presenting it holds the secret whose hash the
code was made for. The hash and not the secret goes through the platform's
address, because an address sits in a history and a referrer, and should
not be enough to finish with.

**Who is asked.** A hand-over tells the domain who somebody is. A member of
the domain's workspace, or a customer with a grant on an app the domain is a
name for, is handed over without a question: the tenant knew already. A
customer of app A is not known to app B's own domain. Anybody else is asked
on the platform's page, by name of the domain and with the address they
would be known by, and nothing is made until they agree. Otherwise a
tenant's page could learn who every signed-in visitor is by sending them
through.

**Whose page may ask.** `POST /api/handover` answers only a request whose
`Origin` is exactly the platform's own. That is narrower than the origins
the deployment allows, which include every custom domain, and the tenant's
page is the one page that must not be able to say yes for a visitor. The
session cookie already stays home on a cross-site request; this is for the
day a custom domain shares a registrable name with the platform. The route
is not under a workspace and is not on the list a confined session may
call, so a session that was itself made on a custom domain cannot start a
hand-over, without the route saying so.

**Where the browser may be sent.** The platform redirects only to a host in
`custom_domains` that is verified, at the platform's own scheme and port:
nothing the caller sends is in that address but the name, and the name has
to be one somebody proved. The landing on the domain is reduced to a path
on it, twice, and is never one of the server's own routes.

**A sign-in that leaves the page.** Single sign-on and a social provider
bring the browser back to the platform's front page, not to the hand-over.
The hand-over's address is kept in the tab's `sessionStorage` for fifteen
minutes and picked up at the front door, once.

- _Rejected: a return address threaded through each provider's callback._
  There are three today, each with its own rule about where it may land
  (P-S9 rewrites one, SAML has a constant), and a fourth would have to be
  remembered.
- _Rejected: a table for codes._ The auth library's short-lived values have
  the three columns a code needs, and a code is read by one atomic delete
  either way. Expired ones are swept by the next hand-over.
- _Rejected: Fastify routes for the domain's half._ The session has to pass
  the hook that confines it, as a SAML sign-in's does.
- _Rejected: deciding "on a custom domain" in the browser by comparing the
  address with the platform's._ A deployment reached by a second name of
  its own is not on a custom domain, and the door there would lead back to
  the page it is on. The web app asks the server what the host is.

**On a custom domain the three buttons are gone.** The passkey, single
sign-on and social buttons are not drawn there, since none can finish. The
password form stays until step 4.

**Not in this step.** Removing the password form on a custom domain (step
4). Device recognition on a custom domain (B58). The session's domain on
audit entries.

**Tests.** Unit: `auth/domainHandover.test.ts` (the code and its scope, the
secret, the landing, the two addresses, the record, who is known, whose page
may ask, and four locks on the source) and `handover.test.ts` in the web
app. End to end in `custom-domain.spec.ts`, over a second host: the silent
path; a code presented by another browser, by none, by one holding only the
hash, and twice; the code and its secret presented on the platform's host;
a stranger asked, and agreeing; every refusal of `POST /api/handover`; and
in a browser, a member already signed in, a visitor signed in nowhere, a
stranger, a sign-in through the identity provider, and a portal's card.
Three of the checks were removed in turn to see the test fail: the browser
check, the question, and the pick-up after the provider.

## B133 — A portal's sign-in link goes to the portal's own domain ✅ shipped (2026-11-27)

_Step 2 of the sign-in design (issue 437). Issue 444. B132 is held by an
open pull request (443)._

**What it was.** Acme's customer opens `crm.acme.com/portal`, asks for a
sign-in link and follows it from their mail. The link went to the platform's
host and signed them in there. They were not signed in on `crm.acme.com`,
where they started.

That was deliberate (P-S9): a link to a tenant's hostname is a link the
tenant can collect, because the name is theirs to point anywhere.

**Now.** A link asked for on a verified custom domain that is a name for the
portal's app is a link to that domain. Following it signs the customer in
there, in a session confined to that domain's workspace (B130), and lands on
the portal's address on that domain.

**What makes it safe is the token, not the address.** B130 confines a
session by the host the sign-in arrives on. That is not enough here: a token
is a string, and whoever has collected it can present it to the platform's
own host instead, where the session would be a whole one.

So a token issued for a custom domain says, in its own text, which workspace
and domain it is for (`sd1.{workspace}.{domain}.{secret}`), and the server
takes the session's scope from the token before it looks at the host. The
token is a random secret that Better Auth looks up exactly, so the part
naming the scope cannot be altered or cut off: the result is a token that
does not exist. A link collected on the tenant's hostname and presented on
the platform's is worth the same confined session there, which the
end-to-end test does.

- _Rejected: a table from token to scope._ The same fact in a second place,
  to be kept, expired and cleaned in step with the library's own.
- _Rejected: the scope beside the token, signed._ A caller presenting the
  token without it would be presenting an ordinary one.

**The verification is unchanged and is Better Auth's own.** The same route
spends the token, the link proves the mailbox to the same standard, and an
unproven account is cleaned up the same way. What changed is where the link
points, what its token is bound to, and one line of the email, which now
says which app and domain it is for. The request still answers the same
neutral 202 whoever asks.

**How the plugin is told.** The library's `generateToken` is handed the
address and nothing else, so the portal's route cannot pass it the request.
The request is in scope for the length of the call instead
(`AsyncLocalStorage`), and a test holds that one request's does not leak
into another running beside it.

**"A name for this app", not "a custom domain".** A link for app A asked for
on app B's domain is somebody typing an address by hand; it gets the
platform's link.

**Landing.** The link asks to land on `/portal`. Better Auth resolves that
against its own base URL before redirecting, so the first version signed
the customer in on their own domain and then sent them to the platform's
for the last step. The redirect is made a path again when a domain's link
was followed on that domain, and only then.

- A crafted link can choose the landing. All it can choose is a path on the
  customer's own domain: the result is never more than a path, and a path
  beginning `//`, which a browser reads as another host, is reduced to one
  slash. That case was caught by the test written for it, before it was
  pushed.
- A domain's link presented anywhere else keeps the library's redirect.
  Nobody is helped onto a tenant's hostname.

**The dev proxy forwards the visitor's `Host` now.** Vite rewrote it to the
API's own address, so the server only ever saw itself and nothing it decides
by host could be exercised in a browser: what a domain is a name for, what a
session made there is good for, where a link lands. The shipped proxy has
always forwarded it. `apps/web/vite.config.ts` says so.

**Not done.**

- **The sign-up verification email** still lands on the platform's host.
  Once a portal on a custom domain signs in by link only (step 4), signing
  up there is asking for a link.
- **Other ways of signing in** on a custom domain (step 3), and **not asking
  for a password there** (step 4).
- **The email itself is not read by a test.** With no mail server in a test
  run it goes to the server's log. What it says, and the link in it, are
  unit-tested; the end-to-end test follows the link as the email writes it.
- The token is in the link, in mail, as every emailed sign-in link is. It is
  spent on first use and expires in minutes.

**Proved by.** Unit `auth/domainLink.test.ts`: the token carries and gives
back its scope, cannot be re-pointed or shortened into another valid one,
and anything not exactly the written shape is an ordinary token; only the
route that spends a token reads its scope; the link's address on an app's
domain and a workspace's; the landing is the same path on the same host, is
left alone when it goes elsewhere, and is never more than a path; the
request does not outlive its call or leak into another · e2e
`custom-domain.spec.ts` "a portal's sign-in link lands on its own domain,
and is worth no more anywhere else": asked for and followed on a second
host (the token bound, the landing `/portal`, the session confined, the
portal's access claimed, the email's subject naming the app, the token
spent); followed in a browser from the address the mail would carry, ending
on the portal on that host, signed in and confined; **a second link
presented on the platform's own host and confined all the same**; a link
asked for on the platform's host ordinary, and confined by the host when
followed on the domain; and a link for an app the domain does not name
ordinary.

## B132 — A formula reads dates in the workspace's zone ✅ fixed (2026-11-27)

_From the time-zone audit (#389): #397. B132 because B128 to B131 were held
by open pull requests (#436, #439, #441, #442)._

**What it was.** Every date function read UTC. In a workspace in Vancouver a
meeting at 19:30 on 4 August is stored as `2026-08-05T02:30:00.000Z`; its
cell said Aug 4, 7:30 PM, and `day({When})` beside it said 5 and `hour()` 2.
At that moment `today()` was the 5th, so `age()` and `isweekend()` were a
day ahead every evening, and `now()` wrote Greenwich's time into a text cell
with nothing to say so.

**Now.** A formula is evaluated in the workspace's zone, else UTC. The
library keeps the model it already had, a wall clock read with UTC getters,
and the zone decides whose wall clock that is. A stored moment is turned
into the workspace's wall clock as it is read; a date & time with no zone,
which is what every date function returns, is a wall clock in that zone, so
a chain stays on one calendar. `now()` and `today()` read the workspace's
clock, and `now()` is still written without an offset. Elapsed time
(`timestamp`, `datediff`, `isfuture`, `ispast`) is measured between real
moments, through a second reader, `instant()`, so two hours across a change
of clocks are two hours. A date has no zone and is untouched.

**Whose zone, and why not the writer's.** A computed value is stored. A
formula evaluated in the zone of whoever saved the record would change each
time somebody elsewhere saved it, and the certification digest with it. So
`prepareEntryData` takes a `workspaceZone` beside the writer's `zone`,
required, so every one of its fourteen callers says it, and none can pass
the writer's by default. The trace behind "explain this value" uses it too,
since it explains the stored value.

**How the zone reaches the functions.** Through a module variable set for
one evaluation (`withEvaluationZone` in `values.ts`), not an argument. The
registry's functions, and any an addon registers, take their arguments and
nothing else; evaluation is synchronous, so nothing can run while it is set,
and it is put back even when the evaluation throws.

**Rejected.** `now()` with an offset (`2026-08-04T19:30-07:00`). It reads
back right, but it is the only date & time in the library with one, and it
would be shown as typed in a text cell. A pin on the referenced field: the
evaluator sees values, not their fields, so a pinned date & time is read in
the workspace's zone like any other. That is left for when someone needs it.

_(Done 2026-11-30, #472: a pinned date & time is read in its pin. See B145.)_

**Not changed.** A workspace with no zone, or in UTC, computes what it did:
every conversion is the identity there, and the tests pin it. The enrichment
field's lookup formula is still evaluated without a zone.

_(Done 2026-11-30, #473: the enrichment field's input formulas are evaluated
in the workspace's zone too, resolved once per entry by the enrichment job.)_

**Proved by.** Unit `plugins/field-calculation/src/workspaceZone.test.ts`,
under three host zones by the package's test script. In Vancouver it checks
the readers of a stored moment, `today`, `now` and `age` at a fixed clock,
chains, elapsed time across the autumn change, dates, and that no zone means
the old answers, with nothing leaking into the next evaluation.
`prepare.test.ts`: the computed value follows the workspace's zone, not the
writer's. e2e `formula-workspace-zone.spec.ts`: written from Tokyo into a
Vancouver workspace, `day()` and `hour()` store 4 and 19, the trace says 19,
and after the workspace moves to UTC a recalculation stores 5 and 2.

## B131 — A time typed into a filter is the asker's time ✅ fixed (2026-11-27)

_From the time-zone audit (#389): #404. B131 because B128 to B130 were held
by open pull requests (#436, #439, #441)._

**What it was.** A filter on a date & time read a bare day in the asker's
zone (B35 P2) and passed anything else through as typed, to be compared as
text with the stored `…Z` value. So `gt 2026-08-05T00:00`, asked from
Vancouver and meaning after their midnight (07:00Z), returned a meeting at
19:30 on the evening of the 4th: the record is `2026-08-05T02:30:00.000Z`,
and "02:30" sorts after "00:00". An operand with an offset was compared
character by character with a column that has none, and a period (`startend`)
read a typed time with `new Date`, which is the *server's* local time.

**Now.** The planner turns a typed time into the instant it means before
either reader sees it. A time with no zone is the asker's, in the order
B110's second rule reads one typed into a field: the field's pin, else the
request's `X-Time-Zone`, else the workspace's, else UTC. A time that names
its zone (`Z`, `+02:00`) is that moment. Both come back fixed-width, so the
comparison is still a text range over the column and the expression index
still serves it. It applies to `eq`, `neq`, the four orderings and either end
of `between`; the operand lives on the plan, so the SQL and the in-memory
reader (constraints, record rules) cannot read it differently.

**Rejected.** Falling back to `new Date(text)` for anything else, such as
"Aug 5, 2026 10:00". It reads the text in the host's zone, so the same filter
would answer differently on two servers. That is the fault #396 took out of
formulas. Such an operand is still compared as typed, as before.

**Not changed.** The table's filter bar is still a free-text box, and its
list request already says the reader's zone, so a time typed there now means
the reader's time without a change to the web app. A bare day still widens
to the whole day.

**Proved by.** Unit `evaluateFilter.test.ts`: in Vancouver a record at
19:30 on the 4th is not after midnight on the 5th, though it is in UTC; an
offset operand is the moment it names; a `between` of two typed times; a typed
time inside a period. `filterDifferential.test.ts` runs the same shapes in
three zones, with a pin and against a period, and finds SQL and memory in
agreement. e2e `filter-typed-time.spec.ts` asks the list endpoint with and
without `x-time-zone: America/Vancouver`. Before the change the Vancouver
question returned both records; the unit tests failed four of four.
## B130 — A session made on a custom domain is for that domain's workspace ✅ fixed (2026-11-27)

_Step 1 of the sign-in design (issue 437), which the owner agreed to on
2026-11-27. Issue 440._

**What was wrong.** A custom domain is a hostname its tenant controls. They
proved they hold its DNS when they verified it, and they hold it still: the
name can be pointed at another server tomorrow, with a valid certificate.
Whatever a visitor's browser sends to that name, the server answering on it
receives.

A session was tied to nothing. `sessions` held a user, a token and an
expiry, and the one question asked of it was "is this valid". Password
sign-in already worked on a custom domain, so anybody who signed in on
`crm.acme.com` left there a cookie that was their whole account when
presented on the platform's own host: every workspace they belong to, their
password and tokens, another tenant's portal. Checked before the change by
signing in on one host and presenting the cookie on another: `200`, with the
person's workspaces listed.

OPERATIONS.md said such a session "cannot be replayed on the platform's own
host". The cookie is host-only, which stops the browser carrying it and does
nothing about the host's owner.

Using it takes control of a verified domain: a hostile tenant, a tenant
whose DNS is compromised, or somebody who picks up a dangling record before
the daily re-check withdraws the domain. The product is unreleased, so
nobody was exposed.

**The fix.** A session made on a custom domain is **confined**. It records
the workspace that domain is a name for (`scope_workspace_id`) and the
domain (`scope_domain`), and is refused everywhere else. A session made on
the platform's own host has neither and is what a session always was.

**Refused unless allowed.** The rule has to hold for routes nobody has
written yet, so it is not a list of what to refuse.

- A route under a workspace (`:workspaceId` in its registered path) is
  allowed for that workspace and refused for any other. That covers the
  portal, whose routes are under a workspace and never check membership.
- A route not under a workspace is refused unless it is one of seven:
  "my workspaces" and search (both narrow to the one workspace, as they
  already did for a workspace-scoped API token, M38), reading and setting
  display preferences, the terms gate, and the feedback button.
- Better Auth's own routes under `/api/auth/` never pass `requireUser`, and
  they are the ones that change a password, an address, a second factor. A
  confined session may call the ones that make a session, read it or end
  it, and no others. Without this a collected session could change the
  account's email and become a whole one.

  The check is made on the path the library will serve, resolved the way
  the mount resolves it, and not on the path that was sent. The first
  version read the raw URL, and `/api/auth/sign-in/../change-password`
  begins with a way in and is served as the password route. Found reading
  the diff, before it was pushed; a test holds the five spellings tried.

- _Rejected: a list of account routes to refuse._ It is right on the day it
  is written and wrong the day somebody adds `/api/me/anything`.
- _Rejected: tying the session to the `Host` it is presented on._ `Host` is
  forged by anything that is not a browser, and the attack is exactly
  somebody who is not one. The scope is on the session and is the same
  wherever the cookie is carried.

**Decided when the session is made, by the server.** Whatever hands a
request to Better Auth says, in a header it sets itself and never forwards,
where the sign-in was asked for; the session hook writes the two columns
from it. **No header, no session:** the safe-looking default (nothing was
said, so it is an ordinary session) is the dangerous one, since a sign-in
path that forgot to say would mint a whole-account session from a tenant's
domain and nothing would look wrong. The portal's sign-up, which calls the
library directly, was such a path and is the second place that sets it.

Read from `Host`, which a browser cannot forge and anything else can. That
is the right way round: forging the platform's name takes credentials that
already open the whole account, and forging a tenant's only asks for less.

**One place reads a session.** Six call sites asked Better Auth for a
session directly (the gate every route passes, two file routes, two
sockets, the open-app capture). Each would have had to remember the scope. They now
go through `sessionOf`, which returns the session with what it is good for,
and a test fails if a second caller of `getSession` appears.

**Sockets.** A confined socket hears events of its workspace only, including
after memberships are re-read, and does not hear events addressed to the
person (a notification).

**The web app.** It reads the two fields from the session. On a confined
session the bell and the invitations link are not drawn, and the account,
notifications, invitations and admin pages show one panel saying where the
account is managed, with a link to the platform's host.

**What a tenant who collects such a session gets.** The ability to act as
that person inside the tenant's own workspace, which the tenant owns and can
already read in full.

**Not done.**

- **A password is still typed on a custom domain.** What changes here is
  what the resulting session is worth. Not asking for the password there is
  step 4, after the emailed link (step 2) and the hand-over from the
  platform (step 3) give people another way in.
- **Audit entries do not record the domain a session was made on.** The
  design said they would. An action taken with a collected session inside
  the tenant's own workspace is attributed to the person, as any action of
  theirs is.
- **The password-again prompt (B57) does not explain itself on a custom
  domain.** The check is refused to a confined session, so the guarded
  action is refused by the server; the screen does not yet say "do this on
  the platform's host".
- **Existing sessions are not touched.** There are none of the other kind
  outside test databases.
- The list of allowed origins still includes every verified custom domain
  on the platform's own host, where no tenant page needs to call it.

**Proved by.** Unit `auth/confinement.test.ts`: the verdict for a route
under its own workspace, another workspace, the portal, the seven open
routes and a route that does not exist yet; that it goes by the route's
registered shape and not by an id in the request; the auth library's routes
split into ways in and ways to change the account, with an unknown path
refused; a dot-segment or an encoded one cannot dress an account route as
a way in; the header's three answers; the socket's set; and three locks on
the server's own source — every open route exists, only `sessionOf` asks
for a session, and the header is named in four files only (where it is
defined, the two places that set it, and the hook that reads it) · `confinement.test.ts`
(web) · e2e `custom-domain.spec.ts` "a session made on a custom domain
reaches that domain's workspace and nothing else": signed in on a second
host, then the same cookie carried to the platform's host, and on both the
workspace opens, "my workspaces" is that one, another workspace of the same
person is refused, as are tokens, devices, emails, step-up, notifications,
invitations, the admin statistics, creating a workspace, and six of the
auth library's account routes each refused as confined; a session made on
the platform's host unchanged; the password still the old one; in a browser
the workspace opens with no bell and the account pages show the panel; and
signing out ends it wherever it was carried. Every way of signing in still
works (the 71 tests of the sign-in, portal, passkey, SSO, two-factor, guest,
step-up, socket and file specs).

## B129 — A workflow writes a date or a period as it reads ✅ fixed (2026-11-27)

_From the time-zone audit (#389): #403. B129 because B128 was held by an open
pull request (#436)._

**What it was.** A `{{field}}` placeholder inside text (an AI step's prompt,
a note a step writes, a series' start) was `String(value)`. A date & time
went in as its raw UTC instant, `2026-08-05T02:30:00.000Z`, and a period as
`[object Object]`. A series started from `{{when}}` began on the instant's
first ten characters, so a record dated 19:30 on 4 August in Vancouver
started its schedule on the 5th.

**Now.** A date & time and a period inside text are written by their kind's
`toText`: on the field's pin, else the workspace's clock, with the offset
(B110's first rule, since a workflow runs with nobody watching; B124 gave
`toText` its zone). Any other value that is an object, which `String` could
only write as `[object Object]`, goes through `toText` too, or as JSON when no
field claims it. A series from a date & time then starts on the workspace's
day, because the text begins with it.

A placeholder that is a whole value (`"{{when}}"` into another record's date
& time) still copies the stored value, unchanged.

**Everything else keeps its text, on purpose.** `generateSeries` reads its
count and its total through text placeholders, and `toText` writes money as
`1234.50 EUR`, a duration as `1h 30m` and a checkbox as `yes`. A number
written into text still reads as one. `{{now}}`, which is not a field, is
still the moment as an ISO instant.

**What it costs.** The record's fields and the workspace's zone, two
lookups, are loaded once per run and only for a step whose config has a
placeholder in it, through the same lazy scope step conditions already use.

**Not changed.** Wizards' notification emails use the same placeholder
function on records drawn from several tables; they keep `String(value)`
for now and are a follow-up.

_(Done 2026-11-29, #459: a wizard's notify step now fills its address,
subject and body through `fieldTextRenderer`, over the fields of every table
the run's steps report, on the workspace's clock.)_

**Proved by.** Unit `workflows/engine.test.ts`: a date & time and a pinned
one, a period, numbers, money and lists left as they were, `{{now}}`, a
whole-value placeholder copied and one inside text rendered, a series' start
on the workspace's day, and an unclaimed object as JSON. e2e
`workflow-actions.spec.ts`: in a Vancouver workspace, a workflow's note reads
"Ada starts 2026-08-04 19:30 -07:00, booked 2026-08-04 19:00 -07:00 →
2026-08-04 20:00 -07:00", and its copied date & time is the stored instant.
Run against the engine before the change it read "starts
2026-08-05T02:30:00.000Z, booked [object Object]".
## B128 — The domains screen says whether a domain is live ✅ shipped (2026-11-26)

_Numbered B124 when it shipped (#432), a number the export record below
already held from an open pull request; renumbered on 2026-11-27 (issue 435).
Commit messages and pull requests from before then say B124._

_Issue 430. B119 put on the screen what to point a domain at; nothing then
looked to see whether it had been done._

**What was missing.** A custom domain takes two DNS records: a `TXT` that
proves the name is yours, and a `CNAME` (or its equivalent) that points it
here. The screen checked the first and said "verified". A domain could sit
at "verified" for ever while opening nothing, or somebody else's site, and
the only way to find out was to type it into a browser. That is the moment
a maker is most likely to give up, or to write in.

**Now.** A proved domain is in one of three states: **live** (this
deployment answers on it), **not pointing here yet** (with the reason and
the record to add), or not yet asked. "Re-check" is offered until it is
live, and the nightly sweep keeps the answer current.

**Asked of the name, not read from its records.** Comparing the domain's
DNS with the deployment's is the obvious check and is wrong in the two cases
that are hardest to set up. An apex domain cannot carry a `CNAME` and is
pointed by an `ALIAS`, a flattened record or a bare address. A domain behind
a CDN has records that name the CDN. In both, the records do not mention
this deployment and the site works. So the check does what a visitor's
browser does: it requests a page on the name and sees who answers.

**What only this deployment can answer.** `GET /api/public/domain/reach`,
on a verified custom domain, returns an HMAC of the name under the server's
own secret. A parked page, a registrar's holding site and another Simitless
deployment all answer something; none can answer that.

- _Rejected: the domain's verification token as the value._ It is published
  in DNS, which is the point of it.
- _Rejected: the existing `/.well-known/simitless-domain-challenge`._ It is
  the owner's file on the owner's server, and stops being theirs once the
  name points here (B119).
- Nothing rests on the value being unforgeable. It sets a label on the
  owner's own screen, and the only party who could forge it is whoever the
  name points at.

**Over HTTPS, following no redirect.** The shipped proxy redirects plain
HTTP, and the first HTTPS request to a new name is what makes it order the
certificate (B111). So the check is also the visit a maker would otherwise
make by hand, and it can fail that first time and pass the next.

**It cannot take a domain away.** The answer goes in two columns of its own
(`reach_checked_at`, `reach_error`), apart from the ownership check's, and
is not counted as failing by the sweep. A name that is proved and not yet
pointed is a job half done. Only losing the proof withdraws trust, as
before. The reach check runs only after the ownership check has passed: one
thing wrong at a time is what an owner can act on.

**Behind the same guard as the ownership check.** The host is a tenant's
choice, so it is resolved and refused if it is an internal address, and the
fetch checks again at connect time.

**Paced.** Every check is a request to the deployment's own public route
from one address, its own. The nightly sweep makes one a second, half the
default public rate limit, so a few hundred domains do not end with the
tail of the list told "not here" by a 429.

**Not done.**

- **A deployment that cannot reach its own public address** (no hairpin
  NAT, or a name that resolves privately from the server) reads every
  domain as not pointing here. Only the label is wrong. OPERATIONS.md says
  so; there is no setting to turn the check off.
- **The two places that run the check are not exercised end to end.**
  "Re-check" and the sweep both need a name whose proof passes, which a test
  run does not have. The check's reasoning is unit-tested with a stand-in
  fetch, the route it asks is tested for real, and the screen is tested from
  what a check records.
- The reason shown is the server's English sentence inside a translated
  line, as the ownership check's reason already is.
- No notice is sent when a live domain stops answering; the screen says so
  the next time it is opened.

**Proved by.** Unit `domainReach.test.ts` (the proof differs by name and by
deployment; the proof, another site's page, another deployment's proof and a
refusal each read correctly; asked over https at the path with no redirect;
every failure a reason and none thrown; an internal address never asked; a
check writes two columns only; the pacing) · e2e `custom-domain.spec.ts` "a
proved domain says whether this site answers on it yet": the three states on
the workspace's domains screen, the proof untouched by a failed reach, and
the route answering on a verified custom host and on nothing else.

## B127 — A table grouped by a date & time is grouped by day ✅ fixed (2026-11-27)

_From the time-zone audit (#389): #399. B127 because B124 and B125 were held
by open pull requests (#431, #433)._

**What it was.** "Group by this field" groups the loaded page client-side,
and it grouped on the stored value. For a date & time that is an instant,
distinct per millisecond and in UTC. Every row was its own group, headed by a
string such as `2026-08-05T02:30:00.000Z`, on a different day from the cell
under it for anybody west of Greenwich. A period grouped as `[object Object]`.
The server's grouping for dashboards (B35 P3) had solved this with calendar
buckets in the reader's zone; the table never got it.

**Now.** A date & time groups by the day it falls on, read in the field's pin
or else the zone the table is read in, the same zone its cells use. A period
groups by the day it starts, and a date by itself. The groups sort on the ISO
day, so they come out in date order, and each is headed by that day as the
table formats dates (the reader's date-format preference). The day is
worked out by a pure helper, `dayGroupOf`, so it has unit tests of its own.

**Not changed.** Grouping is still by day only. A month or a year, which the
dashboards offer, would be a choice somebody could ask for; nobody has. It is
still over the loaded page, as before.

**Proved by.** Unit `apps/web/src/groupDay.test.ts`: a date & time's day in
Vancouver and in Tokyo, a period's start day, a date, and what is left to the
ordinary grouping. e2e `group-by-day.spec.ts`: in a Vancouver browser, three
meetings at 19:30 and 19:45 on the 4th and 11:00 on the 6th group under
"Aug 4, 2026" and "Aug 6, 2026", and under the 5th and the 7th once the
table is switched to Tokyo. Before the change it showed three headings, one
per instant, as raw UTC strings.

## B126 — A spreadsheet's dates arrive as the dates they hold ✅ fixed (2026-11-25)

_From the time-zone audit (#389): #392. First written as B123; renumbered
B126 when #429 merged with B123 first, and B124 and B125 were held by open
pull requests (#431, #433)._

**What it was.** The Excel importer turned every cell into the text the
sheet displays, and for a date that is whatever the cell's format says:
`01/03/2026 14:30` on a day-first sheet, `3/1/26` in Excel's default. The
date & time reader could not read the default at all, so the value was
dropped; and B116 made it readable, but month first, as JavaScript reads US
dates, so a day-first sheet's 1 March became 3 January. Either way the
import said every row was imported: a cell its field could not read was
left out and nobody was told.

**Now.**

- _Excel: the number, not the text._ A cell whose number format is a date's
  (`SSF.is_date`) is read from the serial number Excel stores, through
  `SSF.parse_date_code`, into an ISO wall clock: `2026-03-01` for a date
  format, `2026-03-01T14:30` when the format shows hours, `14:30` for a time
  alone, seconds when the format shows them. The 1904 date system is
  honoured. That has no order to guess and no zone in it; the server reads
  it in the importer's zone like any other wall clock (B116). Every other
  cell is still the text the sheet shows.
- _A cell that cannot be read refuses its row, named._ `rowsToEntryData`
  returns the cells each row's fields could not read, and the import adds
  them to that row's errors (`"When": could not read "…" as Date & time`),
  which the import panel already lists. A cell of spaces is an empty cell,
  as before. Refusing the row rather than making the record without the
  value is the point: the person can fix the cell and import that row again,
  and a record silently missing its date is the thing this was about.
- _A column's date order takes a two-digit year._ `1/3/26` never matched
  the D/M/Y or M/D/Y option, so the order somebody picked was ignored for
  the commonest form there is. Two-digit years follow Excel's own pivot (00
  to 29 are this century, 30 to 99 the last).
- _A 12-hour clock after an ISO date_ (`2026-08-04 2:00 PM`, which is what a
  column's order makes of `4/8/26 2:00 PM`) is read; `13:00 PM` is not.

**Behaviour change.** A file with a cell its field cannot read used to
import that row without the value; it now refuses the row and says why.
That applies to every kind with a `deserialize`, not only dates: a number
column holding `n/a` is refused, where it was imported empty.

**Not changed.** A CSV has no serial numbers, so `01/03/2026` in a CSV with
no column order set is still read month first; the column's date order is
how a person says otherwise, as it was.

**Proved by.** Unit `importer-excel/client.test.ts`: a day-first date &
time, Excel's default date, a time shown at midnight, a time-only cell, the
1904 system, and a number that is not a date. `csv.test.ts`: two-digit years
under each order and the pivot; an unreadable cell named and a cell of
spaces not. `field-datetime/index.test.ts`: the 12-hour clock, noon and
midnight, and an hour that is not one. e2e `import-excel-ui.spec.ts`: in a
Vancouver browser, a day-first sheet imports 1 March at 14:30 and 09:00 as
those moments, its dates as those days, and the row with an unreadable time
is refused with the field and the text named. It failed on the code before
the change (3 imported, the bad row without its date); four of the six
importer tests failed too.

## B125 — The calendar, agenda and gantt honour a pinned zone ✅ fixed (2026-11-26)

_From the time-zone audit (#389): #400. B125 because B123 and B124 were held
by open pull requests (#427, #431)._

**What it was.** A date & time pinned to a zone ("this column is always
Asia/Tokyo") means that zone for everybody (B35). Its cell, a filter on it
(`zoneForField`), a dashboard's buckets and, since B115, a period lock all
read it there. The calendar, the agenda and the gantt read the view's display
zone instead (`useDisplayZone`). So a posting at 11:30 on 5 August in Tokyo
sat in the 4th's cell for a reader in Vancouver, under a cell that said the
5th, and a filter for "on the 5th" found what the calendar put on the 4th.

**Now.** Each view reads its date field through `useFieldZone`: the pin if it
has one, else the display zone. The calendar and the agenda are on their date
field's clock throughout (the day an event falls on, its time, the month's
bounds), because every date they show comes from that field. The gantt reads
each end in its own field's zone, since a departure and an arrival can be
pinned to different cities, and labels each end in it. A `date` has no pin,
so it stays on the view's clock.

**Not changed.** A recurring event's own zone, as against the reader's, is
#394. The 🌐 switcher still moves an unpinned field, as it does in the table.

**Proved by.** e2e `view-pinned-zone.spec.ts`: in a Vancouver browser, a
Tokyo-pinned posting at 02:30Z on 5 August is in the calendar's cell for the
5th, under the agenda's heading for Wednesday 5 August at 11:30, and on a
gantt bar labelled the 5th at both ends. Run before the change, the calendar
had it on the 4th.

## B124 — An export is on the workspace's clock, and imports back ✅ fixed (2026-11-26)

_B110's first rule, implemented, and #393. B124 because B123 was held by an
open pull request (#427)._

**What it was.** Text the server writes with nobody watching (an export,
the PDF sheet, a record email, a document, a record's label, a kind
conversion) was in the field's pin or UTC. A workspace in Vancouver got
every export in Greenwich's time, correctly labelled and read by nobody
there. And an export did not import back:

- a date & time was written to the minute, so `02:34:56.789` came back as
  `02:34:00.000`. Anything stamped by a clock has seconds: an API write, a
  workflow's `{{now}}`;
- a period was written `start → end (every 1 weekly)`, and `deserialize`
  split only on `/` or `,`, so it came back empty, and the import counted the
  row as imported.

**Now.** `toText` is handed a `ZoneContext`, required at every call site as
`normalize` and `deserialize` were in B116, and every caller passes the
workspace's zone (`resolveScopeZone`). That is never the request's: an export
is a file that is passed on, and two people downloading the same table get
the same file. Every moment still carries its offset, so a reader elsewhere
loses nothing. Exporter plugins keep their `toText(field, value)`, a
resolver the host binds to the zone.

A date & time is written to the minute, to the second when it has seconds,
and to the millisecond when it has those: `2026-08-04 19:34:56.789 -07:00`.
Every zone in use is a whole number of minutes from UTC, so the seconds are
read off the instant. A period's text reads back, its rule included: `(every
2 monthly until 2026-12-31)` becomes `{freq, interval: 2, until}`, and an
interval of 1 is left out, as a rule written without one has none.

**Not changed.** A value stored before B35 (a bare wall clock) is still read
as the migration reads it, in the pin or UTC; only the zone it is *written*
in changed. Workflow placeholders do not go through `toText` yet: #403.

**Proved by.** Unit `field-datetime/index.test.ts` ("what toText writes,
deserialize reads back"): written on the workspace's clock or the pin;
seconds and milliseconds only when the value has them; every one of six
instants (the spring-forward gap, both 01:30s of a fall-back night, the
year's last millisecond) written in five zones, pinned and not, and read back
by somebody in Tokyo; a period with no rule, a weekly one and a monthly one
with an end. e2e `export-round-trip.spec.ts`: a Vancouver workspace's CSV
export carries its own clock, the pinned column Paris's, seconds and the
period's rule, and imported into an empty copy (by a request claiming Tokyo,
so the offsets decide) holds the same values. Run against the code before
the change, it failed on the first cell: `2026-08-05 02:34 Z`.

## B123 — An app's custom domains go when the app does ✅ fixed (2026-11-26)

_Noticed by B109, which gave the leftover row a name in workspace settings
("an app that no longer exists") and left it there. Issue 428._

**What was wrong.** Deleting an app removes its tables, views, workflows and
shares. Its custom domains stayed. They are rows in the control database
carrying the app's id, the app is in the workspace's data database, and so
no foreign key joins the two: nothing was ever going to remove them but the
code that deletes the app, and it did not.

A domain whose app was gone was still, in every way that matters, live:

- **verified**, so the proxy went on ordering and renewing its certificate;
- **an allowed origin**, from which a request may carry a session;
- **counted** against the workspace's ten (B117);
- **taken**: nobody else could claim the name, and the workspace could not
  point it at another app without first finding the dead row;
- on the host itself, `/` read as the deleted app and showed "we can't find
  that page" (B121), over an empty sitemap (B122).

**The fix.** `purgeApp` deletes the `custom_domains` rows of that workspace
and app, and drops the cached list of allowed origins when it removed any,
so the name stops being an origin at once and not when the minute is up.
A domain of the workspace itself has no app and is not touched; nor is
another app's.

**Removed, not handed to the workspace.** The alternative was to keep the
name and point it at the workspace. A name that opened a public app would
then start opening the workspace's sign-in page, on the strength of a
deletion that said nothing about domains — and would go on being trusted as
an origin for a purpose nobody chose. Deleting an app deletes what was the
app's.

**Not done.**

- **Rows already orphaned are not swept.** There are none outside test
  databases; workspace settings lists such a row and removes it.
- **The confirmation for deleting an app does not mention its domains.** It
  says the app and all of its data will be deleted, and does not list what
  else goes.
- Other control-plane rows that carry an app's id were not audited here.
  Perspective shares were already removed by the purge.

**Proved by.** e2e `custom-domain.spec.ts` "deleting an app takes its
domains with it, and nobody else's": three verified domains (the doomed
app's, another app's, the workspace's); after the app is deleted its domain
is gone from the workspace's list, the resolver and the proxy's question
both say no, a request from it no longer gets the allowed-origin header
while the other app's still does, and another workspace can claim the name.
It fails without the fix (the domain is still listed).

## B122 — The public pages are short on a custom domain, and the server agrees ✅ shipped (2026-11-25)

_Left undone by B121, by name: "The public pages are not shortened … a short
public link that previews as nothing would be worse than a long one that
previews properly." Issue 425._

**What it is.**

| Domain points at | Before | Now |
| --- | --- | --- |
| one app | `crm.acme.com/open/acme/crm` | `crm.acme.com/open` |
| one app | `crm.acme.com/portal/acme/crm` | `crm.acme.com/portal` |
| one app | `crm.acme.com/open/acme/crm/legal` | `crm.acme.com/open/legal` |
| the workspace | `apps.acme.com/open/acme/crm` | `apps.acme.com/open/crm` |
| the workspace | `apps.acme.com/portal/acme/crm` | `apps.acme.com/portal/crm` |

These are the addresses a maker prints on a poster. A visitor at
`crm.acme.com/` who is not in the workspace now lands on `crm.acme.com/open`.

**Two readers that have to agree.** A browser gets the web app, which reads
the address through B121's translation. A link-preview crawler gets the
server's own page for the same path, and the canonical link on that page is
an address the web app must then open. So the three shapes are written once
on each side (`addresses.ts`; `publicPathOn` in `modules/hostSite.ts`) and an
end-to-end test asks both for each.

**Told apart by length, not by a word.** B121 could give every short address
a first word that is no page of the product. `/open` is a page of the
product on every host. What separates the two spellings here is that the
long one always has a workspace *and* an app after the word, and a short one
never has both: one segment or two is short, three or more is long.

- _So the legal page stays long on a workspace's domain._ `/open/crm/legal`
  would be three segments, the length of `/open/{workspace}/{app}`, and
  reading it back would mean guessing whether "crm" is a workspace. On an
  app's domain there is no such doubt (`/open/legal`: the host names one app
  and there is nowhere for a second name to go), so there it is short.
- A test reads the router's paths and fails if a route is added under
  `/open` or `/portal`, because that changes what a length can mean.

**`/` on an app's domain still sends a visitor to `/open`**, and does not
show the public page at `/`. One address then means one page whoever is
asking; `/` showing the app to a member and its public face to everybody
else is what B109 chose, but as a redirect, so the bar says which of the two
is on screen and a link copied from it opens the same thing for the person
it is sent to.

**The server reads the host.** `hostSiteOf` looks the request's `Host` up
among verified domains, and three things follow it.

- **Link previews.** `/open` and `/portal` answer on an app's domain,
  `/open/{app}` and `/portal/{app}` on a workspace's. Each is not found on
  the other kind of domain and on the platform's own host, which are the
  answers the web app gives. A private app is the same not-found as one that
  does not exist, as before.
- **The canonical link** on a custom domain that names the app is that
  domain and the short address, for the long spelling too. For an app the
  host does not name — every host serves every route — it stays the
  platform's.
- **`robots.txt` and `sitemap.xml` are the domain's own.** The sitemap was
  the platform's on every host: `crm.acme.com/sitemap.xml` listed the
  platform's marketing pages and every other tenant's open apps, under the
  platform's origin, and none of Acme's addresses. It now lists the open
  apps the domain is a name for, where they are on it, and nothing else.

`Host` is the caller's to forge. All a forged one can do is name a domain
somebody has already proved, and the answer is then that domain's own public
pages. The origin in the answer uses `request.protocol`, which honours
`TRUST_PROXY`, and not a forwarded header read by hand. A request on the
platform's own host is recognised without a query.

**The proxy.** Caddy's `/open/*` does not match `/open`. The `@linkbots`
matcher names `/open` and `/portal` on their own, with and without a locale
in front. `caddyfile.test.ts` pins the list; `caddy validate` has to be run
by hand on the changed file, as for any edit to it (OPERATIONS.md).

**Not done.**

- **The platform's copy does not point at the customer's domain.** An open
  app with a domain has two canonical addresses, one per host. Making the
  domain the only one means choosing between a workspace's domain and an
  app's when both exist, and dropping such apps from the platform's sitemap.
  The issue said nothing on the platform's host would change, and nothing
  did.
- The legal page on a workspace's domain keeps the long address (above).
- A portal's sign-in email links to the platform's host, as all mail does:
  somebody who asks for it on `crm.acme.com/portal` is signed in on the
  platform's. Older than this, and the same gap B109 recorded for social
  sign-in.
- An app with its own domain is also listed in its workspace's domain's
  sitemap, if the workspace has one.

**Proved by.** Unit `addresses.test.ts` "the public pages (B122)" (each
shape out and back on each kind of domain, another app of the workspace kept
long on an app's domain, an app nobody has named read by what was typed, the
legal page, the long spelling accepted, the platform's host untouched, and
the router's public routes pinned) · `hostSite.test.ts` (which apps a domain
names; the three shapes; the bare host) · `caddyfile.test.ts` (the matcher)
· e2e `custom-domain.spec.ts` "a public page has a short address on a custom
domain, to a visitor and to a crawler": on an app's domain and then a
workspace's, the preview and canonical link for the short and the long
address, the other kind's spelling not found, the platform's host unchanged
and the short ones not found there, `robots.txt`, a sitemap holding only
that domain's addresses, a private app not found; and in a browser that has
never been to the host, the short address opening the page, the long one
rewritten, and the legal page.

## B121 — An address on a custom domain leaves out what the domain says ✅ shipped (2026-11-25)

_Left undone by B109, by name: "`apps.acme.com` opens
`apps.acme.com/w/acme/a/crm`. Dropping the part the host already says
changes every link the app builds, and is its own piece." Issue 423._

**What it is.** A custom domain is a customer's own name for one workspace,
or for one app. Under it, the address went on spelling both out:

| Domain points at | Before | Now |
| --- | --- | --- |
| the workspace | `apps.acme.com/w/acme` | `apps.acme.com/` |
| the workspace | `apps.acme.com/w/acme/settings` | `apps.acme.com/settings` |
| the workspace | `apps.acme.com/w/acme/a/crm/t/customers` | `apps.acme.com/a/crm/t/customers` |
| one app | `crm.acme.com/w/acme/a/crm` | `crm.acme.com/` |
| one app | `crm.acme.com/w/acme/a/crm/t/customers` | `crm.acme.com/t/customers` |
| one app | `crm.acme.com/w/acme/a/crm/dashboards/sales` | `crm.acme.com/dashboards/sales` |

It did not, in the end, change every link the app builds. B79 put one
translation between the router and the address bar (`addresses.ts`): routes,
links and API calls speak ids, the bar shows names. Leaving out the host's
prefix is a second step in the same place — taken off on the way out, put
back on the way in — and no page, link or route learned about it.

**The markers stay.** `/t/customers`, not `/customers`; `/a/crm`, not `/crm`.

- _Rejected: bare names at the root._ They would share a namespace with the
  product's own pages. A table called "Account", an app called "Templates",
  a dashboard called "Admin" are all plausible, and each would have the
  address of something else. The fix for that is a list of reserved words
  that has to grow with every route anybody adds, checked against every name
  anybody types. With the marker, the first word of a short address is one
  of six fixed ones (`a`, `settings`; `t`, `dashboards`, `workflows`,
  `pages`), none of which is a page, and a test reads the router's own paths
  to keep it so.
- The list is closed on purpose. A route added under `/w/…` and not added
  to it keeps its long address, which works. The test fails until the list
  and the routes agree, so that is a choice somebody makes and not an
  accident.

**`/` is the page, and the page is the front door.** B109 made `/` on a
custom host a front door that redirected: a member to the workspace or app,
anybody else to its public page. Once the workspace's own address is also
`/`, that cannot stand — the router reads every address back from the bar,
so a door at `/` sending a member on to a page whose address is `/` sends
them there again without end. So `/` is read directly as the page the
domain names, and the shell asks the front door's question when it is about
to show that page: a visitor who is not in the workspace still goes to the
public page, a signed-out one with nothing public still gets the sign-in
form. What B109's tests assert is unchanged except the member's address.

**Knowing what the host is, before the first address is read.** The
translation is synchronous and a short address means nothing without the
host's target.

- The last answer is kept in `localStorage` (it was the session's store)
  and given to the translation before the router starts. A link opened in a
  new tab is then read right the first time; a session store starts empty
  in every tab.
- **An old answer is believed for reading addresses**, though the front door
  asks again after five minutes. A domain is re-pointed perhaps once in its
  life, and until the next answer a short address opens under the old
  target. Not believing it would cost every reload after five minutes a
  blank "Loading…", and leave long addresses for the rest of a visit that
  was reloaded on a page the host does not shorten. The shell re-asks in the
  background when the answer it started from is old.
- **A browser that has never asked** meets `/a/crm/t/customers` as a path no
  route matches. The shell recognises the first word, asks what the host is
  before anything else decides what the page is — the sign-in wall included
  — and has the router read the same address again.
- **Nothing is added on the platform's own host.** No route there starts
  with one of the six words, so the question is asked only where the answer
  used to be "not found"; and a host that was not a custom domain when last
  asked is never re-asked in the background.
- A failure to ask falls back on the last answer of any age, so a short
  address still opens offline (B77).

**Inside what the host names, and nowhere else.** On an app's domain the
workspace's settings are `crm.acme.com/w/acme/settings`: reachable, and
plainly somewhere else. The workspace's short spelling is not read there
(`/settings` on an app's domain is not found), so an address never means
two things depending on which kind of domain it is typed on.

**The long address keeps working** on the custom host, as ids do everywhere,
and the bar is rewritten to the short one once the host's target is known.

**Page timings** are reported under the internal path, so one screen is one
route in the report whichever host it was opened on. The server already
masks what follows each marker.

**Not done.**

- **The public pages are not shortened.** `/open/acme/crm` and
  `/portal/acme/crm` are the same on a custom domain. The shipped proxy
  hands link-preview crawlers on `/open/*` to the server, which reads the
  workspace and the app out of the path, and the sitemap lists those
  addresses; a shorter one needs the server to read them from the host. A
  short public link that previews as nothing would be worse than a long one
  that previews properly.
- **A long address opened in a browser that has never asked** stays long
  until that browser visits `/` or a short address on the host. Asking on
  every `/w/…` load would be the one request this adds to the platform's
  own host. Nothing the product produces on a custom host is a long address
  once the target is known, and mail still links to the platform's host.
- **A domain pointed somewhere else** is noticed on the next answer, not at
  once: for up to one page load a short address opens under the old target.
- Links in mail and notifications are built by the server from `WEB_URL`
  and are unchanged.

**Proved by.** Unit `addresses.test.ts` "on a custom domain": every route
under a workspace and an app shortened and read back, on each kind of
domain; the rest of the workspace kept long on an app's domain; the long
spelling accepted and its short one named as canonical; another workspace,
the public pages and the platform's own host untouched; and the six words
checked against the router's paths in both directions · `hostTarget.test.ts`
(the last answer primes the translation at any age, an old one is due a
check, a host that was never a custom domain is never re-asked) · e2e
`custom-domain.spec.ts` "an address on a custom domain leaves out what the
domain names", over a second host: a long address rewritten in the bar, the
links on the page short, a reload, a colleague's browser that has never
been to the host, a signed-out visitor kept at the address, the platform's
own host unchanged and the short words not found there, then the same for
an app's domain with the workspace's settings left long; and "the front
door…" now also opens `/` a second time for a visitor, once the host is
known.

## B120 — A setting in `.env` reaches the server ✅ fixed (2026-11-24)

_Found while adding a setting (B119) that had to be written into the compose
file by hand before it did anything._

**What happened.** `docker-compose.prod.yml` gave the server an explicit
`environment:` list. Compose reads `.env` to fill in the `${…}` of the
compose file; it does not hand `.env` to a container, and no service had an
`env_file`. So the server received the settings the file named and no
others. Counted on the day:

- `.env.example` documents 106 settings;
- the compose file set 25 on the server, and three more are for Compose
  and the proxy themselves;
- **78 did nothing when set in `.env`**, and nothing said so. The server
  started on its defaults.

Among the 78: `CREDENTIALS_SECRET`, which `.env.example` lists as
security-load-bearing (unset, stored credentials are encrypted under a key
derived from the session secret); every rate limit; the scheduled backups
(`BACKUP_KEEP_DAILY`, so they stayed off); `PLAN_LIMITS`; all of `AI_*`,
single sign-on and social sign-in; and `GEOCODER_URL` and `MAP_TILE_URL`,
two of the six settings the self-hosting guide's own "what you should set
before real use" table names, for privacy reasons.

`config.test.ts` could not see it. It holds `.env.example` to the schema in
both directions, which proves every setting is documented and says nothing
about whether one can be set.

**The server is given the whole file.** `env_file: .env` on the server and
the migration step, the two that have to agree. `environment:` stays for
what the compose file works out from `DOMAIN` and `POSTGRES_PASSWORD`, and
Compose gives `environment:` precedence, so those cannot be overridden: a
`.env` started from `.env.example` with a development database URL left in
still reaches this stack's own Postgres.

**Rejected: naming all 106 in the compose file.** It is what was there, at a
quarter of the size, and it had already fallen behind: every setting added
since needed a second edit that nothing asked for. A test could have
enforced it, at the cost of a list that is pure repetition.

**The pass-through lines stay** (`SMTP_URL: ${SMTP_URL:-}` and the like).
They now say what `env_file` would have said anyway. Removing them is a
tidy-up with no effect, and leaving them keeps this change to the one that
matters.

**What changes for somebody already running it.** A setting that sat in
`.env` doing nothing takes effect on the first `up` after upgrading. That is
the fix, and it is also a change of behaviour on a running deployment: a
rate limit somebody set and forgot, a backup schedule, a plan table. The
self-hosting guide says to read `.env` once before upgrading. Nothing has
been released, so there is no installed base to surprise.

**Not done.**

- The whole of `.env` is in the server's environment now, including
  `POSTGRES_PASSWORD`. It was already there inside the database URL.
- The `web` and `caddy` containers are not given the file. Neither reads
  settings beyond the ones named for it.
- A value containing `$` is interpolated by Compose in `.env` as it is in
  the compose file. Unchanged, and not tested here.
- Needs Docker Compose 2.24 or newer for the optional form of `env_file`.
  Checked on 5.6.1 only.

**Proved by.** `composeEnv.test.ts`. Read as text, always: the server and
the migration step are given `.env`, and the derived settings are still set
by the file. And, where there is a `docker compose` to ask (skipped
otherwise), what it renders for the server: a setting the file does not
name arrives, one with braces and quotes arrives as written, a stray
`CORS_ORIGIN`, `NODE_ENV`, database URL or `WEB_URL` in `.env` does not
override the derived one, and a setting nobody set is absent. Two of the
five fail on the compose file as it was.
## B119 — The domains screen says what to put in DNS ✅ shipped (2026-11-24)

_Left open twice: B111 noted that the settings screen offers both proofs of
ownership "without saying which survives", and nothing had ever said what a
domain should be pointed at._

**What the screen did.** Its introduction ended "then point it at this
platform". It did not say at what, because nothing in the app knew: the
address is the operator's to choose, and it reached nobody but the reader of
OPERATIONS.md. So the person who had just proved a domain was theirs had to
ask somebody what to do next.

It also showed a pending domain two ways to prove ownership as equals: a
`TXT` record, "or serve that value as plain text at" a path on the site.
They are not equals. Once the domain points here that path is the
platform's, which does not serve a customer's token (B111: if it did,
anybody could claim a name already pointed here). The daily re-check then
passes by the record alone, and a customer who used the file loses the
domain seven days after pointing it here. And once a domain was verified
the instructions disappeared, so the record looked finished with.

**Now each domain shows the records, in the order the job is done.**

- _Prove it_ (until proved): the `TXT` record, "leave this record in
  place", and the file with "only works until the domain points here".
- _Point it here_ (always): `CNAME <domain> → <target>`, and for a domain
  with no subdomain, where a `CNAME` is not allowed, an `ALIAS`/`ANAME` to
  the same name or an `A` record to its address.
- _Once proved_: "Keep the TXT record, which is checked every day", by name.

On every row and not once for the screen, because each row is a set of
instructions somebody follows on its own, and the pointing record is what
they come back for when a site stops answering.

**The target is a setting, with a default that is right when nothing is
unusual.** `CUSTOM_DOMAIN_TARGET`; unset, the host of `WEB_URL`. A CDN in
front of the platform's own name is the case that needs it set, to the
second, DNS-only name B111 describes. It cannot be guessed, and showing the
wrong one sends every customer to a name their `CNAME` is refused at.
OPERATIONS.md says so beside the CDN instructions.

- _A name, never an address._ An address is what an operator changes when
  they move the server, and a name moves with it. The one case that needs
  an address (an `A` record at a bare domain) is told to look it up from the
  name. The cost: those customers have to change their record if the
  address changes, which is true of any `A` record and is why the sentence
  offers `ALIAS`/`ANAME` first.
- _A setting that is not a host name is passed over_ for the platform's
  own, on the grounds that a record somebody copies into their DNS has to
  be one that can work.
- _Whether a domain is bare is not guessed._ `acme.co.uk` has three labels
  and no subdomain; telling which needs the public suffix list. Both
  sentences are shown for every domain.

**The file method stays offered.** It is how somebody proves a domain whose
DNS they can serve files from before they can edit records, and it is
honest now about what it is good for. Removing it was considered and left:
it does no harm said plainly.

**Not done.**

- The screen does not check that the domain actually points at the target,
  or say when it does not. A domain can be proved and pointed nowhere.
- Nothing tells a customer who already proved by file that they need the
  record: it is said on the screen for a pending domain, and the daily
  re-check's failure is shown when it comes.
- The setting is one name for the whole deployment.

**Proved by.** Unit `domainTarget.test.ts` (the platform's host by default,
the operator's when set, a bare host out of a pasted URL, a setting that is
not a host passed over) · e2e `custom-domain.spec.ts`: a claim and the lists
carry the target; the settings screen shows the `CNAME`, the bare-domain
sentence, "leave this record in place" and what the file is good for on a
pending domain, and on a proved one the record to keep by name, without the
instructions for proving.

## B118 — The schedule scans read every workspace at once ✅ fixed (2026-11-24)

_Found by a test that failed once: `schedule-zone.spec.ts` (B112) waits for a
real scheduled run and got none inside its hundred seconds, late in a
two-worker run. Run alone it passed, with sixteen seconds to spare._

**What the scans did.** The workflow scheduler and the connector scheduler
each wake once a minute and each walked the workspaces with
`forEachWorkspace`: open a connection, one `SELECT`, close it, next
workspace. Measured on an idle machine, the workflow scan's sweep alone:

| Workspaces | A connection each | One read across all |
| --- | --- | --- |
| 284 | 7.0 to 7.5 s | 70 to 81 ms |
| 582 | 23.5 to 24.4 s | not measured |

About 25 to 40 ms a workspace, nearly all of it the connection, twice a
minute (once per scheduler), whether or not anything anywhere was scheduled.

**What that cost.**

- _Runs were late by the sweep._ Workspaces are visited in the order they
  were made, so the newest fired last: up to sixty seconds for where the
  scan's tick falls in the minute, plus the sweep. At 582 workspaces that is
  84 seconds with nothing else running, and the test allows 100.
- _In a straight line with size._ At about 1,450 workspaces on this machine
  the sweep is longer than the minute between scans.
- _A workspace that could not be read lost its run in silence._
  `forEachWorkspace` returns its failures and the scan did not look at them.

The same shape as the sitemap (2026-11-16) and the admin counts, and already
solved for them: `readAcrossWorkspaces` reads one table across every schema
in a `UNION ALL` a hundred at a time. Its own comment said `forEachWorkspace`
was "the right tool for a sweep that does something in each workspace on a
timer", which is how the two scans came to be left on it. That comment is
corrected: it is right for a sweep that *changes* something everywhere,
rarely (the nightly retention pass, an admin clearing every webhook log),
and wrong for anything that only reads.

**Now.** Each scan is one read across all workspaces, and a workspace's
pooled connection is opened only when something in it is due. Two `SELECT`s
written by hand replace two Drizzle queries, so a database test holds the
new rows to the old ones: the same workflows, JSON columns as objects, a
connector's last sync as a moment.

**A workspace that cannot be read is said.** `readSchemasTolerantly` already
left such a schema out, which is right for a sitemap. For a scan it is a run
that did not happen, so the readers take a callback and the scan logs which
workspaces, and that their runs for the minute are skipped. Not retried: the
next scan asks about the next minute, and a table that cannot be read is
almost always a workspace being made or deleted. A connector is different by
construction and loses nothing: it is due from its own last sync, so the next
scan finds it due again.

**How a trigger decides it is due is untouched.** The windows, the hour of
lookback and the clock-change handling of B112 are exactly as they were;
only how the rows are found changed.

**Proposed in the issue and not done.**

- _"A scan still running when the next is due does not start a second."_
  With the sweep gone, a scan is long only when a *run* is: runs are awaited
  one after another inside it. Refusing to start the next scan would then
  skip that minute's runs for everybody, which is worse than two scans
  overlapping. Within one process a workflow cannot fire twice for a minute
  (`lastFired`), so overlap is harmless there.
- _"The next scan still covers the minute"_ for a workspace that could not be
  read. Logged instead, for the reason above.

**Noticed, not changed, and not reproduced.**

- Runs are awaited in turn, across workspaces: one workspace's slow workflow
  (a webhook that takes thirty seconds) delays everybody's after it in that
  scan.
- A scan asks about the sixty seconds before its own tick, and ticks are
  sixty seconds apart *at least*. A tick that comes late leaves a gap the
  width of its lateness between two windows, and a schedule whose minute
  falls in that gap would be missed. This is from reading the code; no test
  here shows it happening.

**Proved by.** `routing.test.ts` (the reader names the schema it left out,
and names none when all were read) · `scheduler.db.test.ts`, against a real
Postgres with three provisioned workspaces: the enabled workflows of every
workspace equal to what the per-workspace read returns, a paused one not
handed over; connectors with a schedule and not those without, with the last
sync as a moment or null; a workspace whose table is the wrong shape named
and everybody else still read · e2e `schedule-zone.spec.ts`, unchanged, now
with the sweep's seconds back in its margin.
## B117 — Custom domains are counted, not sold ✅ shipped (2026-11-23)

_The owner, 2026-11-21, asked whether a custom domain should be a paid
feature: "I think we should have minimum blockers to adoption. We charge for
the workspace hosting mostly."_

**Where it stood.** COMMERCIAL.md listed "custom domain" under the Studio
tier, and the platform has a `customDomain` plan feature that a plan can
withhold. No plan named it, here or in the commercial repository, so nobody
was in fact refused. And nothing limited how many a workspace could claim.

**Not sold.** A custom domain costs the deployment a row and a certificate.
It is also the thing that makes a published app look like the customer's
own, which is the moment they show it to somebody else. Putting that behind
the second paid tier charges for the cheapest thing the product does at the
point where it would spread.

**But counted.** What a custom domain can cost is somebody else's: once the
shipped proxy serves customers' hosts (B111), each claimed name can have a
certificate ordered for it, out of an allowance the certificate authority
gives the whole deployment. One workspace claiming hundreds of names could
use it up for everybody. A price does not stop that and a count does.

- `MAX_CUSTOM_DOMAINS_PER_WORKSPACE`, **ten** by default, and on by default
  where the entry and app quotas are off: those protect an operator's disk,
  which is the operator's to judge, and this protects an allowance that is
  not theirs to raise. Ten is far more than a workspace with a name per
  customer-facing app needs. Zero is no limit, as everywhere.
- **Claims are counted whether or not they are proved.** An unproved claim
  is one DNS record away from a certificate order, and a limit that counted
  only proved ones could be walked past by never proving any.
- **Resolved like every other limit**: an operator's override on the
  workspace (`quotaCustomDomains`), then the plan (`customDomains`, a new
  key a plan can set), then the default. So a plan can still sell *more*
  domains, to an agency with a name per client, without the first one
  costing anything.
- **Checked only when a domain is claimed.** Lowering a limit takes nothing
  away, for the reason the plan gate never did: a billing or configuration
  change must not take a customer's site off the air.
- Claiming one's own pending domain again is not one more domain, and a
  name that is already taken is refused for that before the limit is
  mentioned.

**The feature flag stays in the contract.** `customDomain` is part of the
versioned interface a commercial build compiles against; removing it is a
breaking change to save one line. It is documented as unused, and the check
that honours it stays, so a build that does name it is still obeyed.

**Not done.**

- No screen shows the limit or how much of it is used; the refusal is the
  first a person hears of it, and it says both numbers.
- No limit across a deployment, or per account across workspaces. Somebody
  with many workspaces has ten in each. The per-user workspace limit is what
  bounds that today.
- Nothing rate-limits *claiming and removing* in a loop, beyond the
  capability it needs (`workspace.edit` or `app.edit`).

**Proved by.** Unit `domains.test.ts` (`domainLimitError`: under, at and
over the limit, the singular, zero as no limit) · e2e
`custom-domain.spec.ts` "a workspace is refused one domain more than its
limit, and told the numbers": ten accepted with nothing configured, the
eleventh refused through the workspace's door and the app's, room made by
removing one, a pending domain re-claimed, an operator's override raising it
and zero lifting it, and another workspace unaffected. It fails without the
check (the eleventh is accepted).
## B116 — A typed wall clock is read in the writer's zone ✅ fixed (2026-11-23)

_B110's second rule, implemented: #391. B116 because B111, B114 and B115
were held by open pull requests (#407, #411, #414)._

**What it was.** A date & time sent with no zone of its own was read in
three different ways, none of them the writer's:

- through the API, or as an imported cell in the `T` form
  (`2026-08-04T14:00`): UTC, or the field's pin (B35);
- as an imported cell with a space (`2026-08-04 14:00`) or written out
  (`Aug 4, 2026 2:00 PM`): `new Date()`, so the **server process's** `TZ`,
  and a pin was ignored;
- a written-out *date* (`8/4/2026`) into a `date` field: local midnight read
  back with UTC getters, so the day before on any server east of UTC.

So `14:00` from an n8n flow, an AI agent or a spreadsheet in Vancouver landed
seven hours early, while a filter for the same string from the same client
was read in its own zone. The import route already knew the importer's zone,
and used it only for a default's "today".

**Now.** `deserialize` and `normalize` are handed a `ZoneContext` the host
resolved: the request's zone (`resolveRequestZone`) where a request is
behind the write, the workspace's (`resolveScopeZone`) where none is. In
`field-datetime`, one reader (`readWallOrInstant`) takes all three shapes:
ISO in either form, read in the zone; text naming its zone, kept; written-out
text, whose wall clock the engine read in the host's `TZ` and which is taken
back out with local getters (which undo exactly that) and read in the zone.
A bare date into a date & time is that day's midnight there. A field's pin
still wins over the writer's zone.

A `date` field takes its day from the same reader: written-out text keeps
the day it names on any server, and a moment (`…T23:30:00-07:00`) is dated by
the writer's calendar.

**`prepareEntryData` needs a zone on every call now**, not only a create:
a PATCH with `14:00` in it means somebody's 14:00 as much as a create does.
Updates from the API and the portal pass the request's zone; a snapshot
restore, a recalculation, the background recompute and a collaborative edit
(whose browser form already sent instants) pass the workspace's.

**Which hooks.** Only the two reading hooks changed. `toText`, the writing
side and B110's first rule (the workspace's zone for text the server
writes), is #393's and #403's, so each pull request carries the part of the
SDK change it needs and is complete on its own.

**What a client sees.** The OpenAPI description and the MCP `create_entry`
and `update_entry` tools say how a time without an offset is read, and how
to be exact. OPERATIONS.md says it beside the query chain.

**Not changed.** Excel's `3/1/26 14:30`, which SheetJS hands over as month
first and the reader cannot parse: #392. The v1 importer, whose values are
instants and plain days already, goes through the same hooks with the
workspace's zone.

**Proved by.** Unit `field-datetime/index.test.ts` ("a typed wall clock is
read in the writer's zone"): an API write in the writer's zone and in a pin's;
the `T` and space forms alike, pinned or not; written-out text; a bare date;
moments naming their zone; a period's two halves; a written-out date on its
day; a moment dated by the writer's calendar. The package's tests run under
UTC, America/Vancouver and Asia/Kolkata; 7 of these failed on a UTC server
before the change and 8 under Kolkata. e2e `wall-clock-zone.spec.ts`: an API
create read in the request's zone, then UTC with none, then the workspace's;
an update read the same way; an import in either form, a pinned column and
a written-out date. Both failed before the change.

## B115 — A period lock reads a pinned date & time in its pin ✅ fixed (2026-11-22)

_From the time-zone audit (#389): #401. B115 because B111, B113 and B114 were
held by open pull requests (#407, #409, #411)._

**What it was.** B41 reads a period lock's days in the workspace's zone, on
`resolveScopeZone`'s reasoning: where the month ends is the maker's clock,
not each writer's. It never looked at a field's pinned zone (B35), which
everything else reading that column honours: its cell, a filter on it
(`zoneForField`), a dashboard's buckets, a child aggregate's condition. So
in a workspace in Vancouver, a ledger whose "Posted" column is pinned to
Tokyo and closed through 31 March froze a posting at 01:00 on 1 April in
Tokyo, because it is still the 31st in Vancouver. Every filter on the
column called that record April, and every write to it was refused as
March.

**Now.** `dayOf` reads a date & time through `zoneForField`: the pin if it
is a real zone, else the workspace's. One function, so creates, edits,
deletes and a sub-table's lines all follow it.

**Why the pin wins here as well.** A pinned column is a statement about
what the value means ("posted, Tokyo time"), and B35 made it binding on
every reader. A lock that disagreed with the filter on the same column
would freeze a record nobody could find by filtering for the closed
period.

**Not changed.** A `date` field has no zone and is read as it is. The
closing day itself (`until`) is a calendar date, as before.

**Proved by.** Unit `periodLock.test.ts`: a Tokyo-pinned value at 16:00Z on
the 31st is 1 April, one at 14:00Z is the 31st, and a pin that is not a zone
is ignored. e2e `period-lock.spec.ts`: in a Vancouver workspace with the
column pinned to Tokyo and closed through 31 March, a posting at 01:00 on 1
April Tokyo time is accepted, one at 23:00 on 31 March is refused, and a
filter for "on or before the 31st" does not return the accepted posting, so
the filter and the lock agree about it. Both tests failed before the change:
the April posting was refused with a 422.

## B114 — A formula reads a date the same on every server ✅ fixed (2026-11-22)

_From the time-zone audit (#389): #396. B114 because B111 to B113 were held
by open pull requests (#407, #408, #409)._

**What it was.** The formula library says "everything here is UTC", and
its getters were. Its parser was not. `date()` handed strings to
`new Date()`, which reads a date or time written without a zone in the
server process's own zone. The library writes its own date & times in
exactly that form (`2026-08-04T10:00`, no `Z`), so every function chained
on another's answer moved with `TZ`. On a server in Vancouver,
`hour(datetime(2026, 8, 4, 10, 0))` was 17, `dateadd` by an hour gave
18:00, and `formatdate("2026-08-04")` said Aug 3, because it formatted
without `timeZone`. In Kolkata, `datevalue("Aug 4, 2026")` gave the 3rd. A
computed value is stored, recomputed and hashed into the certification
digest, so the same build wrote different data on two machines. The whole
unit suite passed under four zones, because nothing chained.

**Now.** `date()` reads an ISO date & time with no zone as UTC, keeps
anything that names its zone as written, and for other text (`Aug 4,
2026`) takes the wall clock the engine read and puts it in UTC instead of
the host's zone. The engine still decides what the words mean; only the
zone is corrected. `formatdate` formats in UTC, as `dayname` and
`monthname` already did.

**On a UTC host nothing changes**, and the shipped images are UTC. So the
values already stored by them are what this computes. Values stored on a
self-hosted machine with another `TZ` will change when they are next
recomputed, to what a UTC host always gave.

**The tests now run where the bug lives.** The package's `test` script runs
the suite three times: in the caller's zone, in America/Vancouver, and in
Asia/Kolkata (half an hour off, so an hour-only correction would not pass).
One test already set `TZ` itself (`dates.test.ts`), and it covered the
getters, not the parse.

**Also in passing.** `dateadd(x, 1, "hours")` added a day: the unit table
knows "hour", and an unknown unit falls back to a day. Units are now read in
any case, singular or plural. The fallback is kept for a formula stored with
some other word.

**Not changed.** Whose *day* `today()`, `now()` and `day({a date & time})`
answer: still UTC's in every workspace. That is #397, under B110's first
rule.

**Proved by.** Unit `hostZone.test.ts`: the library's own date & time read
back, chained, formatted, written out with no zone, with a zone, and
units in the plural. All but the units test pass on a UTC host whatever the
code does; under Vancouver and Kolkata five failed before the change, and
the units test failed everywhere.

## B113 — A switched zone belongs to the view that switched it ✅ fixed (2026-11-22)

_From the time-zone audit (#389): #398. Numbered B113 because B111 and B112
were held by open pull requests (#407, #408)._

**What it was.** B35 P2 made the 🌐 switcher move the question as well as
the rendering: a table read in Tokyo is filtered on Tokyo's days. It did that
by writing one module-level zone in `api.ts` that every later request
carried as `X-Time-Zone`, and nothing set it back. Switch a table to Tokyo,
leave it, and the tab went on asking in Tokyo. A dashboard bucketed Tokyo's
days with nothing on screen saying so. An import read its wall clocks in
Tokyo. And a workspace made next was stored as Tokyo's (B107), so every
record made in it with nobody watching was dated by Tokyo's calendar. Seen
in a Vancouver browser before the fix: the new workspace came back with
`defaultZone: "Asia/Tokyo"`.

**Two zones, kept apart.**

- _The reader's own_ goes on every request: their remembered zone (☆) if they
  set one, else the browser's. It is set at the root, from the display
  preferences the root already loads, and nowhere else. The table read its
  preferences under a cache key of its own (`["me-prefs"]`); it now shares
  the root's, so remembering a zone at the table moves the reader's zone too.
- _A view's_ goes only on the reads that view makes for itself: its rows, the
  ids behind "select all matching", a sub-table's children, the pivot's
  aggregate. They go out through `inZone(zone, call)`, and the zone is part
  of each query's key, so a switch is a new question that asks itself
  instead of an invalidation.

**Writes are the reader's.** A record created, edited or imported from a
table switched to Tokyo is still made by somebody in their own zone. A
default of "today" (B107) and a wall clock in an imported file (B110's second
rule) are theirs, not the view's. That is a change for imports, which used to
carry whatever the switcher last said.

**Why a scoped helper and not an argument.** `inZone` holds only while its
call runs synchronously. That is enough, because every function in `api`
builds its request, headers included, before its first `await`, and
`request` reads the zone on its first line. A unit test covers a request
started while a scoped one is still in flight. Rejected: a zone argument on
each function a view calls, some of which already take eleven positional
arguments, where the next one added would be the one that forgot it.

**The pivot.** The audit said the pivot kept its old buckets after a switch.
In a browser it did not, but only by accident. Its effect depended on a
value that changes on every render, so it re-asked on every render, the
switch included (#410). Its query key now carries the zone, so it re-asks
on a switch on purpose, and still will when #410 stops the rest.

**Not done.**

- An export link is a plain navigation and carries no header. Its zone is
  B110's (the workspace's), and that is #393's.
- System timestamps outside the table (history, comments, notifications)
  still show in the browser's zone, not the switched or remembered one.
- The first requests after a page loads use the browser's zone until the
  preferences arrive, for a reader who remembered another.

**Proved by.** Unit `apps/web/src/requestZone.test.ts`: the reader's zone by
default; a view's inside `inZone` and the reader's straight after; not
leaking into a request started while a scoped one is in flight; nesting and
unwinding; the device's zone with none remembered, and an invalid one
ignored. e2e `request-zone.spec.ts`: in a Vancouver browser a table is
switched to Tokyo and still asks in Tokyo; after leaving it, no request
carries Tokyo and a workspace made from the page is stored as Vancouver; a
pivot by day shows the 4th, then the 5th after a switch to Tokyo. The first
e2e test failed before the change; the pivot test passed, for the reason
above.

## B112 — A schedule is read on the workspace's clock ✅ fixed (2026-11-22)

_From the time-zone audit (#389): #390. B107 said it had not looked at this:
"whether every day at 09:00 is the workspace's nine or UTC's is a separate
question". It was neither. Numbered B112 because #406 (B110) and #407 (B111)
were open._

**What it was.** A workflow's `schedule` trigger and a connector's sync
schedule handed their cron expression to croner with no zone, so it was read
in the server process's `TZ`. On the shipped images that is UTC: a workspace
in Vancouver that wrote `0 9 * * *` got its run at two in the morning. On a
self-hosted machine with `TZ` set, the same expression ran at a different
moment again. Every other path in the platform refuses the host's zone
(`requestZone.ts` calls it "a deployment accident"); this one used nothing
else.

**Now.** The schedule is read in the workspace's zone (B107's setting),
else UTC. Both scans read every workspace's zone in one control-plane query
per scan (`workspaceZones`), not one per workspace per minute: the sitemap
lesson in CLAUDE.md. A trigger's `isDue` is handed the zone in its window,
so a third-party time-driven trigger gets it too. The connector scan calls
the schedule trigger's own `dueIn`, so a sync and a workflow cannot disagree
about what an expression means.

**The workspace's, not the maker's or the reader's.** A schedule runs with
nobody watching, and B110's rule for that is the workspace's clock. The
person who typed the expression may be travelling; the workspace is not.

**The two clock-change days.** Each wall-clock time runs once, by the rule
`zone.ts` already applies to a typed wall clock:

- a time the spring-forward day skips (02:30 on 8 March in Los Angeles) runs
  once, an hour on, at 03:30;
- a time the fall-back day repeats (01:30 on 1 November) runs once, the first
  time;
- an every-half-hour schedule does not run the repeated hour a second time.
  For a schedule meant as an interval, that is an hour without a run once a
  year. Accepted: an interval is better written as a connector's or a
  trigger's own logic than as wall-clock times, and running the repeated hour
  would run fixed-time schedules twice.

**croner needed help to keep that rule.** Given a zone, croner 10.0.1 answers
"when is the next run?" differently depending on where it is asked from, and
both clock-change days broke the obvious `nextRun(since) <= now`:

- asked from inside the spring-forward gap it skips to the next day, and a
  scan asks once a minute, so the 02:30 run was simply missed;
- asked from inside the repeated hour it answers with a time *before* the
  point asked from, so a server started inside that hour ran a daily workflow
  on every scan until the second 01:30: twenty-six times in the test that
  found it.

`dueIn` (in `workflow-triggers`) asks from an hour before the window, steps
through croner's answers, moves on by a minute when an answer goes backwards,
and counts only a run strictly inside the window. The tests replay the
scanner's own loop, a scan a minute through each clock-change night, because
one window at a time both days looked right.

Rejected: matching each minute of the window against the expression
ourselves. It would need a second cron parser, and a window can be a day
long, since a daily workflow's window starts at its last run.

**The editor says which zone.** Beside the schedule box, on a workflow's
trigger and a connector's sync: "Runs on Asia/Kolkata time", or "Runs on UTC
time: this workspace has no time zone set". The second is the one a maker
most needs to see.

**Not done.**

- The nightly jobs (backups, retention, dormancy, domain checks, the demo
  reaper) still run on the server's clock. They are the operator's, not any
  workspace's, and OPERATIONS.md now says whose clock that is.
- Changing a workspace's zone moves its schedules from the next scan, with
  no warning in the settings screen.
- A workflow's `{{now}}` is still the UTC instant, and its date part UTC's
  day: #403.
- Legacy had no scheduled workflows (only `manual` is enabled in its
  `workflowConfig.js`), so there was nothing to be faithful to. Its own
  housekeeping cron was pinned to UTC (`settings.js`, `utc: true`).

**Proved by.** Unit `workflow-triggers/index.test.ts`: nine in Los Angeles
and in Kolkata; the scanner's loop replayed across the spring-forward night,
the fall-back night, a server started inside the repeated hour, and an
every-half-hour schedule; a long window catches up once; a zone that is not
one never fires. `workflows/scheduler.test.ts`: the zone reaches the trigger,
and the answer is the same with the process's `TZ` set to Kolkata.
`connectors/scheduler.test.ts`: a sync schedule on the workspace's clock.
e2e `schedule-zone.spec.ts`: a real run at a minute named on a Kolkata
workspace's clock, which nothing reads the same in UTC, and the editor's
note in both states. The unit tests for the zone and the e2e run failed
before the change.

## B111 — The shipped proxy serves a customer's domain ✅ shipped (2026-11-21)

_M49 called TLS and routing "a deployment concern" and gave a recipe. The
owner's decision of 2026-11-21: production is the Caddy stack in
`docker-compose.prod.yml`, possibly with Cloudflare in front. Numbered B111
because B109 and B110 were held by open pull requests._

**What was there.** The Caddyfile had one site, the platform's own name. A
request for any other host got no certificate and no page, so a verified
custom domain was served by nothing this repository ships. The recipe in
OPERATIONS.md had an on-demand site that sent every request to the API, which
does not serve the web app: followed exactly, it served no page either.

**Two sites, one body.** The site's whole body (routes to the API and the web
container, compression, the content-security policy, the framing rules) is a
snippet, imported by the platform's own site and by a catch-all, `https://`,
for every other host. A second site written out by hand was rejected: the
first edit to one of them would leave a customer's domain with a weaker
policy than the platform's own, and nothing would say so. `caddyfile.test.ts`
holds the two site blocks to an import and nothing else.

**A certificate on first visit, after asking.** The catch-all uses on-demand
TLS, and Caddy asks `GET /api/public/domain?domain=<host>` first. The
resolver has answered 200 only for a verified domain since M49, for this
purpose. The question goes straight to the server on the internal network.

**That question is not rate-limited as a visitor.** It is a public route with
a per-address limit, and every one of Caddy's questions comes from Caddy's
address: one bucket, 120 a minute. A few hundred custom domains reloading
after a proxy restart would have some refused, and anybody opening
connections with invented host names could keep the bucket full. It is
recognised by three things together (that route with `?domain=`, a private
peer, no `X-Forwarded-For`), because everything that comes through a proxy
carries that header and only something already inside does not. A shared
secret between Caddy and the server was rejected as one more thing to
generate, rotate and leak, to protect a yes-or-no about a host name.

**The client address, and a correction.** With a CDN in front there are two
ways in: the platform's name through the CDN, customers' names direct. The
compose file and OPERATIONS.md both said to set `TRUST_PROXY=2` behind a CDN.
That is wrong twice over:

- Caddy, by default, discards an incoming `X-Forwarded-For` and writes the
  address it saw, which behind a CDN is the CDN's;
- and the server's hop count trusts a hop only from a private address
  (`trustProxy.ts`, since Fastify 5.12), which a CDN is not.

So at `2`, every visitor through a CDN had the CDN's address: one rate-limit
bucket for all of them, and every sign-in from the same place.
`trustProxy.test.ts` now shows it through Fastify itself. The setting that
works is the CDN's ranges, given to both: `TRUSTED_PROXIES` for Caddy
(`servers { trusted_proxies static … }`), and a list for `TRUST_PROXY` that
also names the Docker network. With both, a visitor is seen as themselves on
either way in and cannot choose their address on either. Whether anybody ran
a deployment at `2` is not known; nothing has been released.

Caddy's default for that option is loopback, which is nobody. The private
ranges were rejected as a default: behind Docker's port mapping a visitor's
connection can arrive from one, and would then be believed.

**Plain http on a customer's host is redirected**, explicitly. Caddy does
that by itself for a host it has a name for; whether it does for a catch-all
is not something its documentation states.

**Not done, and not proved.**

- **Caddy has parsed this Caddyfile once, by hand.** There was no Caddy
  binary where it was written, so the owner ran `caddy validate` on it with
  the `caddy:2-alpine` image on 2026-11-23: "Valid configuration", with
  automatic redirects on the https server and none on the http catch-all,
  as intended, and one cosmetic warning that the file is not in `caddy fmt`
  layout. No test does this, so it is true of that day's file and has to be
  repeated after any edit; the command is at the top of the file. The test
  that reads it as text pins the design, not the syntax.
- **Nothing has been run against a real certificate authority or a real
  CDN.** What Cloudflare refuses (a `CNAME` to a name another zone proxies)
  and what it writes in `X-Forwarded-For` are from its documentation.
- Trusting a shared CDN's ranges trusts its other customers too. OPERATIONS.md
  says so and does not close it; customers' domains have to arrive directly,
  which rules out accepting connections only from the CDN.
- The file-based proof of ownership stops passing once the domain points
  here, since the platform does not serve a customer's token (if it did,
  anybody could claim a name already pointed here). The DNS record keeps
  working. The settings screen still offers both without saying which
  survives; that wants a line of help, on the pull request that owns that
  screen.
- No limit on domains per workspace (issue 387), which is what stands
  between one workspace and the certificate authority's allowance.

**Proved by.** `proxyAsk.test.ts` (the three conditions, each alone not
enough) · `app.rateLimit.test.ts` (Caddy's question five times with a limit
of one; the same question refused from the internet and through the proxy;
fails without the change) · `trustProxy.test.ts` (the visitor's address with
one hop; the CDN's at `2`; the visitor's with the ranges listed, on both ways
in; not a forged one) · `caddyfile.test.ts` (one body for both sites, the
question before a certificate at a route the server serves, loopback as the
only trusted proxy by default, nothing substituted inside a comment).

## B110 — The zone the server uses when nobody is looking ✅ decided (2026-11-21)

_From the time-zone audit (#389), before any of its fixes are written. Four
of them (#391, #393, #397, #403) need the server to turn an instant into
text, or a wall clock into an instant, with no reader to ask. Left to each
fix, there would be four fallbacks. Numbered B110 because #388 was open and
holding B109._

**Where it stood.** B35 settled storage (an instant) and display (the
field's pin, else the view's zone, else the reader's). For the server it
said "the field's pinned zone or UTC — never the host's `TZ`". Then B35 P2
gave filters a longer chain (pin, the request's zone, the workspace's, UTC),
and B107 gave "today" the workspace's zone. So by 2026-11-21 the server had
three answers to one question, and the audit found the third one leaking:

- an export, an email or an invoice from a workspace in Vancouver prints UTC
  wall clocks, correctly labelled, which nobody there reads;
- `{{when}}` in a workflow prompt is a raw UTC instant;
- `2026-08-04T14:00` sent by an n8n flow or the MCP server is stored as
  14:00 UTC, though a filter for the same string from the same client is
  read in the workspace's zone.

**Two rules, deliberately not the same.**

1. **Text the server writes is in the field's pin, else the workspace's
   zone, else UTC.** The request's zone is never used. This covers exports,
   record emails, document templates, the PDF sheet, a record's display
   value, workflow placeholders and formula results. All of it outlives the
   request and goes to other people. Two people downloading the same export
   get the same file, and a formula's stored value cannot depend on who
   saved last. The offset is still printed (`2026-08-04 07:00 -07:00`), so a
   reader elsewhere loses nothing; B35's reason for printing it stands.

2. **A wall clock read by the server is in the field's pin, else the zone
   the request declares, else the workspace's, else UTC.** This covers an
   API write with no offset (`normalize`), an imported cell (`deserialize`),
   and a filter operand (#404). It is the chain `requestZone.ts` already
   has: the person who typed `14:00` meant their own 14:00, which is the
   rule the form has always applied in the browser. Where there is no
   request (a workflow, a connector sync, a kind conversion) it is
   `resolveScopeZone`, the workspace's.

They differ for B107's reason. Reading input belongs to whoever wrote it;
writing output is the workspace's, because it is shared.

_The second rule reverses B35's "pin, else UTC" for `normalize`._ Both
rules were agreed by the owner on 2026-11-21: the first when asked, the
second on this record's pull request (#406).

**Rejected for the second rule.**

- _Keep UTC._ It is predictable, and wrong for most clients that would
  send a wall clock: an n8n flow, an LLM through the MCP server, a literal
  typed into a workflow's "create a record". It also disagrees with the
  filter, so a record written as `2026-08-05T01:00` is not found by "on the
  5th" from the same client.
- _Refuse a time without an offset._ It is the cleanest rule for a machine,
  and it breaks B35's promise that a client written against the old shape
  keeps working. It also turns the most natural input from an MCP agent or a
  workflow maker into a 400. Legacy accepted a wall clock everywhere and
  read it in the zone of whoever typed it (`moment.tz(wall, displayZone)`).
  If a client ever needs strictness, it can be a per-token option later.
- _The host's `TZ`._ No, for B35's reason.

**What it costs.** The same payload means a different instant in two
workspaces, and in one workspace before and after an owner changes its
zone. Accepted: a workspace is a place, and stored values never move. Only
the reading of new input changes. To keep it visible:

- the response already carries the stored instant;
- the OpenAPI description and the MCP tool descriptions will say "a time
  without an offset is read in the workspace's zone; send `Z` or an offset
  to be exact", in the same change as `normalize`.

**Why now.** Nothing is released (B107), so no client depends on the UTC
reading yet. After a release this would be a breaking change to the API.

**The SDK change both rules need.** The three field hooks that cross between
a wall clock and an instant are given a zone that the host has already
resolved:

```ts
export interface ZoneContext {
  /** An IANA zone, resolved by the host. The field's own pin still wins. */
  zone: string;
}
deserialize?(raw: unknown, config: FieldConfig, context: ZoneContext): FieldValue;
normalize?(value: FieldValue, config: FieldConfig, context: ZoneContext): FieldValue;
toText?(value: FieldValue, config: FieldConfig, context: ZoneContext): string;
```

- **Required at every call site**, as B107 made `zone` required on
  `prepareEntryData`. A caller that forgets would otherwise be quietly UTC,
  with no test of its own to notice. A plugin that has no use for a zone
  ignores the third argument. Only `field-datetime` needs one today.
- **The pin is applied inside the plugin**, as `field-datetime` does today
  with `config.zone`. The host does not need to know which kinds have one.
- **Exporter plugins keep their signature**: the host hands them a `toText`
  already bound to the workspace's zone.
- **Formulas** get the same zone in their evaluation context (#397), by the
  first rule. A function is handed a value, not a field, so a formula does
  not see a field's pin. That is accepted for now, and written in
  `FORMULA-FUNCTIONS.md` when #397 lands.

**Not changed.**

- Storage, display, the browser form, B107's dynamic defaults, and `date`
  and `time`, which stay zone-less.
- Platform accounting days (the AI budget, retention, platform stats). These
  are the operator's, and stay UTC.
- Migration 0033's `simitless.legacy_datetime_zone`. It is a one-off,
  deployment-wide conversion of rows written before B35, not a reading of
  new input.
- Emails go in the workspace's zone, not the recipient's. A recipient's
  remembered zone (☆) would be better for mail sent to one person, but it is
  only readable inside the table today (#398). That waits.

**Proved by.** Nothing yet: this is a decision, and each issue that
implements it carries its own failing test. #391 (`deserialize`), #393
(`toText`), #397 (formulas), #403 (placeholders) and #404 (filters).

## B109 — A custom domain opens what it points at: a workspace, or one app ✅ shipped (2026-11-21)

_M49's backlog named "workspace-wide (multi-app) domains". The owner's
decisions of 2026-11-21: a domain can be a workspace's or an app's, whoever
sets it up chooses, and it serves the signed-in app as well as public pages._

**What M49 had, and what it did not.** Claiming a domain, proving it by DNS
or a file, re-checking it daily, and trusting it as an origin for sessions:
all there, and tested. Two things were not, and the second was not known:

- A domain was one app's. `app_id` was `NOT NULL` and every route lived
  under an application.
- **Nothing used the mapping.** `GET /api/public/domain` turns a host into a
  workspace and an app, and no code in the web app called it. `/` was the
  list of your workspaces whatever host it was served on. OPERATIONS.md said
  "the portal / open page uses this to render the right application". It
  did not, and M49's own record here says only that the resolver exists.

**A domain with no app is the workspace's.** `app_id` is nullable (control
migration `0056`) and null means the workspace. Not a second table and not a
`kind` column beside an optional id, which could disagree with it: there is
one thing a domain points at, and it is an app or it is everything.

**Managed where the choice is.** Workspace settings lists every domain of the
workspace with what it opens, and adds one for the workspace or for any of
its apps (`/workspaces/:id/domains`, `workspace.edit` throughout, reading
included, since a row carries its challenge token). App settings keeps its
section for that app's own. One component draws both
(`CustomDomains.tsx`), and one set of functions is behind both sets of
routes, so that who may take over an unproved claim cannot differ by door.

**The resolver says where an outsider lands.** `publicPage`: the app's open
page, its portal, or neither, by the same rule the public-address lookup
uses (`publicPageOf`; `isPublicApp` is now that question asked as yes or no,
so the two cannot drift). Open before portal where an app has both: the open
page asks nothing of a visitor. It is left out of the proxy's `ask`
(`?domain=`), which needs a yes or a no and should not open a second
database to get one.

**`/` on a custom host goes there, and only `/`.** The rule is a pure
function (`homeFor`, hostTarget.ts):

- in the workspace: the app, or the workspace;
- not in it, and the app has a public page: that page;
- signed out, nothing public: nowhere, so `/` shows the sign-in form, and
  signing in comes back through as a member;
- signed in, not in it, nothing public: the mapped place all the same,
  which shows the usual "we can't find that page, or you may not have
  access to it". Their own workspaces under somebody else's name would
  answer a question nobody on that host asked.

Every other address already means the same on every host, because the app
serves the same routes wherever it is. So nothing else needed to learn about
hosts, and a link to a record or a published view works on a custom domain
unchanged.

**The cost on the platform's own host.** One small request at `/`, answered
404, remembered for five minutes in the tab's session storage. Five minutes
and not the session, because the person most likely to reload `/` on a
custom host is the one who has just proved it and is waiting to see it
work. A build-time list of the platform's own hosts was rejected: a
self-hoster does not rebuild the web app to change its address. A failed
request reads as "not a custom domain", so the app still opens offline.

**Not done.**

- **The shipped proxy does not serve a customer's host.** The Caddyfile has
  one site. Until that is fixed (issue 386) this is reachable only behind a
  proxy an operator configures themselves. It is the larger half of making
  the feature real, and the half that touches production.
- **Addresses are not shorter on a custom host.** `apps.acme.com` opens
  `apps.acme.com/w/acme/a/crm`. Dropping the part the host already says
  changes every link the app builds, and is its own piece.
- **Signing in on a custom host by a social or single-sign-on provider**
  lands on the platform's host (P-S9, deliberately). Password and passkey
  sign-in were not re-tested on a custom host here: the browser test moves
  an existing session's cookies to the second host instead.
- An app that is deleted leaves its domains behind, pointing at nothing.
  That is older than this; workspace settings now shows such a row as "an
  app that no longer exists" where it can be removed.
- No limit on how many domains a workspace may claim, and the plan gate is
  unchanged (issue 387).
- A domain cannot be moved from an app to the workspace: remove and add.

**Proved by.** Unit `publicAddress.test.ts` (`publicPageOf`, and that it
agrees with `isPublicApp`) · `hostTarget.test.ts` (each row of the rule) ·
e2e `custom-domain.spec.ts`: a domain for a workspace and one for an app,
claimed, listed, refused for another workspace's app, resolving only once
proved, saying `open` once the app is opened, and never more than yes to
the proxy's question; **in a browser on a second host** (`127.0.0.1`, which
the browser treats as another origin with its own cookies), `/` opening the
workspace, then the app, the sign-in form for a visitor, and the open page
once the app is public; workspace settings listing and adding. Proof of
ownership is stood in for by writing `verified_at`, as the suite does for
email. The front-door test fails with the router change alone reverted.
## B108 — A helper field is off every screen, not two of them ✅ fixed (2026-11-20)

_Found while doing B106, which noted it and left it: "the read view shows
helper fields and the form does not"._

**What B15 said, and what it did.** A helper field (`config.hidden`) "holds
a value, shows nothing": a subtotal a formula needs, a code an import
carries, a flag a workflow sets. `isHelperField` was put in the plugin SDK
"because a view renders fields too: stopping at the app boundary would mean
a helper absent from the form and present on somebody's kanban card". It was
then called in two places, the form and the table's columns, and that is
where it stopped.

**So a helper was shown** wherever else a record's fields are laid out by
default. Seen in a browser before the fix: on a record that is read (gone
on Edit, back on Done), and on a card, which listed "Working total 42"
beside the fields meant to be there. Read from the code and not each opened
in a browser: every other view (they are all handed the same list and pick
from it by position, so a helper could be a board's card title or a
gallery's caption), a published view's public page, a record embedded in a
page, the portal's table and form, and an open app's table.

**One rule, in one function** (`shownFields.ts`), called on each of those:

- `shownFields(fields)` leaves helpers out. The record's read view, the
  record embed, the portal and the open app's table use it.
- `fieldsForView(fields, viewConfig)` leaves helpers out *unless the view
  has been pointed at one*. A maker who groups a board by a flag a workflow
  sets has chosen that field, and the board has to find it. "Pointed at" is
  read from the view's config without knowing its shape: any value that is
  a field's id, alone or in a list. Every view names fields that way, and a
  rule that knew each view's keys would be wrong for the next plugin. The
  host applies it once, where it hands a view its fields, so no view plugin
  changed and a plugin written tomorrow gets it too.

Filtering inside each view was rejected for that reason: fourteen plugins
to change and a fifteenth to forget.

**The view's own editor still lists every field.** That is how a maker
points a view at a helper. So do the filter builder and sorting: filtering
by a working value is using it, not showing it.

**Still not a permission.** Nothing here withholds anything. The value is in
the response each of these screens was drawn from, public page included. A
field that must not reach a reader needs `acl.read`, as B15 says.

**Not done.**

- A tab or a section that *starts* on a helper field goes with it: the
  heading is hung on the field, and the field is not drawn. The form
  already behaved this way. The read view now agrees with it, where before
  it showed a tab the form did not have.
- Only the read view and the card view have a browser test. The other
  views get the same list from the same place; the public page, the record
  embed, the portal and the open app's table are covered by the type
  checker and by their existing specs passing, not by a test of the hiding.
- Document templates and the record's PDF were not looked at. A template
  names its fields explicitly.
- The server still sends helper fields to every one of these. By design.

**Proved by.** Unit `shownFields.test.ts` (helpers left out in order; only
`hidden: true` counts; a helper named by a view kept in its place, alone or
in a list; config that merely contains an id-like string or a nested object
does not count) · e2e `helper-field.spec.ts`: "a helper field is not shown
when its record is read" (the page and the popup) and "a helper field is
not on a card". Both were run before the fix and fail there.

## B106 — A record's tabs are there when it is read, and the open one is in its address ✅ shipped (2026-11-20)

_Reverses one decision of B88 and closes what it left undone: "Read, the
tabs are laid end to end under their titles" and "Tabs are not in the
address, so a reload returns to the first"._

**What was wrong with end to end.** B88's reason was that somebody looking a
record over wants all of it. On a record long enough for its maker to have
put it in tabs, all of it is the forty-field page the tabs were made to
spare them, and it is a different page from the one they see on pressing
Edit: four short ones there, one long one here. B86 had already decided
that a record reads in the arrangement it is filled in, for widths and
sections; tabs were the exception to it.

**Now.** The read view has the same strip as the form (one component,
`TabStrip`), the lead fields above it, and the open tab's fields under it.
The open tab is held by the record's page, above both, so Edit and Done do
not move the reader.

**In the address, by name.** `?tab=payment-terms`: the tab's title made a
word the way a table's name is (`addressSlug`: any script, accents folded,
dashes for the rest). Three things decided inside that:

- _A name, not a place._ `?tab=2` opens something else the day a maker puts
  a tab in front of it, and says nothing to the person reading the link.
  The cost is that renaming a tab breaks links to it. Such a link opens the
  first tab: the right record, the wrong part of it, and no error page.
- _Two tabs with the same word_ are `notes` and `notes-2`, in order, as two
  tables are. A title with nothing to make a word of (an emoji, a dash) is
  named by its place, `tab-3`, there being nothing else to call it.
- _The first tab is not written._ It is where a record opens, and an
  address that says so is only longer. Choosing it takes `?tab=` away.

**Written with `replaceState`**, as `?ppv=` is. A tab is where in the record
you are, not somewhere you went: Back leaves the record instead of walking
back through its tabs.

**Not from a popup.** A record opened over its table has the tabs and keeps
which is open to itself. The address there is the table's.

**Sub-table tabs move to `?sub=`.** B15 had given `?tab=` to the tab bar of
sub-tables, as legacy had (its `?tab=` held a type id: `getTreeBranchActive`
in `data/input/client/data.js`). A record can have both, open at once, so
they cannot share a parameter, and of the two it is the record's own tabs a
reader would call "the tab". Nothing has been released, so no link breaks.
The sub-table's value is still an id; giving it a name is not done here.

**The form takes its tab from above when it is given one** (`tab`, `onTab`)
and keeps its own otherwise, as a new record's form does. By name rather
than by place, because the two do not always count the same tabs: the form
leaves helper fields out, and a tab that starts on one is a tab the read
view has and the form has not. The form then falls back to its first.

**While here.** The strip's element ids came from a fixed word, so a record
in a popup over another record's page had two tabs called `form-tab-0` and
`aria-controls` pointed at whichever panel came first. They come from
`useId` now.

**Not done.**

- A closed tab is not drawn when reading, so the browser's find-in-page
  does not reach it. The form hides its closed tabs rather than removing
  them, and find does not reach those either; this is the same, not worse,
  but it is worse than end to end was, and it is the price of the change.
- The record's PDF and the portal's form were not changed. B88 has the
  portal's form showing a tab's title as a heading; that was not re-checked.
- An address naming a tab that does not exist is left as it is rather than
  corrected.
- The read view shows helper fields and the form does not. That is older
  than this and was not looked into.
- The tabs take no arrow keys, in either view. They did not before.

**Proved by.** Unit `fieldLayout.test.ts` (`tabSlugs`, `tabNamed`: scripts,
accents, duplicates, a title with no word in it, an unknown name) · e2e
`record-form.spec.ts` "a record is read in its tabs, and its address says
which is open" (read view, the address written and removed, no history
entry per tab, the same tab through Edit and Done, the address opened cold,
an unknown name) and "a record opened over its table has tabs and leaves
the table's address alone" · `subtable-tabs.spec.ts` on `?sub=`. Both new
e2e tests were run against the code before the change and fail there.
## B105 — A vote field holds the tally, and each person's vote is beside it ✅ fixed (2026-11-20)

_A record with a "Vote" field could not be edited once two people had voted
the same way. Decided by the owner the same day: the field should have both
a tally and a vote, and who voted should not be readable._

**What was wrong.** Three things were true at once. The "Vote" kind checked
its value as one person's vote: -1, 0 or 1. The vote route wrote the sum of
everybody's votes into it. And the form's input for it was two thumbs that
set it to 1, 0 or -1. So the second person to vote up left a 2 that the
field's own schema refused, and every later save of that record failed on a
field nobody had touched; and anybody who opened the form and pressed a
thumb replaced everybody's count with their one click.

**The field holds the tally.** A whole number, on both vote kinds: the votes
for, less the votes against. That is what a column, a sort, a filter and a
chart want from it.

**Each person has one vote.** Up, down or none, kept beside the record so
that it can be changed and is counted once however often it is pressed. It
is theirs to read back, and there is no route that says what anybody else
voted.

**The tally moves by the difference.** When somebody votes, the number in
the record is moved by the difference between their old vote and their new
one, under the record's lock. It used to be recounted from the votes on
file, and that threw away any history the number had that the table did not
know: a tally that came in with an import, or one an editor had corrected.
Forty imported votes became the one just cast. So the record and the table
are allowed to disagree on purpose; the record is the truth about the tally,
and the table is only each person's current vote.

Writing the number directly stays allowed, for an import, the API or an
editor's correction. The next vote moves it from wherever it was put.

**Who voted is a key, not an account.** The owner's suggestion was a hash of
the user's id. What is stored is an HMAC-SHA256 under the server's secret,
over the workspace, the field and the user. The key is the point: a plain
hash of a user id only looks anonymous, because a workspace has a few dozen
accounts and anybody holding the table can hash each id and see which rows
match. Collisions, the owner's other worry, are not a practical concern at
256 bits.

It is pseudonymous, not anonymous, and should not be described as more. The
running server can still tell whether a given person has voted; it has to,
to let them change their mind. What the key protects is the table read
without the server: a dump, a backup, an export, an operator with a database
client.

The key is per field. Per person alone would let somebody line up one
voter's votes across every question in a workspace. Per record as well would
make "remove this person's votes" a walk over every record.

**A form does not write a vote field.** Its input draws the tally and
changes nothing. Voting is done where a record is read: the record's page
shows the tally, a thumb each way, and which one is mine; pressing mine
again takes the vote back.

**The votes on file were deleted by the migration.** They held account ids
in the clear and could not be converted in SQL, which has neither the
server's secret nor an HMAC without an extension. Left as they were, they
would have been account ids on file under a column that says it holds none.
The tallies are untouched, being in the records. The cost is that somebody
who had voted can vote once more. Nothing is released yet.

Rejected: keeping the account id and relying on the routes not to show it.
That is what was there, and it protects against the application and against
nothing else. Rejected: a salted hash with the salt in the same database,
which protects against nobody who can read the table. Rejected: recounting
the tally and storing an imported number as a pseudo-voter's row, which
keeps the table authoritative at the cost of hooking every way a record can
be written.

**Not done.** Voting from a table's cell or a card: it is on the record's
page only, as it was. Rotating the server's secret makes everybody's earlier
vote unrecognised (OPERATIONS.md says so). When an account is deleted its
votes stay counted and stay filed under a key nobody can any longer derive;
they are not removed, and cannot be found to be.

**Proved by.** Unit `votes.test.ts` · e2e `votes.spec.ts`: two people vote
the same way and the record is edited afterwards; one vote each, changed,
taken back, and read back by its owner only; a tally of forty set by an
editor becomes forty-one; the row on file contains no account id; the
record's page shows the tally and my vote, remembers it across a reload, and
its form offers nothing to press. All five failed before the change.
`concurrent-edit.spec.ts` still passes with four people voting at once while
the record is edited.
## B107 — A workspace knows its time zone, and "today" is read in it ✅ shipped (2026-11-20)

_Asked by the owner: "I thought all time was recorded as UTC. Do we need a
time zone setting on the server?" The answer is in two halves, and the
second is this record._

**Moments need no setting.** A date & time, the two ends of a period, every
`created_at`: stored as instants, shown in the reader's zone or the field's
pinned one (B35). Nothing here changes that.

**A date does.** A `date` field holds a calendar day with no zone in it,
which is right: a birthday is not an instant. But "today" for one is only
an answer once you say whose. The form has always said the reader's. The
server said UTC's, as a constant in `prepareEntryData`, on B89's reasoning
that a create arriving without the field "came from something with no
calendar of its own to ask". So a workflow that files a record at eight in
the evening in Montréal dated it tomorrow.

**The workspace already had a zone and nobody could set it.** B35 P2 added
`workspaces.settings.defaultZone`, and filters, saved rules, period locks,
constraints and workflow conditions have read it since. But no screen showed
it and nothing filled it in, so it was unset in every workspace and all of
those were reading in UTC too.

**Three changes.**

- _A default is resolved in a zone the caller names._ `prepareEntryData`
  takes `zone`, and the type requires it on a create. The eight create
  paths pass one: `resolveRequestZone` where a request is behind the create
  (the entries route, an import, the portal, the public form, a create
  link, an inbound webhook), which is the request's own zone if it names
  one and the workspace's otherwise; `resolveScopeZone` where nothing is (a
  workflow, a connector sync). Required rather than defaulted, because the
  default would be UTC, and the caller that forgot would be wrong by a day
  for a few hours of each one with no test of its own to notice.
- _A workspace starts in its maker's zone._ `POST /api/workspaces` stores
  the request's `X-Time-Zone` when it names a real zone. The browser sends
  it on every request already. A request without one leaves the zone
  unset; the server's own `TZ` is not used, for the reason `requestZone.ts`
  gives (where the machine is, not where anybody is).
- _An owner sees it and changes it._ Workspace settings, under Profile,
  beside the default language: every zone the browser knows, "Not set
  (reads as UTC)", and a button for the reader's own.

**The first person is a guess.** A workspace made by somebody travelling, or
by a consultant for a client elsewhere, gets the wrong zone. It is still
right far more often than Greenwich, it is visible, and it is one select to
correct. Asking at creation was rejected: making a workspace is one field
and a button, and a question most people cannot see the point of does not
belong in it.

**The reader's zone leads for a default; it does not for a rule.**
`resolveScopeZone` exists because a viewer must not move a day boundary
that decides what they may see. A default is not that: it is a value the
person could have typed, so somebody adding a record from Auckland gets
Auckland's today.

**Not done.**

- Workspaces that exist already keep no zone until an owner sets one.
  Nothing is released, so there are none to migrate.
- The zone is not offered when a workspace is made, and the creation API
  takes it from the header only, not from the body. `PATCH` sets it after.
- A scheduled workflow's *schedule* was not looked at: whether "every day
  at 09:00" is the workspace's nine or UTC's is a separate question.
- The wider audit of time handling (how instants are compared, exported
  and shown across the platform) is its own piece of work and is not this.
- The picker lists what the browser's `Intl` knows. A zone the server
  accepts and the browser does not list is shown if it is the one set, and
  cannot otherwise be chosen there.

**Proved by.** Unit `prepare.test.ts` (a date's today in three zones at one
instant; a moment unchanged by the zone) · e2e `workspace-zone.spec.ts`: a
record made with no zone on the request is dated by the workspace's
calendar, in a zone chosen at run time to be on another day from UTC, and by
the request's own zone when it names one; a workspace takes the header's
zone, none without one, none from a zone that is not one; a workspace made
in a browser set to Tokyo shows Tokyo in settings, is changed, cleared, and
set back with one press. All three e2e tests were run against the code
before the change and fail there.

## B104 — A period can default to half an hour from now ✅ shipped (2026-11-20)

_Left undone by B89, which said so: "a period (`startend`) has no dynamic
default; legacy's was half an hour starting now"._

**What legacy did.** Its period field offered the same three words as a
date, and resolved them when a record was made (`defValueInit` of `startend`
in its `systemfields.js`): the time now, with the minute rounded to the
nearest quarter hour, and thirty minutes after it; a day earlier for
"yesterday" and later for "tomorrow". And `'today'` was the kind's own
starting default, written onto a field when it was made unless the maker
said otherwise (`methodsTypes.js`), so a period field made in the ordinary
way has it and its export carries it.

**What that meant here.** The importer had nowhere to put the word, dropped
it, and said so in the import report: one "a field's default could not be
carried over" for each such field. Its new-record form opened empty where
it used to open on "now, for half an hour".

Not checked: the period field legacy made automatically for a calendar or an
agenda. Its template names no default, and whether one was written onto it
anyway was not traced. If it was, the import carries it now; if not, there
was nothing to lose.

**The same, here.** `startend` joins the kinds with dynamic defaults,
spelled as a date & time's are: "now", "yesterday", "tomorrow". The form
resolves it when it opens, so the person sees the period they are about to
save and can change it; the server resolves it for a create that leaves the
field out. The importer turns legacy's "today" into "now" and keeps the
other two.

**Rounded as legacy rounded.** On the minute of the hour, to the nearest
fifteen, seconds dropped: seven minutes past goes down and eight goes up.
That is not the same as rounding the instant, which would send 10:07:40 up,
and the difference is kept only so that an imported app does what it did.
It is done on the UTC minute. Every zone in use is a multiple of fifteen
minutes from UTC, so the quarter hours are the same ones for everybody and
the form and the server cannot disagree about which is nearest.

**In the field editor.** A period has no box for a fixed default: it would
be two instants in braces, which nobody types. And "now" is labelled for
what it gives, half an hour starting when the record is made, where on a
date & time the same word is labelled as a moment.

Rejected: a length other than thirty minutes, chosen per field. Legacy did
carry a duration on a fixed default, and nothing in a legacy export carries
one on a word. A setting nobody has asked for is better added when somebody
does.

**Not done.** A fixed period as a default cannot be set in the editor. The
importer still carries one across if a legacy app has it, and it is applied.
The server's "now" is the server's clock; that is the same instant
everywhere, so unlike a date's "today" it does not wait on a workspace
having a time zone.

**Proved by.** Unit `dynamicDefaults.test.ts` (the quarter hour either side
of the turn, across the hour and across the year, and that the reader's zone
does not move it), `legacyImport.test.ts` (`legacyDefault`) · e2e
`dynamic-defaults.spec.ts`: a maker picks the default for a period, the
editor offers no box and names it half an hour, a new record's form opens on
20:15 to 20:45 in Vancouver at 03:20 UTC and saves 03:15 to 03:45, and a
create through the API without the field gets a half hour on a quarter hour
within a few minutes of the request. The e2e was seen failing without the
change.

## B103 — The front page's places are links ✅ shipped (2026-11-19)

_Left undone by B90, which said so: "the front page's own buttons for a
table are still buttons"._

**What they were.** An app's front page is drawn by a view plugin (lists,
sun, mobile tiles, a wall of buttons and so on), and each drew a `<button>`
for every table and for the dashboards and the workflows, calling a function
the host handed it: `openTable(id)`. A button that navigates cannot be
opened in a new tab, has no address to copy, cannot be bookmarked, and is
announced as a button. In the sidebar that was put right in B90. On a phone
the sidebar is folded away and the front page is the navigation.

**The host gives addresses, not only functions.** The view's context gains
`tableLink(id)`, `dashboardsLink` and `workflowsLink`. Each is an `href`, the
readable address, and an `onClick` that takes a plain click and goes there
without loading the page again. A click with a modifier, or any other
button, is left to the browser, which is what opens the new tab. They are
the sidebar's own links, built by the same function, so a view named on the
front page still travels with the click that opens its table (B17).

The three are optional in the SDK, and the old functions stay. A view built
against this SDK may be running in a host that predates it, and one built
before it goes on calling `openTable`. The bundled views draw an `<a>` when
they are given a link and the button they always drew when they are not.

Rejected: handing views the address as a string and letting each write its
own `<a href>`. Every view would then have to get the plain click right, or
every table opened from a front page would load the application again.
Rejected: the router's `<Link>` inside the views. A view is a plugin and
does not get the host's router, which is the reason it was handed functions
in the first place.

**Found on the way: the sidebar's own two were half translated.** Its
Dashboards and Workflows entries were the router's `<Link>`, which keeps the
address it worked out when it was first drawn. An app entered by id is
drawn before its name is known, so those two went on saying
`/a/app_01…/dashboards` beside table links that said `/a/patients/t/…`. They
worked, and "copy link address" gave an address nobody could read. They are
built by the same function as the rest now. The new test found it by
asking for a Dashboards link on the page and being given the sidebar's.

**Not done.** The tabbed and accordion front pages switch between tables in
place; those controls are not navigation and stay buttons. Records listed
on a front page are drawn by the records area, which has its own links.

**Proved by.** e2e `addresses.spec.ts`: on the front page the table, the
dashboards and the workflows are links with the readable address; a
ctrl-click on the table opens a tab that arrives; a plain click goes there
without the page being loaded again; the same holds for the table in the
sun, mobile and buttons layouts; and the sidebar's Dashboards link carries
the readable address too. `mobile-fit.spec.ts` now reaches its table through
the front page's link.
## B102 — A click on a step canvas sometimes did nothing ✅ fixed (2026-11-19)

_Three one-off failures of the suite in two days, each on the workflows page,
each passing every time it was run again: a wizard's "+" that added no step,
a workflow's "+" that opened no editor, and a wizard run whose Save stayed
disabled._

**Every redraw hid the whole chain for a frame.** The two step canvases, a
workflow's and a wizard's, build their nodes afresh on each render: the
positions come from measured heights and the data is closures over the
current steps. To the canvas library a new node object is a node it has
never measured, and it draws an unmeasured node `visibility: hidden` until
its ResizeObserver reports. So every redraw hid every node until the next
report, a frame later. A redraw is anything: a keystroke in a step, the list
behind the editor being read again because somebody else saved something.

**A hidden button does not get the mouse being let go.** A click is a press
and a release on the same element. When a redraw fell between the two, the
release landed on the canvas behind the button, the browser delivered the
click there, and nothing happened. A person's click lasts about a tenth of a
second, so it was not only the tests: now and then a click on a canvas did
nothing, and the second one worked.

**How it was found.** Not by reading the code, which had been tried. A probe
recorded where the press and the click each landed, and was run a few
hundred times under load until one was lost: press on the button, click on
`react-flow__pane` thirteen milliseconds later. A second probe showed the
nodes going hidden and visible again after each change. The library's source
says the rest: no `measured` on a node, no drawing.

**The measurements are kept and handed back.** The library reports what it
measured through `onNodesChange`, and a node that arrives already carrying
`measured` is one it knows. `useKeptMeasurements` keeps them by node id and
puts them on the nodes as they are built. A node seen for the first time has
none and is hidden until measured, as before; it has no size to be drawn at.

Rejected: keeping the node objects themselves from one render to the next,
so the library sees the same object and keeps its own measurements. The
nodes' data is the current steps and the functions that change them, so
every node would have to read through a ref to stay current, in two
canvases and seven node types. Rejected: giving every node a fixed size up
front. The library would then never hide them, and would also fit the view
to sizes that are wrong for an expanded step.

**The third failure is explained only by inference.** A wizard run whose
Save stayed disabled was not caught again. The test that failed builds its
wizard through five more clicks on the same canvas, two of which (moving a
step up and back down) it does not check, so a lost click there would leave
a different wizard from the one the test goes on to run. That fits and was
not shown.

**Proved by.** e2e `flow-canvas.spec.ts`: neither canvas hides a node when
it is redrawn (before: six and five hidings for an edit or two); and a press on
"+" that is still down while somebody else's change makes the editor redraw
adds its step when the mouse is let go. For that one the library's
ResizeObserver is held back a third of a second, so that "the frame in
which the node is hidden" is wide enough to release in. All three failed
before the change. Afterwards the wizard and workflow specs passed three
times each, 96 of 96.
## B101 — Index builds on one table killed each other ✅ fixed (2026-11-19)

_Seen in the server's output during two full runs of the suite: `[index]
typ_… failed: deadlock detected`. No test failed either time._

**Two builds on one table deadlock.** A `CREATE INDEX CONCURRENTLY` holds
the table's SHARE UPDATE EXCLUSIVE lock for its whole length, and in its
last phase waits for every transaction older than itself to end. A second
build on the same table is such a transaction, and what it is doing is
waiting for that lock. Postgres detects the circle and kills one of them.

Each field's indexes were built by a job of their own, started when the
field was first filtered or sorted on, with a guard against building the
*same* field twice and nothing between two *different* fields. So it took
only two fields of one table wanted at about the same moment. Tried with
six: every one of the six lost an index, every time.

A concurrent drop takes the same lock, and so does the `ANALYZE` that
follows a build. A build and a drop on one table deadlocked the same way.

**Why nobody saw it.** Nothing fails. The build is off the request path on
purpose, its error goes to the console, and the field is left without an
index: a filter that is slow on a large table with nothing to say why. The
next demand for that field builds it again, usually alone, and that one
works. The comment on the guard said a second attempt "costs a wasted
build, not a wrong result", which is true of the same index twice.

**One index operation at a time in a workspace.** Builds and drops go
through one queue per workspace. Per workspace rather than per table: a
table would be enough for the deadlock, but a drop is given a field and
does not know its table, and builds on different tables already wait for
each other's snapshots, so little ran side by side to begin with.

**And between servers, a lock that is tried, not waited for.** More than one
server can be running, so the queue is backed by a session advisory lock on
the workspace. It is taken with `pg_try_advisory_lock` in a loop, a quarter
of a second apart. Waiting for it with `pg_advisory_lock` looks simpler and
is the same deadlock moved: a backend blocked on a lock is a transaction
with a snapshot, which is what the build holding that lock then waits for.
That was tried, and Postgres killed one of the two.

The queue in the process is still needed with the lock there. An import can
ask for thirty fields' indexes at once, and thirty waiters each holding a
connection to try a lock with would empty the pool.

Rejected: retrying a build that was killed. It would usually work, and it
keeps the deadlocks, each of which costs Postgres a second to detect and
throws away a build that was most of the way through a large table.
Rejected: building without `CONCURRENTLY` inside the queue. That locks out
every writer to the table for as long as the build takes.

**Not done.** Index builds in one workspace are now strictly one after
another, so thirty fields indexed after an import take the sum of their
times where some used to overlap. On the test's 20,000-row table that was
no loss: its first two cases took 16 seconds with the deadlocks and under
three without, a deadlock costing a second to detect each time. On a very
large table the difference could go the other way; it was not measured
there.

**Proved by.** `fieldIndexes.db.test.ts`, against a real Postgres: six
fields of one table indexed together all end `ready` (before: six deadlocks);
a drop and a build on one table both succeed (before: one was killed); and a
build asked for while another session holds the workspace and is building on
the same table waits, and both indexes are valid afterwards. The last was
also run with the lock waited for instead of tried, and deadlocked.

## B100 — A table opened from the sidebar kept the last table's view ✅ fixed (2026-11-19)

_Found while probing B99: two tables, each with a default saved view. The
second, opened from the sidebar, showed neither view's name in its picker,
and its address named the first table's view._

**One records area, handed table after table.** The app page mounted one
area and gave it whichever table was selected. Everything the area holds is
about the table it was opened on: which saved view is in force, the kind of
view, the filters, the open record, the ticks. Handed another table, it kept
all of it. And "apply this table's default view" runs once in an area's
life, so it had already run, for the first table.

What that looked like: the second table drawn as cards because the first
one's view was cards; the first table's filters sent with the second
table's request; the second table's own default view never applied; and an
address a person might copy that named a view of a different table.

Somebody had met one corner of this before. The area dropped its ticks by
hand when the table under it changed, with a comment saying the component
is reused. A comment earlier in the same file says the opposite ("the
component remounts per table"). Both were written in good faith about the same file.

**An area per table.** The app page keys the area on the table, in both
places it draws one: the table that is the screen, and the tables a front
page draws inline, where a tabbed front page had the same fault between its
tabs. The by-hand reset of the ticks is gone, since nothing hands a mounted
area another table any more.

**The view in the address does not travel between tables.** A plain click in
the sidebar carries `?ppv=` along, so that a view named on the front page
opens with its table (B17). From one table to another that is the view the
table being left wrote for itself, so it is no longer carried. From the
front page it still is.

**A view that is not this table's comes out of its address.** A table that
is the screen, given a `?ppv=` it does not own and having no default of its
own, removes it: the address should not name a view the screen is not
showing. Not on the front page, where the address may be naming a sibling
table's view.

Rejected: resetting the area's state when its table changes, the way the
ticks were. That is a list of every piece of state in the file, kept
correct by whoever adds the next one, and the fault was exactly that the
list had one entry.

**Not done.** The zone a view is read in ("what time is that in Tokyo?")
is held by the area and now goes back to the reader's own on the way to
another table. It was never meant to be remembered (B35), but it used to
survive that click and no longer does.

**Proved by.** e2e `table-switch.spec.ts`: the second table opened from the
sidebar shows its own default view and its address names it; a table with
no views, opened after one whose view is cards, is a table and its address
names no view; a view named on the front page still opens with its table;
and an address naming another table's view loses it. The first, second and
fourth failed before the change.

## B99 — A table was drawn before its saved view was known, and drawn again ✅ fixed (2026-11-18)

_Found by the suite: `offline-capture.spec.ts` opens a table and clicks "New
entry" at once, and one run in three the form it had just opened closed by
itself._

**Two tables, one after the other.** The records area drew its table as soon
as it had a table to draw, with no saved view. A moment later the saved
views arrived, the default one (or the one the address names) was applied,
and because the table's key is its view, that was a new table. Whatever had
been done to the first went with it: a form opened, a search typed, a menu
open.

**How long the moment is.** As long as the saved views take to arrive. On a
development machine that is a few dozen milliseconds and only a test is fast
enough to click inside it. On a slow connection it is seconds, and somebody
opens the new-record form, starts typing, and watches it close.

The first drawing cost more than the form. It was a request for every
record, unfiltered, thrown away once the view's filters were known. And when
the view was a gallery or a board, it was a table shown in front of it.

**Nothing is drawn until the view is chosen.** The area says "Loading…"
where the records will be, and the first table it draws is the one that
stays. The toolbar above it is drawn at once, as before.

**Waiting must not become waiting forever.** The choice is also made when
the saved views cannot be had: the request has failed after its retries, or
it is waiting for a connection. The table is then drawn without them. That
matters most offline, which is where a record is captured (B77) and the
form is the way in.

**Views that arrive after that are listed, not applied.** Applying them is
the redrawing this exists to stop, and by then the person is looking at
something. They can pick the view from the list, and a reload applies it.

Rejected: keeping the table and moving what it holds (the open form, the
search) up into the area, out of reach of the key. Every new piece of state
in the table would be a new way to lose something, and the unfiltered
request and the flash of the wrong view would both still be there.
Rejected: drawing after the first failed attempt rather than after the
retries. One dropped request would then cost somebody their default view
for the whole visit, and a default view is often a filter ("my open
tasks"), so what they would see instead is everybody's.

**What was first believed and was wrong.** The issue said three drawings and
suspected the gate that resolves readable addresses (B92). The count came
from a trace of mount effects, which React's strict mode runs twice in
development without making a new component; there were two drawings. The
gate has nothing to do with it.

**Not done.** A second table opened from the sidebar reuses the first
table's records area, so its own default view is never applied and its
address keeps the first table's `?ppv=`. That is a different fault, found
on the way and filed separately.

**Proved by.** e2e `table-arrival.spec.ts`: the "New entry" button arrives
in the document once (before: twice); text typed into the form as soon as
the table appears, with the saved views held back a second and a half, is
still there when they arrive (before: the form was gone); and a table whose
saved views are refused by the server, or opened with no connection, is
still drawn. The last two were seen failing with the fallback taken out.

## B98 — One person typing was saved by everybody, and read back three times each ✅ fixed (2026-11-18)

_Seen while instrumenting B97: two browsers on one record, one sentence
typed, and about fourteen requests._

**Everybody saved.** The shared document reaching a browser fires the
editor's update, which was the form's `onChange`, which means "the person at
this screen edited this field". So every browser with the record open marked
the field as edited and saved it 800 ms later: the same text, once per
participant, on every pause in one person's typing. And each of them showed
"saving" for an edit its reader had not made.

**Everybody read it back, several times.** One save reaches a browser as
several reasons to refresh — the save's own "that worked", the server's
announcement over the socket, another for each record the change made the
server recalculate — and each was an invalidation. An invalidation that
arrives while a read is in flight cancels it and starts another.

**A change that came over the wire is not an edit made here.** The input
tells the host which it was: `collab.onSynced` in the plugin SDK, beside
`onChange`. The form holds the synced value, so that what it would store is
current, and does not count the field as touched. One save, by the person
who typed.

**But somebody has to store it if they do not.** The text lives in the shared
document only while somebody has the field open (COLLAB-EDITING.md: a room
must not outlive the people in it). If the person who typed closes their tab
inside the autosave pause, nobody has stored it, and it is gone when the last
person leaves. Before this, everybody else's browser stored it by accident.
Now a session that watched a field change remembers that, and on its own way
out stores the field **if what is stored is behind what it holds**. That
comparison is of the documents the two strings parse to, not of the strings:
the stored one has been through the sanitiser, which may spell the same
markup another way, and compared as text every participant would "store" an
unchanged document as they left.

Rejected: nobody but the typist ever saves, with a keep-alive request as
their tab closes. It covers a closed tab and not a crashed one or a dropped
connection, and it makes the stored text depend on one browser's last act.
Rejected: electing one saver among the participants. It is the right shape
for a larger room and is more machinery than two or three people need.

**Refreshes are gathered.** `invalidateSoon` collects what is asked for
within a tenth of a second and invalidates once, dropping any key a shorter
key in the same batch covers. The socket's announcements go through it, and
so does the autosave's own refresh, which is what lets the two become one
read.

Two people, one sentence: **two saves and about fourteen reads became one
save and two reads.**

**Not done.** The other "that worked, refresh" calls — an explicit Save, a
delete, a restore — still invalidate at once, and with the socket's echo
that is two reads. They are a click each, not a keystroke's worth. And a
record open in a browser that is offline when the typist leaves is stored
when that browser comes back and leaves, not before.

**A risk taken.** "Behind" is judged from what this browser holds, and that
is the shared document only while its connection to the room is up. A
watcher whose room connection has dropped, while its ordinary requests
still work, holds an old document; if the person typing has stored newer
text and the watcher leaves before the room reconnects (a few seconds, by
the provider's backoff), the watcher stores the old text over it. Tabs do
not open this: a closed tab's fields stay mounted and in the room. Closing
it properly needs the input to say when it has lost the room, which is a
second callback in the SDK and was left for when it is seen.

**Proved by.** Unit `sameStored.test.ts`, `invalidateSoon.test.ts` · e2e
`collab.spec.ts`: the person who typed makes one save and one read, the
person who watched makes no save and one read, and their form never says
"saved"; and text typed by somebody who then closes their tab inside the
pause is stored when the other person leaves. Before the change the first
counted three reads for the typist, and the watcher had stored the text
themselves within a second and a half.

## B97 — A colleague's cursor was a line of text in the middle of yours ✅ fixed (2026-11-17)

_Found as a test that failed one run in thirty. `collab.spec.ts`, two people
typing into one rich-text field: the first few characters the second person
typed never arrived. Always the first few, never any others._

It read as a flaky test and it would have been easy to give it a retry. What
was known before any code was read: it failed on `main` as often as on the
branch that met it (1 in 40, 1 in 20), and it failed the same way every time.
A failure with a shape has a cause.

**Two guesses were wrong, and the instruments said so.** That the first
person's autosave rebuilt the second person's editor mid-sentence: typing
slowly across the autosave lost nothing, and a watch on the page showed the
editor element was never replaced. That a field lock made the editor
read-only for a moment: rich text is not wrapped in the lock at all.

**What the page said.** Logging each key with where the browser's caret was:
the keys arrived at the editor, and for the first 15–30 ms after the click the
caret was inside `collaboration-carets__label` — the other person's _name_ —
which is not editable. Keys pressed there do nothing. About 20 ms after a
click the editor notices its selection is somewhere it cannot be and moves it
into the text, and from then on typing works.

**Why the caret was in a name.** The collaboration extension draws another
person's cursor as a `span` holding a `div` with their name, and ships no
styles for either; its documentation gives a stylesheet to copy, and none was
ever copied. Unstyled, the `div` is a block in the text. So in every shared
rich-text field since co-editing shipped, a colleague's name ran the full
width of the editor on a line of its own, splitting the sentence — or the
word — wherever their cursor was. And being the last text on its line, it is
where a click at the end of that line lands.

A person does not type within 20 ms of a click, so nobody lost a keystroke
to this. They saw the other half of it, a coloured bar through their
paragraph, and it was never reported as a bug because it looks like what a
collaborative editor does.

**The cursor is drawn here now** (`plugins/field-richtext/src/caret.ts`): a
line with no width of its own, and the name on a tag above it that is out of
the text's flow, cannot be selected and does not take the pointer. The styles
are set on the elements rather than in the web app's stylesheet. A field kind
is a plugin, and a plugin that looks right only when its host remembered some
CSS is the fault being fixed.

**The name is readable on any colour.** A person's colour is whatever their
id hashes to, so the text on it is black or white, whichever contrasts more.
With black that is at least 4.58:1 on any background. The first version used
the interface's near-black and the test over the whole colour cube found the
worst case at 4.2:1.

**The test asserts what was wrong**, not that the typing arrives — that
assertion passed twenty-nine times in thirty. The name is out of flow; the
paragraph is as tall for the person looking at the cursor as for the person
whose cursor it is; and a click in the editor, and one aimed at the name
itself, both leave the caret in editable text, read in the click's own event
before the editor has had its 20 ms. Without the fix all three fail, every
run: the paragraph is 60 px where it should be 20, and both clicks land in
the name.

**Seen on the way, not fixed here.** When one person types, every
participant's browser saves the record: the shared document reaching a
browser counts there as an edit. And each save makes every browser refetch
the record three or four times. Neither loses anything; both are filed.

**Proved by.** Unit `caret.test.ts` (the text colour, over the colour cube) ·
e2e `collab.spec.ts`: the new test, and the original one two hundred times in
a row.

## B96 — A new workspace is made in one transaction ✅ fixed (2026-11-17)

_B91 taught the cross-workspace read to step around a half-made workspace,
and said of the cause: "the better answer … and a larger change to code
every signup goes through; worth doing on its own." This is that._

A workspace's schema is built by replaying the data migrations into it. Each
ran in its own transaction and was visible as it landed, so for the length of
a sign-up the schema existed in whatever shape the migrations so far had
given it. Watched from a second connection, one provisioning of 1.6 seconds
showed the half-built schema **136 times** — among them `applications` with
the `uuid` ids the first migration gives it, which is what failed
`/sitemap.xml` for everybody.

**A new schema, its bookkeeping table and every migration are one
transaction.** A workspace being created is not there, or all there. A
failure part-way leaves no schema, where it used to leave one stopped at the
migration that failed.

**An existing schema keeps one transaction per migration.** A workspace
being upgraded holds data and its migrations may be long; if the fifth of six
fails, the first four should stay applied rather than be redone. Its
intermediate shapes are visible while it runs, as an upgrade's always are —
which is why B91's tolerant read stays.

**The lock budget was measured, not assumed.** One transaction holds a lock
on everything it creates until it commits, and `dropWorkspaceSchema` has to
batch its drops because a large workspace exhausts the lock table. A fresh
schema is 17 tables, about 95 relations with their indexes and TOAST pairs,
against 6,400 entries. The wall that function works around is reached by a
workspace's _types_, which are not made here.

**Found by the test for this: two migrators on one schema collided.**
`CREATE SCHEMA IF NOT EXISTS` does not wait for an uncommitted schema of the
same name; it collides with it. That was a microsecond window when the
statement committed at once, and became the whole build once it did not. And
the upgrade path had the same fault already, with no help from this change:
two `db:migrate` sweeps reaching one workspace both applied the same
migration and the second failed. Each transaction now takes an advisory lock
on the schema's name first, and an upgrade asks again under the lock whether
its migration has been applied.

**Proved by.** `provision.test.ts`, against a real Postgres: a second
connection watching the catalogue sees nothing or all of it, never `uuid`
ids; a schema built at once is column for column and index for index the one
built migration by migration; a failing migration leaves no schema for a new
workspace and leaves an upgrade where it stopped; two provisionings, and two
upgrades, of one schema both succeed. The watching test fails against the
old code, and the two races fail with the lock taken out.

## B95 — The same lost edit, on every other way a record is written ✅ fixed (2026-11-17)

_B93 fixed the edit route and listed four other write paths as "not done".
Reading them properly found seven, and one that was worse than the rest._

Every one of these read a record, merged its change in memory, ran the
checks, and wrote the whole record back — so each could take back an edit
that landed in between, and any of them can overlap with an autosave:

| Path | What it took back |
| --- | --- |
| Customer portal edit | a member's edit to the same record |
| Bulk update | an edit to any of its rows made while it ran |
| Votes | an edit made while somebody voted — and, with two voters at once, one of the votes: each counted before the other's and the lower total was stored |
| Inbound webhook upsert | an edit made while the delivery updated the record |
| Workflow "update record" | **every edit since the workflow was triggered** |
| Background recalculation | an edit to a dependent record made while it waited its turn |
| Explicit "recalculate" | the same, across up to a thousand records |

**The workflow one was not a race.** A run kept its own copy of the record
from the moment it was triggered and wrote that copy back, with the action's
values laid over it. A workflow whose first step asks an AI, calls a webhook
or creates a series of rows wrote, seconds later, the record as it had been
before those seconds. The action's values are now laid over the record as it
is when the step is reached.

**One helper** (`modules/entries/versionedWrite.ts`): `rowVersion` reads
`xmin` beside the record, `atVersion` makes it a condition of the `UPDATE`,
and `redoWhileChanged` does the whole write again from the read when the
condition does not hold. The edit route (B93) uses the same three now. Each
path decides for itself what giving up after ten attempts means: a 409 for a
person, a row reported as failed in a bulk update, a warning in the log for
a background recalculation.

**The two recalculations read each record when its turn comes**, not all of
them up front. That alone closes most of the window: the batch read was
seconds old by the time the last record in it was written.

**Votes are not a versioned write.** The tally is one key of the record and
nothing else in the record is the vote's business, so it is a `jsonb_set` on
that key — under the row's lock, taken before the votes are counted, so each
voter counts after the one before them has written. That is the exception
`versionedWrite.ts` names: a write that changes one key and needs no
validation of the rest is better as what it is.

**Not done, and why.** Restoring a record from its history (replacing it is
the intent). Converting a field's kind (a maintenance operation a builder
runs). Connector sync (it replaces a record from its source; whether it
should merge instead is its own question).

**Found on the way** and filed, not fixed: a `voting` field stores the sum of
everybody's votes, which its own validation refuses once it passes 1 — after
which no field of that record can be edited. It needs a decision about what
the field holds before it needs code.

**Proved by.** Unit `versionedWrite.test.ts` · e2e `concurrent-edit.spec.ts`,
one test per path, each sending ordinary edits to a record while the other
writer is at work on it. Against the server before this change, in two runs:
five of the six failed both times and the sixth (the webhook, whose overlap
is the narrowest) once. After it, all pass three times over.

## B94 — The admin page took half a minute: three more connection-per-workspace reads ✅ fixed (2026-11-16)

_Found by CI, in a spec the commit under test did not touch:
`perf-archive.spec.ts` waited five seconds for the page-timings table on the
platform admin page and it was still empty. The run before passed and so did
the run after._

The page-timings request itself answers in 25 ms. The admin page asks for
eleven things at once, and three of them — the stats tile, the workspace list
and the webhook log — visited every workspace in turn with
`forEachWorkspace`: a connection opened, a question or two asked, the
connection closed. Measured on the 533 workspaces a local run leaves behind:
**29 s, 27 s and 27 s.** Everything else on the page queued behind them. The
test's five seconds were being crossed some runs and not others, and each
pull request adds a few workspaces.

Exactly B87 again, three times, on the one screen an operator opens when
something is wrong. B87 fixed the sitemap and left a note that
`forEachWorkspace` was "the wrong tool for a request somebody is waiting on";
nobody went looking for the other requests. This time the remaining callers
were read: the rest are sweeps on a timer and a delete, which is what it is
for.

- **Counts of applications and the webhook log** are one table per
  workspace, so they go through `readAcrossWorkspaces` as the sitemap does.
- **Record counts** have no one table to read — records live in a table per
  type. `countEntriesAcrossWorkspaces` makes two passes per data database:
  which record-holding types each workspace has, then one `SELECT` per
  workspace summing a count per table, unioned twenty-five workspaces at a
  time. `unionTolerantly` is B91's fallback generalised to selects that are
  not one-table-per-schema, so a workspace being made or deleted is left out
  rather than failing the count.

**29 s → 0.6 s, 27 s → 0.4 s, 27 s → 0.2 s** on the same database, and the
totals equal an independent count taken in SQL (646 records, 516
applications, 10 webhook rows).

**Not done.** The counts are exact, so their cost still grows with the data:
every table is counted. A counter kept on write is the answer when that
matters, as storage and bandwidth already have.

**Proved by.** Unit `crossWorkspace.test.ts`, `routing.test.ts` · e2e
`perf-archive.spec.ts`, and `ops.spec.ts`, `storage-accounting.spec.ts` and
`ai-tiers.spec.ts`, which read these endpoints and were not changed.

## B93 — Two edits to one record at the same moment: the later one took everything ✅ fixed (2026-11-16)

_Found by the full suite: `autosave.spec.ts`'s "two people in one record each
keep the field they changed" failed once, with the first person's field back
at its old value. It passed twelve times in a row when run alone._

An edit names the fields it changes and the server merges them into the
record. B82 leans on that — two people in one record each send the field
they touched and both are kept. The route read the record, ran a dozen awaits
of access checks, validation and computed fields against the merged result,
and wrote the **whole** record back. Two edits to different fields that
overlapped in that gap each wrote the other's field back as they had read it.
Both were answered 200. The later one won entirely.

This is older than autosave; autosave is what made it an event. With a Save
button, two people pressing it in the same few milliseconds was theoretical.
With a save on every pause in typing it is a matter of time.

**The write carries the version it read.** `xmin`, the id of the transaction
that last wrote the row, is read with the record and is a condition of the
`UPDATE`. If the row has been written since, nothing is updated and the edit
is done again from the read — all of it, because the access checks, the
validation and the computed fields have to see the record the other edit
left. Up to ten times, then a 409.

Rejected: a row lock held across the handler. Its reads go through the pool,
and a transaction held open while they run is a connection per edit in
flight. Rejected: comparing `updated_at`. It is set from the server's clock
in milliseconds, and "the same millisecond" is what two overlapping writes
are. Rejected: merging in SQL (`data || patch`). It would keep both fields
and skip validating the record that results.

**Not done.** The same read-merge-write is in the other places a record is
edited: the customer portal, the collaborative-save route, inbound webhooks
and workflow steps. Each has less reason for two writers to meet, and each
needs its own test before it is changed.

**A note on the test.** The first version of `concurrent-edit.spec.ts` read
the response wrongly and "failed" for that reason — against the fixed server
too. A test written to prove a bug has to be seen passing as well as failing.

**Proved by.** e2e `concurrent-edit.spec.ts`: eight edits to eight fields of
one record sent at once, five rounds; every edit is kept. Without the fix,
seven of the eight are answered 200 and lost.

## B92 — Public addresses a person can read: `/open/acme/crm`, `/portal/acme/crm` ✅ shipped (2026-11-16)

_B79 put names in every address inside the app and left out the two that
leave it: the link to an open app and the link to a customer portal. Those are
the ones that go on a poster, in an email signature, over the phone — and
they were two typed ids, sixty characters nobody can say._

**The same translation, one more source of names.** `addresses.ts` treats
`/open/{workspace}/{application}` and `/portal/{workspace}/{application}`
like the `/w/` paths: ids inside the router, names in the bar, ids accepted
forever. What differs is where a name comes from. A member's browser learns
names from lists it fetches anyway. A visitor has no session and no lists, so
there is a lookup anybody may ask: `GET /api/public-address/:workspace/:app`.

**What the lookup will say is the design.**

- _Only for an app that is already public_ — open, or with a portal (sign-up
  on, or a table exposed). Everything else is one 404, byte for byte the
  same whether the workspace does not exist, the app does not, or the app is
  private. Somebody must not be able to walk a list of company names and
  learn which are customers or what their apps are called.
- _Nothing the page would not._ Two ids, which the page's own requests show a
  moment later, and the two current slugs, which are about to be in the
  address bar.
- _Either part may be an id, a slug, or a former slug._ A link printed
  before a rename still arrives, and is shown as what the app is called now.

**Names learned this way are kept apart** from the ones a list brings. A list
is the whole truth about what an account can see and replaces what was known;
a signed-in visitor on somebody else's open app must not have that app
forgotten in the middle of the visit because their own workspace list
arrived.

**An address in ids catches up.** The link in a portal's sign-in email is
still written in ids — the server writes it and ids are always valid. On
arrival the page renders at once and the names are fetched behind it; the bar
is rewritten when they land.

**What a search engine is told.** The sitemap lists open apps by name, and
the page served to crawlers gives the address in names as its canonical one
whichever way it was asked for.

**What a maker copies.** The public link, the portal link and the landing
page link in settings are the ones in names.

**Found on the way: the address gate opened a frame early.** The router
moves its location first and its matched route a moment later, and a page
reads its params from the match. The gate (B79) watched the location, so when
names had just been resolved it let the page through while the match still
held them: the page rendered with `acme` as a workspace id, asked the API for
it, and was rendered again properly. Inside the app that was five wasted 404s
on every cold load of a readable address, which nobody saw. On the public
pages the API answers a non-id with a 500, so it was in the server's error
log on every visit by name — and a visitor's remembered access was looked up
under the wrong key, which is how a spec found it. The gate now opens when
the location and the match have both caught up, and both address specs
assert that the API is never asked by name.

**Not done.** A workspace-less form (`/acme-crm`) or a custom domain, which is
what a poster really wants and is a hosting feature. The create-link
(`/create/…`) and share-token (`/p/…`) addresses stay as they are: their
secret is the address.

**Proved by.** Unit `addresses.test.ts` (public paths), `publicAddress.test.ts`
· e2e `public-addresses.spec.ts` (a visitor with no session opens an app and
a portal by name; an id address is rewritten; a private app, a missing app
and a missing workspace get the same 404 body; a renamed app is found by its
old name; the link in settings is the readable one), `public-seo.spec.ts`
(sitemap and canonical in names).

## B91 — The sitemap, again: a workspace being made took it down ✅ fixed (2026-11-16)

_Found by the full suite on two workers, in a spec the change under test did
not touch. The second time the sitemap has been found this way (B87)._

B87 read the open apps of every workspace in one `UNION ALL` per hundred
schemas, after asking the catalogue which schemas have an `applications`
table — "a half-provisioned workspace must not fail the read for everyone
else". That check was half of what it claimed. A workspace is provisioned by
running the data migrations in order, each in its own transaction and each
visible as it lands. The first creates `applications` with `uuid` ids; a
later one makes them text. In between, the table exists and is the wrong
shape, and a `UNION ALL` that includes it fails as a whole: "UNION types text
and uuid cannot be matched". `/sitemap.xml` answered 500 for every workspace
whenever a crawler arrived while somebody was signing up.

`readSchemasTolerantly`: a batch that fails is read again a schema at a time,
and whichever cannot be read is left out. The one left out has nothing to
report by construction — it is half-made or half-gone. The cost is a
statement per schema for one batch, on the rare request that meets one.

Rejected: casting the columns in the sitemap's query. It fixes this mismatch
and not the next migration's, and it leaves every later caller of
`readAcrossWorkspaces` to learn the same thing. Rejected: provisioning a
workspace in one transaction. It is the better answer to the cause and a
larger change to code every signup goes through; worth doing on its own.

CI runs on one worker and cannot see this, which is the second reason — after
being able to look inside it — that the local run on two is still the gate.

**Proved by.** Unit `routing.test.ts` (`readSchemasTolerantly`: one schema in
250 that fails any statement touching it is the only one missing from the
result) · e2e `security-page.spec.ts`, `public-seo.spec.ts`.

## B90 — A table in the sidebar is a link ✅ shipped (2026-11-16)

_The audit's note on the new addresses: a table had an address (B79) and the
thing you click to reach it was a button._

Home and each table in an app's sidebar are `<a href>` with the readable
address. So a table opens in a new tab, its address can be copied from the
menu a browser gives a link, and a screen reader says "link" and marks the
current one (`aria-current`). A plain click is still handled in the page,
because that is what carries `?ppv=` along; a middle click or a click with a
modifier is left to the browser, and the tab it opens arrives cold like any
pasted address.

**Not done.** The front page's own buttons for a table (the app-view
plugins) are still buttons: they are given `openTable(id)` by the host and
would need to be given an address. On a phone, where the sidebar is folded
away, those are what is on screen.

**Proved by.** e2e `addresses.spec.ts` (the link's `href` is the readable
address; ctrl-click opens it in a new tab that arrives; a plain click
navigates in place and marks the link current).

## B89 — A default that is worked out: today, and whoever is making the record ✅ shipped (2026-11-16)

_The gap B81 left open by name. Legacy had three buttons under a date field's
default (yesterday, today, tomorrow) and one under a user field's (current)._

**It was also a bug, for anybody who imported.** Legacy stored the word in the
same `defVal` a fixed default lives in, and the v1 importer has carried
`defVal` across since B36. So an imported app whose "Received" field defaulted
to today arrived with the _text_ "today" as the default of a date field,
nothing resolved it, and every record created without that field was refused:
"today" is not a date.

**The word stays in `config.defaultValue`.** Not a second key beside it. On
the kinds that have dynamic defaults the word cannot be mistaken for a fixed
value — "today" is not a calendar date, "current" is not a user id — so one
key says what the default is and a field can never carry two that disagree.
The list is per kind: `date` has today, yesterday, tomorrow; `datetime` has
now and the same moment a day either way; `userselect` and `userstags` have
current. On a text field "today" is, correctly, the word.

**Resolved twice, by one function** (`resolveDefault`, in the plugin SDK
because both sides import it):

- _In the browser, when a new record's form opens._ The person sees the date
  they are about to save and can change it, and "today" is _their_ today:
  somebody in Vancouver at eight in the evening is not on the server's
  calendar day. Read when the form opens, not when the list loaded — a tab
  left up overnight must not offer yesterday. That is why the new-record form
  became a component (`NewEntryForm`) that mounts with the form.
- _On the server, for a create that left the field out_ — an API client, an
  import, a workflow. Nobody is looking and there is no zone to ask, so the
  day is UTC's.

**"Current" needs somebody.** The record API and the file import name the
signed-in person. The public forms, the customer portal, workflows and
inbound webhooks have no workspace user behind them, and there the default
comes to nothing and the field is left empty — in the form as on the server,
so the form never shows a value the save would not keep.

**The editor.** A kind with dynamic defaults gets a picker above the box: "a
fixed value" or one of the words. A date's fixed default is now a date
picker. A user field gets no box at all — a fixed user would have to be typed
as an id — only "no default" or "whoever makes the record".

**The importer** (`legacyDefault`) carries the words across, spelling a
datetime's "today" as "now"; converts a fixed date the way it converts a
stored one; and drops, with a line in the report, what cannot be a default
here: a fixed legacy user (an account in another database) and a period's
dynamic default.

**Not done.** A period (`startend`) has no dynamic default; legacy's was half
an hour starting now. No offsets beyond a day ("in a week"). The server's
"today" is UTC rather than a workspace's zone, because a workspace has none.

**Proved by.** Unit `dynamicDefaults.test.ts` (calendars either side of
midnight, month and leap-year edges, a 25-hour day), `prepare.test.ts`,
`fieldText.test.ts`, `legacyImport.test.ts` (`legacyDefault`) · e2e
`dynamic-defaults.spec.ts` (a maker picks the default in the editor and a
browser in Vancouver, at an hour when UTC is already tomorrow, opens the form
on its own date and saves it; an API create that omits the fields gets all of
them filled; a default that is neither a date nor one of the words is
refused).

## B88 — What B86 left: alignment, tabs, a hidden name, and the portal's form ✅ shipped (2026-11-16)

_The four gaps B86 named in its own pull request, closed in one piece because
three of them turned out to be one change._

**One frame for a field, shared.** `FieldFrame` is everything around an input:
the section or tab that starts at it, its name, unit and description above,
help and error below, and its width. The app's form had grown those one at a
time; the customer portal drew its fields itself and had learned none of them
— so the people a maker most wants to guide were shown bare names in two fixed
columns. Both use the frame now.

**Neighbours line up.** A field is three stacked parts and the frame is a
`subgrid` over three rows of the form, so the heading row is as tall as the
tallest heading in it and every input in a row starts at the same height.
Before, each field stacked on its own, and an input under a description sat a
line lower than the one beside it. Rejected: pushing inputs to the bottom of
their cell, which lines them up until one of them has help text underneath and
then lines up the wrong edge.

**A name can be hidden, and is still a name.** `config.hideLabel` takes the
heading off the screen for a field whose section or neighbour already says
what it is. It stays in the markup: a control with no name is one a screen
reader announces as "edit text". Legacy's other two toggles, the icon and the
frame, have nothing to hide here — a field has neither.

**Tabs.** A field can start a tab, exactly as it can start a section. What
comes before the first tab is the form's lead and stays above the tab strip;
each tab runs to the next field that starts one. Three decisions inside it:

- _Closed tabs stay mounted_, hidden rather than removed. A field in a closed
  tab keeps its draft, its lock and, for rich text, its place in the shared
  document.
- _An error on a closed tab is said on the tab_, with a mark, and Save opens
  the tab that is stopping it. A Save button that does nothing while the
  reason is folded away on another tab is a form that has stopped working.
- _Read, the tabs are laid end to end under their titles._ Somebody looking a
  record over wants all of it. The same flattening applies wherever there is
  no tab strip: the portal's form shows a tab's title as a heading.

**Not done.** The portal form's use of the frame is covered by types and by
the shared component, not by a browser test: the portal specs do not sign a
customer in and fill a form. Tabs are not in the address, so a reload returns
to the first.

**Proved by.** Unit `fieldLayout.test.ts` (`formTabs`) · e2e
`record-form.spec.ts` (two inputs in a row starting at the same height when
one has a description; a hidden name still found by label and one pixel wide;
a form in tabs keeping what was typed across a switch, and Save opening the
tab with the empty required field and marking it).

## B87 — The sitemap cost a connection per workspace ✅ fixed (2026-11-16)

_Found by CI, on the pull request for B86, in a spec B86 did not touch:
`templates-public.spec.ts` timed out twice fetching `/sitemap.xml`. It had
passed on every run before, and passed locally._

**What it was.** `/sitemap.xml` lists every open app, and found them with
`forEachWorkspace` — which opens a connection, sets the schema, asks one
question and closes it, once per workspace. That is the right shape for a
sweep on a timer and the wrong one for a public URL: its cost was a connection
handshake times the number of tenants, for anybody who asked, signed in or
not. By the last specs of a CI run the database holds some seven hundred
workspaces; on a shared runner that was over a minute. Each pull request added
a few tests and so a few workspaces, and the 581st test was the one that
crossed the timeout.

**Why it reads as a flaky test and was not one.** It failed on a pull request
that had nothing to do with it, in an API-only spec, on one machine and not
another. Every one of those says "noise". The suite leaves its workspaces
behind, which CLAUDE.md has always described as a nuisance to work around; here
it was the only thing in the building that looked like a deployment with a
few hundred customers.

**The fix.** `readAcrossWorkspaces` (db/routing.ts): one control query for
which workspace lives in which database, then per database one connection, one
catalogue query for which of those schemas actually have the table, and a
`UNION ALL` across them in batches of a hundred. Measured on the 527
workspaces a local run had left: **22.1 s → 0.2 s**, the same 1,654,197 bytes.

Rejected: caching the sitemap. It would have hidden the cost from the second
request and left the first one a minute long; and a cache in front of a slow
thing is a slow thing with a staleness bug. Rejected for now: an index of open
apps in the control database. It is the right answer at ten thousand
workspaces and needs a migration, a backfill and two write paths kept in step;
this needs none and moves the limit a long way.

**`forEachWorkspace` is unchanged**, and is still what the retention sweep,
the schedulers and the admin totals use. Those are not on a request somebody
is waiting for. The admin totals are the nearest to it and are worth the same
treatment when an admin page next feels slow.

**Also here.** The CI database's health check ran bare `pg_isready`, which
asks as the container's OS user; Postgres logged `FATAL: role "root" does not
exist` every five seconds for the length of the job, six hundred lines at the
bottom of the log, underneath which the one real failure was. It names the
role now. And CLAUDE.md, the README and the `/ship` skill still said CI was
dead — true from 2026-08-07 to 2026-11-13 and not since — which is how a red ✗
on a pull request went unread.

**Proved by.** Unit `routing.test.ts` (`crossSchemaStatements`: one statement
for few, batches for many, nothing for none, and a refusal for an identifier
that is not one) · e2e `public-seo.spec.ts`, `templates-public.spec.ts`,
`security-page.spec.ts`.

## B86 — A field's place on the form ✅ shipped (2026-11-16)

_The last piece of the record form that legacy had and the reboot did not.
Legacy let a field be given a width from one to twelve, set beside its
neighbour, and preceded by a separator. Ours had one layout for every form:
two columns, every field half the width, in order — so a notes field got the
same half a row as a checkbox, and a long form was one undivided run._

**Width: whole row, half, or a third.** Three choices, not twelve. A twelfth
is a number a maker has to work out; a half is a thing they can see. Fields
flow left to right and wrap, so "beside its neighbour" is what two halves or
three thirds already are — it needed no setting of its own. The form is a
six-column grid underneath, six because it divides by two and by three.

**Prose is wide by default.** A text block or rich text takes the whole row
unless told otherwise: a paragraph in half a row is a column of three-word
lines. This is the one thing that changes for a form nobody has touched.

**A section starts at a field.** A heading, drawn before the field that
carries it. On the field rather than a thing of its own between fields, so it
moves with the field when fields are reordered (B81) and needs no storage, no
ordering and no editor of its own. The cost is that a section cannot be empty,
which is not a cost.

**The record's page reads in the same arrangement.** The view of a record
used its own two-column list. It uses the form's widths and sections now, and
shows the unit beside the name as the form does. A record that changed shape
between Edit and Done was two screens to learn.

**Below `sm` every field is the full width.** A third of a phone is not a
place to type.

**v1 widths come across.** A v1 field's `forceWidth` (1–12) is rounded to the
nearest of the three by the importer rather than dropped: somebody laid that
form out.

**Not done.** Hiding a field's label or frame, which legacy also had. Tabs
within a form. The public forms (portal, create link) follow because they use
the same form; the portal's own record view does not yet.

**Proved by.** Unit `fieldLayout.test.ts`, `legacyImport.test.ts`
(`legacyWidth`) · e2e `record-form.spec.ts` (a maker sets one field to the
whole row and starts a section at another; the form shows the full-width field
about twice a half, the heading between the two, and the record's page the
same section).

## B85 — On a phone a record is a card ✅ shipped (2026-11-15)

_What B84 left as "the real answer". A table on a 390-pixel screen shows two
and a half columns of every record, scrolls sideways to show the rest, and
keeps what can be done with a record a screen's width to the right._

**Below `sm` the list is cards.** One record each: its name as a heading that
opens it, then its first four non-empty fields by name (with the unit, where
the field has one), a checkbox where bulk actions are on, and one "⋯" menu
with Form and Delete. Four, because enough to tell two records apart is the
job; a card that lists fifteen fields is a form.

**One or the other is rendered, never both.** The two layouts are different
markup, not different styling of the same markup, so this is a media query
read in script (`useMediaQuery`) rather than a pair of `hidden` classes.
Rendering both and hiding one would put every record on the page twice: twice
the DOM, and two of everything a screen reader or a test can find.

**What a card does not do, on purpose.** There are no column headers, so no
sorting from one; a saved view still sorts, and an address can
(`?sort=-due-date`). There is no row, so no editing a row in place; Form
unfolds the record's whole form inside the card, saving as it goes (B82),
which is the better editor at this width anyway.

**The first toolbar row fits on one line.** View, perspective and filter
spelled their names out, which is what sent the row onto a second line. Below
`sm` they show their icon alone while at their default — still read out
(`sr-only`) — and their name in full the moment one holds a choice worth
naming.

**Found on the way: a menu that closed before it was seen.** `FloatingMenu`
closes on scroll, because a fixed panel does not travel with the row it
belongs to. But a scroll event is delivered a frame after the scrolling, so
the scroll that brought the button into view arrived just after the click
that opened the menu, and closed it. On a phone that is a tap at the end of a
flick. It ignores scrolls for the first quarter second.

**What `mobile-fit.spec.ts` asserts now.** It held the table to scrolling
"inside its own box", as the honest alternative to squashing it. With cards
there is no table to hold; it asserts there is none, and that a card fits.

**Not done.** The sub-tables inside a record follow the same rule (they are
the same component) but have not been looked at on a phone in their own
right. Grouping shows as a heading between cards and has had the same amount
of looking.

**Proved by.** e2e `list-screen.spec.ts` (two records as two cards and no
table; the card's menu; the page no wider than the phone; the heading opening
the record; a card unfolding the form and the edit being saved),
`mobile-fit.spec.ts`.

## B84 — The list screen, with less on it ✅ shipped (2026-11-15)

_From the audit's "an empty table shows eleven controls". With records in it
the count was worse: four rows of chrome above the data, and five links in
every row. On a phone the toolbar was five rows deep before the first record._

**One menu for how the list is drawn.** Grouping, page size and the column
picker were three controls in the toolbar's first row, beside the search they
are used a hundredth as often as. They are one "Display" menu. Its label says
when something in it is not at its default — "Display · Status · 2 hidden" —
so a grouped list or a missing column is not a mystery with its cause folded
away.

**No pager where there is one page.** Eight records sat under «, ‹, "Page 1
of 1", ›, » — five disabled controls describing their own absence. The count
stays; the controls appear when there is somewhere to go.

**A row has two actions and a menu.** It had five links: View, Edit, Quick
edit, Form, Delete — four ways to change a record and one to destroy it,
repeated down the screen. View and Edit stay. Quick edit, Form and Delete are
behind "⋯". The menu is `fixed` and portaled (`FloatingMenu`), because the
table scrolls sideways in its own box and that box cuts off anything hanging
below its last row, which is where a row's menu opens.

**Delete asks.** It did not. One click on a red word in every row removed the
record, with Form a slip of the pointer away. It confirms now. Rejected:
relying on the record history to bring it back — that is a recovery for
somebody who knows it exists, not a reason to make the mistake easy.

**The record's name opens it.** The first column, when it is plain text, is
what a record is called and what people press. On a phone it is the only
route on screen: the actions are a table's width to the right. Plain text
only — a cell that draws its own links must not be put inside another one.

**The phone's second ☰ says where you are.** Below `lg` the app's tables fold
behind a button that was a bare ☰, a few lines under the shell's bare ☰. It
shows the current table's name (or Home) and a caret, which is both what it
is and what it changes; the heading drops the "· Table" it would repeat.

**What it comes to.** Desktop: two rows of controls and a count above the
data, where there were four. Phone: three rows and "New entry", where there
were five.

**Not done.** The first toolbar row (view, perspective, filter, statistics,
import/export) is untouched and still wraps on a phone. The table is still a
table on a phone, scrolling sideways; a card layout below `sm` is the real
answer and is its own piece. The sidebar's table items are still buttons.

**Proved by.** e2e `list-screen.spec.ts` (no pager on one page, one on two;
a row's menu and what is no longer in the row; Delete refused then accepted;
on a phone, the name opening the record and the app menu naming the table),
`chrome-toggles.spec.ts`, `perspective-view-state.spec.ts`.

## B83 — A list as somebody left it, in the address ✅ shipped (2026-11-15)

_The piece B79 named as next. Legacy kept `search`, `sort`, `skip` and `limit`
in the query string. The reboot kept them in component state: reload and the
list was back on its first page, unsorted, and "look at the overdue ones"
could only be said by saving a perspective first._

```
/w/acme/a/crm/t/projects?q=harbour&sort=-due-date,name&group=status&page=3
```

**What is in the address.** The search, the sort (several fields, `-` for
descending), the grouping, the page and the page size, for the table that is
the screen. Fields are written by name, like the rest of the address since
B79, and accepted by name or id; a name that no longer matches a field is
dropped rather than guessed at.

**A perspective keeps a view; the address points at one.** They compose: a
parameter overrides what the perspective says, and its absence leaves the
perspective alone. That needs "no sort" to be sayable over a perspective that
has one, which is the empty parameter (`sort=`), written only when there is
something for it to override. An untouched list has an untouched address.

**Picking a saved view clears them.** Choosing a view is asking for that view.
Yesterday's search left in the address would be laid over it, and the reader
would be looking at something that is not what they picked.

**Replaced, not pushed.** Back leaves the list; it does not replay every sort
somebody tried on the way. Same rule `?ppv=` already followed.

**Only the table that is the screen.** An app's front page can draw several
tables and a notebook page can embed more. Each would be writing `?sort=` to
an address that belongs to none of them, so the behaviour is a prop the app
screen sets for the one selected table.

**Found on the way: every page reset on mount.** The table went back to its
first page "whenever the query shape changes", implemented as an effect — and
an effect also runs on mount. Harmless while a table always mounted on page
one; it would have sent every `?page=3` link to page one. It compares against
the last shape seen now.

**Not done.** The view kind (cards, kanban) and the filter builder's tree are
not in the address; a perspective carries both. `/portal/…` and `/open/…`
still take ids.

**Proved by.** Unit `listAddress.test.ts` · e2e `list-address.spec.ts` (sort
and search surviving a reload; a pasted address opening on page two of ten,
and grouped, by field name; a stale field name dropped; a new search going
back to page one; picking a saved view clearing the address's leftovers).

## B82 — An existing record saves as it is edited ✅ shipped (2026-11-14)

_The part of B81 that was held back for its own design. Legacy saved each
field as it was left. The reboot had a Save button, and somebody who typed
into a record and followed a link had changed nothing and was not told._

**The decision: edits autosave, new records do not.** Asked of the owner and
answered. A new record that saved itself would exist half-filled from the
first keystroke, in everybody's list, and `required` could not be enforced
until somebody decided they were finished — which is what a Save button is.
So creation keeps Save and Cancel. An existing record has no such moment:
every state it passes through while being edited is a record that was already
valid a second ago.

**Where.** The record's page and popup (`EntryDetail`), the form that unfolds
between a table's rows, the edit form of the non-table views (cards, kanban,
calendar and the rest), and the notebook page. Not the wizard step: a step is
submitted, and the wizard moves on when it is.

The non-table views came in a second pass, the same day, because they needed
a fix first. Their edit form was the one caller that never passed a
`lockScope`, so it sent the *whole* record on Save — the last path on which a
colleague's change to another field, made while the form was open, was put
back to what the form had opened with. That is the clobber B44 removed
everywhere else. It now sends the touched fields and claims the field
somebody is in, like every other edit.

A form that *is* the screen — a notebook page, a table set to open records
straight into edit — shows the status line and no Done: there is nothing for
Done to return to.

**When a save happens.** After 800 ms without typing; at once on leaving a
field; and on the form closing by any route. One request at a time — a change
made while one is in flight marks that another is owed rather than starting a
race in which the older could land last.

**What is sent** is what B44 already sent on Save: only the fields this
session touched. So two people in one record still each keep their field, now
without either pressing anything. A field stops being "touched" only if its
draft is still what was sent, which is what lets a colleague's later edit to
it appear here.

**What is not sent.** A draft the form can already see is invalid stays a
draft, with the reason on the field: a value its kind rejects, or a required
field this session emptied. Only fields this session emptied — a required
field somebody else left empty is not this edit's to be stopped by, and the
server has the last word either way.

**There is no Cancel.** There is nothing unsaved to throw away. Undoing a
change is the record history's job. The button is Done, and beside it a line
that says which of five things is true: saved as you go, saving shortly,
saving, all saved, not saved yet. It is `aria-live`, because it changes with
nobody's focus on it.

**No connection.** The write fails, the line says so, the draft stays, and it
goes again when the browser reports a connection. Deliberately not the offline
capture queue (B77): that holds *new* records, and B77's own reasoning for
excluding edits — a queued edit replays a snapshot of values that have moved
on — applies unchanged.

**Found on the way: a claim nobody released.** A field's lock was released in
exactly two places: on blur if the field had no draft, and when the form
unmounted. A drafted field kept its claim across blur on purpose and gave it
up at unmount, after the Save. Autosave makes the third case ordinary — the
field is left, its edit saves a moment later, the form is still open — and in
that case nothing released the lock: it sat for its 30-second TTL on a field
nobody was in. `LockableField` now watches the claim itself and lets go when
it ends, whatever ended it; a revoked claim is the exception, being no longer
this session's to release. A spec written for "refresh before unlock" found
it, by failing.

**What changed for the lock specs.** "Drafted, blurred, uncommitted" — the
state B44 and B47 were written around — now lasts only as long as a save
takes. What holds a field for any length of time is somebody being in it, or
a draft the record may not have. `realtime-merge.spec.ts` and
`lock-admin.spec.ts` were rewritten to those two cases rather than deleted:
the guarantees are the same, the way to reach the state is not.

**Proved by.** e2e `autosave.spec.ts` (an edit stored with no Save pressed and
none on screen; leaving a field saves at once; a required field emptied is
held, not sent; two people each keep their field and see the other's; an edit
made offline is kept, said, and sent on reconnect; a new record does not save
itself; a record edited from a card view saving only the field it touched,
over a colleague's concurrent change to another), `realtime-merge.spec.ts`,
`lock-admin.spec.ts`, `inline-editing.spec.ts`, `popup-editor.spec.ts`,
`notebook-pages-ui.spec.ts`, `page-embeds.spec.ts`.

## B81 — The record form: a form, and words on it ✅ P1 shipped (2026-11-14)

_Third piece out of the 2026-11-13 audit, and the one about the person who
spends their day entering records. Legacy's form autosaved, could be laid out
field by field, and carried a description, a unit and a help line on each
field. Ours had none of that, and in the table view was not a form at all._

**"New entry" opens a form, in every view.** In the table it used to add a row
of inputs, one under each column. That is fine for three fields; at seven it
scrolled sideways with no label in sight, no room for a description, and a
text area the width of a column. It was also the only place a record was
created that way — every other view, the record page and the public forms
already used `EntryFormPanel`. Editing an existing row in place stays: there
the column headers are the labels and the point is to change one cell.

**A field can say what it is for.** `config.description` (one line under the
name), `config.unit` (beside the name, and in the column header) and
`config.help` (a longer line under the input). The v1 importer has written all
three since B36 and nothing read them: a field called "Weight" arrived with
its "kg" and was shown without it. Read through `fieldText.ts`, which treats
anything that is not a non-empty string as absent — config is JSON that has
been through imports.

**The description goes above the input, the help below.** A description is
read before typing. Under the input is where a validation error appears, and
two different kinds of small grey text in one place would make the error the
one that gets missed.

**Fields can be reordered.** The API always accepted `sortOrder`; nothing sent
one, so a field's place was the moment it was created. "Earlier" and "Later"
buttons in the field editor rather than drag-and-drop: they work from a
keyboard and a phone, and a wrapping row of chips is a poor thing to drag
across. The list is renumbered rather than two neighbours swapped, because
fields made in the designer all carry order 0 and differ only by creation
time — swapping two zeroes moves nothing.

**A default can be changed, and is shown.** It could be set when a field was
created and never again. It is editable in the field editor now, and a new
record's form opens with defaults filled in rather than blank: the server
applied them either way, so a blank form was making a choice for the reader
without showing it.

**Kinds have names.** The schema panel printed the internal kind beside each
field — `objectselect`, `dropdownselect`, `textblock`. It prints the label the
kind picker already used.

**Found on the way: Bold was called "Body I •".** A `<label>` wraps each field
so that a click on the name focuses the input. Around a rich-text editor it
names the *first toolbar button* with the label's whole text and leaves the
editor unnamed. Rich text is a named group now. A spec found it by asking for
the Bold button by name.

**Not in this piece.** Autosave — legacy saved each field as it was left; ours
has a Save button, and changing that touches field locks, co-editing and the
offline capture queue, so it wants its own design. Per-field layout (width,
side by side, separators). Dynamic defaults ("today", "me"). Translating a
field's name and these new words per language. Units beside a value in a
cell, rather than only in the header.

**Proved by.** Unit `fieldText.test.ts` · e2e `record-form.spec.ts` (a new
record through the form, with description, unit and help on screen and the
unit in the column header; a maker setting description, unit and default and
a record picking the default up; a field moved two places with every field at
the default order) and `smoke.spec.ts`.

## B80 — Using an app and building it are two screens ✅ shipped (2026-11-14)

_Out of the same audit as B79. Legacy kept editing behind an edit drawer; the
reboot put it all on one screen, so somebody entering a record sat beside a
"New data type name" box, a Schema button, Settings and an export. The owner's
brief: most people who open an app will never change it and are not allowed
to; switching to build should be easy for those who are._

**The decision.** An app opens in **use**: its tables, pages and dashboards.
**Build** adds what changes it — new data types, schema, documents, email,
settings, export, the breadcrumb's hub menu, and editing on the dashboards and
workflows screens. One button, "Edit app", switches; "Done editing" switches
back; an amber line says which mode this is, because the two differ by what is
*absent* and absence is hard to notice.

**Use is the default for the builder too.** The person who made an app should
see what the people using it see, and should have to say so before changing
it. The one exception is an app with no tables, which opens in build: there is
nothing in it to use. That exception is computed, not stored — add a table and
the app opens in use.

**Remembered per app, in the browser.** Somebody building is building for a
while, across tables and reloads; per app because building one says nothing
about the next. Not on the account: it is a state of work on a screen, not a
preference. An earlier note said the mode would live in the address. It does
not need to: `?edit=schema` is already a link into build, and following one
switches the mode on for somebody who may build — and opens nothing for
anybody else.

**The screen now asks what the reader may do.** This was half correctness.
The server has enforced capabilities since M56; the client never knew them,
so a member was shown every build control and learned from a 403 that none
was theirs. `GET /workspaces/:id/access` returns the caller's role, their
workspace-wide capabilities and their scoped grants; `access.ts` answers
"may they do this here". Controls the reader cannot use are not rendered —
not disabled: a disabled "Edit app" tells a person about a thing they will
never have. The workspace screen follows the same rule without any mode: the
name box, both import buttons, the template gallery and the AI prompt appear
only for `workspace.createApp`, Settings only for `workspace.edit`.

**Display only, and said so.** Hiding a button is not a permission. Nothing
that writes consults `access.ts`; the routes decide as before. The spec that
proves a member sees no build control runs with the suite's build-by-default
still on, to show the mode is not what withholds them.

**What "builder" means.** Holding any of `schema.edit`, `app.edit`,
`dashboard.edit`, `workflow.edit`, `app.smtp`, `portal.manage`,
`connector.manage` in the app — workspace-wide, scoped to the app, or scoped
to one of its tables. Listed rather than derived: `data.import` is scoped to
data and is not building.

**Three judgement calls.**

- _Workflows stays in use when there is a wizard._ Starting a guided wizard is
  using the app, and that screen is the only place to start one. In use it is
  a list of things to run.
- _A table with no fields offers its schema in use._ It cannot be used at all
  yet, and the empty state telling the one person who can fix it to "ask
  somebody with access" would be wrong twice.
- _"New page" follows data rights, not the mode_, once the app has pages: a
  notebook page is content. Creating the *first* one creates a type, which is
  a schema change, so that is build.

**The suite runs as a builder.** Nearly every spec reaches for Schema or adds
a data type, so `fixtures.ts` sets a browser-level "open apps in build"
(`simitless.buildDefault`) that nothing in the product sets. One line there
against a click added to five hundred specs. It can only reveal controls to an
account already allowed to use them.

**Not done.** The record form (autosave, layout, help text, units), the
density of the list toolbar, and the phone layout are the rest of the
usability work and are separate pieces. The table items in the sidebar are
still buttons rather than links.

**Proved by.** Unit `access.test.ts`, `buildMode.test.ts` · e2e
`build-use.spec.ts` (a builder lands in use and switches; an empty app opens
in build; an `?edit=` link switches a builder and opens nothing for a member;
a member sees no build control on the app, workspace or dashboards screens;
the access endpoint against the role floors).

## B79 — Addresses a person can read ✅ shipped (2026-11-14)

_Out of the 2026-11-13 legacy-vs-new audit. Legacy's address for an app was
`/en/a/my-crm`; ours was `/w/ws_01m7bhnnnmer79r6m8pt8crgv7/a/app_01m7bhpg2zfevr9nq74gs0xe4s`,
and a record's ran to about 135 characters. Workspaces and apps had carried an
editable slug, with uniqueness and a rename history, since the schema was
mapped — and no URL had ever used it._

**What an address looks like now.**

| | |
|---|---|
| Workspace | `/w/acme` |
| App | `/w/acme/a/crm` |
| Table | `/w/acme/a/crm/t/projects` |
| Record | `/w/acme/a/crm/t/projects/e/rec_…` |
| Dashboard | `/w/acme/a/crm/dashboards/sales-overview` |

**The decision: two spellings, translated in one place.** Routes, links,
`navigate()` calls and the API all still speak typed ids. The router's
`rewrite` option translates between that and the names in the address bar,
at the one point where the router meets the browser's history
(`apps/web/src/addresses.ts`). Rejected: making every route param "a slug or
an id" and resolving it in each page — forty-two link sites and ten pages to
change, every one of them a place to forget. Rejected too: a server-side
resolve endpoint. The lists that name things (workspaces, a workspace's apps,
an app's types and dashboards) are ones the client fetches anyway and is
already allowed to see, so the API client teaches the registry as a side
effect and there is no new surface to authorise.

**Ids keep working, permanently.** An address in ids is accepted whatever the
thing is now called, and is rewritten in place once the name is known. That is
what lets the server go on minting links without knowing a slug, and it is the
answer to "what happens to a shared link after a rename".

**Tables and dashboards have no stored slug.** Theirs is derived from the name
(`projects`, and `projects-2` for a second one), any script, accents folded.
The accepted cost: rename a table and its readable address changes; the id
address does not. Workspaces and apps do have stored slugs with a history, so
a previous one still resolves and moves to the current one.

**A table is a path, not `?table=`.** M43 put the selection in the query
string, which made it linkable; as a path it can also be trimmed back to the
app, is the parent of a record's address, and gives the breadcrumb a table
crumb that is a link — on the record's page too. The record's own "← Projects"
link went to the app's front page under the table's name, there being no table
address to go to; it goes to the table now.

**Three things that were broken and are not a matter of taste.**

- _A slug could be shared._ Applications had no uniqueness rule on create, so
  two apps in a workspace could have one slug — harmless while no address used
  it. Creation now numbers the second (`crm-2`) for workspaces and apps alike,
  rather than refusing: "that name is taken" is not something a person naming
  a workspace "Test" should be told. Templates and imports no longer end in
  eight random hex digits.
- _A name with no Latin letters could not be used._ The web client derived the
  slug, got the empty string for `顧客管理`, and the server answered 400. The
  slug is optional on create now and the server derives it, with a fallback.
- _An address that named nothing rendered anyway._ An unknown workspace id
  showed the workspace screen — empty, titled "Workspace", with Create buttons
  that then failed — and an unknown route printed the router's bare "Not
  Found". Both are one page now, which deliberately does not distinguish
  "does not exist" from "you are not a member".

**Found on the way: the sitemap advertised pages the app refused.**
`sitemap.xml` lists `/fr/templates`, `/fr/security` and the rest for search
engines, and the client stripped a locale prefix on five routes only — so
each of those was "Not Found" to anybody who followed one. The prefix list now
covers every public page.

**Found on the way: names would have reached the telemetry.** Page timings
store a route *pattern*, masking whatever looks like an id. `acme` and `crm`
look like route words. They are masked by position now (`pageTimings.ts`).

**Not done, and why.** List state — search, sort, grouping, page — is still
component state and is lost on reload unless saved as a perspective; it is the
next piece. Notebook pages and workflows keep ids. `/portal/…` and `/open/…`
still take ids: those are reached without a session, so resolving a name there
needs a public lookup and a decision about what it may confirm exists. And the
table buttons in the app sidebar are still buttons rather than links, pending
the sidebar's rework for the build/use split.

**Proved by.** Unit `addresses.test.ts` (the translation, both directions,
partial knowledge, renames, non-Latin names), `slugs.test.ts`,
`pageTimings.test.ts` · e2e `addresses.spec.ts` (an id address shown in names;
a pasted address resolved cold; not-found at every level; two apps of one
name).

## B78 — The first run told you to do what it had just done ✅ shipped (2026-09-12)

_A one-line fix, and the reason it is written down is what it says about how a
gap gets recorded as open long after it is closed._

`scripts/self-host.sh` has asked for the administrator's address since B63, and
writes it into `.env` before the stack boots. Then, on the way out, it printed
this — unconditionally, to everybody:

> the first account you create is an ordinary account; put its address in
> `ADMIN_EMAILS` and restart to make it a platform admin.

So an operator who answered the prompt thirty seconds earlier was told to go
and do the thing they had just done, by hand, with a restart. Being told that
is how somebody concludes the prompt did nothing. The notice now reads the
file: it names the administrator when there is one, and gives the remedy —
including `--admin`, which the old sentence never mentioned — when there is
not.

**POSITION.md was still listing "no first-run admin" as an open gap on the
strength of that sentence**, which is the part worth recording. The document
that decides what gets built next was describing a gap the code had closed,
because the code was describing it too. A stale claim in a document is
ordinary; a stale claim the product itself repeats out loud is how the document
stays wrong.

The row is corrected rather than deleted, because something narrower is still
true: somebody who blanks the prompt, or who runs `docker-compose.prod.yml`
directly, still edits `.env` and restarts.

**What is not changing is where admin lives.** An account still cannot grant
itself the role, and there is no first-run claim token, because
*admin is deployment-level* is the property that makes "who can read every
workspace's stats" a thing the operator decided rather than a thing the first
visitor to reach the box won.

Checked at both exits the script has, and the case that had been wrong is the
second run passing no flag at all: the notice has to read the *file* rather
than the argument, which is a distinction a test catches and a reading does
not.

## B76 — A heading and a landmark on every app screen ✅ shipped (2026-09-12)

_B75 left six best-practice rules baselined and said four of them were one
question needing a design change. They needed no design change, and the
interesting part is what taking them out of the baseline found._

**The screens already had their heading.** Every app screen opens on exactly
one line naming it — the workspace list, the workspace and its apps, the
application and table, workspace settings, the account — written `<h2>`, with
nothing above it. There was no missing heading to invent and no layout to move.
The reason it was written a level down is that the header's **Simitless**
wordmark was doing an `<h1>`'s job without being one.

Which makes the obvious fix the wrong one. Marking the wordmark up as the
`<h1>` satisfies `page-has-heading-one` on every screen at once, in one line,
and leaves a screen reader being told "Simitless" on all seven — the same
answer everywhere, which is no answer. Promoting each screen's own title is the
difference between passing the rule and the rule being worth passing. That then
required shifting the section headings below each title up a level, so nothing
skips one; the classes carry the styling, so not a pixel moved.

**The landmark was one line in the router, and deliberately not in the
component.** `AuthForm` is the whole page at the front door and one panel among
others on an invitation or a claim — where the page already has a `<main>`.
A component declaring its own would have been a second `<main>` there, which is
the violation rather than the fix, so the signed-out branch of `RootShell` owns
it.

**The two `<nav>`s got names**, because a screen reader offering "navigation,
navigation" has said nothing. They say what each is for rather than what it is
called: *breadcrumb* is a developer's word.

### Taking a rule out of the baseline is what found the gaps

`region` was recorded as "the sign-in card's content sits outside any
landmark". That was the whole of it only because two screens had never been
scanned. **Neither overlay was a dialog.** The record popup carried a
`biome-ignore` comment asserting "the dialog itself is a real dialog with a
real close button" — a claim the markup had never made. Both overlays put
everything inside them outside every landmark, and both are announced as more
of the page underneath. `role="dialog"`, `aria-modal`, and a name from the
title already on screen.

**And opening the drawer to check found two WCAG A failures**, which matters
more than the four best-practice rules this was about. The **application's own
name box** had no accessible name, and neither did the marketplace category
picker. B75 named the table's name box and the workspace's; the application's
was missed for one reason — nothing scanned the drawer it lives in.

So the headline B75 earned, *0 A/AA failures*, was true of the screens the list
contained, which is a different claim from the one it reads as. The remedy is
not a rule, it is screens: `a11y.spec.ts` now scans **fifteen** rather than
twelve, and the three added are the two overlays and the workspace page — one
of which had no `<h1>` either, so a rule the spec had baselined was open on a
surface the spec could not have failed on.

### A number moved that this work had no business touching, and had to

Explaining the dialog role put `EditDrawer.tsx` over `i18nCoverage.test.ts`'s
sixty-line bar, and it was reported as a new screen that had gone out in
English. It has no prose of its own — its one heading comes from a prop — so
putting it on the English-only list would have stated something false, and
trimming the comment to get under the bar would have let a test set the
comment density `CLAUDE.md` asks for.

So the threshold now counts **code lines**. Six wrappers were over the bar only
on the strength of their comments, and the published ratio moves with them:
**42 of 74**, from 43 of 78. The measure means what it says now — B69's
sentence was always "a 40-line wrapper with one heading is not what an English
screen means" — but it is a shipped number changed by an unrelated commit, and
worth knowing was changed rather than re-measured.

### What stays baselined, and why it is now one rather than two

B75 left two, and the second went the moment somebody re-read its reason. The
empty `<th>` was baselined because *"a `<th>` needs visually-hidden text, which
this codebase has no idiom for yet"* — and the codebase has had Tailwind's
`sr-only` the whole time, with two screens already using it. The actions column
now names itself, which is what every other column has always done. **A reason
nobody re-reads is how a one-line fix stays deferred for a month**, and it is
the same shape as the `region` entry above: the baseline is only as honest as
its most recent reading.

The one-line fix cost a gate run, and the reason is worth having written
down. `sr-only` is `position: absolute`, and the `<th>` it went into had no
positioned ancestor — so its containing block was the *initial* one, and its
scroll overflow landed on the document instead of inside the table's
`overflow-x-auto`. The page grew to the full width of the table and
`mobile-fit.spec.ts` failed with the html element 14px past a 390px phone.
Clipped and one pixel wide is not the same as out of the layout; the cell needs
`relative` so the overflow has somewhere to be. The two screens already using
`sr-only` never showed this because neither sits inside a horizontal scroller.

`label-title-only` genuinely stays. Naming the compact toolbar selects visibly
means finding room in the densest rows of the product — a real constraint
rather than a missing idiom — and a `title` is announced, so it is not a
conformance failure.

## B77 — Offline capture, on the one decision the rest falls out of ✅ shipped (2026-09-11)

_B67 named four questions that had to be answered before any code. Three of
them answer themselves once the first one is settled properly, and the fourth
is the only one that needed a design._

**The decision: the phone validates nothing and promises nothing.** It cannot
evaluate cross-field constraints, aggregate invariants, period locks, quotas,
unique checks or sequences, and a copy of that pipeline in the client would be
a second implementation to keep in step with the first, forever. The server
stays the only authority on whether a record is acceptable.

So the word on screen is **captured**, never *saved*. A capture is a note this
device is holding, not a row in a table — and that one sentence disposes of
three of B67's four:

- **Sequences allocate on sync.** A phone cannot reserve a number without
  coordinating with every other phone, and reserving in advance puts gaps in a
  sequence people read as complete. The number is not known at capture time,
  which is honest, and nothing offline pretends to show one.
- **A period lock that closes between capture and sync refuses the replay**,
  and that is correct rather than unfortunate. The lock exists to say the month
  is settled; special-casing a capture around it would make it a suggestion.
- **Aggregate rules cannot be evaluated for one queued line at all**, being
  checked over a whole group. They are checked on replay like everything else.

**The fourth needed an actual answer: a refused replay is held**, with the
server's own sentence attached, for a person to edit and retry or throw away.
Discarding silently would lose exactly the work this exists to keep. The
server's words are shown rather than ours, because a validation message names
a field and a rule and our own sentence in front of it would hide the only
thing that says what to change.

### Refusal and failure are not the same thing

The distinction the whole module turns on. A **4xx** is the server's answer
about this record and will not change, so the capture holds. **No answer at
all, a 5xx, or a 401** leaves it queued — 401 because "you are not signed in"
is a state that changes without anybody editing anything, and presenting it as
a refusal would hand somebody a list of things they cannot act on.

Getting that backwards is bad in a different way each direction: hold on a
transport failure and a lift journey becomes homework; retry a refusal and the
queue never drains. A drain therefore **carries on past a refusal** (the next
capture may be fine) and **stops at an outage** (forty more attempts are forty
more failures a metered connection pays for).

### Three things that had to be got right

**One queue, in a provider.** Two `useCaptures` instances would each hold their
own copy of the list and each write the *whole* list back to IndexedDB, so
whichever rendered last would erase the other's captures. The records area
shows the panel and the table takes the captures — two components, necessarily
one queue.

**`networkMode: "always"` on the create mutation.** B68's finding was that
React Query *pauses* a mutation when the browser reports itself offline:
`mutationFn` is never called. That default is right for a write that must reach
the server and wrong for one that knows what to do without it — the first
version of this branched inside `mutationFn` and the branch simply never ran.

**Stored before the list is updated.** A crash between the two then loses the
badge rather than the record. The other order loses the record.

### What is deliberately not here

**Creation only.** An edit sends the subset of fields this session touched,
which is what lets two people edit one record at once (B44); a queued edit
replayed later would carry a snapshot of values that have since moved on, and
a whole-object write is exactly what that merge exists to prevent. An edit
still needs a connection and says so through B68's held-write message —
`offline-save.spec.ts` was rewritten around the edit for exactly that reason,
because it had been asserting B68's message at a door that is now the capture
queue's, and would have gone on passing for the wrong half.

**No offline reload.** The service worker registers only in a production build,
so the app shell is not available to the dev server the suite runs against.
That is why `offline-capture.spec.ts` proves durability with a **fresh page**
rather than a reload: the first page is closed, a second one opens with the
replay blocked so it cannot drain before the assertion sees it, and the panel
it shows came off disk. A reload would have proved the same thing in
production and nothing at all here.

### Two test bugs worth recording, because both looked like product bugs

The list endpoint returns a bare array, and the assertion read `rows.entries` —
which is `Array.prototype.entries`, a function. `toHaveLength(1)` on a function
checks its arity, so it reported "length 0" and read exactly like a record that
had failed to save. The second was `getByRole("textbox").first()`, which found
a search box rather than the new row's field: the record landed with `{}` in
it, which read like the capture losing its data. Neither was the feature.

### What B67 left open, as it stood before this

_Moved from ROADMAP.md when B77 shipped, unedited, because the four questions below are what the design above is an answer to and a reader deserves to see them as they were asked._

_Raised 2026-09-03, when `/how-to-compare` had to concede it. Deliberately not
started: LAUNCH.md's month says build nothing until ten people have used this,
and nobody has yet asked for it. Written down now so the next person does not
have to rediscover why it is harder here than it looks._

**What exists.** Every screen is laid out for a 390px phone and
`mobile-fit.spec.ts` fails the build if any page scrolls sideways. The PWA
installs with an offline shell and a read cache. `useOnlineStatus` shows a
banner. So *reading* on a phone with no signal already works.

**What does not.** The service worker returns early on anything that is not a
`GET`, so a write with no network simply fails. An inspector underground can
look and cannot record — which is the whole of the field-work use case
(inspections, stock counts, site visits).

**Why the obvious implementation is a trap.** "Queue the POST and replay it" is
a fortnight of work in most products. Here every write goes through a
server-side pipeline that a phone cannot evaluate: cross-field constraints,
aggregate invariants over a whole group, period locks, entry and storage
quotas, unique checks, and sequence allocation. A queued write is therefore
*accepted on the phone and possibly refused on sync* — and the person is then
holding data the platform will not take, in the one situation where they cannot
go back and look at the thing they were recording.

Four decisions that need making before any code:

1. **What a refused replay does.** Discard, or keep as a draft the maker has to
   resolve? The second is the only humane answer and it needs a screen that
   does not exist.
2. **Sequences.** They allocate at write time. Two inspectors offline both
   "get" number 41. Either the identifier is allocated on sync (and the number
   on the paper form is wrong) or it is reserved in advance (and gaps appear).
3. **Period locks.** A month can close between capture and sync, which turns a
   valid capture into a refused one through nobody's fault.
4. **Aggregate rules** are evaluated over a group, so a queued line cannot be
   checked at all until its siblings are known.

**The cheaper piece is done (B68, 2026-09-03), and it found something worse
than the missing message.** An offline write did not fail with an unhelpful
error — it did not fail at all. React Query's default `networkMode: "online"`
*pauses* a mutation rather than attempting it, so there was no request, no
error and nothing on screen: pressing Save did nothing observable. A held write
now says so and is sent when the connection returns, which react-query does by
itself once the state is surfaced. That is not offline capture — it lives in
memory and a reload loses it, which is why the message says to keep the tab
open — but it covers the tunnel-and-lift case that was silently losing work.

## B75 — Nobody had ever checked whether anyone could read it ✅ shipped (2026-09-10)

_The suite drives the whole product by ARIA role, which implies some of the
structure is right and proves none of it. That is the same shape as the finds
before it — a guard that passes because the thing it guards is absent — and
this time the absent thing was any accessibility check at all._

**183 WCAG 2 A/AA violations across 12 screens. Now zero.** What makes it worth
writing down is how few causes there were.

**168 of them were one Tailwind class.** `text-gray-400` on white measures
2.54:1 against AA's 4.5. And the correct pairing — `text-gray-500
dark:text-gray-400` — was **already in this codebase, at twelve sites, missing
from four hundred and forty-eight**. The rule was here; nobody had applied it.
That is now the fourth instance this month of the same shape.

**Both modes were failing, in opposite directions.** `text-red-500`, the colour
of every destructive action, is 3.76:1 on white *and* 3.90:1 on the dark
background — one class serving two backgrounds, checked against neither. So
every colour fix here is a *pair*: `text-red-600 dark:text-red-400` is 4.83 and
5.31. A single value cannot satisfy both, which is the whole argument for
pairing rather than picking a compromise.

**The avatar needed inverting, not adjusting.** White initials on
`hsl(h 55% 45%)` are 2.26:1 at the worst hue (yellow). Nothing rescues that
from where it was: dropping the lightness to 30% is dark enough to work and
muddy enough to look broken, and choosing the text colour per hue — the usual
trick — bottoms out at 3.84:1 around orange, because the crossover between
white and dark sits *below* the threshold. Going the other way settles it: a
pale tint at `l=88%` with dark initials is 9.77:1 at its own worst hue. The
**hue is unchanged**, so a person keeps the colour they are recognised by.

**Fifteen controls had no accessible name** — the row-selection checkboxes, two
role pickers, a table's rename box, a workspace's, an account's. Each is a box
a sighted person identifies from the layout and a screen reader reaches with
nothing to announce. Seven of them needed `aria-label`s in twelve languages,
because an accessible name is user-facing text.

## What the guard asserts, and what it must not be read as

`a11y.spec.ts` runs axe over twelve screens and fails on any rule not in
`BASELINE`. Three deliberate choices:

- **Rules, not counts.** The first draft baselined node *counts*, which fails
  the build when somebody improves something and needs re-measuring whenever a
  screen gains a row. What matters is that the list of unfixed *kinds* does not
  grow.
- **A WCAG rule may never be baselined**, and a test asserts it. The moment one
  slips in, "zero A/AA failures" stops meaning what it says.
- **Each screen asserts at its own scan.** The first version tallied everything
  and checked in `test.afterAll`, which reported an empty tally — that hook does
  not reliably see module state written by the tests. The per-screen version
  also names the screen in the failure, which the aggregate could not.

**axe finds a minority of real accessibility problems** — roughly a third, by
its authors' own estimate. It says nothing about whether the tab order makes
sense, whether a live region announces at the right moment, or whether any of
this is usable by somebody who depends on a screen reader. So `/security` gains
a line under *what we do not claim* rather than a badge: the automated floor is
held and audited conformance is not claimed. A green run is a floor, not a
certificate, and saying otherwise would be exactly the kind of claim that page
exists to avoid making.

**Six best-practice rules stay open, each with its reason**: no `<h1>` on five
app screens, the sign-in card outside any landmark, two `<nav>`s that do not
distinguish themselves, two empty `<th>`s, and eleven controls named by a
`title` rather than a visible label. Four of the six are the same layout
question — the app screens open on a breadcrumb and a toolbar where a heading
and a `<main>` should be — and that is a design change rather than an
attribute, so it is B76 rather than something bolted on here.

## B74 — What leaves this machine, said at the door ✅ shipped (2026-09-10)

_The question was whether the setup script should warn a self-hoster about
telemetry. Answering it honestly meant first checking what actually leaves,
which turned up something nobody had named._

**The find: `nominatim.openstreetmap.org`, hard-coded.** B72 audited what the
*browser* fetches and B73 made the survivor a setting, but that audit
deliberately excludes server-side calls — a connector reaching Airtable is
something an admin configured. A sweep of every outbound host in the server
found one call that was neither configured nor configurable: address search,
written straight into the route.

It carries more than the tile server it sits beside. A tile request says
roughly where somebody looked; **a geocode request sends the address they
typed, in full, in the query string.** It is now `GEOCODER_URL`, and **empty
means off** — the route answers `501` naming the key, rather than pretending to
be broken, and there is deliberately no fallback to the public service. A
deployment that asked for nothing to leave has to actually get nothing leaving;
falling back would send the address to the service the operator just switched
off. `/admin` reports the default as a decision nobody has made, and *off* as
ready, because nothing-leaves is an answer rather than a gap.

The response shape stays Nominatim's, so "point it anywhere" means anywhere
Nominatim-compatible. That is said plainly in the docs rather than implying a
generality this does not have — and it is the same conclusion OSM's own usage
policy reaches from the other direction, since any real volume is expected to
run its own.

**The notice, and where it goes.** `scripts/self-host.sh` now prints what
leaves the machine, at the end of the run that just brought the stack up. That
placement is the point: it is the one moment somebody is certainly reading, and
the person who just chose to run this on their own hardware is exactly the
person who would want to know. "It was in the documentation" is not how they
should find out.

It names the two that are on by default first, with the setting that changes
each, then the ones that are off until configured and then go where the
operator chose. And it says the thing a reader most wants to be able to check:
**there is no usage telemetry, no analytics and no licence check, and there is
no switch for that because there is nothing to switch off.** `SCHEMA_TELEMETRY`
is named explicitly so it cannot be mistaken for one — it is off by default
and, when on, writes into the deployment's own database for its own `/admin`
screens.

**A notice that names a setting which no longer exists is worse than none**,
because it reads as though somebody checked. So the test runs the script and
requires every `SETTING_NAME` in the printed notice to appear in
`.env.example` — chosen over `config.ts` because it is the file that covers
*all* of them (`POSTGRES_PASSWORD` belongs to the compose stack, not the
server's schema) and `config.test.ts` already guarantees it is complete. It
immediately caught `GEOCODER_URL`, which this same change had added to the
schema and not to `.env.example`.

**Turborepo, deliberately not silenced.** The build tool reports anonymous
usage to Vercel, which is a contributor's machine rather than a deployment, so
it belongs in the README with the command to turn it off — not forced through
every script in `package.json`, which would put a decision about somebody
else's machine into a file they did not choose to run. Turborepo has no
`turbo.json` setting for it, so there is no third option.

**The suite now runs with address search off** (`GEOCODER_URL: ""` in
`playwright.config.ts`), which proves the *off* path and means no spec can put
a made-up address into OSM's public Nominatim — the same trick B73 used with a
reserved `.invalid` tile host.

## B73 — The one host left, made a setting ✅ shipped (2026-09-06)

_B72 counted every third party a member's browser reaches on its own and got
the list down to one: the tile server. This is that one, turned from a constant
into a decision._

**Why it is worth a setting.** A tile request tells whoever serves it roughly
where somebody is looking and from which address. Everything else in the
application is served by the deployment; this was the exception, and for the
kind of operator who self-hosts *because* of questions like that, "a map, so
of course it fetches from OpenStreetMap" is not an answer. `MAP_TILE_URL` and
`MAP_TILE_ATTRIBUTION` point it anywhere — tileserver-gl, a Mapnik stack, a
commercial provider — and then nothing leaves at all.

**Default unchanged, and reported rather than hidden.** OSM stays the default,
because a platform that ships with maps that do not draw is worse than one that
tells you where its tiles come from. What makes it a *choice* rather than a
hidden default is the readiness check: left alone it reports **`decide`**, the
third state B64 added for exactly this — a fact handed back with the question
still open, because the platform can see the setting and cannot see the
judgement. Pointed at a server the operator runs, it goes green and there is
nothing left to decide. (OSM also ask that heavy users run their own, which is
the same conclusion from the other direction.)

**The client never picks.** `useMapTiles()` returns `null` until the host has
been told, and a map draws its controls with no tiles until then. A default
baked into the client would be fetched in the moment before the configuration
arrives — which is precisely the request an operator changed the setting to
prevent. So the default belongs to the server, which is the thing that knows
what this deployment decided; the host asks at boot, and falls back to the
documented default only if that request fails, since breaking every map to
protect a setting nobody has evidence was changed is the wrong trade.

**The iframe that no setting could have redirected.** A geo *cell* rendered an
`<iframe>` of openstreetmap.org's embed page — a whole third-party document,
scripts included, once per row in a table of addresses, and the one thing
`MAP_TILE_URL` could never have pointed elsewhere. It is now a single `<img>`:
one tile from the configured server, with the marker placed at the point's
exact fraction across the tile rather than centred, because at zoom 15 a tile
is a few hundred metres and "roughly in the middle" puts the pin on a different
street. Lighter than what it replaced, and it obeys the setting.

**Two arithmetic errors, both caught by their own tests.** The projection's
first version clamped *latitude* to a rounded `85.05112878` — one digit past
the real Mercator limit of 85.0511287798066… — and returned tile `y = -1` at
the pole, an image that would simply never load. Clamping the *output* into the
grid cannot be off by a rounding error and copes with a `NaN` latitude besides.
The second was in a test expectation written from memory rather than derived;
the code was right and the assertion was wrong, which is the good direction for
that mistake to run.

**The audit found a hole in itself.** Moving the URL into configuration made
`thirdParties.test.ts` report `tile.openstreetmap.org` as a **stale** entry —
the value had walked out of the scan's range while still being fetched, because
the scan read `apps/web/src` and the plugins but not the plugin SDK, which
every plugin's client imports. Worth recording as the more general point: a
list like that fails usefully in two directions, and *"a host stopped being
visible"* is the direction that looks like good news. The SDK is now in range,
it holds the literal so a scan can see it, and a test asserts the SDK's stated
default and the server's actual default are the same string.

**The suite runs against a tile server that is not OSM.** `playwright.config.ts`
points the whole run at a reserved `.invalid` host, so `map-tiles.spec.ts`
proves the setting reaches an `<img>` *and* no spec anywhere can quietly fetch
a real tile if that plumbing ever breaks. The tile never loads, which is why
that spec asserts the `src` rather than visibility: where the browser was told
to go is the whole of what this setting controls.

## B72 — Whose address was that to give? ✅ shipped (2026-09-06)

_B71's console sweep listed every host the browser reached during a full run,
and gravatar.com was on it. Nothing was broken. The question was what the
request contained and who had agreed to it._

**What it was.** B22 built the avatar as the legacy chain: an uploaded image,
then Gravatar keyed by the SHA-256 of the address, then initials on a
deterministic colour. Correct as a port, and it worked.

**Why it goes.** Not because it failed, but because of *whose* address it sent.
An avatar renders for every colleague on a screen — a member list, a presence
stack, a comment thread — so a member opening a table handed gravatar.com a
hash of a dozen addresses **that were not theirs to give**, together with their
own IP and referrer. Nobody in that exchange had been asked, and the one person
who could have consented was not the one making the request. A hash is not
anonymity: addresses are enumerable, and these hashes are reversed against
breach lists as a matter of routine.

The deciding half is that it fired on a self-hosted deployment too. An operator
who went to the trouble of holding their own data still had every member's
browser phoning a third party once per colleague per screen, which is precisely
the argument `/your-data` and `/how-to-compare` were written to make.

**What it was worth.** Small, and measured rather than assumed: Gravatar
coverage is thin enough that the overwhelming majority of these requests were a
404 round-trip followed by the initials the component draws anyway. Uploaded
avatars are unaffected. If it returns it returns as something a deployment
switches on, with the trade written next to the switch.

**The generalisation, which is the useful half.** One removed fetch is worth
little on its own; knowing the whole list is worth a lot. `thirdParties.test.ts`
scans the client bundle — `apps/web/src` plus the client half of every plugin —
and fails on any third-party host not listed with a reason, recording for each
whether the browser goes there *on its own* or only when somebody clicks. The
answer after this change: **the only automatic third party left is
openstreetmap.org, and only on a screen with a map.**

- **Server-side calls are deliberately out of scope.** A connector reaching
  Airtable is something an admin configured, with credentials they supplied;
  that is a different question from a browser being made to fetch without
  anybody choosing it.
- **Links are listed too, marked as links.** Whether an `href` counts is a
  judgement, and the point of a list like this is that the judgement is written
  down once rather than re-made by whoever next reads a URL in a diff.
- The scan found two hosts the survey missed, both `placeholder` text in form
  inputs — which is the useful failure: `api.anthropic.com` is now recorded as
  never being called by a browser at all, since the completion is the server's
  with the deployment's key, and that is what makes the AI budget enforceable.

**The page says both halves.** `/your-data` gains "Your browser talks to one
host: this one", and immediately below it, among the limits, the map tiles that
are the exception. The e2e asserts both — a page that keeps the boast and
loses the exception is the regression worth failing on, because the exception
is what makes the boast checkable.

## B71 — What the browser said, and what the app asked for ✅ shipped (2026-09-05)

_The suite drives the whole product through a real browser several hundred
times and had never once asked the browser whether it complained. Every spec
asserts that the thing it came for is on screen; none of them noticed a React
error, a library refusing a value, or a request the app should never have made
— because a page can be perfectly usable while saying all three._

**This is the instrument the last two finds came out of.** Wiring it up is what
printed the `sanitize-html` warning that led to B70's three injections. It is
worth writing down that the *measurement* was the valuable part, not the guard:
the guard only stops the same things coming back.

**What it found in the application.**

- **y-prosemirror rejected the collaboration caret colour**, 63 times. It
  accepts `#rrggbb` only, and it builds a peer's *selection* highlight by
  appending an alpha byte to whatever string it was handed — so
  `hsl(210 70% 45%)70` was not a colour and the highlight rendered as nothing,
  while the caret border, which is plain CSS with no concatenation, looked
  exactly right. A feature half-working in a way no screenshot would catch.
- **`GET /api/workspaces//members`, on every new-record form.** The locks query
  in `useEntryFieldLocks` has `enabled: Boolean(entryId)`; the members query
  directly beside it had no guard at all, so a form with no lock scope passed
  `""` and asked the server for the members of a workspace with no id. A 401 or
  403 nobody saw, because nothing renders a members failure and the name it
  resolves is only ever a fallback.

**Three checks, deliberately different in kind.**

1. **An uncaught exception fails, with no allowlist.** A page that threw did not
   do what the spec below it just asserted; it only looked like it.
2. **A console error or warning fails unless a cause is named.** `ALLOWED` is a
   list of *causes*, not a threshold — the browser's own resource reporting,
   Vite's hot-reload socket, a socket caught mid-handshake by a closing page,
   and TipTap's `flushSync`, which is the library's call and goes away with an
   upgrade rather than with a change at any call site we own.
3. **A request whose URL has an empty, `undefined` or `null` path segment
   fails.** This is the one that generalises. An empty segment is what "the app
   asked for something before it knew what" looks like from outside, and it is
   the same bug wherever it happens — which was the question worth asking after
   finding the first one: *if it happened here, where else?* The answer, across
   the whole suite, was nowhere else. That is a far better thing to know than a
   fixed instance.

**A wrong measurement, and what it cost to find out.** The gate came back at
12.3 minutes against 8.7 for the same suite that morning, and the obvious
suspect was the `request` listener — Playwright sends an event to the test
process for every request the suite makes, and this was the only new thing
doing that. So the check was rewritten to read the URL out of the browser's own
"Failed to load resource" line instead, which is free. **It made no
difference: 12.4 minutes.** Running the *unmodified* branch again on the same
machine settled it — **12.6 minutes**, with no fixture at all. The sandbox had
lost about 40% of its throughput over the afternoon and nothing in this change
had ever cost anything.

Two things worth keeping from that. The check went back to watching requests,
because with the cost shown to be nil the more thorough version is simply
better: it does not depend on the server happening to refuse the request, and a
route that quietly accepts a URL with a hole in it is exactly where the cheaper
version would go silent. And **a wall clock compared against a number from
earlier in the day is not a measurement.** CLAUDE.md already warns that roughly
double the usual time means a bloated database; this is a second cause of the
same symptom with no remedy at all, and the way to tell them apart is to re-run
the base you are comparing against rather than to trust a number from a
different hour.

**A deliberate complaint belongs in the spec, not in the global list.** Two
specs assert that a stranger is refused the collaboration room, and the
browser reporting that websocket 403 *is* the assertion passing. Allowing it in
`ALLOWED` would have retired the check everywhere else, where the same message
means the socket has broken — so `expectComplaint(pattern, reason)` declares it
for one test and no longer. The same principle as `writePaths.test.ts`'s
exemptions: the excuse lives where the reason does.

**Watching the context, not the page.** Sixty-eight of the 146 spec files build
their own contexts with `browser.newContext()` — every two-person collaboration
test — so overriding the `page` fixture would have covered less than half the
suite's real browsing, and the first measurement pass did exactly that and
under-reported by a factor of twenty. The browser's `newContext` is wrapped as
well, and listeners go on the *context*, which also covers pages it opens later.

**What is not a bug, having been checked.** The favicon 404s come from the SAML
IdP double and the API origin, not from the web app, which has its icons. The
`ERR_TUNNEL_CONNECTION_FAILED` lines are this sandbox's proxy refusing
gravatar.com and the plugin catalogue. Both are named in `ALLOWED` with that
reason rather than quietly filtered, so a later reader can tell a decision from
an accident.

## B70 — The HTML the server writes itself ✅ shipped (2026-09-05)

_Started as an instrument, not an audit: 534 end-to-end tests drive the whole
product through a real browser and none of them had ever asked the browser
whether it complained. Wiring that up printed a `sanitize-html` warning that
had been going into the server log on every boot since M25, and pulling on it
found three injections._

**The shape, for the third time this month.** The write-path audit found a rule
enforced at ten doors and not the eleventh. The i18n count found dictionaries
that agreed with each other while thirty-five screens never consulted them.
This is the same: **a guard that passes because the thing it guards is
absent.** Every one of these three was invisible to the test that looked like
it covered the area, because each test asserted the half that was already
right.

**What was wrong.**

- **`metaPage` escaped its title four times and handed it to `JSON.stringify`
  the fifth.** `JSON.stringify` is not HTML-safe: it leaves `</script>`
  exactly as it found it, and the HTML parser ends the element there whatever
  the JSON meant. So an application's, a view's or a table's **name** became
  live markup on the crawler page — and that page is served to anonymous
  visitors on the public site origin. Every other interpolation in the same
  function was escaped, which is precisely why nobody looked at this one.
- **A document template's `<title>` was never escaped at all**, in both the
  single render and the bulk print. A template name is chosen by a member with
  config rights; the page is served as `text/html` from the API origin, where
  the session cookie lives.
- **An email's body was escaped and the heading built from its subject was
  not.** `emailTemplates.ts` escapes every parameter it puts in a body — and
  has a test proving it — then `layout()` drops `rendered.subject` into an
  `<h2>` raw. The invitation subject is built from the inviter's display name,
  and an invitation goes to an address its sender chooses. That is a
  Simitless-branded, correctly-signed email containing a link the sender wrote.
- **A client-supplied ETag went raw into the XML the server sends to S3.** The
  schema accepted `z.string().max(200)`.

**Why an audit of the interpolations rather than of the escapes.** Reading the
escapes finds nothing: they all look diligent, because they are. The bugs are
all in the places where an escape is *absent* and the surrounding code is
careful, which reads as a place already handled. So `serverHtml.test.ts` scans
the server source for template literals that contain markup and requires every
`${}` in one to be escaped or to carry a written reason — the shape
`writePaths.test.ts` established, where an exemption that stops matching fails
as loudly as a missing escape.

- **A hand-written scanner, not a regex.** The interesting cases nest —
  `escapeHtml(`${origin}${path}`)` inside an outer literal — and a regex that
  stops at the first backtick reports the outer literal as ending in the middle
  of itself, which is how an audit misses the exact line it was written for.
- **Expressions are normalised to one line before matching**, because
  otherwise running the formatter over a file silently retires every exemption
  in it.
- **It asserts it found something.** A scanner that gives up looks exactly like
  a codebase with nothing wrong, so the file list it must reach is written down.

**Three escapers became one.** There were three implementations of
`escapeHtml`, and they disagreed: `seo.ts` escaped the apostrophe,
`docTemplates.ts` did not, and `emailTemplates.ts`'s `esc` escaped neither
quote — while being used inside `href="…"`. None of those differences was a
decision. `modules/html.ts` is now the only one, and it carries `scriptJson`
beside it for the case `JSON.stringify` gets wrong.

**The warning that started it, answered rather than silenced.**
`sanitize-html` prints a warning on every boot because doc templates allow
`<style>`, and asks to be answered. The answer is `allowVulnerableTags: true`
with the reasoning written next to it: a print layout is the point of the
feature — `@media print`, page breaks, column widths — and none of it can be
said in the inline `style` attribute alone; what the warning is really about
is CSS that executes, which no supported browser has. What stays true is that
a template is authored HTML trusted inside its workspace, and its author could
already point an `<img>` at their own server. That limit is now a line on the
public security page rather than a warning in a log nobody reads.

**A dead unescaped twin, removed.** `email.ts`'s `invitationEmail` built the
same mail with no escaping anywhere. It has no callers — the localized
`emailTemplates.ts` superseded it — so it is gone rather than fixed: a
correct-looking function one import away from being live is a worse thing to
leave behind than a bug with a test on it.

**What is proved, and by what.** `serverHtml.test.ts` proves the shape of the
source. `seo.test.ts` and `emailTemplates.test.ts` prove the assembled
document, which is the level the subject-line bug lived at — the body test
beside it stayed green throughout. `html-injection.spec.ts` proves it through
real HTTP, with the two sequences that actually end an element rather than a
"does it contain a `<`" assertion that both bugs would have passed.

## B69 — How much of the app speaks the reader's language ✅ counted (2026-09-05)

_A documentation-versus-code check that turned into a correction. FEATURES §16
claimed "~585 typed keys covering **every maker screen**" and the roadmap row
for B48 was titled "**all of them**". Both were true of the surfaces those
milestones touched, and neither was true of the application._

**43 of 78 substantial screens go through the dictionaries.** The other 35
render English whatever the reader chose: dashboards, the workflow and wizard
editors, roles, backups, doc templates, notifications, `/admin`, and the filter
and rules builders. Somebody who switches to Français gets a translated records
table and an English everything-else — which is a worse experience than an
honestly monolingual product, because the switch implies a promise the app then
breaks halfway down the page.

`i18n.test.ts` could never have caught this. It proves the twelve dictionaries
agree with each other, and is silent about the screens that never ask them
anything — which is exactly where the gap was. A guard that passes because the
thing it guards is absent is the failure mode this repository keeps meeting,
and it is why the new check counts *screens* rather than keys.

**The list is a lock, not a target.** Being on it is not automatically a bug:
the three public pages POSITION.md asked for are marketing prose argued in one
language on purpose, and a machine-flavoured Gaelic security claim would be
worse than an English one — B52's rule was about the surfaces a visitor to
*somebody's app* meets, not about ours. What the lock prevents is a new
English-only screen arriving without anybody deciding that, and translating one
fails the test until its line is deleted, which is the pleasant direction to be
failed in.

**The threshold is doing a reviewer's job.** Sixty lines, because a short
wrapper with one heading is not what "an English screen" means and listing
every one of them would bury the fifteen that matter. The boundary caught its
own off-by-one immediately: the shell that produced the initial list counted
newlines and the test counts lines, so `Dropdown.tsx` was missing and the first
run said so.

**Not translated here, and that is the point of writing it down.** Thirty-five
screens across twelve locales is a large piece of work that LAUNCH.md's month
explicitly says not to start before ten people have used the product. What this
commit buys is that the number is now true, checked, and cannot drift back into
"all of them" without a test failing.

## B68 — The save that did nothing ✅ shipped (2026-09-03)

_Set out to replace an unhelpful error message and found there was no error
message, because there was no error. The bug was one layer under the one being
fixed._

**What a save with no network did.** React Query's default `networkMode` is
`"online"`, which **pauses** a mutation rather than attempting it. So offline
there was no request, no rejection, no `isError`, and nothing rendered
anywhere: a person pressed Save, watched nothing happen, and had no way to tell
whether their record existed. The PWA's banner said "some data may be out of
date", which is true about reading and silent about the thing that costs
somebody their work.

Paused is a **third state** beside pending and failed, and the reason it needs
its own sentence is that the outcome is different: this one is still going to
happen. React-query resumes a paused mutation by itself when the browser
reports itself back online — the machinery was already there and only the
surfacing was missing. The e2e asserts both halves, and the second is what
makes the message honest rather than hopeful: it reconnects and checks the
record actually arrives.

The wording says "keep this tab open" because a paused mutation lives in
memory. This is not offline capture (B67) and must not be mistaken for it; a
reload loses the write, and promising otherwise would be worse than the silence
it replaced.

**The original bug was real too, and is fixed underneath.** `fetch` rejects for
everything that happens before a response — a connection dropping mid-flight,
DNS, a proxy — and `request()` let that rejection through untouched, so every
save surface in the app rendered the browser's internal wording: "Failed to
fetch" in Chromium, "Load failed" in Safari, "NetworkError when attempting to
fetch resource" in Firefox. In English, whatever language the person had
chosen, and saying nothing about whether their change had landed. `OfflineError`
names the case once, in the one place every request passes through.

Two deliberate limits on that:

- **Its message is a true English sentence rather than an empty string**, so
  the surfaces that have *not* been taught the translated wording still improve
  — "Your change was not saved — the server could not be reached" instead of
  "Failed to fetch". `AppSettingsPanel` has ten such sites and is untranslated
  anyway; converting them would have been churn for a file that already reads
  correctly now.
- **`useSaveError` is for writes only.** `OfflineError` is thrown for reads
  too, and "your change was not saved" is a false sentence when nothing was
  being saved. A failed list needs "could not load", which is a different
  string and a different key, and pretending otherwise would trade one wrong
  message for another.

**Found by the test rather than by reading.** The first version of the spec
asserted the old plan — that an offline save shows "was not saved" — and failed
with no error text on the page at all. The instinct was to fix the selector;
the page dump showed the form still open with the value in it, no failed
request, and no message. A test written for the wrong hypothesis is how the
right one turned up.

## B66 — Whose failure was it? ✅ shipped (2026-09-03)

_Found by reading `error_log` after a full suite run rather than by a spec: a
green 523/523 had left four unexpected 500s behind it. The specs that provoke
them assert "this fails", and a 500 satisfies that exactly as well as a 502
would — the passing tests were the camouflage._

**Three failures, none of them ours, all reported as ours.**

- `POST /ai/generate-app` and `/ai/suggest-fields`, twice each: `fetch failed`.
  The AI provider was unreachable.
- `POST /files/direct/complete`: `S3 CompleteMultipartUpload failed: 404
  NoSuchUpload`. A client completing an upload whose parts had expired.

The AI one is a self-hoster's first bad afternoon: a wrong `AI_API_KEY`, a
proxy with no egress, or a local model that is not running, surfacing to the
person as `internal error` with nothing to act on and to the operator as a row
in the log implying their platform is broken. The S3 one is the mirror image —
a client's stale upload id filling an operator's log with something they cannot
fix, which is how a log stops being read.

**The first fix was in the error handler, and it was already half-written.**
`chatComplete` has tagged provider HTTP errors `statusCode: 502` since it was
written. The handler read that status, checked it against `>= 400 && < 500`,
and dropped it — so a deliberate 502 became a 500 anyway, was logged as
internal, and told the user nothing. Honouring an explicit 5xx makes that
existing intent work and covers every future upstream error without another
special case. A 5xx honoured this way is **not** recorded: the log exists for
what an operator can fix.

**Then the two sites.** `fetch` throwing covers everything that happens before
a response — DNS, refused connection, a proxy in the way, TLS, the timeout —
and none of it is internal. It now answers `502` naming the provider and host,
or `504` when it was the 120-second timeout, because the difference tells an
operator whether to look at the model or at the network. `NoSuchUpload`
becomes `409 this upload is no longer available — start it again`, which is
the sentence the person actually needs; any other object-store failure is a
`502`.

**One spec changed, and the change is the point.** `ai-budgets.spec.ts`
asserted `not.toBe(429)` for the within-budget case — satisfied by a 500 and by
a 502 alike, which is precisely why nobody noticed for months. It now asserts
`502` and that the message names the provider and host. A test that exercised
this path every single run could not tell a working platform from a broken
one, and that is a lesson about assertions rather than about AI.

### The mobile row on `/how-to-compare`, corrected the same day

B65 shipped a comparison page conceding native mobile with "if your team's main
surface is a phone in a warehouse, this is not the tool yet." That was unfair
to work that shipped: **B53 laid every screen out for a 390px phone and
`mobile-fit.spec.ts` fails the build if any page scrolls sideways**, and the
PWA installs with an offline shell. The legacy platform was usable on a phone
and so is this one.

The real gap is narrower and worth stating precisely, because two questions
were being answered as one: the screens resize *and* are tested; what is absent
is **offline capture**. The service worker handles `GET` only — reads can come
from cache, writes need the network — so an inspector underground cannot record
anything until they surface. The question is now "can you actually work from a
phone?", answered yes for the first half and no for the second, and the spec
asserts both halves so neither can quietly drift back.

## B65 — The two pages the position review asked for ✅ shipped (2026-09-03)

_POSITION.md §3.5 ranked "say what is already true" as the cheapest
differentiation available and named three artefacts: a security page, a
sovereignty claim, and a comparison page. The first shipped with B64; these are
the other two._

**`/your-data` — start here, leave whenever, keep everything.** §4.2's argument
is that per-workspace database routing plus AGPL plus an export that
round-trips add up to a continuity nobody else in the category offers — the
hosted products structurally cannot, and the open ones do not have the hosted
half — and that it currently reads as a deployment note rather than a promise.

Every claim on it names its mechanism, because "your data is yours" is a
sentence every vendor writes and none of them mean the same thing by. The app
export is worth singling out: it round-trips through the import path, which is
the same mechanism the template catalogue is built on, so it is exercised
constantly rather than only on the day somebody leaves.

**`/how-to-compare` — and it is deliberately not a competitor table.** §3.5
asked for a comparison page, and a table of named competitors was rejected on a
practical ground rather than a squeamish one: it would assert facts about other
people's pricing and roadmaps that we cannot verify, that change without
telling us, and that a reader can check faster than we can update. One stale
row and the whole page reads as marketing.

Eight questions instead — each a real fork in how a tool in this category is
built, answered in one sentence about *our own* mechanism, and portable to
whoever else the reader is evaluating. **Two are conceded outright**: ecosystem
size ("this is the row where the established tools win, and it is not close")
and native mobile ("if your team's main surface is a phone in a warehouse, this
is not the tool yet"). A comparison that wins every row is one nobody believes,
and the concessions are what make the other six worth reading.

**Both carry a limits section, and the e2e asserts it.** `/your-data` names the
three seams between "nothing is locked" and "leaving is a button": a workspace
snapshot lists files rather than copying them, moving a workspace onto your own
database is an operator action rather than a toggle, and there is no single
button that exports everything and closes the account. The spec fails if those
disappear — a page that quietly loses its limits over a few edits becomes the
marketing it was written not to be, and that erosion is invisible in a diff
review one bullet at a time.

**One claim was wrong in the first draft and fixed before it shipped:** the
licensing bullet lumped the plugin SDK in with the platform as AGPL. The SDK is
MIT precisely so a third-party addon can carry whatever licence its author
wants, and blurring that on a page whose argument *is* the licensing would have
been the worst place to be sloppy.

## B64 — Week 1 of the launch month: measure it, and say what is already true ✅ shipped (2026-08-30)

_[LAUNCH.md](LAUNCH.md) week 1, whose defining property is that none of it is a
capability. POSITION.md's conclusion decides the shape of the month — the
feature risk is largely retired and the usage risk is untouched — so the first
week buys the ability to read what the next three produce._

### The activation funnel

`/admin/stats` answers with **levels**: users, workspaces, apps, records,
snapshotted daily. A level is the wrong shape for the only question the month
asks, and more history does not fix it — a thousand records says nothing about
whether one person made a thousand or a hundred people made ten.

`/admin/activation` is per account and five first-times. **Four queries on the
control plane and no data-plane scan**, which is not an optimisation:
`user_actions` has recorded `app.created`, `app.imported` and `entry.created`
against the acting account since the audit log was widened to creation events,
so a funnel over what already exists answers for people who arrived before
anybody thought to measure. A new event stream could only ever answer for the
future.

Six decisions live in `modules/activation.ts` rather than the route, because
each is about meaning rather than plumbing, and each could reasonably have gone
the other way:

- **The steps are not a staircase.** Somebody can invite a colleague before
  adding a record. Forcing an order would under-report the last step for
  exactly the most engaged accounts.
- **Median, not mean.** With the cohort of ten this month plans for, one person
  who returns three weeks later drags a mean to a number describing nobody.
- **A same-day session is not a return.** Sign up, close the tab, reopen after
  lunch — that says nothing, and counting it would make the one honest
  retention number dishonest on its first day. Days are UTC: arbitrary, but
  uniform across a cohort whose own boundaries are not reliably known.
- **Guests are excluded.** An anonymous account is minted by a "try this
  template" click, so counting them reports a funnel whose first step is a
  button nobody chose to press.
- **A null median, never a zero.** "Nobody took any time" and "nobody got
  there" are different statements; `0h` makes the first.
- **Truncation is reported, not silent.** The row cap was added for the
  instance large enough to need it — and on exactly that instance, a report
  quietly returning the newest 500 of 900 would state a percentage computed
  from a sample and read as a fact about the cohort. It now carries the cohort
  size and says when it is showing a sample. Found by the e2e failing on a
  bloated development database: the backdated account had fallen below the cap,
  which is the same failure a real instance would have shown silently.

**Why the e2e was insisted on** (LAUNCH.md asked for it by name): a funnel that
quietly records nothing looks exactly like a funnel with no users, and week 4 —
when somebody sits down to read it and decide — is the worst possible moment to
find that out. It walks one account through all five steps and names the
platform event behind each assertion.

It also caught the staging in its own first draft. "Came back" means a sign-in
on a *later calendar day*; backdating the session but not the sign-up left both
on today, and the step correctly reported nothing. The failure was right, which
is the small proof the step means what it says.

### The security page

Every claim on `/security` already shipped and is covered by tests, and none of
it could be discovered from outside this repository. Most open-core competitors
put single sign-on behind an enterprise tier; a prospect had no way to learn
that here it is four environment variables and no invoice.

Linked from the landing footer, in the sitemap, with a bot-facing meta card and
a Caddyfile `@linkbots` entry so previews render server-side — and the e2e
walks in *from the landing page* rather than opening the URL, because a page
nobody can reach is the same failure this platform keeps finding in its own
features.

It carries a **"what we do not claim"** section — no SOC 2 report,
self-hosting responsibilities are the operator's, SSO is per deployment rather
than per workspace — and that section is why the rest is worth reading. A
security page listing only strengths teaches a careful reader to discount all
of it. Every limit named there is one POSITION.md already names.

### Launch readiness

LAUNCH.md §2 opens by saying *every item on this checklist is invisible when it
is wrong*, and then leaves it to a person to walk. Nothing fails without SMTP —
invitations and the new-device warning are simply written to a log. Nothing
fails with the quotas at 0 — the workspace is simply unbounded on the day
sign-up opens to strangers.

So the server answers it, at boot (beside `logAiProvisioning`, which set that
precedent) and on `/admin`.

**Three states, and that is the whole design.** A screen showing green for "a
restore has been rehearsed" because a retention number is set would be worse
than no screen: it would launder a question nobody answered into a
reassurance. So a check is `ready`, `notReady`, or **`decide`** — a fact
reported with the question left open, because the platform can see the setting
and cannot see the judgement. Two rows are permanently `decide` by their
nature: the rehearsed restore, and whether the rate limits suit a launch rather
than a test box.

Two smaller choices worth keeping: email is asked of the *registry* rather than
of `SMTP_URL`, so a deployment on SES or Postmark reads as configured; and the
section hides itself when there is nothing to say, so a healthy deployment does
not train its operator to scroll past a permanent green banner and stop seeing
it.

## B63.5 — The write-path audit, and the two doors it found open ✅ shipped (2026-08-23)

_Numbered B63 when it shipped, the same morning and the same number as the
self-hosting record, which was written fifty minutes before it. Renumbered to
a half number on 2026-11-27 (issue 446) so that it keeps its place beside that
record, and the next new record still takes the next whole number. Commit
messages from before then say B63; everything that cites B63 means
self-hosting._

_A testing pass rather than a feature, run against [POSITION.md](POSITION.md)'s
standing risk: "any feature in this repo without an e2e walking a real browser
through it should be assumed not to work." The interesting finding was not an
untested feature. It was a rule enforced almost everywhere._

**Four guards, eleven doors, and a class of omission.** A record write has to
pass cross-field constraints, aggregate invariants, period locks and the entry
quota. `constraints.ts` argued this in prose and enforced it with the compiler:
`validateEntryData` takes the rules as a *required* argument, so every caller is
asked whether it likes it or not. The other three are ordinary function calls,
and an ordinary function call is something a new write path can simply not
make.

Reading all twelve paths side by side found the quota missing from two:

- **The portal create path.** An app with `portalSignup` open mints accounts
  from unauthenticated requests, so this is the door strangers use — and it was
  the only create path with no bound on how many records they could add. It
  applied constraints, unique checks, aggregates and period locks; the quota
  had simply never been added.
- **The connector sync.** A scheduled pull writes rows with nobody watching,
  which makes it the create path least likely to notice: a source that grew
  overnight arrives as thousands of records.

Neither was a new bug. The workflow engine had exactly the same omission and it
was fixed when somebody noticed — *"tolerable when one run made one row, not now
that a series action makes 120"* — and its siblings were not looked at. One
instance of a class fixed, the class left open. That is the shape a checklist in
somebody's head produces, and it is the reason the fix here is a test rather
than two more calls.

**So the audit is `writePaths.test.ts`.** It reads every file that writes a
record and fails on one that does not call the guards. A path may be exempt, and
must then say why in one sentence — an exemption that cannot be written down in
a sentence is usually a bug. Four are: enrichment (writes only its own
provenance envelope, creates no row, and runs behind a write that already
passed everything), restore-as-a-new-app and the v1 importer (replay rows into
an app whose rules do not exist yet; both still count against the quota), and
field-kind conversion (rewrites values in place).

Three things about that test are deliberate:

- **Only create paths are asked for the quota.** `collab.ts` edits cells and
  records votes and never inserts a record, so requiring it there would be a
  false positive — and a test that cries wolf gets an exemption written for it,
  which is how an exemption list stops meaning anything.
- **Imports are stripped before the check.** The first version was not, and
  deleting the quota call from `portal.ts` while leaving its `import` line
  still passed. A guard test a stale import satisfies proves nothing: the same
  silent pass this file exists to stop, one level up.
- **It asserts it found the paths at all.** A source-level search that quietly
  stops matching turns every assertion after it into a vacuous one.

**The runtime half is separate, because a source check proves the call exists
and never that it refuses.** `write-path-quotas.spec.ts` walks a stranger
through portal sign-up into a workspace another account has already filled to
one below its limit — the shape a real deployment hits, and the one a per-user
counter would get wrong — and asserts the last row lands, the next is refused,
and the workspace ends holding exactly its quota. It was confirmed to fail
without the fix: a plain `201`.

**The connector sync's refusal is NOT walked end to end, and that is a
decision.** Reaching it needs a source the suite can serve, which means an HTTP
endpoint on localhost, which the SSRF guard blocks — deliberately, since R2's
red-team pass added it and connector URLs are user-supplied. Buying this
coverage would mean shipping an escape hatch that a misconfigured deployment
could turn on, which is a worse trade than the coverage is worth. The guard
test covers that the call is there; its refusal is the same `entryQuotaError`
proved at runtime through the portal.

**One thing noticed and left alone:** enrichment can write into a record inside
a closed period. It stores provenance rather than a user value, so it is
arguably right, and changing it on the way past would have been an
undiscussed decision about what a period lock means.

## B62 — The conditional step, and the end of the straight line ✅ shipped (2026-08-23)

_The wall [POSITION.md](POSITION.md) named as the commonest one a real
automation hits: trigger → action → action, every step for every record. "Send
a different email if the amount is over £1,000" needed two workflows and no way
to say the second was the else of the first._

**A condition on each step, not a branch node.** The obvious design is a
diamond with two edges out, and it was rejected on the shape of the stored
object rather than on the drawing. A workflow's `actions` is a flat array, and
everything that reads one — the react-flow canvas, the run path, the AI
drafter's vocabulary, the wizard editor that shares the canvas — reads it as a
list. A branch node makes it a graph, which means an editor that can produce an
unbalanced one, a runner that has to walk it, and a whole class of "the else
arm never ran" bugs that a list cannot have. A `when` on each step keeps the
array and buys the same expressiveness for the cases that matter: **two steps
with opposite conditions are the if and the else.**

**It is the same filter object as everywhere else.** Not a new expression
language, not a mini-DSL on the step: `when` is a `FilterTree` — the object a
view's filter is, and the object a table's `valFilt` constraint is — evaluated
by `matchesFilterTree`, the evaluator `constraints.ts` already uses on write.
Three things follow, and each of them is the argument:

- A maker who has built a view filter has already learned this control. The
  editor mounts the same `FilterGroupBuilder`.
- There is exactly one answer in this codebase to what `gt` means on a date in
  a zone, because `filterOps.ts` carries the SQL and the in-memory spelling
  side by side and a differential suite runs every operator against both.
- A condition selects the same records whether it is asked of the database or
  of a record that is not in it yet.

**A condition that cannot be evaluated does not run its step.** The live case
is a field deleted after the workflow was written: the filter names an id
nothing answers to. Running the step anyway is the dangerous default — an
automation writes records and posts webhooks, and the guard existed precisely
to stop that for this record — so it fails closed and the engine logs *why*.
This is also what `WHERE` does with unknown, which is what keeps the two
readings of a filter agreeing. An **empty** field is deliberately not the same
thing: a record that does not match is silent, because an automation over
half-filled records would otherwise warn on every save.

**`when` is a sibling of `config`, not a key inside it.** `config` belongs to
the step's plugin — the SDK says "the rest belongs to it" — and an
engine-owned key living in that bag collides the day a third-party action wants
its own `when`. It also survives a kind change in the editor, which is right: a
condition is about the record, not about the step, so switching from *update*
to *notify* keeps "only for invoices over 1000".

**`stop`, and why it is a returned value.** A condition on every following step
expresses "stop here" but verbosely, so there is now a `stop` action: paired
with a condition it is the guard, and it is the one action with no config at
all. The engine learns about it through a new `WorkflowStepOutcome` returned
from `run` rather than a `context.stop()` capability — an action that could
call `stop()` could call it from inside a callback long after returning, and
"did this run stop?" would stop being answerable from the step's own result. It
is also a genuine extension point rather than a special case: an approval gate
that halts until somebody says yes is a stop, not a failure, and a third-party
step can now say so.

The guard is spelled at the leaf (`lte`) rather than as a negated tree, because
the filter language shared with views has no NOT and adding one here would be a
second reading of what a filter means — the exact thing the rest of this
section is built to avoid.

**Two costs, taken on purpose.** The fields and the workspace zone a condition
is read in are loaded lazily and at most once per run, because the
overwhelmingly common workflow has no condition at all and this code runs on
every matching record write. And a scheduled workflow whose trigger names no
table gets no condition builder in the editor at all: there is no triggering
record to ask about, and offering a filter there would let a maker build a
guard that can never be true.

**What is still not there:** iteration. A step that runs once per row of a
related table, and a branch that rejoins, are both genuinely absent. The n8n
bridge remains the answer for the complicated half; it is no longer the answer
for "different email over a thousand".

Found by writing the tests, as usual: the editor's own step-kind picker cleared
`config` *and* would have cleared the condition with it, which reads as a
workflow that silently lost its guard the moment somebody changed a step's
kind.

## B61 — Step-up through the identity provider ✅ shipped (2026-08-23)

B57 shipped with a hole in it, and said so: an account that only ever arrives
through an IdP has no password and no second factor, so `stepUpMethods`
returned an empty list and the gate stood down. **An SSO account could export
the whole workspace with no proof at all** — on precisely the deployments
(enterprise self-hosts with a directory) most likely to care.

### An ordinary SSO round trip proves nothing

This is the trap, and it is worth stating plainly because a working-looking
implementation can miss it entirely. The browser already has a session at the
IdP. A plain authorization request bounces straight back without anybody
typing anything — which is exactly the enterprise experience B6 was built to
buy, and exactly the wrong thing for a step-up. Code that redirected, came
back, and recorded a proof would pass every happy-path test and check nothing.

Two parameters fix it, and **both** are needed:

- **`prompt=login`** asks the IdP to re-authenticate rather than reuse its
  session. An IdP is free to ignore it.
- **`max_age=0`** makes `auth_time` a REQUIRED claim in the id_token (OIDC
  Core §3.1.2.1). That is what turns "please re-authenticate" into something
  *verifiable*: an `auth_time` older than five minutes means the round trip
  reused a session, and it is refused.

`oidc-idp.mjs` can be told to claim a stale authentication, so the e2e asserts
the refusal rather than only the success — and it reads back the IdP's own
record of what was asked, so "we send `prompt=login`" is an assertion about
the wire rather than about our source.

### Three other things that had to be right

- **The state is bound to the session that asked for it.** Signed and
  expiring is not enough: a redirect captured from one browser must not be
  completable in another, or the "proof" belongs to whoever finishes it.
- **The identity must be this account's.** The returned `sub` is matched
  against this user's linked `accounts` row. Without that, anybody with any
  account at the same IdP could step up as anybody else.
- **`returnTo` is a same-origin path, and `//` is refused explicitly.**
  `//evil.test` is a protocol-relative URL a browser reads as another origin —
  the classic open redirect that hides inside a "starts with `/`" check.

The guest exemption stays, and stays deliberate: an anonymous account has no
password, no factor and no directory behind it, so there is nothing to ask.

## B59 / B60 — Unusual connections: a GeoIP contract, and what to do with it ✅ shipped (2026-08-22)

The last piece of the sign-in-security run, and the one with the most ways to
get it wrong. B58 can tell you a browser is new. It cannot tell you that a
browser you have used for a year just signed in from another continent forty
minutes after you were at your desk.

### Two providers, because it is two different trades

An IP address is personal data. Sending every visitor's to a third party is a
processor relationship an operator has to *choose*, and requiring a 60 MB
database file that goes stale is a burden a different operator would rather
not carry. Forcing either on everybody would be picking somebody else's
answer, so `GeoIpProviderPlugin` has two implementations:

- **`geoip-maxmind`** reads a local GeoLite2/GeoIP2 City file. No network
  call, no third party. This is the recommended setting and the one the docs
  lead with.
- **`geoip-http`** calls a configured service. Easier to run, and `docs/
  OPERATIONS.md` states plainly what it costs.

**Off by default.** With no provider the risk score falls back to what it can
see without geography — a new device, a new network — which still catches most
of what matters.

**A provider may not throw and may not hang.** A geo lookup is advisory input
to a score, never an authorisation step: a rate-limited or unreachable service
has to degrade to "unknown", not to a locked-out customer. Both implementations
answer `null` for every failure, the HTTP one on a two-second timeout, and
private addresses are never sent anywhere at all.

### The weights are arguments, not a model

`riskOf` is a pure function over four booleans, and each weight is a plain
claim meant to be disagreed with:

- a **new device** is the ordinary case (a new laptop, cleared cookies), so it
  is worth something and not much — B58 already emails about it;
- a **new network** alone is close to meaningless, because phones change
  network several times a day; if this were notable the email would arrive
  daily and be filtered inside a week;
- a **country change** is worth more than either, but travel is normal;
- **impossible travel** is the only one with no innocent explanation short of
  a VPN, so it alone crosses the threshold.

The arithmetic underneath is not arguable and is tested as physics: Paris to
New York in forty minutes is flagged, in eight hours is not, and a 500 km
floor stops two neighbouring cities plus a five-minute gap from producing Mach
4 out of GeoIP jitter — the commonest false positive in this whole idea.

**Nothing blocks a sign-in.** A geo signal used as a gate would lock out more
travellers than attackers. What a notable score buys is the email B58 could
never send: a *familiar* browser in an unfamiliar place.

### Two things this turned up

**`TRUST_PROXY` was already load-bearing and now carries more.** Behind a
reverse proxy the socket address is the proxy's, so every sign-in looks like
127.0.0.1 — and B58's network history and all of B60's geography quietly
become nothing. The variable already existed for rate limiting; it now also
decides whether Better Auth reads `X-Forwarded-For`. Still off by default,
because with it on anything that can reach the server directly can claim any
address.

**Turbo's cache was answering for the docs test.** Adding two plugins left
"54 plugins" in four documents, and `pnpm test` passed — `docs.test.ts` reads
README, CLAUDE.md and `docs/` from *outside* its own package, and Turbo hashes
a package's own files. The guard #304 added was there and the cache spoke for
it. `turbo.json` now declares those inputs, so the count test can fail again.

## B58 — Known devices, and an email when a stranger signs in ✅ shipped (2026-08-22)

B55 made a password insufficient, B56 made one unstealable, B57 put a fresh
proof in front of bulk data. None of them touches the case where somebody
simply **has** the password: they sign in normally, from their own machine,
and every part of the request is valid. No rule can refuse that sign-in. The
only person who can tell it was not them is the account owner, and they can
only tell if somebody says so.

**One hook, not one per route.** `databaseHooks.session.create.after` is where
password, magic link, SSO, a passkey and the second factor's final step all
converge. Hanging this off each sign-in route would mean finding them all
again the next time one is added.

**A browser is a signed cookie and nothing else.** A user-agent string is not
identity: it is copyable, and it changes on every browser update. It is used
for the label in the email and never for the decision. The honest consequence
is that clearing cookies looks like a new device — and the email says exactly
that rather than pretending to know better.

**The first device is silent.** An account's first browser is unrecognised by
definition; there was nothing to recognise it against. Emailing "a new device
signed in" seconds after somebody creates an account is how a warning gets
trained into noise. So the first is recorded quietly and every later stranger
is not. `signInDecision` is the whole rule, in one pure function.

**The network, not the address.** Rows keep a /24 (or an IPv6 /48). An IP is
personal data, the question a risk signal actually asks is "a different
network?", and the coarse form answers it without keeping a history of where
somebody has been. B60 builds on this.

**Admins tell each other.** A platform-admin account signing in from a new
device also mails the other addresses in `ADMIN_EMAILS`: that account is the
deployment's keys, and its sign-ins are everybody's business in a way an
ordinary account's are not. Deliberately scoped to addresses that are already
in that variable — it does not become a general "tell my colleagues".

### The bug the spec caught

Better Auth prefixes every cookie it mints (`better-auth.`, plus `__Secure-`
off localhost). The first version read the bare name and wrote the prefixed
one, so the read never found what the write had set: **every sign-in would
have looked like a stranger**, and every single one would have sent the email
this feature exists to make rare. The e2e that signs in twice in one context
is what turned that from a plausible-looking feature into a caught bug.

**Still to come**: a GeoIP provider (self-hosted MaxMind or an external
service, off by default) and the risk score that uses it — country change and
impossible travel, on top of the device and network history this records.

## B57 — Step-up verification in front of bulk data ✅ shipped (2026-08-22)

B55 and B56 made a password insufficient and then unstealable. Neither helps
once a session already exists: a stolen cookie is a signed-in browser, and the
single most valuable thing it can do is ask for everything at once. Exporting
a table, an app or a backup needs no privilege escalation, triggers no alarm,
and looks exactly like somebody doing their job.

So the five routes that hand over data in bulk ask for a **fresh** proof — a
TOTP code where the account has one, the password otherwise — and let it stand
fifteen minutes, so exporting four tables is one prompt rather than four.

**Keyed by the session, not the account.** Proving it is you on your laptop
says nothing about the session somebody opened with your stolen cookie; a
per-account stamp would hand that session the freshness you just earned. One
row per session in `step_up_verifications`, overwritten on each proof.

**Three decisions that are refusals:**

- **An API token is never asked.** A script cannot answer a prompt, so gating
  it would end automated exports rather than raise the bar. A token is already
  a credential created deliberately, scopeable read-only and revocable in one
  click (M38) — that is its defence, and it is a different defence.
- **An account with nothing to prove with is never asked.** A guest has no
  password and no second factor; nor does an account that only ever arrives
  through an identity provider. Refusing them would not make them safer, it
  would lock them out of their own data. **This was stated here as a real gap
  and not a finished story — B61 closed the SSO half of it**; a guest account
  is still exempt, and still deliberately.
- **A recovery code is refused.** Those exist to get back *into* an account
  that has lost its factor. Spending one to re-confirm a session you already
  hold trades a scarce last resort for a routine convenience, and the password
  is right there and is not consumed.

### The interaction that mattered more than the feature

Five existing specs export in bulk, and three of them assert a **refusal** — a
member excluded from an app, a field the ACL hides, an empty selection. Left
alone, the step-up 403 would have arrived first and every one of those would
have passed on the wrong refusal: green ticks that no longer test what their
names say. `proveStepUp` in the helpers exists for exactly that, and says so,
because the next person adding a gate in front of an existing route will meet
the same trap.

## B56 — Passkeys, and the upgrade they came with ✅ shipped (2026-08-21)

B55 made a stolen password insufficient. It did not make one **unstealable**,
and that is the gap passkeys close: a TOTP can be read aloud to somebody on
the phone claiming to be support, and a passkey cannot, because the browser
checks the domain before it will use the key at all. A convincing lookalike
site gets nothing, without the person having to notice anything.

**The relying-party id is derived, not configured.** WebAuthn binds a
credential to a domain and refuses to release it to any other; that domain has
to be where people actually browse, which is the web app and not the API's own
origin (a different port in development, sometimes a different host in
production). `relyingPartyOf(WEB_URL)` is the whole of it, and it returns
`null` — mounting no routes at all — where `WEB_URL` is not https or localhost.
That refusal is the interesting half: WebAuthn is a secure-context API, so
enrolling over plain http mints credentials the browser later declines to use,
and the failure surfaces at sign-in, long after somebody believed they were
protected. `/api/meta/auth` reports availability so the button never renders
where it could only fail.

**Several passkeys per account is the design, not an edge case.** One key
lives in one authenticator. An account with a single passkey on a single phone
is one dropped phone from a password reset, so the account page says so while
you are looking at your list of one, rather than in a help page you read
afterwards.

### The upgrade this dragged in

`@better-auth/passkey` went 1.5 → 1.7 with no 1.6 release, so passkeys were
not reachable from Better Auth 1.6.23 at all. Three things broke, all fixed
here:

- **`accounts.issuer` is new and required.** 1.7 keys an identity by
  `(issuer, accountId)` where 1.6 used `(providerId, accountId)`. Migration
  0049 backfills Better Auth's own values — `local:credential` for passwords,
  the real `https://accounts.google.com` for Google, the synthetic
  `local:oauth:<id>` for the rest. **One case it cannot get right**: a
  deployment using the generic OIDC provider stored no issuer before now, and
  1.7 keys those by the IdP's *discovered* issuer URL, which no existing row
  records. Those accounts relink on their owner's next sign-in (trusted
  provider, verified email) and leave one superseded row behind. Nobody is
  locked out; a deployment with no OIDC configured is untouched.
- **`genericOAuthClient` is gone**, and with it `signIn.oauth2`. 1.7 registers
  generic providers with the core social flow, so B6's own-IdP button is now
  `signIn.social({ provider: "oidc" })`. Same provider id, same round trip, one
  fewer client plugin.
- **`internalAdapter.createUser` now names a provisioning source**, so a
  deployment's `validateUserInfo` gate can refuse one route and allow another.
  The SAML plugin hands over `sso-saml` plus the raw assertion attributes —
  withholding them would silently narrow what a self-host can decide.

### What the test actually proves

`passkeys.spec.ts` drives Chromium's virtual authenticator, which is a real
implementation of the authenticator side rather than a stub of ours: the
origin check runs, a real assertion is signed, and `@simplewebauthn/server`
verifies it. A mocked `navigator.credentials` would prove the buttons call
something and prove nothing about whether the stored key can ever sign in.
The credential is created as *discoverable*, because the sign-in button asks
for no email — the authenticator has to volunteer which accounts it holds for
this site.

**Still to come in the sign-in-security run**: step-up verification in front
of bulk export and backups; device recognition with a notification to the
account owner; and unusual-connection detection over a GeoIP lookup that is
off by default and can be self-hosted or external.

## B55 — A second factor for maker accounts ✅ shipped (2026-08-21)

The platform's answer to "somebody has my password" was, until now, "then
they have your account". SSO (B6), SAML (B6 P3) and SCIM (B6 P2) hand that
problem to a directory, which is the right answer for a deployment that has
one — and no answer at all for the SaaS accounts, which are most of them.
`LEGACY-COVERAGE.md` recorded the legacy platform as having no 2FA either;
this is the first time the product has any.

**TOTP with recovery codes**, on Better Auth's `two-factor` plugin. Three
decisions are worth keeping:

- **Enrolling and arming are different moments.** A row in `two_factors`
  appears as soon as somebody is shown a QR code; `verified` flips only when
  they type a code that works. A row alone challenges nobody, because the
  alternative is locking people out with a half-finished setup — they scan,
  get distracted, close the tab, and the next sign-in demands a code from an
  authenticator that never finished enrolling.
- **The failure budget is per account, not per challenge.** Ten consecutive
  failures earn a fifteen-minute lock (NIST SP 800-63B section 5.2.2). Per
  challenge, an attacker buys ten more guesses for the price of one more
  sign-in, which is free.
- **The challenge has to survive its own arrival.** `signIn.email` on a 2FA
  account answers with `twoFactorRedirect` instead of a session, and the same
  call tells Better Auth's session store to refetch. The router blanks the
  tree while that refetch is pending — so the form holding "waiting for a
  code" was unmounted by the very request that put it there, and came back an
  empty password form with the challenge still open server-side. The flag
  lives in module scope now: it survives the remount, and deliberately not a
  reload. `two-factor.spec.ts` reloads mid-challenge to hold that line.

A recovery code and a TOTP go in the same box: asking somebody who has just
lost their phone to find a second, differently-labelled field is the worst
possible moment for a UI puzzle. Six digits is tried as a TOTP, anything else
as a recovery code. The codes are shown once, at enrolment, because they are
hashed on issue — and each one spends itself, so one left in a password
manager is not a permanent second key.

**Still to come in this run** (the user's brief, 2026-08-21): passkeys and
WebAuthn; step-up verification in front of bulk export and backups; device
recognition with a notification to the account owner; and unusual-connection
detection — country change and impossible travel — over a GeoIP lookup that
is off by default and can be either self-hosted (MaxMind) or an external
service, since an IP address is personal data and a self-host must not be
forced into a processor relationship it did not ask for.

## B54 — Presence that says where, and the caret that would not ✅ shipped (2026-08-14)

The last line open under #12 was "cursor-level presence outside rich text" —
other people's carets on an ordinary form, the way a shared document shows
them. This is the argument for **not** building that, and for what was built
in its place.

**A caret outside rich text would mark a spot its reader cannot type in.**
Rich text is genuinely concurrent: two people work the same paragraph at
once, the Yjs document merges them, and the caret is what keeps them out of
each other's way — nothing else can, because there is no moment at which the
field belongs to one of them. Every other field kind here is the opposite by
construction. B44 gives the (record × field) lock to whoever arrives first
and refuses the second editor with a named chip, so by the time a colleague's
caret could be drawn inside a text input, that input is already read-only for
the person who would see it. Character-resolution detail about a control you
cannot enter is precision with no decision hanging off it.

What *was* missing is the plainer half of the same question. The stack (B46,
B50) answers **who is on this record**; B44's 🔒 chips answer **which fields
are held** — and on a twenty-field form those two answers sit at opposite
ends of a scroll. You could see two colleagues at the top of a record and
still have to travel the whole form to learn whether either of them was
typing. Both facts were already on the screen; neither was next to the other.

**So the locks now read back as the stack's own labels.** Hovering names
everybody with what they are doing — "Ana (in Notes)", "Bob (reading)" —
and each avatar whose owner holds a field wears a small amber dot. The dot
carries no label of its own: the field name is in the title the stack
already has, and a second tooltip nested in the first would win the pointer
and say less. It exists because reading and typing are different risks and a
phone has no hover to give.

Three details worth keeping:

**Reading has to read as reading.** The label for somebody holding nothing is
not an absence — everyone in the list gets a phrase, because "Ana, Bob —
Notes" would suggest Ana was in Notes too. This is also the assertion that
guards B49: when every mounted Input focused itself, merely opening a record
claimed its last field, and under this feature that bug would have printed
"in <field>" against a person who had typed nothing. The e2e asserts the
reading label *before* anybody focuses anything, so the regression would
fail a test rather than quietly mislead a colleague.

**One person can honestly hold two fields.** A lock outlives its holder's
blur by up to its 30s TTL — that expiry is what frees a field when a tab dies
mid-edit — so the map can see the same holder twice. `presenceActivity`
resolves it by naming the first field in **form order**, which is both what a
reader scanning the form would find first and, unlike "whichever key the
object enumerated first", the same answer on every render.

**It costs a request for readers, deliberately.** The lock query lives in
`EntryDetail` rather than in the form panel, so a record that is merely open
runs one GET plus the hook's 25s poll; the panel shares the same
`["locks", …]` cache the moment somebody clicks Edit, and the members lookup
is already being made by the stack underneath. Paying it for a reader is the
whole point — the person who most needs to know a colleague is mid-edit is
the one who has not started typing yet.

## B53 — The screens fit on a phone ✅ shipped (2026-08-14)

A fourth walk, on a 390-wide phone with touch, over both halves of the
product: the maker's workspace list, app, records table, schema panel,
settings and account; then the landing page, the templates catalogue, the
public create form, a shared view, an open app and a portal. This one had a
machine-checkable question to ask — does `documentElement.scrollWidth` exceed
`clientWidth`? — so it found things an eye scrolling a screenshot would not.

A page that scrolls sideways is the layout bug nobody reports and everybody
feels: the content sits in a 390px column with dead space beside it, and
whatever was at the right-hand end of a row is off-screen until you think to
swipe. **The records table screen scrolled 463px sideways**, which put "New
entry" — the button that screen exists for — past the edge, and made the
schema panel open into the dead space rather than over the content.

Three causes, all the same shape: a flex row that could not shrink.

1. **The records toolbar** (`EntriesTable`) laid search, its button, the code
   lookup, grouping, the column menu and the page size in one unwrapping row,
   about 850px of it, with a fixed-width search input. It wraps now, and the
   input shrinks to fill what is left.
2. **The breadcrumb trail** put workspace, app and table names in one
   unwrapping row. Three real names exceed a phone as soon as any of them is
   more than a word.
3. **The app header's title block** had `flex-wrap` on the row but no
   `min-w-0` on the child, so the name could not shrink and pushed instead of
   wrapping — the classic flex-item floor.

And on every public page, **the marketing header** (wordmark · Templates ·
Marketplace · Sign in) came to 418px, so `/welcome`, `/templates`,
`/marketplace` and the template demo pages each scrolled 28px sideways.

The data table itself still scrolls horizontally, inside its own box, and
`mobile-fit.spec.ts` asserts that it does — the cheap way to make a page fit
is to squash the table, which helps nobody. The guard checks the document,
names the innermost visibly-overflowing element when it fails (an element
with its own scroller is containing its content and does not count), and
separately asserts that the new-entry button is within the viewport.

This is M43 item 8 (UI fidelity) in the places it mattered most, not the whole
of it: the global nav drawer (item 7) is still open by its own terms.

## B51 — The invitation link, before you have an account ✅ shipped (2026-08-14)

The visitor sweep's first recorded-not-fixed item, closed. (If the sweep's
"Recorded, not fixed" list below still names this one, this section is the
answer to it — they were written against the same walk, a day apart.)

**What it was.** `/invite/:token` sat behind the shell's session guard, so a
signed-out invitee was shown the platform's ordinary sign-in card: no
workspace name, no role, no mention that an invitation existed at all. That
is not an edge case — it is what a *new* colleague's first click always looks
like, and signing up from that card left them somewhere else entirely with
the link, from their point of view, spent.

**Why it had not been fixed.** The only reader was `GET /invitations/:token`
behind `requireUser`, so the page genuinely could not say anything before
there was a session. The fix is therefore a disclosure decision rather than a
layout change: `GET /public/invitation/:token` answers the workspace name and
the role to whoever holds the token — the same posture as every share in
`routes/public.ts`, and the token arrived in an email addressed to them. It
reveals strictly less than the invitation email already did.

**The refusals are kept apart**, because they want different advice: already
used means "sign in, you are in"; expired or declined means "ask for another".
Only "not found" is silent about detail, and it has to be — a guessed token
must learn nothing about whether it was close. `modules/invitations.ts` holds
that as a pure function over a row and a clock (`invitationState`), unit
tested, with a thin caller doing the query; both the public route and the page
speak the same four outcomes.

**The page is the shape `ClaimPage` already had**: what is on offer first,
then the account it needs, on one screen. B38 got that right because its whole
audience is people without an account — and this page has exactly the same
audience, which is what made the omission easy to miss. Signed in, nothing
changes: the page keeps the app chrome and shows Accept.

## B50 — Presence on the record screen ✅ shipped (2026-08-13)

B46 left this as the one piece of #12 P2 that was *described* rather than
built: "the store and the hook already take an `entryId`; only the placement
is unbuilt". It was true — the record place, its access check, its unit test
and the avatar stack all shipped with B46, and nothing in the web app ever
passed an `entryId`. So this is 20 lines in `EntryDetail`, not a subsystem.

**A record is its own place**, not a corner of its table's. The store keys it
`<typeId>:<entryId>` for exactly that reason, and the distinction is the
point: ten colleagues browsing a table is ordinary, two people opening the
same record is the thing worth knowing. The e2e proves the two places are
distinct by putting the colleague on the *other* record of the *same* table
and asserting the stack stays empty — after waiting for the store to confirm
they have arrived somewhere, because "nobody here yet" and "here but
elsewhere" look identical from the owner's screen otherwise.

Both surfaces get it for free: `EntryPage` and `EntryPopup` are thin shells
around `EntryDetail`. It joins whether reading or editing — B44's chip only
speaks once two people are in the same field, and **B49** removed the
accidental claim that used to make a mere reader look like an editor, so
without this a reader was invisible to everybody.

**Where it renders** is the one judgement here. Normally it leads the record's
button row, the same order the table toolbar uses — people first, then the
things to do to the record. B15's `noTitleMenu` takes that whole row away,
and rather than losing presence with it, the stack then gets a row of its own
— but only when somebody is actually there. A maker who asked for a
chromeless record still gets one every time they are alone, which is nearly
always; a colleague arriving is the one fact worth a row appearing for.

An unrelated flake in `presence-stack.spec.ts` was fixed in passing: the
assertion that the visible stack has an avatar in it ran on the default 5s
while everything around it allowed 35s, so a heartbeat lost to the dev
proxy — which expires a viewer after 45s until the next one lands — read as
a failure. Seen once, passing 3/3 on re-run, now on the same patience as its
neighbours.

## B45 — Realtime fan-out: the bus across instances ✅ shipped (2026-08-11)

The event bus was in-process while the lock stores have spoken Redis since
day one — a quietly broken middle state on any deployment running two
instances: locks shared, the events announcing them not. A field lock taken
through instance A was real on instance B and invisible to it until the
25-second safety poll; everything B44 built (chips, live reconciliation)
would lag exactly when a deployment is busy enough to need a second
instance.

**The bridge** (`modules/eventFanout.ts`) is one Redis pub/sub channel.
Every locally-published event is forwarded stamped with the instance's id;
a received message from another instance dispatches to local sockets only
and is never re-forwarded (the channel is flat — re-forwarding would echo
forever). Messages that are malformed or from a different protocol version
are dropped, not crashed on: a rolling deploy briefly runs two versions
against one channel. The failure posture is the lock stores': log and
carry on — events are invalidation hints, and a Redis outage degrades
remote clients to the polls they already have rather than taking a request
down. Without `REDIS_URL` nothing changes; the bus stays purely in-process.

**Proved with two real instances**: the e2e suite now boots a real
`redis-server` beside the OIDC and S3 doubles, both API instances get
`REDIS_URL` (so the whole suite exercises the Redis lock paths it never
did before), and `realtime-fanout.spec.ts` takes a field lock through the
:3002 instance and watches it surface as B44's 🔒 chip in a browser whose
websocket is on :3001 — with assertion timeouts well under the safety
poll, so the push is what passed, not the poll.

**Correction (2026-08-13).** This section used to record a "real subtlety"
here: that the colleague's form autofocuses its first field, correctly
claiming that field's lock for them, so the spec locks the second field.
Both halves were wrong, and the wrong explanation cost this spec a month of
intermittent red. The form autofocused *every* field, the last one mounted
won, and that was a bug rather than correct behaviour — the field it left
locked was Beta, the one the spec claims. See B49.

Presence queries (`onlineUserIds`, `isConnected`) still read local sockets
only — cross-instance presence aggregation belongs to #12 P2's avatar
work, not to event delivery.

## B44 — Co-editing depth P1: merge and cell claims ✅ shipped (2026-08-11)

Backlog #12 asked for "cell-level presence and merge instead of whole-record
soft locks". Reading the code first found most of the substrate already
built — (record × field) locks with TTL and Redis, a bus scope carrying
`entryId`/`fieldId`/`holderId`, per-cell Yjs rooms for richtext — and three
real holes, which are what this ships:

**The merge.** Every editor (the standalone form, the table's row editor,
the accordion) used to save the WHOLE data object, so two people editing
different fields of one record silently lost the earlier save: the later
form carried a stale snapshot of the other person's field. Each editor now
tracks which fields ITS session touched and saves only that subset — the
server has always merged per field (`{...stored, ...patch}`) — so disjoint
edits compose. A cleared field travels as an explicit null, which is what
deletes through a merge (and quietly fixes clearing, which an absent key
never did). Same-field conflicts stay the locks' job: a merge that guessed
between two values for one field would be a confidently wrong answer.

**Live reconciliation.** An open form was a snapshot of the moment it
opened — a peer's save was invisible until close. The refetch that the
realtime `entries` event already triggers now folds into the open draft:
every field this session has NOT touched takes the incoming value; touched
fields keep the local draft; richtext is skipped (its truth is the shared
Yjs doc, and a fetched snapshot must not fight the CRDT).

**Cell claims for inline editing.** PR C's click-to-edit cells had no lock
integration at all — two people could inline-edit one cell blind. A cell
now takes the (record × field) lock at the click — the moment that matters,
rather than keeping standing lock queries alive for a table of rows nobody
is editing — renews while the editor is open, releases on commit and cancel
alike, and a refusal shows a transient `🔒 name` chip instead of an editor.
Locks stay advisory: if the lock service itself fails, editing degrades to
the pre-lock behaviour rather than becoming impossible.

**Lock lifetime follows the draft, not the focus** (review finding on this
feature's first cut, and the correction that makes the locks mean
something). Legacy released a field's lock at blur because blur WAS commit
— a released lock always meant "the stored value is current". A draft
form's blur is not a commit: the first cut released at blur while the edit
sat pending invisibly, so another screen could say "free" about a field
that was about to change. A TOUCHED field now keeps its claim (renewed on
the same 20s cadence) until the editor unmounts — and Save commits before
the editor closes, so the release always follows the write: other screens
see locked-while-pending → refreshed → unlocked, which is legacy's
ordering reproduced over the draft model.

Proved in `realtime-merge.spec.ts` with two real browsers: A and B edit
different fields of one record, B saves, B's value appears inside A's
still-open form, A saves, both values survive — the exact sequence that
lost data before; the same-cell refusal with the named chip, while a
different row edits freely; and the lock-lifetime sequence above,
including the untouched field staying free. Deliberately not yet:
presence beyond the editing claim (avatar stacks on views), multi-node
bus fan-out (the event bus is in-process; the lock stores already speak
Redis), and inline cells release on commit rather than on PATCH
acknowledgement — a ~100ms advisory window the per-field server merge
makes harmless.

## Docs sweep — the numbers, not the prose (2026-08-16)

A pass over every doc against the source, prompted by finding a stale gap
list in this file that nearly had two shipped features rebuilt.

**What was wrong: only counts.** Six of them, across six files —

| Claim | Said | Actually |
| --- | --- | --- |
| plugins | 53 | 54 |
| view kinds | 23 | 24 |
| graph types | 10 | 13 |
| capabilities | 18 | 28 |
| formula functions | 279 | 286 |

The last is the telling one: `FORMULA-FUNCTIONS.md` opened by saying 279 and
closed by saying 286, in the file whose entire subject is that list. Nobody
recounts 286 names while reading, which is exactly why the number rots — and
why it now has a test rather than a proofreader. `apps/web/src/docs.test.ts`
reads the registries and fails on any current-state doc whose numbers
disagree, the same shape as `config.test.ts` for `.env.example`.

**What was right, and is worth knowing:**

- **352 file citations, none broken.** Every `path/to/file.ts` the docs name
  exists — the failure mode CLAUDE.md warns about (a B15 citation naming a
  file that never existed) is not a live problem.
- **25 internal doc links, none broken.**
- **This file's index is complete**: every `## M…`/`## B…` section has a row
  in "At a glance". The file is long, but it is not unnavigable, and the
  instinct to reorganise it was wrong — the sections are the reasoning, and
  moving them would cost history to buy tidiness.

Scanning is limited to docs that describe the platform *now*. `PARITY-AUDIT.md`
is dated and superseded; `DESIGN-*.md` quote measurements from the analysis
that produced them; the milestone sections here record what was true when each
shipped. Updating those numbers would falsify a record rather than fix a fact.

## Plan entitlements — the enforcement half, in the open repo (2026-08-16)

COMMERCIAL.md §4 listed "plan entitlements (which features, which limits,
which model)" as owed by the pro repo. That turned out to be the wrong half to
move: **the routes that must refuse are here**, and a layer that cannot see
them cannot gate them. A commercial build that re-implemented the entry quota
in order to price it would be a second copy of the rule, which is how two
copies of a rule always end.

So the split moved. The open repo enforces; the commercial repo says who is
entitled to what.

**The mechanism is the one that already worked, generalised.** The platform
had exactly one plan-aware decision — the AI tier asks whether
`settings.plan` is on the `AI_PAID_PLANS` list — so a plan could make AI
cheaper and could not make a workspace bigger, which is not the shape any
subscription has. `PLAN_LIMITS` is that same lookup applied to entries, apps
and storage. `settings.plan` stays what it was: a string this repo does not
interpret beyond looking it up.

**Resolution order, most specific first**, and the middle one is new:

1. the per-workspace override (`settings.quotaEntries` and friends);
2. the plan's entitlement — `PLAN_LIMITS`, or a provider the commercial build
   registers for anything dynamic (credits, overage, an expiring trial);
3. the deployment default.

The override outranking the plan is deliberate: support raised somebody's
ceiling for a reason, and a plan change must not undo it silently at three in
the morning. A deployment configuring none of this behaves exactly as before —
step 2 is simply empty.

Two decisions worth keeping:

- **A malformed `PLAN_LIMITS` grants nothing**, rather than partially parsing.
  The failure has to go this way round; a parse error that accidentally
  granted something is the one that must be impossible.
- **A provider that throws does not fail open.** A billing lookup falling over
  must not take the platform down with it, and must not hand out a plan
  either — the answer is the one an un-billed deployment gets.

Settings cache for 30 s, so an upgrade takes up to half a minute to bite. That
is the right trade for a limit being *raised*; a build needing it instant has
its provider consulted first, from its own fresher state.

While writing this up, §4's "not built" list turned out to contradict §3.1 in
the same document: it still owed the soft-landing fallback model, which §3.1
records as **built**. Removed.

Still not here, and still deliberate: credit balances and a ledger, checkout,
invoices, tax, dunning. A self-hoster needs the meter, not the till.

## Pre-launch fresh-eyes sweep ✅ first pass (2026-08-13)

Walking the product as somebody meeting it, rather than as somebody who
built it: a new account, a new workspace, a new app, an empty table, and the
operator's settings page. The two findings below were both on the first two
screens a new account ever sees — which is where a dead end costs the most
and where the people working on the code look the least.

**A table with no fields was a dead end.** It read "Add a field above to
start entering data", and the only thing above that adds a field is an
unlabelled 🛠 at the far right of the toolbar with its meaning in a `title`
attribute. The instruction was true and unfollowable. The empty state now
carries the affordance itself, and says something different when the reader
has no schema access — because "add a field" is not advice you can act on
without the right to.

**A brand-new account was shown an empty bordered box** where its workspaces
would go: a rule across the page framing nothing, directly under the welcome
card. The list earns its border once it has a row.

Both are pinned by `onboarding.spec.ts` rather than left to be re-found.

**Recorded, not fixed** — each is a real observation, and none is a small
edit, so they are written down rather than half-done:

- *Workspace settings is a wall.* Eleven panels, all expanded, in an order
  that puts Plugins and SCIM — both rare and advanced — above Members, which
  is what an admin almost always came for. Custom roles is the largest thing
  on the page and renders its full 25-checkbox capability grid even when the
  workspace has no custom roles. The page wants sections that open on
  demand, and an order led by frequency of use. **Fixed (2026-08-13)** —
  see the second pass below.
- *The data surface is not translated.* The shell around it is: twelve
  locales, enforced by `i18n.test.ts`. But `EntriesTable` and `SchemaPanel`
  — the two screens a maker actually lives in — are hardcoded English. A
  Welsh or Finnish user gets a translated frame around an English product,
  which is arguably worse than a consistently English one because it implies
  a completeness that is not there. **Fixed by B48 (2026-08-13):** P1 took
  `EntriesArea` and `EntriesTable`, P2 took `SchemaPanel` including its
  HelpTip prose. No maker screen is English-only now.
- *An empty table leads with Ask AI.* On a table with no fields and no
  records, the most prominent element is a bordered panel inviting a
  question about records that do not exist. The prominence should follow
  what there is to do. **Fixed (2026-08-13)** — see below.

### Second pass ✅ (2026-08-13)

Both of the above, now that B48 P1 had been through the same screens.

**Settings sections open on demand.** `components/SettingsSection.tsx` is one
collapsible section — the `▾`/`▸` button pattern `WhoIsWorkingPanel` already
used, rather than a second idiom — and all eleven panels render through it.
Children mount only while open, so the collapsed page is genuinely small
rather than merely looking it; each panel still runs its own queries from its
own top level, above that boundary, so collapsing does not make the page
fetch less and the comment in the component says so rather than implying
otherwise.

Two are open on arrival: **General** and **Members**, the latter being what an
admin almost always came for and previously the *last* thing on the page.
**Join requests** is open too and now leads — it is rendered only when
somebody is actually waiting, and a person waiting is not something to make an
admin go looking for behind a heading. Everything else is closed, ordered by
how often it is the reason for the visit rather than by the order the features
were built: Roles, Backups, AI, Credentials, Plugins, SCIM, Research, then the
danger zone.

**The capability grid is behind a button.** `RolesPanel`'s create form — 25
checkboxes plus the scoped-grants editor — used to render on arrival in every
workspace, including the overwhelming majority with no custom role at all. It
is now a `＋ New role` button; one click, and it is a click somebody wanting a
role will make.

**Ask AI stays away from an empty table.** `AskAiPanel` returns null when the
table has no fields: a table that cannot hold a record has nothing to ask
about, and the panel was the most prominent element on the first screen every
new table shows. It returns the moment there is a field — asserted separately,
so the spec is a statement about emptiness rather than about the feature.

The e2e helper `openSettingsSection` is deliberately *not* idempotent: clicking
a heading twice closes it, and a spec that opened the wrong thing should fail
rather than quietly toggle.

### Third pass — the surfaces a *visitor* sees ✅ (2026-08-14)

The first two passes walked the product as a new maker. This one walks it as
somebody who has never heard of the platform and is holding a link somebody
else sent them: the app portal, a shared view, a published page, a public
create form, an open app, the legal pages — and, deliberately, each of those
links **after it has stopped working**. Sixteen stops, screenshotted from a
browser with no session at all, plus the console errors each one raised.

Most of it held up. The three findings below did not, and two of them are on
the M48 portal, which is the surface an app's *customers* meet.

**The portal's front door did not say whose it was.** A card with "Create
account / Log in", three inputs and a button, floating on white — no app
name, no heading, no h1 or h2 on the page at all. The platform's own sign-in
card has named itself from the start ("Simitless · Sign in to your account");
this one, the one strangers actually meet, named nothing. The page had the
app's name available only *after* sign-in, from the authenticated `portal/me`.

**And it offered a door that half of all apps keep shut.** Sign-up is
per-app (`config.portalSignup`), the server refuses it outright otherwise —
and "Create account" was not only offered regardless, it was the tab open by
default. On an invite-only portal the front door's first action was one the
server would refuse.

Both come from the same gap: nothing public told the page which app it
belonged to. `GET /portal/:ws/:app/signup-mode` answered deployment-wide
flags only, so it became `…/meta` and now also carries the app's name, brand
colour and whether it accepts sign-ups. That is per-app data on a public
endpoint, so it is answered **only for an app that actually has a portal** —
sign-up enabled, or at least one table exposed. An app with neither now says
"This portal is not available" instead of asking a stranger to make an
account for something that does not exist, and tells whoever guessed the id
nothing else. A portal taken down and an id that was never real read
identically, on purpose.

**A dead public link printed the server's error string.** Four readers end
the same way when a token is revoked, mistyped or never existed. The create
form said a sentence, centred. The shared view and the published page printed
`share not found` — lower case, red, top-left corner of an otherwise blank
page, no page around it and nowhere to go. That is an implementation detail
on a customer's screen, and it reads as a broken product rather than as a
link somebody took down. `components/PublicNotice.tsx` is the one voice all
four now share, saying what happened and what might have caused it without
distinguishing revoked from mistyped — the same fact to the reader, and not a
question a guessed address should have answered.

**Recorded, not fixed.** Both are real, neither is a small edit:

- *A signed-out invitee is not told there is an invitation.* `/invite/:token`
  is not in the shell's public list, so somebody clicking an emailed invite
  without a session gets the ordinary platform sign-in card with no mention
  of the invitation, the workspace, or the role. It is the most common
  invitation journey there is — a new colleague, invited by email — and the
  page says nothing about why they are there. Fixing it needs a public
  `invitations/:token` read (the current one is behind `requireUser`), which
  is a disclosure decision rather than a layout change. **Fixed by B51
  (2026-08-14).**
- *The public surfaces are English-only.* The portal, the share reader, the
  create form and the notices above are hardcoded English while the maker's
  screens went through twelve locales in B48. The people on these pages are
  the ones least likely to share the maker's language. **Fixed by B52
  (2026-08-14).** Both recorded items are now closed.

## B52 — The visitor surfaces, in the visitor's language ✅ shipped (2026-08-14)

The visitor sweep's second recorded item, and the last of the two. B48 took
the *maker's* screens through the twelve dictionaries — `EntriesArea`,
`EntriesTable`, then `SchemaPanel` — and stopped at the app's own doors. What
was left in English was every page a **stranger** sees: the app portal, a
shared view, a published page, the public create form, an open app and its
auto-composed terms, and the invitation link.

Those are the pages least likely to share the maker's language. A maker in
Cardiff building for Welsh speakers had a translated schema editor and an
English form for the people filling it in, which is the wrong way round.

**94 keys × 12 locales**, under six prefixes named for the surface —
`portal.`, `share.`, `createLink.`, `invite.`, `openApp.`, `legal.` — all
through `/i18n-key`, so `i18n.test.ts`'s parity, placeholder and non-empty
assertions hold. Every English value is byte-identical to what was there
before, which is what lets the existing e2e assertions stand unchanged as
proof that nothing moved.

**The language was already resolving correctly**: `detectLanguage()` reads
`navigator.languages` with an explicit choice in `localStorage` winning, so a
signed-out visitor has always had a language — there was simply nothing
translated for it to select. `public-locale.spec.ts` drives it the way a
visitor does, with a browser context in `fr-FR` and one in `cy` and no session
anywhere, and asserts that the maker's own words (table names, records) stay
the maker's while the chrome around them changes.

Two sentences kept their fragments deliberately, and say why in the code: the
legal page's "composed from what *AppName* declares" wraps a link that has to
BE the app's name, and the invite page's role sentence went the other way —
it was assembled around a `<strong>` and is now one key with a `{role}`
placeholder, because half these languages put the role somewhere else in the
sentence. That is B48's lesson applied rather than re-learnt.

## B6 P3 — SAML sign-in ✅ shipped (2026-08-13)

P2 left this out and said why: everything here turns bytes an
unauthenticated caller posted into a session, so a mistake is an
authentication bypass rather than a bug, and that deserved its own change.
This is that change.

Three endpoints, matching what an IdP administrator expects — `saml/metadata`
to import, `saml/login` to leave with, `saml/acs` to come back to. It is a
**Better Auth plugin** rather than Fastify routes beside one, specifically so
the session at the end is minted by the same `internalAdapter.createSession`
and `setSessionCookie` the magic-link plugin uses; hand-rolling a session
cookie next to a framework that owns them is how the two drift apart.

What the ACS checks, and why each one is load-bearing:

| Check | Without it |
| --- | --- |
| Signature, against the configured certificate | the endpoint signs in anybody who can POST |
| Issuer, against the configured IdP | a valid assertion from *another* IdP is accepted |
| Audience | an assertion minted for another service provider works here |
| NotBefore / NotOnOrAfter | an old assertion never stops working |
| Assertion id spent once (`saml_assertions`) | a captured assertion is a reusable password |
| An actual email address | a transient NameID becomes a new account per sign-in |

The replay check is a primary key, not a select-then-insert: two requests
racing the same assertion both attempt the insert and exactly one wins, which
is the only shape that holds across instances.

**Proved, not asserted.** `saml-idp.mjs` mints an RSA key at startup and
signs for real, so the platform does genuine XML-DSIG verification against a
certificate it was configured with. The spec signs in, then re-posts the same
signed bytes (`/replay`) and watches the second one refused, then edits one
address inside a genuine assertion and watches that refused too. The key is
fetched out of the IdP by the API server's own command line rather than
committed — a signing key in a repository is a signing key somebody
eventually uses somewhere real.

Four things cost real time and are worth writing down:

- **samlify's types drag in the DOM.** Its declarations reach
  `@xmldom/xmldom` and `xpath`, which open with
  `/// <reference lib="dom" />` — not scoped to those packages, so the whole
  DOM library lands in the *server's* program: `window` and `document` start
  typechecking in Node code, and `BodyInit` changes meaning under every
  `fetch` in the codebase. Two unrelated storage modules stopped compiling
  the moment the dependency was added, which is how it was noticed.
  `auth/samlifyModule.ts` never writes `from "samlify"`, so TypeScript never
  resolves the package; the interface is a hand-written subset instead.
- **A `paths` mapping is not the fix**, though it silences it. `tsx` honours
  `paths` at RUNTIME too, so the server loaded the `.d.ts` as the module and
  got an empty object — a boot failure that reads like a broken package.
- **The XSD validator must be the WASM one.** samlify's usual
  `@authenio/samlify-xsd-schema-validator` shells out to a Java class it
  compiles at install; pnpm skips build scripts by default, so it installs
  "fine" and then rejects every assertion with `ClassNotFoundException` —
  an error indistinguishable from malformed XML. `samlify-node-xmllint`
  needs no JVM, which also keeps a JRE out of the server image.
- **Fastify answered the ACS with 415.** The SAML POST binding is
  `application/x-www-form-urlencoded` and nothing had registered a parser, so
  every real assertion bounced before any handler ran — the identical bug
  B6 P2 hit with `application/scim+json`, and invisible the same way. The
  parser is scoped to the auth routes, and the bridge now re-labels the body
  it re-encodes, because a form forwarded as JSON-stringified content with
  its original content type reaches Better Auth as a document with every
  field missing.

**Still out:** IdP-initiated logout (SLO), encrypted assertions, and
per-workspace IdPs. The first two are additions to this shape rather than
changes to it; the third is the multi-tenant surface B6 P1 already deferred.

## B48 — Translating the data surface ✅ P1 shipped (2026-08-13)

The sweep above found the shell translated into twelve locales and the two
screens a maker actually lives in hardcoded English. P1 closes the larger
half: **`EntriesArea` and `EntriesTable`** — the toolbar, the perspective
menu, the filter and data-quality chips, the column menu, the Columns and
grouping dropdowns, paging, the row actions, the empty states and the inline
editor — **92 new keys across 12 locales**, all through `/i18n-key` so
`i18n.test.ts`'s parity, placeholder and non-empty assertions hold.

Three things were decided rather than mechanically converted:

- **Sentences, not fragments.** The stats line used to be assembled from
  `"Describing the "` + a count + `"record"` + `"s"` + an optional tail. That
  is correct in English and nowhere else — the count sits in a different
  place in several of these locales, and a concatenation cannot follow it. It
  is now three complete sentences (`statsDescribingOne` /
  `…Many` / `…Partial`) chosen by the same condition. The
  select-all-matching banner got the same treatment.
- **Where a hook cannot reach.** `META_COLUMNS` is built once at module
  scope, so it can no more call `t` than it could call `useFormatDate` — the
  existing code already passes the formatter in as an argument for exactly
  this reason. The column now carries a `labelKey`, and the word is chosen
  where the header is drawn. `TranslationKey` is re-exported from `../i18n`
  to make that expressible.
- **English stays byte-identical.** Twelve e2e specs locate controls by their
  English title or label (`getByTitle("Display as")`,
  `getByText("Describing the 2 selected records.")`). Every `en` value
  reproduces the string it replaced exactly, so the suite proves the
  translation did not move anything — 445/445 on a fresh database, no spec
  edits.

**Deliberately not in P1:** `SchemaPanel`. Its 33 controls are the same kind
of work, but its HelpTip prose blocks are not — they are paragraphs of
explanation, and translating them badly is worse than leaving them in a
language the reader can at least recognise as untranslated. That is P2 below,
and it wanted more care per string than a control label does.

## B48 P2 — the schema editor, in twelve languages ✅ shipped (2026-08-13)

The other half, and the half P1 said it was leaving: `SchemaPanel` — the
screen where a maker designs their data. **131 keys across 12 locales**, and
with it the last English-only surface a maker meets is gone.

The controls were the easy part. The **18 HelpTip prose blocks** are what P1
deferred, and they are the reason this is a separate change: they are
paragraphs, not labels, and several of them are the only explanation a maker
ever gets of a mechanic that would otherwise be guessed at — what a helper
field does to exports, what closing a period settles, why a floor on child
records can only be enforced on the way down. A bad translation of those is
worse than an untranslated one, because it reads as an answer.

Three shapes needed more than a key:

- **Prose with markup inside it.** The helper-field tip carries a
  `<strong>Not a privacy setting</strong>` in the middle of a sentence, and
  the portal-rules hint threads `<code>` and `<em>` through one. Both are
  split into fragments the JSX re-assembles, rather than flattened — the
  emphasis is the point in each case.
- **The cron example.** `0 * * * *` was a `<code>` element inside the
  sentence; it is now a `{example}` placeholder, so a translator moves the
  clause without touching the expression.
- **The stranded-records warning** was assembled from a count, a `+`, an
  English plural `s` and a sample value. One key with three placeholders now,
  in the same "(s)" style the rest of the dictionary uses.

One comment came out with the strings. It read *"Untranslated, like every
other label in this panel — the schema editor is English throughout, and one
translated string beside eleven English ones reads as a bug rather than as
progress."* That was true when it was written and is the argument for doing
the whole screen at once; leaving it in place beside 131 translated strings
would have made it the wrong kind of monument.

`ConnectorConfigInput` deliberately keeps no `t`: every label it draws comes
from a connector plugin's own config schema, which is the plugin author's
text and not ours to translate.

## B6 P2 — SCIM: the directory decides who is a member ✅ shipped (2026-08-13)

P1 answered "how does somebody sign in through our IdP". This answers the
other half of running a directory, and it is the half with teeth: **who has
stopped being a member.** Sign-in already fails the moment an account is
disabled upstream, but the workspace membership does not notice — the person
stays in the members list, in every colleague picker, and in everyone's
mental model of who is on the team, until an admin remembers to remove them.
An offboarding that depends on somebody remembering is the one that gets
missed.

`POST /api/scim/v2/Users` provisions, `PATCH …/Users/:id` with `active:
false` deprovisions, and `GET …/Users?filter=userName eq "…"` answers the
existence question every IdP asks first. `/ServiceProviderConfig` and
`/ResourceTypes` are there because a client will not sync until it has read
them.

**Three decisions worth the words:**

**A SCIM token is not an `api_tokens` row.** A personal token carries a
person's whole authority; a directory needs to add and remove members and
nothing else. It also cascades on the owner's account — so provisioning
would die on the day that person left, which is exactly the day an IdP is
most likely to be deprovisioning people. Its own table, its own tiny grant.

**Deprovisioning removes the membership and never the account.** An account
belongs to several workspaces and authors records, comments and history in
each. Deleting it because one directory stopped listing somebody would
destroy authorship in workspaces that directory has no relationship with.
Ending the membership is the complete answer to "no longer with us" as far
as one workspace is concerned — the same thing an admin clicking Remove
does. Re-provisioning the same address lands back in the *same* account, and
the e2e asserts that rather than assuming it.

**Users, not Groups.** Group push would have to mean something here, and the
only honest meaning is "a group maps to a workspace role", which needs an
admin UI to declare the mapping before the endpoint can do anything but
guess. A `/Groups` endpoint that accepted pushes and silently dropped them
would be *worse* than its absence, because the IdP would report success.
Both Entra and Okta support a users-only configuration, so this is a smaller
feature rather than a broken one.

Two bugs the tests caught that would otherwise have shipped silent: Entra
sends `active` as the **string** `"False"`, and a strict boolean read makes
deprovisioning quietly do nothing; and Fastify has no parser for
`application/scim+json`, so every real create and patch was a 415 before any
of this code ran. Both are pinned now, the first by a unit test and the
second by the e2e.

**SAML is not in this** — deliberately, and with the groundwork done rather
than hand-waved. It was probed properly first: `samlify` plus a WASM schema
validator installs cleanly here, and a signed assertion round-trips and
verifies (IdP signs → SP validates → `nameID` extracted), so the feasibility
question is answered and the e2e double is a known quantity. What is left is
the part where being wrong is an authentication bypass rather than a bug:
turning a verified assertion into a session. That deserves its own focused
change. It is also the narrower gap — P1's OIDC already covers Keycloak,
Entra, Okta, Authelia and Google, so SAML's remaining audience is the
ADFS/Shibboleth-era deployments, while nothing at all covered provisioning
before today.

## B6 — Self-host SSO: sign in with your own IdP ✅ shipped P1 (2026-08-11)

The enterprise self-host ask, verbatim: "our people sign in with our IdP".
One OIDC provider per deployment, because that is what a self-hosted
instance IS — one organisation's install with one directory behind it.
Multi-tenant SSO (per-workspace IdPs, domain claims, SCIM provisioning) is
a different product surface and deliberately not this; SAML likewise later.

**Configuration is four variables** (`OIDC_ISSUER`, `OIDC_CLIENT_ID`,
`OIDC_CLIENT_SECRET`, plus a cosmetic `OIDC_NAME`/`OIDC_SCOPES`) — all a
Keycloak/Entra/Okta admin has to hand over, with discovery doing the
endpoint work. `auth/oidcProvider.ts` follows `socialProviders.ts`
deliberately: a pure function of the environment, complete-or-absent, so a
half-configured provider never draws a button that leads to an error page
nobody reading it can fix. Better Auth's `genericOAuth` mounts only when
configured; `/api/meta/auth` advertises `{sso: {name}}` (a deployment-wide
capability the sign-in page needs before any session exists, same posture
as the portal's signup-mode) and the AuthForm draws "Continue with
{name}" from it.

**The IdP is a trusted email authority for account linking** — a stronger
claim than the social providers' and the point of the purchase: for
enterprise SSO, the directory being the authority on who someone is IS the
feature. A directory user signing in twice, from different browsers, lands
on one account.

**Proved, not inspected**: `oidc-idp.mjs` is a minimal IdP double on a
fixed port (discovery, authorize, token, RS256-signed id_token with a real
JWKS, userinfo), booted by the Playwright config like the S3 double, so
`sso-oidc.spec.ts` walks the real authorization-code exchange in a real
browser — button → IdP → callback → session — and then proves the
same-account property on a second sign-in. The double's header says
honestly what it does not prove (it is not a conformance harness; it
verifies nothing the platform sends — the flow is what is under test).

## B43 — generateSeries: schedules that add up ✅ shipped (2026-08-11)

The accounting sweep (B40/B41) left one everyday shape unserved: one record
fanning out into a dated schedule — instalments under a loan, depreciation
lines, a run of recurring invoices. The `schedule` trigger plus `createEntry`
makes one row per tick; this makes N rows from one event, and the N rows are
where naive implementations quietly produce wrong money. Both failure modes
live in `plugins/workflow-actions/src/series.ts`, pure and unit-tested:

- **Dates never touch `Date`.** A month step is calendar arithmetic on
  `YYYY-MM-DD` parts, clamped to the target month — Jan 31 steps to Feb 28
  (29 in a leap year) and stays anchored to the 31st where a month has one,
  which is what "monthly on the 31st" means on paper. `Date` answers Mar 2
  or 3 for the same question, time-zone depending.
- **Division is largest-remainder over scaled integers.** 100.00 over three
  is 33.34 + 33.33 + 33.33 — the extra cents go to the first lines, one
  each, and the lines sum back to the total exactly. Rounding per line loses
  or invents a cent, the difference between a schedule an accountant posts
  and one they retype. The scale is the total's own: "100" splits to whole
  units, "100.00" to cents.

The action (`generateSeries`, the fifth built-in) is a thin wrapper: config
in, per-line tokens substituted (`{{n}}`, `{{seriesDate}}` — before the
host's resolve, which empties tokens it does not know), each line written
through `context.createEntry`. A refused line STOPS the series, because a
schedule with a silent hole still looks complete; the warn says how far it
got. A count above 120 (a ten-year monthly schedule) or an unknown step
refuses whole rather than clamping or defaulting — a typo must not generate
a plausible-looking schedule on the wrong cadence.

**`attachToTrigger`** is the contract addition that makes the lines real
children: `createEntry` gained an optional flag, and the capability is
deliberately "attach to what started this run", never "attach anywhere" —
the engine refuses unless the target is a sub-table of the triggering
record's own table, applies the same child-cardinality cap a form insert
meets, and threads the parentId through sequences, aggregate rules and
period locks, so a series into a posted group or a closed period is refused
line-by-line with the same words an API write would get. While there:
workflow creates now meet the entry quota, which they had silently bypassed
— tolerable when one run made one row, not when one action makes 120.

## B42 P2 — Plugins that write, replace an editor, and can be found ✅ shipped (2026-08-12)

P1's three deliberate omissions, closed. Each one turned out to have a
design question underneath it that mattered more than the feature.

**Writes.** A view can now ask to edit records, and the interesting half is
the asking. The manifest declares `write` **per view** — a plugin usually
has one editable surface and several read-only ones, and the narrower claim
is the one an admin can weigh — and the host checks that declaration against
the **installed snapshot**, never against the message. A page that simply
sends a write without it gets a refusal; a plugin author who edits their
hosted manifest after an install grants themselves nothing until an admin
reinstalls and sees the change. What a granted write actually does is call
the same client mutation a built-in view's own gestures call (the kanban
drag's, exactly), so field ACL, data-quality rules, period locks, aggregate
invariants and quotas all apply without a line of new enforcement — and the
frame cannot name a table, an app or a workspace, because those come from
the mount rather than the message. **Delete is deliberately absent**: an
irreversible act should have an affordance the host drew, not one a third
party can trigger silently.

**Editors, not field kinds.** The obvious reading of "external field kinds"
is the one to refuse. A genuinely new kind needs server-side parsing and
validation, and server-side extension stays build-time — so an external kind
could only ever store an unvalidated blob, which is worse than not having
it. What ships instead is a **widget**: a third-party editor for a kind the
server already understands, declared with the kinds it stands in for. A
colour wheel over `text`, a signature pad over `text`, a map picker over
`json`. The stored value is still the base kind's, validated by the base
kind's own plugin, which means the record stays readable by exports,
formulas, the API — and by the platform after the plugin is uninstalled,
when the field quietly goes back to its built-in input. The `for` list is
re-checked at render rather than only at configuration, because a field's
kind can be converted (M59) long after a widget was chosen.

One bug the design invites and the code has to answer: pushing the value
down and taking it back up is a loop, and a widget with any internal state
(a cursor, a drag in progress) experiences being pushed its own value as
being reset mid-interaction. The host remembers the last value it received
and does not send that one back. The e2e asserts it rather than trusting it.

**The catalogue** is `PLUGIN_CATALOGUE_URL` — a document of bookmarks the
admin's *browser* fetches, as it already does for a manifest, so the server
still makes no outbound request on anybody's behalf and there is still no
SSRF surface anywhere in this feature. Whose catalogue is a **deployment**
decision, not ours: a company self-hosting curates for its own staff, the
hosted product curates centrally, and a deployment that wants neither leaves
it unset and the section does not appear. A hard-coded list in the repo
would have shipped one operator's judgement to every other operator's
admins. Choosing an entry pre-fills the install box and nothing more — the
install that follows is the same fetch, validate and snapshot path as a URL
typed by hand, so being listed grants no capability at all. One malformed
row is dropped rather than taking the whole catalogue down, and a
`javascript:` bookmark is dropped outright, since that is the one way a
catalogue could do harm: it would be pre-filled into a form an admin then
submits.

Still deliberately absent: server-side execution, in any form, ever.

## B42 — Runtime plugin loading P1: external views ✅ shipped (2026-08-11)

Backlog #11 asked for "a manifest format, sandbox policy, and a registry
story". The sandbox policy came first, because it decides everything else:
**third-party code runs only where a sandbox actually exists — the browser —
and the API server never fetches, stores-as-code, or executes anything a
plugin ships.** Server-side extension (field kinds, workflow actions,
connectors) stays build-time, exactly as `apps/server/src/plugins.ts` says;
that is restated as policy now rather than left as a gap. What CAN be
sandboxed for real is custom UI, which is also most of what "third-party
plugin" means in practice — so P1 is external **views**.

**The manifest** (`externalPlugin.ts` in core): name (reverse-DNS-ish,
the namespace for its view kinds), version, displayName, and up to ten views
`{kind, name, url}`. The installing admin's **browser** fetches it and posts
the document; the server validates the shape and stores a snapshot
(`workspace_plugins`, migration 0042). Three consequences worth the price of
that choice: there is no server-side fetch and therefore no SSRF surface at
all (the connector suite's `assertPublicUrl` lesson, sidestepped rather than
re-fought); a plugin author opts into installability by serving the manifest
with open CORS; and the install is testable end to end, which
`external-plugins.spec.ts` does against a real local plugin host. Snapshot,
not reference: what members render is what the admin reviewed — a hosted
manifest edit changes nothing until somebody reinstalls, and reinstalling the
same name is an explicit replace (unique per workspace).

**The sandbox** (`ExternalViewFrame.tsx`): `sandbox="allow-scripts"` — opaque
origin, no cookies, no storage, no popups, no app navigation. That choice
costs `postMessage` origin checks (a sandboxed frame's origin is the literal
string "null", which everyone shares), so the channel is a **MessageChannel
port handed over at load**: a capability object, unforgeable, dead with the
document that received it. The handshake message carries only the port; data
flows through the port. What crosses is exactly a built-in view's diet — the
entries/fields/config this member's client already holds, ACL-scrubbed by
the server like any list. No token ever crosses, and the page cannot reach
the API. The frame can ask for `resize` (clamped 120–4000px) and nothing
else.

**The registry story**: per-workspace, in the product — a Plugins section in
workspace settings (install by URL, list, uninstall), `workspace.edit` to
install because deciding what runs in every member's browser is a
settings-weight act; plain membership to list, because every member's client
needs the manifests to offer the views. Perspectives store the namespaced
kind (`ext:<manifest>:<view>`) like any other view kind, so an uninstall
degrades stored perspectives to a "plugin no longer installed" notice and
touches nothing else. Installs and uninstalls land in the activity log.

**The author story**: `@simitless/plugin-sdk/external` —
`connectSimitlessView(onData)` plus `resize()`, React-free and
dependency-free, so a plugin is a static HTML page with a `<script
type="module">`. The e2e fixture deliberately speaks the wire protocol by
hand instead of importing the SDK, so the contract an author programs
against is what the suite pins.

**What P1 deliberately does not do**: no writes from the frame (the bridge is
push-only — an edit affordance needs its own design against the write-path
guards), no external field kinds/widgets (same bridge, more surface — after
the view proves the shape), no curated catalogue (install is by URL; the
marketplace listing story can layer on top), and no server-side execution
ever.

## B41 — Period locking ✅ shipped (2026-08-11)

The third accounting primitive, and the one B40's PR named as next. M41's app
lock is all-or-nothing — "the append-only mode regulated apps need" — but
accounting closes MONTHS: March is settled, April is open, and the difference
between the two is one date.

`periodLock: {fieldId, until}` on a table's config. Three refusals, each for
its own reason: **editing or deleting a record dated on or before `until`**
(the ledger is settled); **dating a record INTO the closed period** — a
create, or an edit moving the date back — because a backdated row rewrites a
total somebody already reported, and the STORED date decides whether a record
is frozen, otherwise moving the date forward would be the one edit that
unfreezes it; and **any write to a sub-table row whose parent is settled** — a
journal entry's lines settle with the entry, the same parent-guard shape as
B40's aggregate rules.

Decisions worth recording: days are read in the **workspace zone**
(`resolveScopeZone`'s reasoning — where the month ends is the maker's clock,
not each writer's request header; the unit test pins 23:30 UTC on March 31
being April 1st in Paris). An undated or unparseable record is in **no**
period and never frozen — the lock is about settled books, not about forcing
dates, and it matches how filters read unparseable values. Cascades are
exempt like every group rule's, which costs nothing here: a frozen parent
cannot be deleted, so a cascade never reaches settled lines through an open
door. Closing and reopening are config edits — they land in the hash-chained
config history (M41), which is the audit story: who closed March, and who
reopened it.

Enforced on the same eleven write paths as B40, riding the same transactions;
the connector sync checks the incoming day only (its plan does not carry the
stored row) and says so in place. The schema panel gains a "Closed period"
block on any table with a date field. `period-lock.spec.ts` walks
close-the-month end to end, including a workflow refused mid-automation and
the reopen freeing everything.

## B40 — Aggregate invariants + the pivot view ✅ shipped (2026-08-11)

The two primitives the "could you build Odoo's accounting on this" question
exposed (2026-08-10), built together because a ledger needs both: a rule that
REFUSES an unbalanced entry, and a report that reads fifty thousand lines as
one number per account.

**Aggregate rules** (`childAggregates` on a sub-table's config): what one
parent's children must sum to — `sum(Debit) eq sum(Credit)`, `sum(Amount) lte
parent.Total`, `sum(Cost) lte 10000` — optionally guarded by a `when` filter
on the PARENT record. The guard is the design's centre: double-entry is
necessarily false mid-entry, so drafting is free, the transition into `when`
(posting) is the moment of truth, and a posted group is protected against
every later write that would break it — edits, deletes, bulk edits, imports,
webhooks, connector syncs and workflow actions alike, which is eleven write
paths and the same all-or-nothing reasoning `constraints.ts` records. Checks
ride the write's own transaction where there is one, serialised per
(sub-table, parent) by the `unique.ts` advisory-lock pattern — two concurrent
line inserts must not each see a balanced group and commit an unbalanced one.
Sums happen in Postgres `numeric` end to end; the pending write's value joins
as a SQL literal, never JS float addition. Batch imports are checked per
GROUP with the whole batch counted at once, because no single row of an
unbalanced batch is the culprit. Cascades stay exempt (a rule about a
parent's children says nothing about a parent that is going away), and
reopening the parent frees the group again — the guard is the parent's state,
not a ratchet. `aggregate-rules.spec.ts` walks the whole story, including a
workflow refused mid-automation with the record proved untouched.

**The aggregation endpoint** (`GET …/entries/aggregate`): GROUP BY up to
three fields — dates bucket day/month/year *in the requester's zone* (B35),
numbers group numerically — with count plus sum/avg/min/max measures,
filtered by the same filter machinery as the list route and gated by the
same ACL (a grouped sum leaks a hidden column as surely as a list does, so
every referenced field is checked before anything runs). Sums travel as the
decimal strings Postgres produced. One trap worth its comment: a bucketed
group expression carries bound parameters, and repeating it in GROUP BY
binds a SECOND set — `$1` in SELECT, `$4` in GROUP BY — which Postgres reads
as two different expressions and refuses. The query groups by ordinal
(`GROUP BY 1`), which names the output column, parameters and all.

**The pivot view** (`plugins/view-pivot`, kind 24): rows (two levels, with
subtotal rows per first-level prefix), an optional column dimension, count
plus up to three measures, a grand total, and the host's live filter bar
folded into every aggregate call so the report means what the table shows.
It reaches the endpoint through a new `context.aggregate` handed to views by
the host — the same shape as `listChildren` and `reorder` — because a pivot
is the first view whose data is not a page of records. Subtotals are added
as decimal strings over BigInt (`addDecimal`), never floats: 0.1 + 0.2 must
be 0.3 on a page a bookkeeper reads. And an average of averages is wrong
whenever group sizes differ, so subtotal cells show a dash for avg/min/max
rather than a number that lies — leaves keep them.

**The tree rollup** (added 2026-08-11) closes the gap the first cut named:
a relation-kind row dimension can roll up a self-referential hierarchy —
the chart-of-accounts shape, "6 Charges" folding "61 Personnel" folding
"6110 Salaries". The endpoint resolves relation group keys server-side
(`resolveGroupRefs`): display labels for every id that appears, ancestors
included, plus a `parentOf` map — sent only when the target table has
exactly one self-relation, because two would make "the" parent ambiguous
and guessing wrong builds a confidently incorrect report. The label's
ingredients pass the same field ACL as a list `resolve=refs`, and an
unreadable target table is simply not resolved — raw ids beat leaked
labels. Client-side, `buildTreePivot` walks the tree depth-first, folds
every ancestor's total as own postings plus descendants' totals in exact
decimal, and takes the grand total from the roots only, so nothing counts
twice; a parent cycle in the data truncates instead of hanging. Without a
parent map the view degrades to the flat pivot with labels substituted for
ids — which every relation-dimension pivot now gets for free.

**What this deliberately does not do yet:** COUNT-shaped aggregate rules
(`childCount` covers cardinality; every accounting invariant met in the
legacy review reduces to sums). Period locking followed as its own feature
(B41, below).

## B39 — a marketplace for the skill ✅ shipped (2026-08-10)

B37 ended on the honest admission that it "cannot make an assistant recommend a
skill nobody installed". This is that gap: `marketplace/` is a Claude Code
marketplace — a catalogue plus the plugin it lists — laid out exactly as the
public repository serves it, so publishing is a copy rather than a build.
`docs/PUBLISHING.md` carries the procedure; what follows is what the shape cost
to find out.

**The skill and the MCP server ship together**, and that is the point rather
than a convenience. The skill is the judgement — when an app beats a codebase —
and the MCP server is the hands. Installed separately, most people would get one
of them. `userConfig` prompts for the instance URL and a personal token when the
plugin is enabled, so nobody hand-edits a settings file and the token lands in
the keychain rather than in a repository.

**This repository is the marketplace**, rather than a small public one holding
only the plugin. `.claude-plugin/marketplace.json` at the root is what `/plugin
marketplace add Simitless/Platform` fetches. The repository goes public at
release; a marketplace clone of it costs ~5 MB packed, which is nothing against
the "large repositories time out" case the plugin documentation warns about.
What one repository buys is that the plugin cannot drift from the API it
documents — the commit that changes an endpoint changes the skill that promises
it, and one gate covers both. `simitless.com/claude-plugin.json` is a second
catalogue for anybody who would rather paste a URL; a URL-added marketplace
downloads *only* that JSON, so it names this repository as a `git-subdir`
source rather than using the relative path the root catalogue uses. Two files
that can disagree, so a spec asserts they agree on name, plugin list and
version. The one shape that would work *before* the repository opens is an
`archive` source — a zip served from the same domain — and it is not built,
because nothing is being announced yet.

**Two things were wrong, and neither was visible by reading:**

- **The skill's frontmatter never parsed.** The description is one long
  sentence containing `code: a Simitless app…`, and a plain YAML scalar cannot
  hold `": "`. The parser gave up and the skill loaded with **empty metadata** —
  every field silently dropped. A skill with no description is a skill no model
  ever reaches for, which is the single thing it exists to do, and it had been
  that way since the day it was written. It is a folded block scalar (`>-`) now,
  byte-identical once parsed, and the gate parses it with a real YAML parser
  rather than trusting the eye.
- **An MCP server declared inline in `plugin.json` is ignored.** The
  documentation offers `.mcp.json` "or inline"; only the file is read. Inline,
  the plugin installs, looks complete, and has no tools.

Both came from *installing* it rather than validating it — `claude plugin
details` prints a component inventory, and a component that was silently not
picked up is only visible there. The MCP wiring was then proved by pointing the
same manifest at the local build and watching it connect; the shipped `npx -y
@simitless/mcp-server` form waits on that package reaching npm, which is the
one ordering constraint in the whole thing.

## B38 — the guest hand-over link ✅ shipped (2026-08-10)

The last manual step in B37's flow. An agent building for somebody with no
account could create a guest (`sign-in/anonymous`) and build in it — but the
session lands in the agent's process, so the app sat in an account the person
could not open. The workaround was to ask *them* to click "Just try it" and
paste back a token, which is a lot to ask of somebody who has not seen the
product yet.

**It is not a sign-in link, and that was the design decision.** Redeeming moves
the guest's workspaces onto the account of whoever redeems it, *after* they sign
in or sign up as themselves. A leaked sign-in link costs an account; a leaked
claim costs an app an agent built moments ago, holding nothing but what the
agent put in it. These URLs travel through chat transcripts and clipboard
history, so the blast radius is the whole argument. The nearest existing thing
is an invitation, and the table follows it — token, expiry, who redeemed it and
when.

Four boundaries, each a test:

- **only a guest can be handed over**, checked at minting *and* redemption
  (`is_anonymous` can change in between — the guest may claim their own account
  in a browser while the link sits unopened). A real account minting one would
  be an account-takeover primitive wearing a convenience feature's name;
- **only a real account can receive one** — handing a throwaway to a throwaway
  leaves somebody one step further from owning anything;
- **single use**, and 24 hours;
- **redeeming needs a session.** The link is a grant, not a credential.

The offer itself is readable with no session — workspace names and nothing else
— because a person who must sign up to discover what they are signing up for
will not. The page opens the sign-up form rather than sign-in, since its whole
audience is people without an account; that is `AuthForm`'s new `initialMode`,
so there is still exactly one sign-up form in the product.

## B37 — Building apps from somebody else's LLM ✅ P1 shipped (2026-08-09)

A distribution idea rather than a feature: the moment worth winning is when
somebody asks their own assistant for "a tool to track X" and the assistant
reaches for a Next.js scaffold. A Simitless app is live in minutes with
accounts, validation, views and sharing already built; a generated codebase is
not an app until it has a schema, hosting, auth and a front end. The assistant
just has to know that.

So `build-with-simitless` is prose, not code — an agent skill anyone can drop
into `~/.claude/skills/` (it lives in `marketplace/plugins/simitless/skills/`,
where B39 publishes it from). Its **description is the product**: it is the
only part a model reads before deciding, so it names the *class of problem*
(internal tool, register, tracker, intake form, small CRM) rather than the
platform, and says out loud where code still wins — a public product, a custom
interface, real business logic. A skill that grabs every "build me an app" gets
uninstalled, and deserves to.

The body is the judgement call, the connect step, "ask the instance for its own
field vocabulary rather than assuming one", the design rules of thumb, and the
single `import` call. `references/app-definition.md` carries the format.

**Two live bugs fell out of writing it down**, both squarely in this path:

- **The MCP server refused every real id.** Eleven of its thirteen tools took
  `z.string().uuid()`, and ids here are typed ids (`ws_01k2m9…`) — so the MCP
  SDK rejected the arguments *before the tool ran*, on values the server itself
  had just returned. Only `list_workspaces`, `create_workspace` and
  `list_field_kinds` ever worked. Now `src/ids.ts`, with the pattern kept
  honest by its own test.
- **The build-with-AI prompt taught models a config the platform refuses.**
  `namedselect`/`multinamedselect` were hinted as `options: [{value,label}]`;
  the config schema is `z.array(z.string())` and the real form is
  `"value | label"`. Every AI-generated app containing a named select had a
  broken field. `ai.test.ts` now feeds every hint to the plugin it names.

`skill-build-with-simitless.spec.ts` walks the skill end to end over a
cookie-less bearer context — the auth header, every endpoint, the config shapes,
the id remapping, the cell envelope on the way out, and the refusal messages it
tells people to expect. Prose nobody executes rots.

**The business-logic clause was wrong on the first pass**, and it mattered: the
skill said "not for products with real business logic", which reads as *no
logic*. That is not what this platform is. Formulas (286 functions), `required`
/ `requiredIf` / `unique` / cross-field constraints enforced on every write
including the API, workflows (`entryCreated`, `entryUpdated`, `manual`,
`schedule` → `createEntry`, `updateEntry`, `webhook`, `ai`) and M57's guided
wizards cover most of what an internal tool means by rules. The skill now says
so and says the honest boundary instead — loops, real algorithms, three systems
in one transaction, an interface that *is* the product. A spec builds the
skill's own example (a required field, a formula, an `entryCreated` → create
automation, all inside one definition) and then makes the app run it; it also
pinned down two shapes that are easy to get backwards — a trigger carries its
settings flat, an action nests them under `config` — and corrected the skill's
claim that a rejected record answers 400 when it answers **422**.

**Publishable, not published.** `packages/mcp-server` now builds to `dist/`,
carries a shebang, a `files` list, a README, a licence and a `prepublishOnly`;
`pnpm pack` gives a 5.9 kB tarball of seven files, and the built binary answers
`tools/list` over stdio with the id pattern in its schema. `pnpm publish` from
that directory is the remaining step, and it needs a human with the credentials.

**`packages/plugin-sdk` is packaged the same way** (2026-08-10), because it is
the other half of the same distribution story: the MCP server is how an agent
*uses* an instance, the SDK is how somebody *extends* one. Two things about it
were not obvious, and both are written down in
[PUBLISHING.md](PUBLISHING.md):

- **The package has to be two module graphs at once.** This repo resolves
  `@simitless/plugin-sdk` straight to `src/*.ts` — that is why an edit to a
  contract is immediately visible to all 53 plugins with no build step — and a
  published tarball has to point at `dist/*.js` instead. A
  `publishConfig.exports` block swaps them at pack time. That is a **pnpm**
  feature: `npm publish` ignores it and would upload a package whose `exports`
  name a TypeScript file that `files` does not even ship. Hence `pnpm publish`,
  and hence a check on the packed `package.json` rather than the source one.
- **The sources now spell their own relative imports `./cell.js`.** Node
  insists on the extension and the repo's bundler resolution never did, so the
  omission was invisible until the emitted JS ran outside a bundler.
  TypeScript resolves `./cell.js` back to `cell.ts`, so one spelling serves
  both, and 31 specifiers were rewritten. The proof is `node -e 'import(...)'`
  against each built entry point — a missing extension typechecks clean and
  throws there.

React stays an optional peer, so a server-only plugin never pulls it in, and
`jsx: "react-jsx"` means a consumer needs no JSX toolchain to use `HelpTip` or
`DisplayZone`.

**The README is the landing page, so its example is compiled, not proof-read.**
It was wrong on the first pass — `definePlugin` requires a `version` the
example omitted, so the first thing anybody pasted would not have built.
`readme.test.ts` extracts the ```ts block, points its import at the sources
beside it, and runs `tsc` over it; the guard was verified by putting the bug
back. Same rule as the skill spec: prose about an API that nobody executes
rots. Neither package README links to GitHub any more either, because this
repository is private and a 404 reads as an abandoned project.

**Two corrections from the "can it work without an account" question**
(2026-08-10), both now locked by specs:

- **Look for a workspace before making one.** The skill said "if a workspace
  does not exist yet, create one", which an agent reads as *create one*. A
  workspace is what this platform bills and organises by, so an app per
  workspace is a bill and a mess. It now lists first, reuses the obvious
  candidate, asks when there are several, and names the organisation rather
  than the app when it does have to create one.
- **A guest account can do the whole thing**, and that is worth saying: `POST
  /api/auth/sign-in/anonymous` (no email, no password) yields a session that can
  mint a personal token, own a workspace and import an app — the legacy
  work-now-sign-up-later flow, reachable by an agent. `onLinkAccount` already
  moves the workspaces when the guest signs up.

  **But the agent must not create that guest itself.** The session belongs to
  whoever holds the cookie, so an agent that signs *itself* in owns an app the
  person cannot open — their browser is a stranger to it, and there is no
  hand-off. The skill therefore asks the user to click "Just try it" and paste a
  token, which puts the app in their own session where the **Claim your
  account** panel can convert it.

**The hand-off is built** — as B38 below, and *not* as the sign-in link this
paragraph originally imagined. See that section for why the safer shape was also
the simpler one.

**What P1 still does not do:** it cannot make an assistant recommend a skill
nobody installed. Reaching those people is distribution — the npm publish above,
and the skill in a marketplace — not writing. The marketplace is **B39**, built;
the npm publish is the remaining human step, and it gates the plugin's MCP half.
The "extensive local testing" that step was waiting on happened on 2026-08-10:
both packages were published to a local Verdaccio registry and consumed as a
stranger would — the SDK compiled and ran an out-of-repo addon against the
published tarball, and `npx -y @simitless/mcp-server`, resolved cold from that
registry, built and read back an app over MCP against a live instance. No
product bugs; [PUBLISHING.md](PUBLISHING.md) §dress rehearsal has the detail.

## B36 — Simitless v1 importer ✅ P1 shipped (2026-08-09)

The win-back mechanic [COMMERCIAL.md](COMMERCIAL.md) §2bis names. A returning
v1 customer is a testimonial with a ten-year story, and the thing standing
between them and one was that their app lived in a Meteor/Mongo database this
platform cannot read.

**It was small, because the two models are nearly the same shape** — this
platform was ported from that one. A legacy `Type` is a node in a tree that is
either a table or a field, which is exactly our `types` row, and the 46 live
field codes in `tools/systemfields.js` are 46 of the 56 kind names our plugins
register, character for character. `legacyImport.test.ts` asserts that identity
against the live registry rather than trusting it, so a rename says which code
lost its home instead of an importer quietly turning somebody's column into
text.

Three places the models genuinely differ, and those are the whole of the work:

1. **The parent link points the other way.** v1 kept a sub-table's records as
   an array of ids *on the parent record*; we keep `parent_id` on the child. The
   conversion reads those arrays, writes the link the other way round, and drops
   the array — which would otherwise be a field-shaped value in a record with no
   such field.
2. **A table's `as` was its display.** `as: 'kanbanlist'` meant "this table
   shows as a kanban list". We put that on a perspective, so it becomes one
   default perspective; a table that displayed as a `table` gets none, because
   that is already the default. v1's `namedlink` — a one-record sub-table with
   an auto title and url — becomes a `panel`, which is what it behaved as; our
   own `namedlink` is a *field*, and mapping the table onto it would have
   rewritten the structure.
3. **Values are keyed by storage key here**, and the keys are issued at insert
   time. So the converter keys by field id and the route translates after the
   insert, reading the keys back rather than recomputing them — a second copy of
   the numbering rule would drift the day the first one changes.

Everything else is the existing machinery: one id map over types *and* records,
applied in a single string-level pass (the discipline backup restore uses,
because a relation value, a `displayFields` list and a formula all mention ids),
then `insertAppFromDefinition`, then batched entry inserts and
`rebuildEntryLinks`.

**What P1 does not carry, and says so.** Attachments — the bytes are in the
zip's `files/`, and putting them into workspace storage is P2 — and references
to v1 *user* accounts, which name accounts in a database this deployment does
not have; carrying the string would produce a relation pointing at nobody, which
reads downstream as corruption rather than as an import boundary. Also counted:
option labels on the select kinds that cannot hold a label apart from the stored
value, relations to records outside the export, sub-records whose parent was not
exported, and records for a table the structure never described. Every one of
them is a line in the import report, on screen, with a count. A partial import
nobody was told about is discovered months later by somebody who has already
thrown the old system away.

Also open for P2: perspectives, print models, workflows, landings and graphs are
in `structure.json` and are not read yet — v1 workflows were human-guided
wizards (see M57) rather than automations, so they map onto M57 rather than M45.

## Legacy-review backlog (B13–B28, 2026-07 source review) — all closed

Smaller gaps from [LEGACY-COVERAGE.md](LEGACY-COVERAGE.md); each cites its
legacy spec files. Every one of them shipped; the entries below are kept
because each says what its own piece of work decided, and several were
larger on inspection than the one-line gap suggested.

- ~~**B13 — Media pipeline & preview**~~ — ✅ shipped: client-side image
  downscale (2500×1600 @ 0.75, legacy constants) + thumbnail upload wrapped
  around the shared `uploadFile` context (no plugin changes needed; gif/svg
  and failed pipelines pass through untouched); `thumb` stored beside the
  file meta, rendered in image cells, and **signed** like the main url for
  public viewers; full-screen preview overlay (image/PDF iframe/audio/
  video/Office Online embed/download card, Esc to close) opened by file
  cells via a `simitless:preview-file` DOM event so plugins never import
  app components. The P2 follow-up closed the two leftovers: the preview
  event optionally carries a `gallery` set — gallery views get a ⤢
  corner button opening the overlay over ALL their images, with ‹ ›
  buttons, a position counter and ←/→ keyboard navigation — and video
  uploads now capture a poster frame client-side (canvas, THUMB_SIZE
  JPEG, upload-never-fails posture) stored as the file's `thumb`; cells
  use it as the `<video poster>`, falling back to `preload="metadata"`.
  Legacy refs: `tools/uploadZone/client/uploadFile.js`,
  `lib/fileTools.js`, `components/client/filePreview.js`.
- ~~**B14 — Singleton views**~~ — ✅ shipped: `@simitless/view-singleton`
  registers `panel` (one record as a compact inline box) and `fullcontent`
  (one record fills the page like a document, first field as title). Both
  render the first record and *say so* when more exist (legacy hid that).
  View-kind lock test now 23 kinds.
- **B15 — Type/app option sweep** — ✅ closed 2026-08-08. Core shipped: the **per-type public
  create link** (legacy `linkcreate` / `?createRecord=<secret>`) — a
  server-minted secret URL (rotate/revoke in the schema panel) that lets
  anyone submit one kind of record through the full validation/quota/unique
  pipeline, attributed to nobody; public page at `/create/:ws/:secret`.
  **2026-08-03: audited against the actual legacy source** — the roadmap's
  own file citation was wrong (`editTypeDetails` is a Meteor *template*
  inside `appType.js`, not a file of its own; the app-flags source is
  `appEditMain.js`, not `appType.js`) — and every one of its ~43 remaining
  keys was catalogued (what it does, ported or not, and why). No
  access-control gap: the one real rights key (`override`) is already
  ported (`config.acl`, coarser — role threshold, not per-user — but not
  absent), and the chrome toggles below are legacy's own admitted
  non-security cosmetics ("hides the button; does not prevent a determined
  user"). **Shipped from the audit:** the 9 list/table chrome toggles
  (`noTitleMain`, `noSearch`, `noBulk`, `noViewSwitch`, `noColSelect`,
  `noRsltCount`, `noPageSize`, `noImportBtn`, `noExportBtn`) — each a
  `table.config` boolean, a checkbox in the schema panel, one conditional
  in `EntriesArea`/`EntriesTable`/`AppPage`. **2026-08-03 P2 — the popup
  record editor**, product-requested explicitly (it was one of the most-used
  legacy features, and the pitch holds up: opening a record no longer
  navigates away, so the list's filter/sort/search/scroll state never
  unmounts — mirrors legacy's own mechanism, a query-string mutation
  (`?entry=&mode=`) rather than a route change). `EntryPage.tsx`'s body was
  extracted into `EntryDetail.tsx`, shared by the full-page route and the
  new `EntryPopup.tsx` modal. Shipped: `openScreen` (extensible popup
  default / popup-only / full-screen-only, with the full-screen escape
  hatch inside the popup), `popMode` (combined / read-first / edit-only —
  "combined" is two plain buttons, not legacy's click-position split
  button), `popupWidth`, `noTitleMenu` (hides the whole title/button row)
  plus the finer `noTitleForm`/`noSaveBtn`/`noPrintBtn`/`noBtnLabel`/
  `mvDelBtn`, a new record **footer** (`noNavFoot`/`noCreateFoot`/
  `noCopyFoot`/`noFootCopyright`) with a genuinely new **duplicate-record**
  feature (`noCopyFoot` — shallow field copy, matching legacy's own
  `bulkEditable` scope), and `noBacklinkDisplay`. A deliberate scope
  boundary: sub-tables nested inside a record (whether popup or full-page)
  never open their own nested popup — popup-in-popup was cut to keep the
  URL-param mechanism from colliding with itself; they fall back to plain
  navigation regardless of `openScreen`. `popup-editor.spec.ts` covers the
  headline claim (search state survives a popup edit) plus duplicate and
  the full-screen bypass. **2026-08-03 P3 — guest capture** shipped
  (legacy `openAccessIntersticial` → `guestsGainAccess` → `Prospects`):
  the open app's config (existing `collectUserData` key, now with UI, plus
  the new `addToWorkspace`) drives an interstitial asking a visitor for
  name/email/phone before the data routes serve anything — required
  fields block, optional ones don't. Every submit records a row in the
  new control-plane `prospects` table (lead capture for the owner, listed
  in the Public-access settings), returns a signed 90-day token
  (HMAC, same secret/shape as signed file URLs) the client remembers per
  app, and — with `addToWorkspace` on — adds a signed-in visitor to the
  workspace as a **viewer** (legacy granted the workspace default role;
  viewer is the conservative equivalent, and a fully anonymous visitor
  first gets an anonymous account, same flow as the template launcher).
  Deviation from legacy noted in code: the capture only fills a *blank*
  account name, never overwrites one. `guest-capture.spec.ts` covers the
  gate, validation, lead row, membership, and the browser interstitial.
  **2026-08-03 P4 — sub-table-as-tab** shipped (legacy `tab` on a type +
  `?tab=` deep link): a sub-table's config gains a "show as a tab on the
  parent record" checkbox; flagged sub-tables leave `EntryDetail`'s
  stacked flow for a shared tab bar (only the active one renders — the
  others don't even query), with the active tab deep-linked via `?tab=`
  on the full-page record (local state inside the popup, which owns its
  own query params). `subtable-tabs.spec.ts` covers the split, switching,
  and the deep link. **2026-08-03 P5 — inline editing** shipped, two
  modes on the table surface: **inline cell editing** (legacy
  `inlineedit`, a per-field opt-in in the field editor — click a cell,
  edit in place, Enter/blur commits, Escape cancels, unchanged drafts
  never PATCH; withheld from read-only and calculated fields) and the
  **accordion inline form** (new, product-requested): the record's FULL
  form — every field, not just visible columns — unfolding between rows
  via a per-row "Form" toggle, reusing `EntryFormPanel` with field locks
  intact. Both ride the existing partial-PATCH semantics ("only the field
  ids present in `data` are changed"), so a cell commit is a one-field
  patch. `inline-editing.spec.ts` covers commit/cancel and the accordion
  round-trip. **`displc` shipped** — a field-driven display colour, the label's sibling.
  `config.displayColorField` names a colour field; `displayColorOf` in the
  plugin SDK reads it off the record, so "the colour of a record" means one
  thing in a folder tile, a kanban card and a calendar event rather than each
  view inventing a lookup. The folder view tints its tile border with it, which
  is what legacy did (`style="border-color: {{record.displc}}"`).

  **Resolved on read, not stored.** Legacy denormalised the colour onto every
  record and recomputed it on write, and then could not make the recompute
  propagate — the commented-out block in `updateDisplayColor` is that attempt,
  abandoned, with a `TODO see if this is necessary to propagate`. Deriving it
  when the record is drawn has no such problem: nothing goes stale because
  nothing is stored, and changing the field changes the colour on the next
  render.

  **Per-option colours shipped 2026-08-07** — the half deliberately deferred
  above. A dedicated colour field is the honest primitive, and nobody
  maintains one: what people actually colour records by is where the record is
  in a process, which is why legacy put a colour picker beside each option.
  Selects now carry `config.optionColors`, a `{ storedValue: "#rrggbb" }` map,
  and the record-colour picker offers any field that has one alongside the
  `color` fields.

  Three decisions worth keeping. The palette sits **beside** `options` rather
  than inside the option lines — `namedselect` already parses those as
  `value | label`, and a third delimiter is how a label ends up with a colour
  in it. It is keyed by the value a record **stores**, which is the option
  string for most kinds and the position for `indexselect`, so the SDK's
  `fieldValueColor` resolves a record's colour without knowing anything about
  select fields — it dispatches on the *shape* of the config, not on a list of
  kinds, and a future field type that maps values to colours is picked up
  without the SDK or the schema panel learning its name. And a value with no
  colour still renders as **plain text**: a field whose palette is empty looks
  exactly as it did, rather than every select in the product growing a grey
  pill.

  The YIQ contrast rule (legacy `tools/contrastColor.js`) moved from the web
  app's brand palette into the SDK, since a plugin drawing a coloured chip
  needs the same verdict the palette gives — two contrast rules in one product
  means the same swatch gets white text in one place and black in another.

  **Both remaining items shipped 2026-08-08, and B15 is closed.**

  **Direct access — scan or type a code, open the record** (legacy `?dt=`).
  What it adds over the list's own search is the *absence* of steps: no field
  to pick, no operator, no result list. **Exact match, never partial**, because
  a scan that half-matched and opened the wrong asset is worse than one that
  found nothing — the person acts on what opens. Which fields count as a code
  is **derived from the schema, not configured**: the identifier kinds
  (`barcode`, `identitext`, `identicode`) plus anything the maker declared
  `unique`, since `unique` already promises at most one record per value, which
  is precisely the promise a lookup rests on. A maker who has declared their SKU
  unique should not have to declare it scannable as well.

  The toolbar box is a plain text input, and that is not a compromise: the
  scanners used on a warehouse floor are keyboard wedges that type the code and
  press Enter, so a focused input *is* the integration. Camera scanning stays in
  the barcode field, where the zxing dependency already lives — a viewfinder in
  every table toolbar would ship a camera stack to the whole product for the
  minority case. The reader's own access decides what can be found: an
  admin-read type answers 403, and row-level ownership means somebody's own-rows
  view gets "no match" for a code belonging to somebody else's record, which is
  the same answer a non-existent code gets and is meant to be.

  **Helper fields** — hold a value, show nothing. The working parts of a
  calculation: a subtotal a formula needs, a code an import carries, a flag a
  workflow sets. Off the form, out of the column list; every formula, export,
  API read and workflow that used the field goes on working, because none of
  those is the screen.

  **It is not a permission, and the distinction matters more than the
  feature.** The value is still in every response and every export — hiding is
  tidying, not secrecy. What withholds a value from a reader is
  `config.acl.read`, enforced server-side by `scrubEntryData`. A maker who ticks
  this expecting the other has hidden nothing, so the schema editor's help says
  exactly that, and the e2e spec asserts the value is *still there* through the
  API rather than only that it left the screen — a test that checked the hiding
  alone would let the misunderstanding ship. `isHelperField` lives in the plugin
  SDK because a view renders fields too: stopping at the app boundary would mean
  a helper absent from the form and present on somebody's kanban card.
  **The spike is done, and the answer was yes:** formula evaluation bypassed
  field ACL entirely. Authoring a formula needs `schema.edit`, an *admin*
  capability, while `acl.read` may name `owner` — so an admin could read any
  owner-only column by pointing `{{thatField}}` at it, and `formula-trace`
  handed it over even more directly, having documented that it skips ACL
  scrubbing "because schema editors are admins". Fixed by making a derived
  value inherit the strictest `acl.read` of everything it reads, transitively
  and at read time so stored formulas are covered too (`effectiveReadAcl`,
  `formula-acl.spec.ts`). **Not worth porting:** the fixed-grid form-layout cosmetics
  (`notitle`, `noicon`, `nogreen`, `noframe`, `noPad`, `forceWidth`, …),
  which have no host layout to attach to today. Legacy's `market` flag
  itself is superseded — see the new **B29 — Marketplace** below, built as
  a real (if larger-scoped) feature rather than ported as a flag.
- ~~**B16 — Brand-colour theming**~~ — ✅ shipped: `appColorsDefinition.js` +
  `contrastColor.js` ported (`apps/web/src/appColors.ts`, Chromath replaced
  with ~60 lines of colour math, YIQ-175 contrast rule kept) — one brand
  colour → 65 CSS custom properties with the **legacy variable names**, so
  old custom CSS keeps working; scoped to `.app-brand` on the app, open and
  portal pages, with a small set of accent overrides so the app visibly
  wears its colour. Unit-tested (palette shape, contrast rule, step
  monotonicity).
- ~~**B17 — Perspective depth**~~ — ✅ shipped: the display-kind override
  already rode `perspective.viewKind`; added the legacy `?ppv=` deep link —
  applying a perspective writes it to the URL (shareable), and a `?ppv=`
  link is honoured on load, beating the table default.
- ~~**B18 — Bulk actions II**~~ — ✅ shipped: bulk doc-template render (one
  printable page, page break per record, cap 200 — the legacy bulk
  print/PDF) and client-side CSV of the selection, both in the bulk bar.
  Select-all-matching shipped in the P2 follow-up: with the whole page
  selected a banner offers "select all N matching" — `idsOnly=1` on the
  entries list returns every matching id (same filters/search/row-ACL,
  capped at 2,000) to drive the id-based bulk actions (delete / set field
  / email); client-side helpers that need row data (CSV, mail-app links)
  hide rather than silently cover a subset, and doc links keep their
  200-record server cap. Webmail deep links also shipped (legacy
  `defaultEmailButtons`, modernised to Gmail/Outlook/Yahoo compose URLs;
  recipients in bcc) — as is mail-via-app-SMTP (legacy `mailOpenOwnSmtp`),
  never previously called out here. **2026-08-03: closed the one real gap
  a legacy-source audit found** — legacy's "filter view to selection"
  (`event_toggleFilterInSelected`) had no trace anywhere in the new
  codebase; `docs/LEGACY-COVERAGE.md`'s unconditional ✅ on bulk actions was
  too generous by exactly this one action. Added a "Show only selected"
  toggle to the bulk bar, reusing the same id-list filter `idsOnly`/M62
  P2's issue-filter already proved server-side — no new server code, only
  the client wiring. `bulk-filter-to-selection.spec.ts` covers the toggle
  and its interaction with clearing the selection. **Not closed by this:**
  legacy's other bulk action, stats over just the selection — the general
  per-field Stats panel already exists (shipped separately) but reads its
  own `filterTree`-based query in `EntriesArea`, independent of the
  selection state that lives inside `EntriesTable`; "filter to selection"
  narrows what the *table* shows, not what Stats computes over. Wiring
  Stats to the live selection is a small, separate follow-up, not a
  byproduct of this toggle. **2026-08-07: that follow-up shipped**, by
  moving the selection rather than by teaching Stats to reach down for it.
  `selected` now lives in `EntriesArea`, above both the table and whichever
  view plugin is drawing the records — see "the selection lift" below.
- ~~**B19 — Import wizard II**~~ — ✅ shipped: per-column converter
  settings (comma-decimal numbers incl. thousands separators, D/M/Y and
  M/D/Y dates → ISO, custom list separators) applied before the plugin
  deserializers; nested-table import with a **parent column** (matched by
  parent display label or raw id, unresolved rows become row errors) or
  one searched parent for the whole file. Legacy ref: `data/dataImport/`.
- ~~**B20 — Search-hit highlighting**~~ — ✅ shipped: query tokens
  highlighted (<mark>) in the ⌘K palette results; prefix token matching
  mirrors the tsvector search (legacy's English-only Snowball stemming
  deliberately dropped). Legacy ref: `tools/client/highlightSearch.js`.
- ~~**B21 — Position tracking**~~ — ✅ shipped. In-form slice: geo inputs
  get a 📍 track toggle (10s–5min interval, high-accuracy, visible
  errors) while the form is open. Background centrale (P2 follow-up): a
  record page's geo field gets "🛰 track in background" — a module-level
  singleton keeps updating THAT record's field at the chosen interval
  (30s–15min) across SPA navigation, with a floating pill (reopen the
  record / fix count / last time / stop), best-effort wake lock,
  reload-resume via localStorage, self-stop after 3 consecutive update
  failures, and a hard stop on sign-out. Legacy ref:
  `tools/client/trackingCentrale/`.
- ~~**B22 — Account surface**~~ — ✅ shipped: active-sessions screen
  (device label, IP, sign-in time; per-session revoke + "sign out all
  others", via Better Auth's core session endpoints); avatar with the
  legacy chain upload → Gravatar (`d=404`, SHA-256) → initials-on-colour,
  stored as a small inline data URI in `users.image` (no storage driver
  needed) and shown in member lists; secondary emails (control migration
  0018) with mailed verification links, resend, remove, and
  promote-to-primary (addresses swap; password login follows the
  primary). Login *with* a secondary address is deliberately out — one
  login identity, verified alternates. Legacy refs: `user/`,
  `tools/client/avatar/`.
- ~~**B23 — Retention & hygiene crons**~~ — ✅ shipped: daily retention
  sweep (04:22, the legacy hour), OFF by default, opt-in via
  `HISTORY_RETENTION_DAYS` (entry-history snapshots; legacy kept 180d) and
  `ACTIONS_RETENTION_DAYS` (activity log). Pruning removes the hash
  chain's oldest links — documented as a deliberate operator choice.
  Dormant-account cycle shipped in the P2 follow-up (04:52 sweep, OFF by
  default): after `DORMANT_ACCOUNT_DAYS` without activity (freshest of
  account update / session touch) a warning email is sent — flag set only
  after a successful send — then deletion `DORMANT_DELETE_GRACE_DAYS`
  later via the ordinary account-deletion path (last owners of shared
  workspaces are skipped, never forced). Signing back in clears the mark;
  `undeletable` accounts (control migration 0020, admin "Protected"
  checkbox) are never swept. Legacy refs: `db/server/crons`,
  `security/accounts/server/usersAutoDeletion.js`.
- ~~**B24 — Notification depth**~~ — ✅ shipped: `severity`
  (info/success/critical, control migration 0017) with bell accents;
  same-day dedup (legacy `tooOften`: identical unread user+kind+title
  today → skipped, reading re-arms); email only when the recipient has no
  live socket (the bell already shows it) except criticals, which always
  email; invitation **merge-on-reinvite** (pending invite updated — new
  role/token/expiry — instead of stacking duplicates with live stale
  tokens). Legacy refs: `workflow/notifications/`, `security/invitations`.
- ~~**B25 — Public-page SEO & legal**~~ — ✅ shipped. The SPA has no SSR,
  so scrapers get server HTML: Caddy routes `/robots.txt`, `/sitemap.xml`
  and — for link-preview bot user agents — the public page paths to the
  server's meta pages (title/description/canonical/hreflang/OG/Twitter/
  JSON-LD + readable fallback body); browsers keep the SPA, which sets the
  same head tags client-side for JS-running crawlers. The sitemap lists
  every open app across all data databases (per content language when M58
  langs are set). URL language schema implemented as decided (2026-07-26):
  private routes never carry a locale; public routes (`/welcome`,
  `/p/:token`, `/open/…`, `/create/…`, `/portal/…`) accept an optional
  leading locale segment — it selects the language, is stripped before
  routing, and locale-less URLs stay valid and detect. Canonical/hreflang
  only ever point at explicit-locale variants (locale-less = x-default).
  Auto T&C (legacy `app/legal`): `/open/…/legal` composes operator,
  access modality, data licence and external terms live from the app;
  linked from the public page footer. The licence *compat* matrix
  (mperm/compat/pperm) shipped in the follow-up chunk: ported to
  `licences.ts` (`canRelicense`/`relicenseWarning`, unit-tested against
  the catalogue) and surfaced as a warning when a table's licence
  override would relicense app-licensed data. Still open: per-record
  sitemap entries. Legacy refs: `tools/seoBuilder.js`,
  `db/server/sitemap`, `app/legal`, `app/licence/licences.js`.
- ~~**B26 — Ops niceties**~~ — ✅ shipped: unexpected 5xx errors are
  recorded (control migration 0019) and browsable in /admin with stack
  traces + clear; webhook calls across every data plane get their own
  /admin table (status/error per call, clear); the shell polls the
  server's build identity (`/api/health` version+sha) every 5 min and
  shows an "update available" banner on change — hidden tabs reload
  themselves after a random ≤5 min stagger, visible tabs are never
  forced. Legacy ref: `tools/deployDate/`.
- **B27 — User-authored landing pages** — legacy let a *maker* publish a
  landing page for their own app (sections, a live chart embed, publish
  toggle). Distinct from M32, which shipped the **platform's** landing and
  template catalogue; this one is per-app marketing by the app's owner, and
  pairs naturally with M49 custom domains and the M44 `WidgetPlugin` work
  (a landing section is a widget). Legacy refs: `sell/landing`,
  `app/client/views/`.

  **P1 shipped (2026-08-07) — and it was smaller than the entry suggests,
  because M60 had already built the hard part and left it unreachable.**
  Reading the code before building found that the three named pieces already
  existed: sections and prose are a notebook page, the live chart embed is
  M60 P2's embed node, and the publish toggle is `page_shares` + `GET
  /public/page/:token` + the `page.share` capability — all shipped, all
  tested. What did not exist was **any way to reach them**: nothing in the web
  app minted a share, and no route rendered one. The capability, the routes
  and their tests described a feature nobody could use.

  So P1 is the reader and the control, not a new subsystem: a `Publish` panel
  on the page screen, and `/p/page/:token` — under `/p/` beside the
  perspective share because it is the same kind of thing, an unguessable token
  that *is* the grant.

  **Embeds are iframes onto the embedded thing's own public share**, not
  markup concatenated into the page body. That keeps one public boundary
  rather than two: a page embed and an iframe a maker pastes into their own
  site are the same mechanism, already built (`?embed=1`), and already the
  thing M60 P2's composition rule was written against — an embed draws live
  data only if it is published in its own right. An embed with no token draws
  **nothing**, silently: the author may have unpublished the view since
  writing the page, and telling a visitor that something they cannot see
  exists is worse than showing them the prose around it.

  The body is split into prose and embeds by a pure function
  (`apps/web/src/publishedPage.ts`, unit-tested) rather than rewritten in
  place — the prose is inserted as HTML because it is sanitised server-side on
  save, and building an embed's markup by string concatenation into that same
  HTML would put a token inside a string nobody is checking any more.

  **P2 shipped (2026-08-07): the landing.** `config.landingPageId` names one
  page as the app's front door, served at `/open/:ws/:app` with **no token** —
  which is what makes it a landing rather than a shared document. It rides M49
  custom domains for free, since a verified domain already resolves to that
  app.

  Three deliberate choices, each of which a reasonable person could have made
  the other way:

  - **Not gated on `open`.** A private app can still have a public shopfront —
    in fact that is the commonest case: the marketing page is public, the data
    behind it is not.
  - **Not gated on the passphrase.** The landing is where a maker *explains*
    that there is a passphrase; putting it behind the passphrase leaves
    nowhere to say so.
  - **Neither widens anything**, which is what makes the first two safe. A
    visitor gets the prose the maker wrote plus embeds of views published in
    their own right — the same `loadPublicPage` the token route uses, extracted
    so the two doors cannot drift. Nominating a page publishes that page and
    nothing else.

  The landing renders *before* the passphrase gate and offers "Open the app →":
  a front door, not a wall. The id is stored on the app rather than a flag on
  the page because "which page is the front door" is a property of the app —
  exactly one page holds it, and asking the app is how you find out without
  reading every page. It is not validated as a live page id at write time: an
  app definition travels through exports, templates and backups where ids are
  remapped, and a config that refused to import because a page did not exist
  yet would be worse than one that names nothing. The public route resolves it
  and 404s — the same answer an app that never had a landing gives.
- **B28 — Portal social login (M48 P3)** — ✅ shipped (2026-08-08). OAuth
  sign-in for *portal end-users*; self-host maker SSO stays B6.

  **It was small, because the hard part was already built.** A social sign-in
  produces a session and nothing else — no workspace membership, no portal
  grant — and "signed in but with no grant" is exactly the state the magic link
  introduced and `/claim` already resolves. So this is a provider config, a
  button, and a redirect back to the portal page; arriving holding a session is
  all a new sign-in method has to do.

  **Credentials are deployment-wide, not per app**, and that is the design
  rather than a shortcut. A per-app client id would mean every maker
  registering their own OAuth application with the provider, proving a domain,
  and handing this platform a client secret to store — a large ask and a
  secret-custody problem, bought for a consent screen that says their name
  instead of the operator's. One client per deployment is what a hosted
  platform normally is, and a self-hoster registering their own is the same two
  variables.

  **What is actually tested is what counts as configured.** Not "does OAuth
  work" — Better Auth's job — but that a *half*-set pair offers nothing: a
  client id pasted in while somebody goes to fetch the secret must leave the
  portal looking exactly as it did. `configuredSocialProviders` is a pure
  function of the environment for that reason, and a deployment that has not
  asked for any of this gets `social: []` and no buttons.

  An OAuth provider has already proved the address it hands over, so those
  accounts are trusted for linking — which matters because the portal's data
  routes gate on a verified email, and a user who has just proved who they are
  to Google should not then be sent hunting for a confirmation mail.
- **B29 — Marketplace** — ✅ shipped (2026-08-03), product-requested
  explicitly over the smaller options this could have stayed. Legacy's
  `market` flag was thin: a self-serve per-app toggle plus a static
  `/market` directory page linking straight to the live app — no
  moderation, no install/clone step. Built the real thing instead of
  porting the flag — publish/discover/**install**, free (no payments;
  legacy's own monetization, `showSale`/Stripe Connect, was a separate,
  explicitly "experimental" staff-gated system anyway, and billing already
  lives behind the documented closed-repo boundary — see
  `LEGACY-COVERAGE.md`'s commercial-capabilities row). New control-plane
  table `marketplace_listings` (one per source app; `definition` is a
  snapshot, refreshed on republish — installing never touches the source
  app or its data). Install reuses the M21 template-instantiation pipeline
  (`remapDefinition` + `insertAppFromDefinition`) directly — the hard part
  (cloning an app definition into another workspace, every id remapped)
  already existed and needed no changes. Public routes (`GET
  /marketplace/listings`, `/marketplace/listings/:id` — the latter shaped
  by the same `templatePreview` module the template catalogue uses, so a
  listing shows real tables/fields before installing) need no auth;
  publish/unpublish is gated on the source app (`app.edit`, same as any
  other app-settings change); install is gated on the target workspace
  (`workspace.createApp`, same as creating an app or instantiating a
  template). Web: a public gallery + listing page (`/marketplace`,
  `/marketplace/:id`, forked from `TemplatesPage`/`TemplateDemoPage`'s
  shape — `useMarketplaceLauncher` mirrors `useTemplateLauncher`, including
  the anonymous-guest "try it free" flow) and a publish/republish/unpublish
  panel in the app's settings drawer. `marketplace.spec.ts` covers the full
  loop against a real server — publish, anonymous browse (a genuinely
  unauthenticated request context, not just an unchecked auth header),
  install into a second workspace (asserting the installed field id is
  freshly remapped, not copied verbatim), install-count increment,
  unpublish, and that a workspace outsider is refused (403) rather than
  silently allowed to publish someone else's app.

- ~~**B30 — Per-field display options sweep**~~ — ✅ shipped: the live
  `opts.*` keys as per-kind config + ConfigEditor + renderer, re-read
  from legacy source first (the audit's key list had drifted — e.g.
  "height" is `blockH`, "truelabel" is `valTrue`). Ported: boolean
  `trueLabel`/`falseLabel` (through `toText`, so exports and labels say
  "Paid"/"Outstanding" too), rating `icon` (legacy's ten glyphs as
  unicode), datetime `relative` (countdown phrasing via
  Intl.RelativeTimeFormat) + a new one-click "now" button with `hideNow`,
  select `hideDefault` (+ the "(default)" marker it hides), textblock
  `rows` (blockH), image `previewHeight` (imgH/imgW pair, one px value),
  tags `maxTagLength` (maxchar) beside the existing `maxTags`, number
  `step`, relation `fullPath` ("Order 1042 | Line 3" labels, one
  ACL-checked parent hop server-side — legacy showfullLink), calendar
  `openAtRecent` (opts.recent, user navigation always wins), gallery
  `hideDetails`, identifier `barcode` (CODE128; legacy default-on
  `nobar` inverted to opt-in since existing fields render text).
  **Sequential identifiers**: `sequence`/`start`/`pad`/`prefix`/
  `perParent` on identicode/identitext replace `globalIncr` (perParent
  off = global) and make `numIncr`'s emergent zero-padded format
  declarative; allocation is an atomic per-(field, scope) counter upsert
  in one `field_counters` table per workspace schema, wired through all
  seven create paths (API, open, portal, create-links, import, workflow
  engine, connector sync), so it fixes legacy's duplicate-under-
  concurrency and reissue-after-delete bugs; counters drop with the
  field. Deliberately NOT ported (dead or broken in legacy source —
  full reasons in LEGACY-COVERAGE.md §"Deliberately not ported"):
  `opts.columns` (inert since a data migration; B15's chrome toggles
  supersede), checkbox `theme` / toggle `visual` (selectors were bound
  to the wrong key and never reflected state), `inlineAct` (no-op on
  latlngmap even in legacy), voting/cumulvote icon defaults (never
  read), and the alphanumeric odometer (`upIncr` — four distinct bugs
  in alphaIncrement.js; prefix+pad covers the real uses). Number
  `valMin`/`valMax` already exist as `min`/`max` with real server
  enforcement; slider min/max/step already existed. **Correction
  (2026-08-04):** `hideTZ` was first filed here as "timezone-naive by
  design" — wrong; it sat on top of legacy's UTC-instant storage +
  zone-aware display, which is a real gap → **B35**. **Follow-up
  shipped (same PR):** immediate client-side validation — the server's
  `validateEntryData` moved into the plugin SDK and now also runs in
  the browser (form fields flag min/max/pattern/plugin-rule problems
  as the user types, `required` checked on the Save click, the inline
  cell editor refuses to commit an invalid draft and says why); the
  server's 422 stays the authority, its per-field messages already
  rendered under the inputs.
- ~~**B31 — Graph series mechanics**~~ — ✅ shipped, after a source
  re-read that corrected the audit line in four places: legacy series
  were N *independent* (x, y) field pairs (its renderer formatted every
  series against series[0]'s x anyway); the ≤10 cap covered 4 of 6
  chart types (pie/discreteBar capped at 1) and was UI-only (the server
  method accepted an eleventh); there was **no aggregation at all** —
  raw point plotting, one point per row, empties dropped; and the nvd3
  renderer was dead code in the final snapshot (dependency absent,
  draw call commented out). Shipped: **x/y series mode** on the graph
  widget — one x field (numeric or date/datetime; legacy accidentally
  excluded datetime) vs up to ten numeric y fields, raw points
  x-ascending with per-series empty-drop, rendered as
  line/area/bar/scatter with a legend and a time axis when x is
  temporal; **per-widget filters** on BOTH modes (the entries list's
  flat {fieldId, op, value} shape through the same schema + translate
  engine — legacy's whole graph doc was a saved search); **sort/limit
  on grouped mode** (by key or value, default 50 buckets, cap 200);
  the ≤10 cap enforced **server-side**; and the stats endpoint's bare
  `::numeric` cast replaced with `numericExpr`'s regex guard (one
  dirty value degraded a widget to a 500). Point cap 1000/5000 —
  legacy's 200k bound existed to feed a client-side renderer and its
  three "cache modes" (permanently stale snapshots in
  `graphseries.values`, no refresh path) existed to avoid re-fetching
  those 200k rows; server-side querying makes both moot. Grouped
  aggregation mode (which legacy never had) stays the default.
  Deliberately not ported: per-series independent x (superseded by the
  shared-x adaptation legacy's own renderer implied), the snapshot
  cache modes, and the 6-step standalone graph wizard (graphs are
  dashboard widgets here; a standalone graph page can return with
  M60-style embeds if wanted).
- **B32 — Small-parity basket** (2026-08-03 audit; each item small).
  **P1 shipped — direct manipulation + the dead-config fix:**
  - *Kanban drag-between-columns*, plus ←/→ on a focused card as the
    keyboard equivalent (a drag with no keyboard path is a feature only
    some people get). The written value matches the group field's own
    type, so a checkbox-grouped board stores `true`, not `"true"`.
  - *Orderlist drag-reorder*, with a focusable ⠿ handle and ↑/↓. Offered
    only when the table has a manual-order field — without somewhere to
    store the order, a rearranged list springs back on the next read,
    which is worse than no dragging. Backed by a new atomic endpoint,
    `POST …/types/:typeId/reorder`, which renumbers the ids it is given
    1…N in one transaction (moving one row shifts the ones it passed —
    legacy used a single `$inc` for the same reason) and leaves rows
    outside the request alone, so it is safe from a filtered or paged
    view. Read-only fields, field ACLs, type write-ACLs and row-level
    ownership all refuse a drag exactly as they refuse a form save.
  - *SDK*: `ViewProps.onPatch` (write a field without opening the form —
    what direct manipulation is) and `ViewContext.reorder`.
  - *`passphraseSensitive` dead config* — **removed, and the behaviour it
    promised built properly.** It could never have worked where it lived:
    the passphrase is stored *hashed*, so case-sensitivity has to be
    decided when the hash is computed, while the flag sat in a config bag
    editable independently of it. Open-app passphrases are now compared
    trimmed and case-folded — a soft gate read out to guests must survive
    a phone's auto-capitalisation and a paste's trailing space — with the
    raw hash still tried first so every passphrase set before the change
    keeps working. If case-sensitive passphrases are ever wanted, the
    choice must travel WITH the hash (a prefix on the stored value).

  **P2 shipped — contextual help everyone can reach.** `HelpTip`
  (`packages/plugin-sdk/src/HelpTip.tsx`, exported from
  `@simitless/plugin-sdk/client`) is legacy's ❔ popover back: a
  focusable button with a visible glyph, opened by click/tap/Enter/Space,
  hover *previews* it for mouse users (the immediacy a `title` gave them)
  while click *pins* it, Escape closes and returns focus, and the panel is
  announced as a `role="note"`. Escape is bound in the *capture* phase and
  stops there, because help always sits on top of something that also
  closes on Escape — a drawer, a popup, a menu — and asking what a setting
  means must not throw away the form you were filling in. It replaces
  native `title` attributes,
  which lose the help for most of the people it was written for: **touch
  has no hover**, keyboards get nothing on focus, screen readers treat it
  inconsistently, and nothing on screen says help exists at all. The ❔
  always sits *beside* its `<label>`, never inside — inside, every click
  for help would flip the checkbox.

  It lives in the **plugin SDK**, not in the app, because a plugin's
  field-config editor renders *inside* the schema panel next to the app's
  own settings: help that stopped at the package boundary would leave one
  half of the same form explaining itself and the other half silent. (The
  two importer plugins that only ever imported types from
  `/client` gained a `jsx` compiler option as a result — the honest cost
  of the client entry point now shipping a component.)

  **The sweep is done**: every explanatory `title` is now a ❔ — the
  field-editor settings (read-only, indexing, inline edit, translatable),
  SchemaPanel's connector/webhook match fields, sync schedule, importer
  number and list parsing, value pattern, portal visibility, record label
  and public create link; CredentialsPanel's rate limit and rotation
  strategy; WizardFlowchart's silent steps and step fields; WizardsSection's
  cancel; ImportPanel's per-column converters and parent record;
  DocTemplatesPanel's `#each`; EntryDetail's background tracking;
  EntryFormPanel's read-only marker; AdminPage's protected accounts; and
  fourteen plugin field/view settings (identifier ×5, datetime ×2, files,
  number, relation, select, tags, calendar, gallery).

  What deliberately stays a `title`: names on icon-only buttons (the title
  *is* the accessible name there), and the sentence some text buttons carry
  on top of their own visible label — "Quick edit", "Show only selected",
  "Cancel run" already say what they do, and a ❔ beside every button in a
  toolbar would be noise where a ❔ beside every *setting* is help. The line
  is teaching versus naming: a checkbox called "read-only" needs a sentence
  to be usable, a button called "Quick edit" does not.

  **Still open:** nothing. B32 is closed.

  **Also shipped:** the **folder view**, as legacy actually had it. It had been
  registered in `@simitless/view-tree` as the same hierarchy component with a 📁
  for an icon — the right name on a different feature. Legacy's `folder.html`
  renders a `tiled-wall` of **one card per record**, each showing that record's
  file: an image thumbnail when the file is an image, and a format icon
  otherwise (`FileTools.getIcon`). There is no child expansion anywhere in it.
  So it moves to `@simitless/view-gallery`, which is where tiled walls are
  built, and `view-tree` keeps `tree`, which genuinely is a hierarchy. The
  view-kind lock still counts 23 — the kind did not change, only what it does.

  Clicking the picture opens B13's preview overlay with **the whole folder as
  the browsable set**, so ←/→ walk it — legacy's `siblingNav=files`, and the
  thing a file browser exists for. Clicking the caption opens the record: two
  targets, two intentions, which is what legacy's two handlers
  (`event_openPreviews` / `event_openRecordDetailsPopup`) did.

  The format icon is picked off the **extension first, MIME second**, because a
  browser hands back `application/octet-stream` for precisely the formats
  somebody most wants to recognise at a glance. The file field defaults to the
  first one on the table (legacy `type.auto.file`) and falls back to it when a
  configured field has since been deleted — a stale id must not blank the wall.

  **Not ported, recorded rather than left to be rediscovered:** legacy's bulk
  create-by-upload (drop many files, get one record each) and the per-tile
  bulk-select checkbox. `ViewProps` gives a view neither a create affordance nor
  a selection API — the same SDK gap the discussion composer hit — and the
  per-record border colour wanted B15's `displc`, which has since shipped —
  the tiles read it now, from a colour field or a select's option colours.

  **Also shipped:** **discussion in-thread attachments.** Legacy rendered a
  message's file inline (`filePreview inline=true`); this view drew only the
  body, so a photo attached to a message was invisible unless you opened the
  record — the data was there and the view simply did not say so. Attachment
  fields now render inside the message, using the field's own Cell, which means
  B13's preview overlay, video posters and the B30 `previewHeight` all come for
  free rather than being reimplemented here.

  **Unset means all of them**, deliberately: a file already on a message should
  be visible without anybody configuring the view first — that is what legacy
  did (it auto-detected the type's file field) and it is the bug being fixed, a
  view that silently hides data until configured being the same failure in new
  clothes. So an explicit empty list differs from an absent one, and the config
  editor writes the full list on every change rather than leaving it absent.

  **Not ported, and worth recording:** legacy's composer upload zone (with its
  destination selector when a type had several image fields). `ViewProps` gives
  a view no create affordance to hang one on, so messages are still written
  through the ordinary record form. That is an SDK gap, not a discussion-view
  one, and inventing a view-local composer would have put a second way to
  create records beside the one every other view uses.

  **Also shipped:** the **perf archive** (legacy `recordPageTimeStats`), which
  finishes the live-ops row. A beacon after load reports what the browser
  measured — TTFB, DNS, response, DOM complete, load complete, plus
  `navigator.connection` — and the admin screen reads those rows as **p50/p75/
  p95 per route, slowest first**. Legacy listed the raw rows, which answers no
  question anybody has: "is it slow" is a percentile question, and a mean hides
  precisely the tail people complain about.

  Two things it does that legacy did not. **The path is reduced to a route
  pattern before storage** — `/w/:id/a/:id`, never the ids. Legacy stored the
  last URL on the session document beside the IP and user agent, which turned
  every page load into a record of one person's browsing; percentiles need none
  of that, and the masking rule fails *safe* (mask anything unrecognised) rather
  than fails open (mask only what matches a known id format). And **the beacon
  is unauthenticated**, because public share pages are exactly the ones whose
  slowness costs somebody a visitor — so everything about that endpoint is
  bounded: closed shape, a ceiling on every number, per-IP limit, and a
  malformed body gets 202-and-discarded rather than an error page a browser
  could not act on anyway.

  A mark of **0 means "not reached", never "instant"** — every navigation-timing
  mark is 0 before the event that sets it, so a beacon sent mid-load would
  report a 0 ms page and drag every percentile down. Caught by the unit test
  rather than in production; `span()` had the rule and the raw marks did not.

  Retention defaults **on** here (`TIMINGS_RETENTION_DAYS`, 90) where the other
  two retention sweeps default off: this table grows with traffic rather than
  with the platform, which makes "keep forever" a decision nobody makes on
  purpose.

  **Also shipped:** the **live-ops screens** — server status and sessions.

  *Server status* ports legacy's `tools/serverstats/` (cpu/memory/uptime/
  loadavg/versions) and corrects the thing that port would otherwise inherit:
  legacy read `os.totalmem()` and reported the **host's** memory, which was
  right for a VM and is wrong for a container, where the process is killed at
  the cgroup limit instead. The cgroup limit wins wherever one is readable —
  v2's `memory.max`, then v1's `memory.limit_in_bytes` — and the response names
  which source it used, because a percentage is meaningless without knowing its
  denominator. cgroup **v1 writes a sentinel near 2^63 for "no limit"**, a
  perfectly valid number that would report an 8-exabyte ceiling; only the "must
  be below the host's own memory" rule catches it, and the container this was
  written in reports exactly that, which is how it was found. CPU utilization
  is a delta against the previous call rather than legacy's background sampler
  torn down on a timer — same answer, no timer, and "since you last asked" is
  what a polling screen wants. Load average stays host-wide and says so: a
  container genuinely cannot measure its own.

  *Sessions* splits what legacy could not. There, a DDP connection **was** the
  session, so one number meant both. Here they are separate facts — an open
  websocket (the app is on a screen) and an unexpired row in `sessions`
  (somebody is signed in, tab open or not) — so the screen reports connections,
  connected users, multi-device users, signed-in, and the difference between the
  last two: signed in but away. That last count did not exist in legacy and is
  the one most worth having.

  *And the admin surface became testable at all.* `ADMIN_EMAILS` was unset in
  the e2e server, so every admin screen was covered only by its own 403 —
  `ops.spec.ts` said as much. One fixed address is now a platform admin, which
  leaves every other spec (random addresses) a non-admin and their refusal
  assertions intact.

  **Also shipped:** the **white-label flags**, which finish this row's legacy
  chrome set. `nobread`/`nofoot` had already come across as
  `hideBreadcrumbs`/`hideFooter`; `greyhead` is now `greyHeader` (the app
  header without its brand tint — the colour still drives the rest of the
  palette, since a header that reads better plain is not a request to give up
  the colour everywhere), and `wl` is now `whiteLabel`, dropping the platform
  attribution from an app's public pages. That is the app-level counterpart of
  `noFootCopyright`, which B15 already shipped at record level, which is why
  it sits in the open repo: it is attribution, not resale. **Reselling apps
  under your own brand stays commercial** (`workspace.selling`, `products`).
  Only `whiteLabel` crosses into the public bundle — an app's other config is
  nobody's business out there, and a test holds that line.

  **Also shipped:** the **account-activity panel**. The `user_actions` log
  already existed and only platform admins could read it, which is backwards
  for the person it is about — "was that me?" is a question you ask about
  your own account, and it belongs beside the session list B22 already
  offers. `GET /api/me/activity` returns strictly own rows, newest first,
  named with the workspace they happened in (left-joined, so an action
  outlives the workspace it happened in rather than vanishing with it).
  Worth knowing for whoever reads the panel: it is only ever as complete as
  `logAction`'s call sites. **2026-08-07 closed the largest hole in them.**
  Building an app left no trace at all: `entry.created` was recorded, so the
  panel could show a hundred rows added to a table nobody appeared to have
  made, in an app nobody appeared to have created, in a workspace that seemed
  to have always been there. Now `workspace.created`, `app.created` and the
  schema lifecycle are logged too.

  Two decisions inside that. **Schema events are named per node kind** —
  `table.created`, `page.created`, `field.created` — because one route creates
  all three and the panel prints the kind verbatim; "type.created" tells the
  person asking "was that me?" nothing. The mapping is `schemaActionKind` in
  `modules/audit.ts`, unit-tested, so the create and delete call sites cannot
  drift into naming the same node differently. And **deletions are logged
  alongside creations**, carrying the node's `name` read *before* the delete —
  a log that only grows is not an audit trail, and after the row is gone there
  is nothing left to resolve the id against.

  Not logged, and deliberately: the Title and Body fields an M60 page
  container gets for free. Nobody asked for them, and attributing them to
  whoever made the page would put work in their activity list they never did.
  Schema *edits* stay with the per-app config history, which records a
  digest-diffable version rather than a line of prose.

  **Also shipped:** the **in-app feedback widget and the exit-feedback
  prompt** (legacy `sendFeedbackEmail`, usersecurity.js:159). One route,
  `POST /api/feedback`, behind two doors: a header control that sends the
  current path along with the message, and an optional "why are you
  leaving?" note in the account Danger zone. The exit note goes *before*
  the deletion, because afterwards there is no session to send it with, and
  its failure is swallowed on purpose — somebody who has asked to leave must
  leave, whatever the mail server thinks. Recipients come from
  `FEEDBACK_EMAIL`, falling back to `ADMIN_EMAILS`; with neither set the
  route refuses with a clear error rather than accepting the message and
  dropping it. Bounded at 10 an hour per account, so one person cannot bury
  the operators' inbox.

  **Shipped since:** the aggregate **`/invitations` screen**. An invitation
  used to be reachable only through the token link in the notification
  announcing it, so clearing the notification stranded a perfectly valid
  invitation with nowhere to look it up and no way to refuse it. The screen
  lists everything waiting on the account — matched against the sign-in
  address *and* B22's verified secondary addresses, never unverified ones,
  or adding somebody else's address would list their invitations — and
  offers Decline beside Accept. Declining is a state on the invitation
  (`declined_at`), so the inviter stops seeing it as pending and can tell
  refusal from inattention; re-inviting the address clears it, or a single
  "no thanks" would lock that address out for good.

  **Also shipped:** **notification replies + a full notifications page.**
  The bell is for glancing — a handful of recent lines — so anything older
  had nowhere to live, and somebody who had clearly written *to* you could
  not be answered. `/notifications` holds the history, filters to unread,
  and carries the reply box. Notifications now record `from_user_id`, and
  its presence is what makes one repliable: a quota alert or a failed
  workflow has no author, so no box appears rather than the UI
  special-casing it. A reply threads onto what it answers (`reply_to_id`)
  and is exempt from the same-day dedup — that guard exists to stop a chatty
  workflow repeating itself, and applied to a person writing twice it would
  silently swallow the second message.
- ~~**B33 — SaaS consent & terms acceptance**~~ — ✅ shipped (#206):
  required T&C + privacy checkbox at signup, **versioned consent
  records** in `terms_acceptances` (one row per user+version, kept as
  the evidence trail), a one-click re-acceptance banner when
  `TERMS_VERSION` is bumped (anonymous guests exempt until they claim
  their account), and built-in `/terms` + `/privacy` pages that
  `PLATFORM_TERMS_URL` / `PLATFORM_PRIVACY_URL` override with an
  operator's real documents (B25's legal surface covers per-*app* terms
  only). A
  cookie banner is NOT currently required — the open build ships no
  client-side trackers (legacy ran Hotjar/Matomo/Meteor APM; new Sentry
  is server-side) — but if client analytics return, route that through
  this consent surface (Matomo can run cookieless; Hotjar cannot).
- ~~**B34 — User display & accessibility preferences**~~ — ✅ shipped.
  Legacy only ever *commented out* these prefs (dbschema.js USER block;
  the date-format `<select>` and "Themes" dropdown sit disabled in
  userpreference.html with a "DO NOT USE FOR NOW" warning) — so there
  was nothing to port, only an intent to build properly. All three keys
  live in B35's `users.display_prefs`, beside the zone.

  **Date format, from `Intl` parts rather than templates.** Legacy
  sketched six string templates (`dd/mm/yyyy` and friends); read as
  *intent* those are two questions — which order the fields go in, and
  whether the month is digits or a name — so that is what the setting
  asks. `formatDate` formats with `Intl`, then rearranges the parts, so
  a Japanese or Arabic reader keeps their own numerals, separators and
  month names while the *order* is the one they chose. Porting the
  templates literally would have hard-coded Latin digits and Western
  separators into every date the app renders.

  *And it declines when rearranging would lie.* A locale's literals are
  not always separators: Japanese with a written month gives
  `2026年8月04日`, where the marks are **suffixes bound to the field
  before them**. Reordering around them yields `04年8月2026日` — the day
  labelled as a year. That shape is identified by a literal *after the
  last field* together with disagreeing literals between fields; there
  the locale keeps its order and only the month style applies. Ignoring
  a preference is a poor outcome; rendering a date that says something
  false is a worse one. (The first rule tried was simply "every
  separator must match", which also declined en-US's `Aug 04, 2026` —
  space then comma-space, both real punctuation — and so silently
  ignored the setting for the app's most common locale. A date already
  in the requested order is likewise left alone rather than rebuilt,
  which is what keeps that comma.)

  **Contrast and text size follow the account, not the device** — unlike
  light/dark, which stays in `localStorage` because a bright office and
  a dark bedroom are genuinely different places to want different
  things. These two are not tastes: they are what somebody needs in
  order to read the screen, and that need does not change when they pick
  up a different laptop. Both default to "auto", which defers to
  `prefers-contrast` and the browser's own font size — somebody who has
  already told their OS what they need is not asked again.

  *The flash, and the mirror that prevents it.* Account preferences
  arrive one or two frames after first paint. For most settings a brief
  wrong value is invisible; for these it is the entire problem — a flash
  of small, low-contrast text aimed at precisely the people who set the
  preference because they cannot read that. So every applied value is
  mirrored into `localStorage` and re-applied synchronously before React
  mounts. The account stays the source of truth; the mirror only decides
  the first frame.

  *Text size scales the root font size*, a multiplier on `100%` rather
  than a pixel value: `100%` is whatever the reader already told their
  browser, so a 24px default keeps its 24px and gets this on top —
  hard-coding `16px × 1.15` would have quietly overridden an
  accessibility setting they had already found. Tailwind's scale is
  entirely `rem`, so one variable moves text, padding, gaps and control
  heights together. That only holds if *everything* is `rem`, which
  meant converting the sizes that weren't: avatar and entity-icon
  dimensions (set from JS, so px) and eight absolute `text-[Npx]`
  classes that would otherwise have stayed put while the text around
  them grew.

  **Reaching every date.** The format is a React context, for the reason
  B35's zone is one: a date can be rendered by a table cell, a detail
  panel, a kanban card, a calendar day or a plugin nobody here wrote,
  and a format threaded through each call site is a format half of them
  will miss. The table's Created/Modified columns follow it too — they
  are real dates the app renders, not chrome exempt from the setting.

  **Merge semantics, said out loud.** `display_prefs` is shared with
  B35's zone and the route merges rather than replaces, so a write that
  never mentions the zone cannot erase it. The cost is that *omitting* a
  key is not the same as clearing it, so returning a setting to "auto"
  sends an explicit `null`. Legacy's "screenreader mode" toggle is
  deliberately superseded: the modern approach is the semantic-HTML/ARIA
  work the accessibility pass already invested in, not a separate mode.
- ~~**B35 — UTC-instant datetime storage & zone-aware display**~~ — ✅
  **P1 shipped.** `datetime` and `startend` store a fixed-width UTC
  instant (`2026-08-04T12:00:00.000Z`); `date` and `time` stay zone-less,
  because a birthday has no timezone and shifting one is how you land a
  day early west of UTC.

  **Reading is tolerant, writing is strict.** The value schema still
  accepts the old naive form, because `toText` returns `""` for a value
  that fails it — tightening the schema alone would blank every
  un-migrated row rather than merely refuse the next write. `normalize`
  converts naive → instant on the way in (idempotent, so API clients
  written against the old shape keep working), and `validate` holds
  writes to the instant form once it has.

  **Zone conversion is hand-written on `Intl`**
  (`packages/plugin-sdk/src/zone.ts`) — the platform ships no date
  library and `Temporal` is not in Node 22. The two DST days are decided
  explicitly rather than falling out of the arithmetic: a spring-forward
  gap resolves *forward* (02:30 reads back as 03:30, what `moment.tz`
  did and therefore what legacy stored), and a fall-back overlap takes
  the *first* of the two readings (matching moment and Luxon).

  **Precedence, resolved in one place** (`useFieldZone`): the field's
  pinned zone, then the view's chosen zone, then the reader's own. The
  zone travels by React context, not as a prop — every surface showing a
  datetime renders a field `Cell`, and threading it through each
  separately is how a column ends up showing two zones at once. The 🌐
  switcher is a labelled `<select>` rather than legacy's click-to-open
  popover: same interaction, keyboard-reachable, and the zone you are
  reading in is *visible* instead of hidden behind a button. Ephemeral,
  as legacy had it. `hideTZ` keeps its legacy meaning; the **per-field
  pinned zone** is the setting legacy users kept asking `hideTZ` to be
  and it wasn't (hiding the switcher left everyone reading in their own
  zone, hiding the control without settling the question).

  **Recurrence steps the wall clock**, not the instant: "every day at
  09:00" stays 09:00 through a DST change instead of drifting an hour,
  so the interval between two occurrences is 23 or 25 hours where the
  calendar says it should be.

  **Migration `0033`** converts stored naive values, interpreting them in
  `simitless.legacy_datetime_zone` (unset = UTC = the identity
  transform, the only default that cannot silently move somebody's
  data — see OPERATIONS.md). It re-implements `wallToInstant` in
  PL/pgSQL rather than using Postgres's `AT TIME ZONE`, which resolves
  the repeated hour to the *second* occurrence where the application
  resolves it to the first; a migration that quietly disagreed with the
  runtime would make the "same wall clock, same instant, everywhere"
  guarantee false in the one place nobody would look. Asserted in
  `datetimeMigration.test.ts` against a real Postgres, which is why the
  `checks` CI job now has one.

  **Server-side rendering** (exports, record emails, doc templates,
  search index, kind conversion) all goes through `toText`, so it uses
  the field's pinned zone or UTC — never the host's `TZ`, which is a
  deployment accident. Renderings carry their offset
  (`2026-08-04 14:00 +02:00`): unambiguous, and `deserialize` takes it
  back unchanged.

  _(Corrected 2026-11-29, #402: the search index was never among these. It
  is a generated column over the stored JSON, so it holds the UTC instant's
  text. B139 has what search does with a day now.)_

  Two legacy bugs did **not** need porting-and-fixing because the port
  never had them: the calendar's fetch-window/display-zone disagreement
  (this calendar filters client-side over already-fetched entries, so
  there is no fetch window), and the `date` off-by-one in the cell
  renderer (already `${value}T00:00`) — though `date`'s `deserialize`
  did still round-trip through `toISOString`, and that is fixed.

  **P2 shipped — the zone reaches the query, not just the rendering.**

  *Zone-aware filtering.* "Entries on 2026-08-04" is a question about a
  calendar, and a calendar belongs to somebody. A day named against a
  `datetime` column now expands to that day's half-open instant range in
  the effective zone, so Sydney's 4th and Los Angeles's 4th select
  different rows — as they should. `eq` on a bare day previously matched
  **nothing** (a ten-character operand against a twenty-four-character
  value, and equally broken before B35 against the naive form); the range
  operators worked but cut the day at UTC midnight. `gt "the 4th"` now
  means after the *whole* of it. Bounds are the same fixed-width strings
  the column stores, so it stays a text range scan and the expression
  index still serves it — which is what storing instants fixed-width
  bought.

  *Getting the zone there.* An `X-Time-Zone` header on the web client's
  one `request` wrapper, so no route has to remember it; the switcher
  writes to it, so switching to Tokyo re-asks the question rather than
  only re-rendering the answer. Fallback chain, resolved in one place
  (`requestZone.ts`): field pin → request header → workspace default →
  UTC. Never the host's `TZ`.

  *A security line inside that chain.* A filter that **scopes what
  someone may see** — a portal access rule, a published perspective's
  saved filters — is resolved by `resolveScopeZone`, which ignores the
  header. Those filters are the maker's rule, not the viewer's question,
  and the viewer controls the header: given "only records dated before
  today", a request claiming a far-eastern zone moves the boundary and
  returns rows the rule was written to withhold. Small window, but it is
  a client deciding the bounds of its own authorization.

  *Workspace default zone* in `workspaces.settings.defaultZone`,
  validated at the write so a typo is refused once rather than ignored
  on every query, and cache-invalidated on change.

  *Per-user preference* in a new `users.display_prefs` JSONB — named for
  the category, not for its first occupant, so **B34**'s date format,
  high-contrast theme and text size become keys here instead of a second
  competing bag. Remembering is an explicit ☆ rather than a side effect
  of switching: someone checking a deadline in Tokyo has not moved to
  Tokyo. Absent means "follow this device", which is deliberately not the
  same as storing today's zone — a person who travels should travel with
  the app.

  **P3 shipped — grouping, and spans.**

  *Grouping a datetime* now groups by a calendar bucket (day, month or
  year) read in the effective zone, chosen per widget. The P2 note above
  said this "buckets on the stored instant's UTC day", which was too
  kind: it grouped on the **raw stored string**, distinct per
  millisecond, so a hundred meetings gave a hundred buckets of one and
  the chart was a picket fence. That was true before B35 too — the naive
  form was distinct per minute — so instants did not cause it; they are
  what makes it fixable, because there is now a well-defined moment to
  round down. The truncation happens *after* converting into the zone, so
  23:30Z on the 4th falls under the 5th for a reader in Paris and the 4th
  for one in New York. Guarded like `numericExpr`: a row whose value is
  not an instant becomes NULL and joins the "—" bucket instead of taking
  the dashboard down with a failed cast.

  *An event span is filterable by date*, which it was not — `startend`
  declared only empty/notEmpty because `data->>key` is the JSON object's
  text and comparing that to a date is meaningless. Reaching one level in
  gives two instants, and the question a period actually answers is
  **overlap**: "what is on Tuesday" returns the three-day workshop
  running through it, not only what begins that morning. `gt`/`lt` mean
  the whole span has cleared the day. A comparison against something that
  is not a date is now refused rather than silently building
  `data->>key > 'urgent'` and returning whatever JSON text sorted above
  it.

  **Still open:** nothing in B35. `date` and `time` remain zone-less by
  design, and sorting needs no zone (fixed-width instants sort
  chronologically as text, which is why the format was chosen).

  **Legacy, verified against source** (the analysis this was built from):
  every datetime write went
  `moment.tz(<wall clock>, <display zone>).toISOString()` — a UTC instant —
  and every render went `moment.tz(value, zone)` with the zone defaulting
  to the viewer's browser (`moment.tz.guess()`). A per-view globe button
  switched the display zone, ephemeral per template instance, with an
  amber warning when viewing a zone other than your own; `opts.hideTZ`
  hid that button, and `sameZones` compared zone *names*, so it warned
  about differences that weren't ones (now `sameClock`, which compares
  the offsets in force). Refs: datetime.js:16-99, startend.js:19-161,
  calendar.js:46-639, systemfields.js:557-744, dbschema.js:16.

## Typed identifiers everywhere (2026-07-27)

**Platform decision (2026-07-27): typed identifiers everywhere.** Every
entity id is a TypeID (`app_01h4…`: prefix + base32 UUIDv7) — chosen for
the API/MCP/LLM-first reality where ids cross context boundaries
constantly; done pre-launch while the switch was a mechanical change.
Contract, registry and rationale: [IDS.md](IDS.md). Strict — bare UUIDs
are not accepted (pre-launch, nothing to keep); the shape regex is
defined once in the plugin SDK. Secrets (`sim_` tokens,
share/create-link secrets) are a separate concept and keep their own
conventions.

## Component-audit backlog (2026-07-27) — all fourteen shipped

Suggestions from a full pass over the platform; unnumbered until promoted,
roughly priority-ordered. This heading did not exist until the 2026-08-23
split: the list sat unheaded inside the legacy-review section while the
roadmap's at-a-glance table promised a "section below" that no reader could
find.

**Agreed order (2026-07-27):** #9 rate limiting & abuse protection first
(✅ shipped — M32's public "try this template" button and M48's portal
sign-up both mint accounts from unauthenticated requests, so the guard
belonged with the doors we had just opened), then **#3 OpenAPI**, the
artifact the API/MCP/LLM story needs — in progress next.

1. ~~**Global search**~~ — ✅ shipped as **M42** (#45): cross-workspace
   `/api/search` (apps/tables by name, records via tsvector, scope/ACL
   aware) + ⌘K palette in the header.
2. ~~**Scheduled backups & one-click restore**~~ — ✅ shipped: nightly
   per-workspace snapshots (definitions + entries + files manifest, one
   zip to S3/`BACKUPS_DIR`), opt-in via `BACKUP_KEEP_DAILY`/`_WEEKLY`
   rotation, "back up now" + download + restore-as-new-app (full id
   remap incl. entries) in workspace settings, last-backup status in
   `/admin`. See OPERATIONS.md §Backups.
3. ~~**OpenAPI spec + docs**~~ — ✅ P1 shipped: `GET /api/openapi.json`
   serves an OpenAPI 3.1 document **derived from the routes the server
   actually serves** (an `onRoute` hook records every registration), so it
   cannot drift; path parameters carry the typed-id pattern of their entity,
   and a route can attach zod schemas (`zodBody`/`zodQuery`/`zodResponse`)
   which are converted natively by zod 4. Tests fail the build if a served
   route is missing from the document or a documented path no longer exists.
   ✅ P2 shipped: every route that reads a request body now declares it
   (64 of 64), so the document carries request detail and not just paths, and
   the higher-traffic endpoints carry a summary and a description. Several
   handlers that had been parsing an inline `z.object(...)` now share one
   named schema with the declaration, so the documented shape and the
   validated shape cannot diverge.

   ✅ **P3 shipped**: a rendered reference page, and `zodResponse` on the
   whole route surface `entries.ts` included — `Workspace`,
   `WorkspaceWithRole`, `Application`, `ApplicationListItem`, `Type` across
   `workspaces.ts`/`applications.ts`/`types.ts` (9 endpoints), plus every
   endpoint in `entries.ts` (12 more: the branching list endpoint, detail,
   create/update, history, backlinks, issues, lookup, restore, recalculate).
   The reference page is `GET /api/docs`: Swagger UI, its assets served from
   this app (`swagger-ui-dist`, mounted via the same `@fastify/static`
   already used for uploads) rather than a CDN, so the page works offline
   and never depends on a third party being up.

   `zodResponse` is purely descriptive (`modules/openapi.ts`'s own doc
   comment: "inert to Fastify" — nothing enforces it at runtime), so nothing
   else would catch the document drifting from what a handler actually
   returns. `openapi-response-shapes.spec.ts` closes that gap: it fetches
   the REAL response from every documented endpoint and parses it against
   the exact same schema the document publishes. Mutation-tested twice: an
   initial pass corrupted one field's type in `Workspace`, a follow-up pass
   corrupted `Cell`'s `error` field — each failed exactly the one test
   exercising it, with the real vs. expected shapes both in the failure
   message.

   `entries.ts` needed the design pass the first sweep deferred, for two
   reasons a mechanical repeat couldn't handle:
   - **The list endpoint has three response shapes**, chosen by query params
     (`idsOnly=1`, `resolve=refs`, or the bare-array default) rather than by
     status code — which is the only thing `zodResponse` can key on. The
     honest way to document "it's one of these" is `entriesListResponseSchema
     = z.union([...])`, not picking one shape and overclaiming the others.
   - **No zod schema existed yet for a `Cell`** (`{kind, value}`, the M62
     sweep's tagged wire format every field value carries). The OpenAPI
     document already renders a richer, per-kind discriminated union for
     this shape once every registered field type's own schemas are known at
     doc-build time (`modules/openapi.ts`'s `fieldTypeComponents`) — the new
     `cellSchema` in `@simitless/core` is deliberately the coarser structural
     shape every cell has in common regardless of kind, which is what a
     drift test can check without re-deriving 56 field kinds' value schemas
     a second time in a different form.
4. ~~**Inbound webhooks**~~ — ✅ shipped: a per-table secret URL
   (`POST /api/hooks/:workspaceId/:secret`) that external systems deliver
   JSON to. The maker maps incoming keys — dot-paths included, so nested
   third-party payloads need no reshaping — to field ids, and may name a
   **match field** so repeated deliveries update one record instead of
   piling up duplicates. Unmapped keys are ignored (a sender adding fields
   must not break the integration), every delivery is written to the webhook
   log next to the outbound calls, and rotating or revoking kills the URL.
5. ~~**Embeddable widgets**~~ — ✅ shipped, with one framing correction.
   Reading the two "public form" candidates before building found they
   aren't the same mechanism: `openSubmit` (open apps) has no dedicated
   page — it's a submit panel nested inside `OpenAppPage`'s full
   multi-table browsing UI, so iframing it would mean embedding that whole
   page just to expose one button. The per-table **create link**
   (`/create/:workspaceId/:secret`, `CreateLinkPage.tsx`) already IS the
   focused, chrome-free, single-purpose public form the item was actually
   asking for — a title, one form, a thank-you state, nothing else — so
   that's the target this shipped against, not `openSubmit`.
   Both `/p/:token` and `/create/:workspaceId/:secret` already rendered
   without the app shell (`router.tsx`'s `AuthedShell` strips chrome for
   every public-share route), so "embeddable" came down to three things:
   an `EmbedSnippet` component (copy-paste `<iframe>` code, next to the
   existing Copy/Revoke controls on both the perspective share block in
   `EntriesArea.tsx` and `CreateLinkControl` in `SchemaPanel.tsx`); a
   `?embed=1` flag both public pages read to drop their page-scale
   max-width/padding and (on the perspective page) the "Powered by
   Simitless" footer, neither of which belongs in a narrow iframe; and —
   the part that actually needed a design decision — a `frame-ancestors`
   policy. **None existed anywhere before this**: no `X-Frame-Options`, no
   CSP, on any route, including the authenticated app shell (confirmed by
   grep — the only CSP header anywhere is scoped to raw `/files/*` bytes).
   So this wasn't "punch a hole in an existing protection" — it's the
   first time clickjacking was addressed at all, and the honest fix is a
   default-deny with an explicit allow only where framing is now
   sanctioned: `docker/caddy/Caddyfile` sends `X-Frame-Options: DENY` +
   `frame-ancestors 'none'` on everything, `frame-ancestors *` only on
   `/p/*` and `/create/*` (locale-prefixed variants included, matching the
   existing `@linkbots` path list). This lives at the edge proxy because
   the SPA is one `index.html` for every client-side route — the API
   server never serves the document Caddy/nginx does, so it's the only
   layer that can tell these paths apart before the browser decides
   whether to render them in a frame. A deployment not using the provided
   Caddy config needs to replicate this itself — see
   [docs/OPERATIONS.md](OPERATIONS.md) §Embedding.
6. ~~**SSO for self-host**~~ — ✅ P1 shipped as B6 (section above): one
   env-configured OIDC provider per deployment, discovery-driven, proved by
   a real code exchange against an IdP double in e2e. Still later: SAML,
   per-workspace IdPs, SCIM provisioning.
7. ~~**Import from competitors**~~ — ✅ shipped, split across two SDK
   extension points once the shapes turned out not to match: Excel is a
   local file a browser can parse, exactly what M44 Phase 3's
   `ImporterPlugin` already existed for (`@simitless/importer-excel`,
   alongside CSV) — M36's AI mapping applies to it with zero code changes,
   confirming the "much easier" framing this entry predicted, but only for
   the file-based source. Airtable and Notion need a server-held API
   credential and paginate a remote API, which is `ConnectorPlugin` (M39)
   territory, not `ImporterPlugin` — see M39 P3 above for what that took
   (credential resolution had to be threaded into `syncConnector` first,
   since connector config is unencrypted and `fetchRows` never sees secrets
   directly).
8. ~~**Data-quality rules**~~ — ✅ shipped: unique constraints and regex
   validators (`config.unique`/`config.pattern`) were already server-side
   and enforced at every entry-write path since M53b (#57) — this entry was
   never struck through when that landed, which is a docs bug this line is
   fixing. `requiredIf` (an AND-list of same-record conditions) was ALSO
   already enforced server-side since M53b; what was genuinely missing was
   a maker-facing UI to build one — before this there was no way to set a
   `requiredIf` short of hand-crafting `config` JSON against the raw API.
   The schema editor now has a condition-builder (field/operator/value rows)
   next to the existing `pattern`/`unique` controls, and the field-list
   chip glyphs gained a `*?` marker to match `⭑`/`⁓`. Two small, real gaps
   turned up while re-reading the write paths for this: bulk-update
   (`POST .../entries/bulk-update`) validated but never unique-checked —
   now atomic like every other write, same advisory-lock pattern; and a
   kind conversion (M59) silently dropped `pattern`/`requiredIf` from its
   surviving-config allowlist alongside `required`/`unique`/`indexed` —
   both now survive a conversion like the rest of that list
   (`survivingConfig` in `convertKind.ts`). Deliberately not extended:
   M62 P2's issue scanner (`scanIssues`) does not retroactively surface a
   stored `unique`/`pattern`/`requiredIf` violation — it only re-runs each
   field-type plugin's own `validate`, the same boundary that already
   excludes plain `required` from that scan ("required is a separate rule
   the write path owns"). Extending the scan is a different, adjacent
   feature (post-hoc detection) from what this item asked for
   (write-time prevention).
9. ~~**Rate limiting / abuse protection**~~ — ✅ shipped: per-IP limits on
   account minting (sign-up / guest / magic link), workspace creation and
   the unauthenticated read surfaces, all on by default and Redis-shared
   across instances, returning 429 + `Retry-After`; `TRUST_PROXY` so the
   real client address is visible behind a proxy; and the workspace AI
   provider key encrypted at rest like every other stored secret. See
   OPERATIONS.md §Abuse protection.

   **Gap closed:** `routes/seo.ts` (`/robots.txt`, `/sitemap.xml`, the
   `/welcome`/`/templates`/`/open`/`/p`/`/create`/`/portal` bot meta pages,
   each with an optional `/:locale` prefix) is registered *without* the
   `/api` prefix so Caddy can route it straight to the server — which also
   put it outside the public-read hook's `path.startsWith("/api/...")`
   check entirely. `/sitemap.xml` scans every workspace's database on every
   hit; it was the single most expensive endpoint the server had, and the
   only one with no budget at all. `app.rateLimit.test.ts` proved the gap
   first (three new cases, red against the unmodified hook), then the hook
   gained a second, locale-stripping check for this un-prefixed surface,
   sharing the same "public-read" budget rather than a separate one.
   `/api/health` stays deliberately unlimited (infrastructure health checks
   must never be throttled); `/api/openapi.json` and `/api/meta/*` stay
   unlimited too (registry listings, not database reads).
10. ~~**PWA/offline shell**~~ — ✅ shipped: a web manifest (`display:
    standalone`, generated icons — the open build has no branded logo, see
    `Wordmark.tsx`, so these reuse its neutral "stacked records" mark) and a
    hand-written service worker (`apps/web/public/sw.js`) make the app
    installable with an offline-capable shell. Deliberately not a
    Workbox/`vite-plugin-pwa` setup: there's no build-time asset manifest to
    precache against here, so the SW caches the shell opportunistically as
    it's actually requested (network-first for navigations so a real deploy
    is never masked by a stale cache, cache-first for Vite's content-hashed
    `/assets/*`) rather than precaching a fixed list.

    **`/api/*` is deliberately never cached** — not an oversight, a read on
    the actual auth model: the client authenticates via a session cookie,
    never a header (`api.ts`'s `request()`), and the Cache Storage API keys
    purely by URL with no visibility into which cookie produced a cached
    response. On a shared device — guest/anonymous accounts make this a real
    flow here, not an edge case — caching workspace data would risk serving
    one signed-out user's data to whoever signs in next. Caching only the
    shell (identical for every visitor) sidesteps the risk instead of
    building a policy to manage it. Per-workspace offline data is a real
    follow-up, scoped out for the same reason the backlog item's own text
    scopes out CRDT: it needs its own design, not a rider on this one. Sign-out
    (both the main app and the portal) now also purges the Cache Storage API
    as hygiene, even though nothing sensitive lives there today.

    Also new: a `useOnlineStatus` hook + banner — the app had no network-status
    indicator at all before this. Covered by `tests/e2e/specs/pwa.spec.ts`
    (manifest served + linked, every declared icon resolves, banner
    appears/clears with `context.setOffline`); the service worker itself only
    registers in a production build (dev's unbundled-module-per-request model
    would fight a caching SW for no benefit dev needs), so `pnpm --filter
    @simitless/web build` was used to confirm `sw.js`/`manifest.webmanifest`/
    icons land at the dist root instead.
11. **Plugin marketplace / third-party plugin loading** — ✅ shipped as
    B42 P1+P2 (sections above): manifest format, sandbox policy and per-workspace
    registry for external **views**, loaded at runtime into a sandboxed
    iframe with a MessageChannel bridge; the server never executes plugin
    code, and server-side extension stays build-time as policy. **P2 shipped**
    (section above): declared writes from the frame, third-party editors for
    built-in field kinds, and a deployment-configured catalogue on top of
    install-by-URL. Nothing is left open here — server-side execution stays
    refused as policy rather than deferred.
12. **Realtime co-editing depth** — ✅ P1 shipped as B44 (section above):
    dirty-field merge saves, live draft reconciliation, and inline cells
    claiming the (record × field) lock at the click; multi-node bus fan-out
    then shipped as B45, the presence stack as B46, and the admin's "who is
    working" view with force-release as B47. Presence on the record screen
    shipped as B50, and B54 finished the line by making the record's stack
    say *where* each colleague is rather than only that they are here.
    Nothing is left open: cursor-level presence outside rich text stays
    refused as policy rather than deferred — B44 hands the field to one
    editor, so a caret would mark a spot its reader cannot type in. See B54.
13. **Enable the Biome linter** — ✅ the allow-list is now wide (2026-08-13):
    **114 rules**, up from 16, across correctness, suspicious, complexity,
    performance, security, style and a11y. The measurement that made it
    cheap: running the whole `recommended` preset as a probe found findings
    for **three rules only**, so almost everything in it was already at zero
    and could be adopted at once rather than one slice at a time.
    Four rules were tried and left OUT, each because it is not at zero and
    fixing it would trade something real for the rule:
    `noEmptyBlockStatements` (13 sites, and they are `.catch(() => {})` on
    fire-and-forget work where swallowing IS the behaviour — the fix is 13
    comments saying "yes, on purpose"), `noDelete` (`delete obj[key]` is not
    interchangeable with `= undefined` where a key must be ABSENT, which the
    touched-subset save and the form draft both rely on), `noArrayIndexKey`
    (18 sites, each needing a per-site judgement about what a stable key is,
    and several lists genuinely have no id), and `noNonNullAssertion` (19).
    One `noPrecisionLoss` site is suppressed at the line with its reason: it
    is the literal a real container reported, and rounding it would test a
    number nobody ever saw. The policy is an explicit
    allow-list, never the recommended preset: a rule goes into `biome.json`
    only once it is at zero, so `pnpm lint` in CI fails on new findings
    rather than reporting a standing backlog. Enabled so far: unused
    imports/variables/parameters, `noVoidTypeReturn`,
    `useExhaustiveDependencies`, `useJsxKeyInIterable`, `noImplicitAnyLet`,
    `noAssignInExpressions`, `noShadowRestrictedNames`,
    `useIterableCallbackReturn`, and — new — `noAutofocus`,
    `noLabelWithoutControl`, `noStaticElementInteractions`,
    `useKeyWithClickEvents`, `useMediaCaption`, `useSemanticElements`.

    ~~**76 accessibility errors**~~ — ✅ shipped. By the time this was picked
    up the live count had grown to 82 errors across the same six rules (the
    codebase moved on since the 76 snapshot was taken); all six are at zero
    and enabled above. This was real product work, not a mechanical
    satisfy-the-rule pass:
    - **`noAutofocus` (29→then-more)** — every instance was a field `Input`
      autofocusing when a cell/row genuinely just entered edit mode because
      the user asked for it (the one case autofocus is the right call, not
      a page-load focus-steal). Converted to a `useAutofocusRef` hook
      (`packages/plugin-sdk/src/client.ts`) — a ref + mount-only effect,
      the exact behavioural equivalent of the JSX attribute, just outside
      the rule's reach. Two call sites (`EntriesArea.tsx`'s inline
      perspective rename, `TemplateGallery.tsx`'s search box) turned out to
      be persistently-mounted components with an internal open/close
      toggle rather than a fresh mount per use, where the hook's mount-only
      semantics would silently never fire again after the first open — a
      plain memoized callback ref was used there instead. Caught by testing
      the actual UI, not by reading the diff.
    - **`useKeyWithClickEvents` / `noStaticElementInteractions`** — mostly
      one shape: a modal/menu backdrop that closes on click, and a content
      wrapper inside it that stops that click from bubbling. Both already
      have full keyboard equivalents elsewhere (Escape, an explicit close
      button, or — for menus — the real `<button>`s inside, whose native
      Enter/Space activation already bubbles the same as a mouse click) —
      documented, targeted suppressions rather than bolting on a redundant
      `role`/`onKeyDown`. The flowchart nodes (`WizardFlowchart.tsx`,
      `WorkflowFlowchart.tsx`) were a real bug, not just a lint gap: their
      move-up/move-down/remove controls were `role="button"` spans nested
      *inside* the row's own `<button>` — invalid HTML (a button can't
      contain another button) as well as unreachable by keyboard. Pulled
      into a shared `NodeHeaderRow` (`flowCanvasKit.tsx`) with the controls
      as real sibling `<button>`s. The formula builder's node-picker spans
      (`field-calculation/builder.tsx`) recurse into each other (a binary
      expression's operands are themselves clickable nodes), so they
      genuinely can't be `<button>`s either — kept `role="button"` with a
      real `onKeyDown`, and suppressed only `useSemanticElements`'
      `<button>` suggestion, which doesn't account for the nesting.
      `FilePreview.tsx`'s "Close preview" button turned out to have no
      `onClick` at all — a real dead button, found while reading the
      surrounding markup for the a11y pass, fixed alongside.
    - **`noLabelWithoutControl` (6)** — biome can't see through a
      plugin-provided `Input` component to know whether it renders one
      native control or several. First pass followed biome's own suggested
      fix (`<fieldset>`/`<legend>` in place of the wrapping `<label>`) — and
      shipped a real regression: a `<legend>` labels the *group*, not each
      control inside it, so both `getByLabel`-based e2e tests and most
      assistive tech stopped resolving these fields at all. Caught by
      running `wizards-ui.spec.ts`, not by the lint pass itself. Reverted to
      the wrapping `<label>` (correct for the common single-control case,
      no worse than before for the few multi-control ones) with a
      documented suppression explaining exactly this. Two sites
      (`AppSettingsPanel.tsx`/`SchemaPanel.tsx`'s licence picker,
      `field-relation/client.tsx`'s target-table picker) render exactly one
      native control every time, so those got the precise fix instead:
      `id`/`htmlFor` pairing (`useId()` where the component can mount more
      than once on a page).
    - **`useMediaCaption` (7)** — every instance is either a live camera
      viewfinder (`field-barcode`'s scanner — no audio track exists to
      caption) or playback of an arbitrary user-uploaded file
      (`FilePreview.tsx`, `field-files`, `view-media` — no captions track
      exists or could be authored for it here). Suppressed with that
      reasoning; a real captions feature is a distinct, unrequested
      product feature (letting uploaders attach a captions file), not an
      a11y bug in the player.
    - **`noNoninteractiveElementInteractions`** — left off, deliberately not
      part of the 6 enabled above. New in the Biome version this pass ran
      against; not in the original 76-error snapshot. Every remaining
      instance is either an `onError` image-fallback handler (a
      resource-load lifecycle callback, not a user interaction — a clear
      false positive for this rule) or the same backdrop/menu-wrapper click
      pattern already correctly suppressed under the other two click rules.
      Fires at "info" severity by default even in Biome's own recommended
      set; matches the existing `noArrayIndexKey` precedent below of
      leaving a rule off with the reasoning on record rather than adding
      suppressions that would all say the same thing.
    - **`noArrayIndexKey` (17)** — reviewed individually; every one is safe.
      They are fixed-length arrays where the index *is* the identity (rating
      stars, histogram buckets, select-by-index options, padding cells) or
      lists whose children are fully controlled by props and hold no internal
      state (the filter builder's `ConditionRow`). Enabling it would mean 17
      suppressions all saying the same thing, so the rule stays off; the
      hazard it guards against — index keys on a reorderable list of
      *stateful* children — is worth watching for in review instead.
    - **`noNonNullAssertion` (195 warnings)** — mostly `!` in tests, where
      `expect(rows[0]!.data)` is the honest thing to write. Leave off.
14. **Per-field indexes for entry filters** — ✅ **shipped as M61**; this entry
    is the investigation that led to it, kept for the measurements. Everything
    under "Next" below is done: indexes are created on demand on first
    filter/sort (plus a field-editor toggle), built `CONCURRENTLY` off the
    request path, dropped with the field and rebuilt on kind conversion; keyset
    pagination and a bounded count shipped alongside. **The numbers below were
    measured on the shared `entries` table this platform no longer has** —
    [DESIGN-STORAGE.md](DESIGN-STORAGE.md) §2 carries the re-measurement on the
    real per-type shape, along with three corrections the re-run turned up.
    Legacy handled **2M+ rows per table** with a **collection
    per type** — it did *not* index individual fields (verified in
    `legacy/simitless-pro`; the TODO wanting them is still in the source). So
    the capability actually lost is per-type storage, and per-field indexes are
    new — see [DESIGN-STORAGE.md](DESIGN-STORAGE.md) §2b.
    This platform ships three static indexes on `entries`
    (scope btree, GIN on `data jsonb_path_ops`, GIN on `search`). The GIN
    serves containment (`@>`), but filters compile to `data->>'<fieldId>'`
    comparisons and sorts to `lower(data->>'<fieldId>')`, which it cannot
    serve — so those operations sequential-scan.

    **Measured** with `pnpm --filter @simitless/server bench:entries`
    (2,000,000 rows, best of 3, Postgres 16):

    | operation | today | with an expression index |
    |---|---|---|
    | `eq` on a text field | 410 ms | 0.0 ms |
    | sort by a text field, first page | 435 ms | 0.1 ms |
    | filter + sort together | 249 ms | 0.1 ms |
    | `contains` (ILIKE `%…%`) | 18 ms | 0.1 ms (GIN trigram) |
    | numeric range | 1.5 ms | 0.0 ms |
    | sort, deep page (`OFFSET 100000`) | 922 ms | **165 ms** |
    | `count(*)` of a filtered set | 189 ms | **192 ms** |

    So the headline is real — common operations go from ~0.4-0.9 s to
    sub-millisecond — but two of them are **not** an index problem, and
    shipping indexes alone would leave both:

    - **Deep pagination** only improves 5.6×, because `OFFSET 100000` still
      walks 100k index entries. The fix is keyset (`WHERE (sort_key, id) >
      (…)`) pagination, not another index.
    - **`count(*)` does not improve at all** — the whole matching set has to be
      counted however it is reached. If a total is needed on big tables it
      wants an estimate, a cached count, or no count.
    - Index storage cost measured at **+28%** (1035 MB → 1325 MB for six
      indexes over 2M rows); each built in 1-4 s.

    **Design constraints found while measuring** (both non-obvious):
    - `entries` is shared by every app in a data database, so a per-field index
      must be **partial** — `… WHERE type_id = 'typ_…'` — or every table pays
      for every other table's fields. *This constraint is what M61 removed:
      with a table per type an index is ordinary and scoped by construction.*
    - A numeric index must use the **regex-guarded** expression, not
      `((data->>'x')::numeric)`: the bare cast refuses to build if any row
      holds a non-numeric string. Filters now emit that same guarded
      expression (see below), so one index expression serves filter and sort
      alike.

    **Next**: create the index when a field is marked filterable/sortable,
    `CREATE INDEX CONCURRENTLY` off the request path, dropped with the field,
    per data-plane database; plus keyset pagination as its own piece.
