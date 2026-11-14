# Legacy → new schema correspondence map

The new platform is **PostgreSQL** (Drizzle, snake_case, relational + JSONB);
the legacy platform was **schemaless MongoDB** (Meteor) with camelCase/terse
field names and different collection names. We deliberately keep the Postgres
conventions (see the reboot decision) — this document is the contract that makes
sure **no legacy field is lost**: every legacy collection/field maps to a home
in the new DB, a computed value, the closed Commercial repo, or an explicit
"dropped" with a reason.

**When adding schema, check this map first** — if a legacy concept already
exists, reuse its semantics/name rather than inventing a new term.

Legend:
- ✅ `table.column` — stored as a first-class column
- 📦 `table.jsonb → path` — folded into a JSONB bag (`config`, `settings`, `data`, …)
- 🧮 computed/derived at read time (not stored by design)
- ➕ **GAP** — no home yet; candidate to add (see "Gaps" at the end)
- 🔒 Commercial — billing/resale; belongs to the closed Commercial repo, not the open AGPL schema
- ⛔ dropped — intentionally not carried (reason given)

## Conventions

Legacy is schemaless: field names were mined from `.insert()`/`$set` calls,
`check()` validators, `dbschema.js`, and template reads — there is no legacy
schema file. Legacy has no `setup.js` audit injection; these audit fields were
added by hand in most app-scoped inserts:

| Legacy | Meaning | New |
|---|---|---|
| `_id` (17-char `Random.id`) | primary key | ✅ `id` (`text` — a typed id, e.g. `rec_01h455…`; see [IDS.md](IDS.md)) |
| `on` | created timestamp (ISO string) | ✅ `created_at` (timestamptz) |
| `by` | creator userId | ✅ `created_by` |
| `mod` | last-modified timestamp | ✅ `updated_at` |
| `modby` | last-modifier userId | ✅ `updated_by` |
| `orgId` | workspace id | ✅ `workspace_id` |
| `appId` | application id | ✅ `app_id` |
| `typeId` | object-type id | ✅ `type_id` on the config tables; on **record** tables it is the table's own name (`ent_<typeId>`) rather than a column — see below |

`*_history` collections (`types_history`, `data_history_<typeId>`, …) → the new
`entries_history` table + row-versioning; legacy stored per-collection history
docs (`objectId`, `until`, `action`, prior values). New keeps a single
`entries_history` for record data (with a tamper-evident `chain_hash`).
Schema/configuration history has since landed as its own hash-chained table,
`config_history` (whole definition + canonical digest per version, with
restore).

---

## Data plane

### `types` (+ `types_history`) → `types`
One doc per object-type **or** field. New folds field options into `config` JSONB.

| Legacy | New |
|---|---|
| `_id`, `orgId`, `appId`, `on`, `by`, `mod` | ✅ `id`, `workspace_id`, `app_id`, `created_at`, `created_by`, `updated_at` |
| `modby` | ✅ `updated_by` |
| `as` (field-type code) | ✅ `kind` (mapped via the plugin registry; ETL map in `@simitless/templates`) |
| `order` | ✅ `sort_order` |
| `sub` (child ids) | 🧮 derived from children's `parent_id` |
| `prts` (ancestor-path array) | 🧮 derived by walking `parent_id` (new stores the single `parent_id`) |
| `name`,`desc`,`unit`,`help` | ✅ `name`; deep labels 📦 `config` — **but per-language `i18n` is** ➕ GAP (see Gaps) |
| `i18n.<lang>.*` | ➕ GAP — schema localization (new schemas are single-language) |
| `req`,`unique`,`defVal`,`unit`,`opts.*`,`step/min/max/theme/visual/valTrue/valFalse/maxchar/maxtags/columns/icon`,`values`,`labels`,`colors` | 📦 `config` (per field kind's config shape) |
| `link` (target type), `linked` (back-link types) | 📦 `config.targetTypeId`; back-links 🧮 computed by `backlinks()` |
| `calc`,`initcalc`,`manualcalc`,`formula` | 📦 `config` (calculation field config) |
| `auto` (auto-field map), `undel`, `override` | 📦 `config` / 🧮 (system fields handled in code) |
| `displ`,`displc`,`direct` (display/color/direct fields) | 📦 `config` (display config) |
| `constFilt`,`reqFilt`,`valFilt` | 📦 `config.constraints` — `[{id, name?, when?, must, message?}]`; the unconditional pair is the same shape with `when` omitted |
| `appTypeObjectConstraints` (cardinality) | 📦 `config.childCount` `{min?, max?}` on the sub-table |
| `pageSize`,`tab`,`hide`,`ro`,`nohistory`,`nodb`,`barcode`, `no*` UI flags | 📦 `config` (`pageSize` wired; the hide-* long tail shipped with B15 — see DECISIONS.md) |
| `defRights`,`defRoleGroup`,`roleGroups` | 📦 `config.rowLevel` / access config (M56 capabilities) |
| `model`,`modelOn`,`modelUse`,`modelQuota`,`basics` | 📦 `config` (template metadata; catalog handled by `@simitless/templates`) |
| `quotaUse` (record-count cache) | 🧮 `COUNT(*)` (new returns a live `total`) |
| `processing` (migration progress) | ⛔ dropped — new migrations are online/transactional |

### user data records — `data_<typeId>` (+ `data_history_<typeId>`) → `ent_<typeId>` (+ `entries_history`)
Legacy used **one physical collection per type**, and so does the platform since
M61: `<workspace schema>.ent_<typeId>`, with a `data` JSONB keyed by each
field's short storage key. It briefly used a single shared `entries` table
keyed by field id — migration `0031` moved those rows out and dropped it, and
`type_id` went with it, because the table now *is* the type. See
[DESIGN-STORAGE.md](DESIGN-STORAGE.md) §3 for why, and §4 for the key change.

| Legacy | New |
|---|---|
| `_id`, `appId`, `orgId` | ✅ `id`, `app_id`, `workspace_id` |
| `typeId` | ✅ the table itself (`ent_<typeId>`) — no column |
| `<fieldId>` value keys | ✅ `data` JSONB, keyed by the field's `storage_key` (`a`, `b`, … `aa`); the API still speaks field ids, `storageEncoding.ts` translates |
| `prts` (parent record path) | ✅ `parent_id` (single parent; deeper path 🧮 derived) |
| `on`,`by`,`mod` | ✅ `created_at`, `created_by`, `updated_at` |
| `modby` | ✅ `updated_by` |
| `link.<fieldId>` (back-link ids map) | 🧮 computed by `backlinks()` |
| `displ`,`displc` (cached display value/color) | 🧮 computed on read (`labelEntries`) |
| text index `$**` | ✅ generated `search` tsvector column |
| per-user votes (stored on the value) | ✅ `entry_votes` table (own row per user; aggregate in `data`) |

### `applications` (+ `_history`) → `applications`
| Legacy | New |
|---|---|
| `_id`,`orgId`,`on`,`by`,`mod` | ✅ `id`,`workspace_id`,`created_at`,`created_by`,`updated_at` |
| `modby` | ✅ `updated_by` |
| `urlid` | ✅ `slug` |
| `pastid` (old urlids) | ➕ GAP — old-slug redirects |
| `domains` | ✅ `custom_domains` table (M49) |
| `icon` `{url,tn,key}` | ✅ `icon` (jsonb) |
| `i18n.<lang>.{name,desc,tags,howto,long,services,passHint}`, `lang`, `langs` | `name` ✅; the rest 📦 `config` — per-language `i18n` is ➕ GAP |
| `open`,`showSale`,`showWf`,`showViz`,`suggest`,`listed`,`market`,`nobread`,`nofoot`,`greyhead` | `open` ✅; `nobread`→`config.hideBreadcrumbs` ✅, `nofoot`→`config.hideFooter` ✅, `greyhead`→`config.greyHeader` ✅ (B32); the rest 📦 `config` |
| `view.code`,`color`,`css`,`scss` | `css`→✅ `custom_css`; theme/color 📦 `config` |
| `wl` (white-label) | ✅ `config.whiteLabel` — drops platform attribution on public pages (B32). Resale under your own brand stays 🔒 Commercial |
| `licence` | 📦 `config` |
| `datatypes` (root type ids) | 🧮 derived (`types` with `parent_id IS NULL`) |
| `dashboards`,`products` | `dashboards` 🧮 (dashboards table by app); `products` 🔒 Commercial |
| `passProtect`,`pass{hash,salt}`,`passHint`,`passNoCase`,`requireName/Email/Phone`,`optional*`,`addToWorkspace` | ✅ `open_passphrase`,`open_submit`,`restricted_to` + 📦 `config` (guest-capture options) |
| `smtp`,`hasSmtp` | ✅ `smtp` (jsonb) |
| `reqUsr` (join requests) | ✅ `join_requests` table |
| `screenshot` | 📦 `config` |
| `lockState` (new) | ✅ `lock_state` (M41) — no legacy equivalent |
| `mainView` (new) | ✅ `main_view` (M44) — legacy `AppViewsConfig` |
| `deleting`,`deleted`,`markDel` | ⛔ dropped — new deletes are transactional purges |
| `sessions`,`waiting` (live conn ids) | ⛔ dropped — presence is ephemeral (realtime bus) |

### `dataSearch` (`SavedPerspectives`) → `perspectives`
| Legacy | New |
|---|---|
| `_id`,`typeId`,`appId`,`name` | ✅ `id`,`type_id`,`app_id`,`name` |
| `by` | ✅ `created_by` |
| `on`,`mod` | ✅ `created_at`,`updated_at` |
| `public` | ✅ `is_shared` *(legacy vocabulary is "public"; kept as documented alias)* |
| `default` | ✅ `is_default` |
| `display.{as,overriddenDisplayType,auto}` | ✅ `view_kind` + 📦 `config` |
| `columns` (visible field ids) | 📦 `config.visibleFieldIds` |
| `group` | 📦 `config.groupByFieldId` |
| `sort` (`[fieldId,dir]` pairs) | 📦 `config` (sort) |
| `filter` (`{id,op,sub,type,val}[]`) | 📦 `config.filters` / `config.filterTree` (nested AND/OR) |
| `text` (search string) | 📦 `config` — persisted search is ➕ minor gap (search is live, not saved) |
| `limit` | 📦 `config` (`pageSize`) |
| `skip` | ⛔ dropped — legacy deliberately did not persist skip |

### `dashboards` (+`_history`) → `dashboards`
| Legacy | New |
|---|---|
| `_id`,`name`,`appId`,`orgId`,`on`,`by`,`mod` | ✅ `id`,`name`,`app_id`,`workspace_id`,`created_at`,`created_by`,`updated_at` |
| `modby` | ✅ `updated_by` |
| `graphs` (graph ids) | 📦 `widgets` (jsonb — graphs folded in as widgets) |
| `override`,`defRights`,`defRoleGroup`,`roleGroups` | 📦 access config / M56 |

### `graphs` (+`_history`) & `graphseries` (+`_history`) → `dashboards.widgets` (JSONB)
New has no `graphs`/`graphseries` tables — a graph is a **widget** inside a dashboard.

| Legacy | New |
|---|---|
| `graphs._id`,`title`,`graphType` | 📦 `dashboards.widgets[]` `{id,title,kind}` |
| `typeId`,`parentId`,`prts` | 📦 widget config `{typeId,…}` |
| `axes{x,y}`,`sort`,`skip`,`limit`,`text`,`ids`,`columns`,`filter` | 📦 widget config (query spec) |
| `series`,`specificOptions`,`generalOptions` | 📦 widget config (ECharts options — M40) |
| `dataCacheType`,`graphseries.cache`,`graphseries.values` | 🧮 computed on read (no cached series) |
| `graphseries.{src,key,options}` | 📦 widget series config |

### `workflows`/`workflowsteps`/`workflow_run` (+ `_history`) → `workflows`
New folds steps into `actions` JSONB (M44/M45).

| Legacy | New |
|---|---|
| `workflows._id`,`name`,`appId`,`orgId`,`on`,`by`,`mod` | ✅ `id`,`name`,`app_id`,`workspace_id`,`created_at`,`created_by`,`updated_at` |
| `active` | ✅ `enabled` |
| `trigger` (`[{id,type}]`) | ✅ `trigger` (jsonb — single trigger object) |
| `structVisible`,`start`,`end`,`next` | 📦 within `actions` graph (M45 visual editor) |
| `workflowsteps.*` (`wfId`,`next`,`stepType`,`selectType`,`in[]`) | 📦 `actions` (jsonb array of `{kind,config}`) |
| `workflow_run.{wfId,currStep,execOrder,active}` | ✅ `wizard_runs.{wizard_id,current_step,exec_order,status}` — legacy "workflows" were human-guided stepped forms, which map onto M57 **wizards**, not onto the automation engine. The automation `workflows` table has no run log (fire-and-forget). |

### `printmodels` (`TransformModels`) → `doc_templates`
| Legacy | New |
|---|---|
| `_id`,`appId`,`typeId`,`name`,`on`,`by` | ✅ `id`,`app_id`,`type_id`,`name`,`created_at` (+ `updated_at`) |
| `content` | ✅ `body` |
| `tags` (auto-extracted placeholders) | 🧮 derived from `body` on render |
| `printable`,`pdfable`,`basicable`,`rich` | 📦 — output mode is chosen at render time (export routes) |

### `webhooksLogs` → `webhooks_log`
| Legacy | New |
|---|---|
| `webhook`,`context` | ✅ `workflow_name`,`url` (+ request context 📦) |
| `error` | ✅ `error` (+ `status`) |
| `on` | ✅ `at` |

### `calculation_history` (`CalculationHistory`) → ➕ GAP
Legacy logged each calculated-field computation (`typeId`,`dataId`,`retain`,`steps`,`on`).
New recomputes on write and does not persist a calc audit trail. ➕ GAP (low priority — see Gaps).

### `editLocks` → in-memory / realtime (M16)
Legacy persisted field locks (`inputId`,`userId`,`userName`,`connectionId`). New holds edit locks in the realtime layer (ephemeral, released on disconnect) — ⛔ intentionally not a table.

---

## Control plane

### `organizations` (`Workspaces`, +`_history`) → `workspaces`
| Legacy | New |
|---|---|
| `_id`,`name`,`on`,`by` | ✅ `id`,`name`,`created_at`,`created_by` |
| `urlid` | ✅ `slug` |
| `pastid` | ➕ GAP — old-slug redirects |
| `profile{address,website,support}` | 📦 `settings` |
| `icon` | 📦 `settings.iconUrl` (icons M-icons) |
| `lang` | 📦 `settings` |
| `appIds` | 🧮 derived (`applications` by workspace) |
| `defRights`,`defRoleGroup`,`roleGroups` | ✅ `workspace_members.role` + `custom_roles` (M56) |
| `reqUsr` | ✅ `join_requests` |
| `billUsr`,`newbillUsr`,`billing`,`newBilling`,`stripe`,`oldStripe`,`paymentMethods`,`VAT`,`referrer`,`commissions` | 🔒 Commercial (billing/referral) |
| `markDel`,`sessions`,`waiting` | ⛔ dropped (transactional purge / ephemeral presence) |

### Meteor `users` → `users` (+ Better Auth `accounts`/`sessions`/`verifications`)
| Legacy | New |
|---|---|
| `_id`,`emails[]`,`createdAt` | ✅ `id`,`email`,`email_verified`,`created_at` |
| `services.{password,google,facebook,microsoft,twitter,linkedin,slack,resume}` | ✅ `accounts` (Better Auth: `provider_id`,`password`,tokens) |
| `username` | ➕ GAP — no username column (new keys on email) |
| `apiKey` | ✅ `api_tokens` (hashed; M33) |
| `emailKey` (unsubscribe token) | ➕ GAP — unsubscribe uses prefs; no per-user token |
| `roles` (scopeId→rights map), `roleGroup` | ✅ `workspace_members.role`/`custom_role_id` + `app_grants` (M48) |
| `profile.{name,phone,bio,employer,position,lang,avatarUrl}` | `name`✅, `locale`✅, `image`✅; `phone/bio/employer/position` ➕ GAP (extended profile) |
| `profile.pref.email.*` | ✅ `email_prefs` |
| `status{online,idle,lastActivity,lastLogin}` | 🧮 realtime presence (ephemeral) |
| `refcode`,`lastReferrer`,`allReferrers` | 🔒 Commercial (referral) |
| `markDel` | ⛔ dropped (transactional purge) |

### `invitations` → `invitations`
| Legacy | New |
|---|---|
| `email`,`by`,`date` | ✅ `email`,`invited_by`,`created_at` |
| `key` | ✅ `token` |
| `orgId` **or** `appId` | ✅ `workspace_id` (app invites → `app_grants`) |
| `rights` (scope→rights), `roleGroup` | ✅ `role` (+ `custom_roles`) |
| — | ✅ `accepted_by`,`accepted_at`,`expires_at` (new) |

### `notifications` → `notifications`
| Legacy | New |
|---|---|
| `to`,`message`,`createdAt` | ✅ `user_id`,`body`,`created_at` |
| `from` | 📦 — sender folded into `kind`/`body` |
| `status` (success/info/warning/critical) | ✅ `kind` |
| `unread` (unset when read) | ✅ `read_at` (null = unread) |
| — | ✅ `title`,`link` (new) |

### `usersActions` + `historySessions` + `user_status_sessions` → `user_actions`
Activity/analytics. New keeps a single `user_actions` log; detailed session analytics are deferred.

| Legacy | New |
|---|---|
| `usersActions.{userId,lang,on,time,categories,searchText,resCount,limit,skip}` | ✅ `user_actions` `{user_id,kind:"search",detail{…},at}` |
| `historySessions.*` (ip,userAgent,geoData,timeStats,src/utm,lastUrl) | ➕ GAP — session/traffic analytics (candidate: commercial analytics) |
| `user_status_sessions.*` (live presence) | 🧮 ephemeral realtime |
| `users_history` | ⛔ unused in legacy (no writes) |

### `emailSent` + `emailHistory` → `email_log`
| Legacy | New |
|---|---|
| `emailSent.{to,from,subject,html,text,on}` | ✅ `email_log` `{recipient,subject,status,error,at}` |
| `emailSent.{replyTo,headers,data,template,userId,confirmUrl}` | 📦 — bodies not persisted (log is metadata only) |
| `emailHistory` (old email addresses) | ⛔ unused in legacy (no writes) |

### `platformstats` → `platform_stats`
| Legacy | New |
|---|---|
| `day`,`on` | ✅ `day`,`created_at` |
| all metric counters (`users`,`apps`,`errors`,`webhooks`,`history`,`emailSent`,…) | 📦 `stats` (jsonb) |

### `clientErrorLogs` (`ErrorLogs`) → ➕ GAP
Legacy stored client-side error reports (`error`,`state`,`user`,`on`). New uses OpenTelemetry for server errors; a client-error sink is ➕ GAP (low priority).

### `globalValues` → ➕ GAP
Legacy platform key/value store (`key`,`value`) for tags/jobs/deploy-version indicators. New has no direct equivalent (tags/version handled differently) — ➕ GAP if platform-global KV is needed.

---

## Commercial (closed repo — NOT the open AGPL schema)

Billing, subscriptions, resale and sales pages live in the **Commercial** repo,
never in the open platform schema:

- `products` (+`_history`), `productsubscriptions` (`ProductSub`) — 🔒 catalog & Stripe subscriptions
- `invoices` — 🔒 Stripe invoices
- `prospects` — 🔒 sales leads
- `landings` (+`_history`), `landingsPublished` — 🔒 sales/landing pages
- workspace `stripe`/`billing`/`VAT`/`commissions`, user `refcode`/referral — 🔒

---

## New tables with no legacy counterpart

Listed so this map stays a complete inventory of the schema, not only of what
the legacy platform had. Legacy concepts that *do* map here are covered above.

**Data plane**

| Table | What it holds |
|---|---|
| `wizards`, `wizard_runs` | M57 guided stepped forms + their run journals (the true home of legacy `workflow*`, see above) |
| `config_history` | hash-chained versions of an app's whole configuration, with restore |
| `connectors` | M39 external data sources (pull/sync), one row per configured connector |
| `credentials` | workspace-scoped secrets, AES-256-GCM at rest (`CREDENTIALS_SECRET`), with a multi-key pool for rate-limited providers |
| `doc_templates` | mapped from legacy `printmodels` (above) |

**Control plane**

| Table | What it holds |
|---|---|
| `workspace_backups` | the snapshot catalogue: status, location, sizes, per-attempt errors |
| `workspace_databases` | data-plane routing — which Postgres holds a workspace's data |
| `user_emails` | B22 secondary addresses per account (legacy `users.emails[]`) |
| `perspective_shares` | public share tokens for saved views (`/p/:token`) |
| `custom_domains` | M49 hostname → app, with the ownership challenge and verification state |
| `app_grants` | M48 portal access: an external end-user's grant on one app |
| `custom_roles` | M56 named roles = a base role + additive capability grants |
| `error_log` | B26 server-side 5xx capture, shown in `/admin` |
| `join_requests`, `invitations`, `notifications`, `user_actions`, `email_log`, `platform_stats`, `api_tokens` | membership requests, invites, in-app bell, activity trail, mail log, daily stats, personal/scoped API tokens |

**Column additions worth knowing** (they carry features, not just data):
`entries.i18n` (M58 per-record translations), `applications.labels` (category
labels), `applications.lock_state` (M41 attestation), `applications.main_view`
(M44 app view), `notifications.severity` (B24 legacy statuses),
`api_tokens.workspace_id` + `read_only` (M38 scoping), `users.is_anonymous`
(guest accounts), `users.dormant_notified_at` + `undeletable` (B23 dormancy),
`types.config.portalAccess` (M48 per-table portal visibility).

## Gaps to fill (the "just addition" list)

Ranked; each is a genuine legacy field/concept with no current home. None require
renaming existing columns.

1. ✅ **`updated_by` (legacy `modby`)** — modifier tracking. **DONE**: added to
   `entries` (migration 0017) and `types`/`applications`/`dashboards`/
   `perspectives`/`workflows`/`doc_templates` (0018), populated in each update
   route (bulk recompute stays a system write). Completes on/by/mod/modby.
2. **Schema/label i18n (`types.i18n`, `applications.i18n`)** — legacy stored
   per-language field/app labels. New schemas are single-language. Feature-sized
   (its own milestone), not a lone column.
3. ✅ **`pastid` (old-slug redirects)** — **DONE**: slugs are now editable on
   workspaces (control migration 0016) and applications (data migration 0019),
   with uniqueness enforced against other current AND past slugs (clean 409) and
   the prior slug retained in `past_slugs`. Edit UI in workspace + app settings.
   Slugs entered URLs with B79 (2026-11-14, `apps/web/src/addresses.ts`): a
   previous slug resolves and the address moves to the current one, and an
   address in typed ids still works whatever the slug is.
4. ✅ **Extended user profile** — `phone`, `bio`, `employer`, `position`
   (`users.profile.*`). **DONE**: `users.profile jsonb` (control migration
   0015), edited via `/me/prefs` and the account page.
5. **`username` + `emailKey`** — legacy usernames and per-user unsubscribe token.
   Lower priority (new keys on email; unsubscribe via prefs).
6. ✅ **`workflow_run` execution log** — **DONE for the feature legacy actually
   had**: legacy `workflow`/`workflowstep`/`workflow_run` were *human-guided
   stepped forms*, which landed as M57 `wizards` + `wizard_runs`
   (`current_step`, `exec_order`, `status`, cancel/resume). The *automation*
   engine (the new `workflows` table) still executes fire-and-forget with no
   run log — add one if automated runs need to be auditable.
7. **`calculation_history`** — calc-computation audit. Low priority.
8. **Client error sink (`clientErrorLogs`)** — a route/table for *browser* error
   reports. Server-side errors now land in `error_log` (admin screen); only the
   client half is missing.
9. **Session/traffic analytics (`historySessions`)** — geo/utm/timing. Candidate
   for the commercial analytics layer, not the open core.
10. **`globalValues`** — platform-global KV (tags/jobs/version). Add only if a
    concrete need appears.

Items 2 and 9 are feature-sized; the rest are small additive migrations.
