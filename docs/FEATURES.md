# Feature inventory

Complete inventory of what the platform does today, with test coverage per
feature. Produced by the 2026-07 legacy audit: every Meteor method (~180) and
module of simitless-pro was enumerated and checked against this codebase.
Gaps found by that audit are listed at the end and tracked as milestones in
[MIGRATION.md](../MIGRATION.md).

Legend — **Unit**: vitest file covering the logic · **Live**: verified against
the running stack during the milestone (documented in the PR) · **CI**: the
whole suite runs on every push (GitHub Actions).

## 1. Authentication & accounts (M1, M18)

| Feature | Notes | Tests |
| --- | --- | --- |
| Email/password sign-up & sign-in | Better Auth, sessions, typed ids (`usr_…`, see [IDS.md](IDS.md)) | Live #2 · Unit `ids.test.ts` |
| Password reset flow | request → email link → `/reset-password` page | Live #22 |
| Mail never holds up a request (B159) | sign-up, sign-in from a new device, password reset and sign-in links answer without waiting for the mail they send; the SMTP transport gives up on a silent server in seconds and records the send as `failed` | Unit `plugins/email-smtp` `timeouts.test.ts` (a real silent socket) · `app.mailNeverBlocks.test.ts` (sign-up and reset through the real app against it) |
| Email verification | send-on-signup + resend from account page | Live #22 |
| Account settings | display name, change password (revokes other sessions) | Live #22 |
| Session-guarded API | `requireUser` on every route group | Live (all) |
| Anonymous guest accounts (B160) | start without signing up, claim later by signing up (workspaces move with the account). A banner on every page of the app tells a guest the work is kept once they create an account, and links to the claim form; signing out of a guest session asks first, since it loses the workspace | Live #23 · e2e `templates-public.spec.ts` (banner, the sign-out question dismissed, claim keeps the workspace) |
| Sessions & devices | list every session, revoke others (also on password change) | e2e `account-surface.spec.ts` |
| Secondary email addresses | add/verify/promote extra addresses per account (B22) | e2e `account-surface.spec.ts` |
| Personal & scoped API tokens | `sim_…` tokens, hash-stored, revocable, last-used; per-workspace + read-only scopes (M33/M38) | e2e `ops.spec.ts` |

## 2. Workspaces, membership & roles (M2, M18)

| Feature | Notes | Tests |
| --- | --- | --- |
| Workspace CRUD | create, rename (admin+), delete w/ data purge (owner) | Live #22 |
| Role hierarchy | viewer < member < admin < owner; viewers read-only for data and schema, but may comment ("can comment, cannot edit"); last-owner protection | Unit `acl.test.ts` · e2e `comments.spec.ts` · Live #22 |
| Member management | role changes, remove, self-leave; owner-only owner grants | Live #22 |
| Invitations | email invite w/ token + TTL, accept/revoke, roles. The link names the workspace and role **before** there is an account — a public read of the token (the same capability posture as a share) with the sign-up card under it, since a new colleague's first click is always signed out; used / declined / expired each give their own advice, and a token that does not resolve gives none | Unit `emailTemplates.test.ts`, `invitations.test.ts` · e2e `invite-link.spec.ts` (signed-out invitee signs up and accepts on the one page) · Live #8 |
| Per-field ACL (fieldLocker) | `config.acl.read/write`; scrubbed reads, rejected writes on every path | Unit `acl.test.ts` · Live #22 |
| Data-plane routing | per-workspace Postgres via `workspace_databases` ("bring your own DB") | Live (all) |
| Named custom roles (M56) | a base role + **additive** capability grants; 28 capabilities across workspace/app/data scopes, privilege-escalation guarded. The `data.*` write grants really do grant (M56 P3): a viewer-based role given `data.edit` may edit records, and only edit them — the blanket read-only rule stands down for a route that declares the capability it needs and no other, so a grant cannot be spent on a route that never opted in | Unit `capabilities.test.ts` · e2e `authorization.spec.ts`, `data-capabilities.spec.ts` |
| Type-level ACL & row-level security | per-type read/write floors; "members see/edit only their own records" (M53c/M55). All three read controls are resolved once by `entryReadAccess` and honoured by every surface that reads records — **aggregations included**: a chart may not name a field its viewer may not read (an ACL cannot be *scrubbed* out of a `max()` or a group key, so naming one is refused), and the effective ACL is used, so a calculation cannot launder a restricted column into a summary | Unit `acl.test.ts` · e2e `authorization.spec.ts`, `stats-acl.spec.ts`, `formula-acl.spec.ts` |
| Plan entitlements | `PLAN_LIMITS` maps a plan (`workspaces.settings.plan`) to the limits it raises; entries, apps and storage resolve **override → plan → deployment default**, so an operator's manual grant still outranks a plan change. A hosted build registers an entitlements provider through the commercial hook for anything dynamic; billing stays in that repo, the enforcement stays here | Unit `entitlements.test.ts` · e2e `entitlements.spec.ts` |
| Join requests | ask to join a workspace, approve/reject | Live #26 |
| Scheduled backups & one-click restore | nightly per-workspace snapshots (definitions + entries + files manifest) to S3 or disk, daily/weekly rotation, "back up now", download, **restore as a new app** with full id remap | Unit `backups.test.ts` · e2e `backups.spec.ts` |
| Custom domains (M49, B109, B111, B117, B121, B122, B123, B128, B130, B133, B134, B135, B136, B140, B142, B143, B144, B156, B158) | a hostname for **one app or the whole workspace**, chosen in workspace settings; in every plan, ten a workspace by default (`MAX_CUSTOM_DOMAINS_PER_WORKSPACE`), which a plan or an operator can raise; ownership proved by DNS TXT or HTTP well-known, SSRF-guarded, re-checked daily; once proved, the screen says whether the deployment actually answers on the name — live, or not pointing here yet — by asking the name itself (B128); an app's domains are removed with the app (B123); a session made on a custom domain is good for that domain's workspace only, and the account is managed on the platform's host (B130); a portal's emailed sign-in link asked for on its own domain goes to that domain, with a token bound to that domain's workspace (B133); every other way of signing in — a passkey, single sign-on, a social provider, or being signed in on the platform already — is done on the platform's host and handed to the domain as a confined session, without a question for somebody the workspace knows and after one for anybody else (B134); no page on a custom domain asks for a password and the server takes none there (B135); an export, a backup or a generated document started there is confirmed on the platform's host and handed back (B136); what a session made there does is written down as done through that domain, in the activity log and in each record's history (B142); `/` on that host is what it points at (the app or workspace for a member, the app's open page or portal for anybody else, the sign-in form otherwise), and every address inside it leaves out what the host already says — `apps.acme.com/a/crm/t/customers`, `crm.acme.com/t/customers` — with the long address still accepted (B121); the public pages too — `crm.acme.com/open`, `apps.acme.com/open/crm` — with link previews, the canonical link, `robots.txt` and the sitemap on that host speaking for that host only (B122); the shipped Caddy config serves any verified domain with a certificate obtained on first visit, after asking the resolver (B111); a CDN in front needs its ranges given to both Caddy and the server; on a deployment reached on a port, a custom domain is trusted as an origin at that port (B140); with `PUBLIC_APPS_DOMAIN` set, every workspace has a host under it by its slug (`acme.apps.example.net`) that is everything a verified workspace-wide domain is, the platform's host moves public pages there (a 301 for crawlers, the web app for people), the links a maker is given name it, and infrastructure names are never given out as workspace slugs (B156). **A tenant's origin is trusted on its own host only (B158)**: a page on a custom domain or a workspace's apps-domain host may carry a session to that host and no other, for CORS, the auth library's origin check and both sockets alike; the platform's own origins are trusted everywhere as before | Unit `domains.test.ts`, `publicAddress.test.ts`, `hostTarget.test.ts`, `addresses.test.ts`, `hostSite.test.ts`, `domainReach.test.ts`, `auth/confinement.test.ts`, `auth/domainLink.test.ts`, `auth/domainHandover.test.ts`, `auth/passwordHost.test.ts`, `handover.test.ts`, `proxyAsk.test.ts`, `trustProxy.test.ts`, `caddyfile.test.ts` (text only: `caddy validate` is run by hand), `domainOrigins.test.ts` · e2e `custom-domain.spec.ts`, `apps-domain.spec.ts` · Unit `domainOrigins.test.ts` (B158: own host only, the platform everywhere, `sameHost`'s default ports) · e2e `apps-domain.spec.ts` (a page trusted on its own host and refused on a sibling's and the platform's, by CORS and by sign-out) |

## 3. Applications & schema (M3, M10)

| Feature | Notes | Tests |
| --- | --- | --- |
| App create/list | per workspace | Live #4 |
| Types tree | tables → fields → nested sub-tables (`object` nodes), rename/delete | Live #4/#14 |
| Nested records | `entries.parent_id`, parent/child validation, cascade delete | Live #14 |
| Relations | objectselect/multiselect/objectsuggest + backlinks endpoint | Unit `display.test.ts` · Live #14 |
| Schema designer UI | field kinds, required, ACL selects, transform selects, sub-tables | Live #22/#25 |

## 4. Field types — 58 kinds, plugin-based (M3/M3b/M14, M11b)

All kinds ship as `@simitless/field-*` packages against the MIT plugin SDK;
every legacy field code is covered (verified against source in the 2026-07
review, [LEGACY-COVERAGE.md](LEGACY-COVERAGE.md) — which added the three
that had been missed: tel, parcel, password).

Since M62 every one of them **declares** what it stores rather than guarding
it: a zod value schema and a zod config schema per kind, with both hook types
inferred from them (`defineFieldType`). The platform parses at the boundary, so
the type is earned rather than asserted, and the same schemas become 112 named
components in the OpenAPI document —
[DESIGN-FIELD-TYPES.md](DESIGN-FIELD-TYPES.md).

| Family | Kinds | Tests |
| --- | --- | --- |
| Text | text, textblock, richtext (sanitized), url, email, postal, tel, parcel, password (masked) | Unit `plugins.test.ts` (registry lock: 58 kinds) |
| Numbers | number, slider, rating, money, order, duration | Unit `plugins.test.ts`, `transforms.test.ts` |
| Priced lines | lines: description, quantity, unit, price, discount and tax for each, with totals per rate; printed as a table in one of seven languages (B179) | Unit `plugins/field-lines` · e2e `issued-records.spec.ts` |
| Choice | dropdownselect, valueselect, carouselselect, namedselect, indexselect, buttonselect, multinamedselect, valuesuggest, tags, categoriestags | Unit `plugins.test.ts` |
| Temporal | date, datetime, time, startend (+ recurrence rules), timezone | Unit `plugins.test.ts`, SDK `client.test.ts` · Live #25 |
| Boolean | checkbox, toggle, checkicon | Unit `plugins.test.ts` |
| People | userselect, userstags | Live #14 |
| Files/media | file, image, audio, video | Live #10 |
| Geo | latlng, latlngmap, geoshape (polygon/line drawing, M28). Tiles come from `MAP_TILE_URL` — a deployment setting, OpenStreetMap by default — and a `latlngmap` cell is one tile with the point placed at its exact fraction across it, not an embedded third-party map | Unit `plugins.test.ts`, `geoshape.test.ts`, `mapTiles.test.ts` · e2e `map-tiles.spec.ts` |
| Identifiers | identitext, identicode, barcode (camera scan) | Unit `plugins.test.ts` |
| Computed | calculation | Unit `evaluator.test.ts`, `ast.test.ts`, `catalog.test.ts` |
| External | enrichment (out-of-band fetch with provenance + credential store) | Unit `field-enrichment/index.test.ts` · e2e `enrichment.spec.ts` |
| Special | button, namedlink, webcontent, color, votes (voting/cumulvote) | Unit `plugins.test.ts` · Live #20 |
| Save-time transforms | text case/trim/slug; number round/floor/ceil/abs | Unit `transforms.test.ts` · Live #25 |
| **Kind conversion** (M59) | change a field's kind, values converted along (dry-run preview, lossy drops confirmed, per-row history, kind flipped after the sweep) | Unit `convertKind.test.ts` · e2e `convert-kind.spec.ts` |
| Stats panels | per-kind statistics (numbers, text, select, boolean, date, email, rating, color, duration, gps, file, tags, richtext) | Live #19/#25 |

## 5. Entries & data (M3, M10, M16, M17, M20)

| Feature | Notes | Tests |
| --- | --- | --- |
| CRUD + validation | plugin validate/normalize/generateDefault pipeline | Unit `validate.test.ts` · Live (all) |
| Data-quality constraints (M53b) | generic, kind-agnostic field-config options enforced at every write path: `required`/`requiredIf` (AND-list of same-record conditions, maker-facing condition-builder in the schema editor), `unique` (advisory-lock atomic check), `pattern` (ReDoS-safe regex) | Unit `validate.test.ts`, `unique-concurrency` · e2e `unique-concurrency.spec.ts`, `required-if-ui.spec.ts` |
| Record rules — valFilt (legacy `appTypeDataConstraints`) | cross-field rules on a table: *if* a record matches `when`, it must also match `must`. Both halves are ordinary filter trees, written with the same builder a view uses, so a rule and the view that finds its violations are the same object. Enforced on all eleven write paths (`validateEntryData` takes them as a required argument). Cardinality too: `childCount.max` on the create that would exceed it, `childCount.min` on the delete that would drop below it | Unit `constraints.test.ts`, `evaluateFilter.test.ts` · e2e `record-rules.spec.ts` |
| Comments + `@`-mentions (M60 P2) | a thread on any **record**, which is how a page gets one (a page is a record). Replies one level deep, resolve without deleting, delete your own or an admin's call. Open to a **viewer** — "can comment, cannot edit" — because read-only is about the app's data, not about having a voice. Mentions are stored as `@[label](user:id)` text — label and id together, so a rename does not rewrite history — and notify the person named, never the author | Unit `mentions.test.ts` · e2e `comments.spec.ts` |
| Backlinks — "linked from" (M60 P2) | the other end of a reference somebody *wrote*: a page that embeds this record, a comment that `@`-mentioned it. Distinct from the relation sense (`backlinks()` / "Referenced by"), which is a field's value. Indexed in `entry_links` when the reference is written, confirmed against the body on read, and re-checked against the *reader's* access rather than the writer's | Unit `entryLinks.test.ts` · e2e `backlinks.spec.ts` |
| A record's page, arranged (B178) | blocks in up to three columns and a strip on top: fields, key figures, the records of another table that point at this one (columns, filter, order; a new one starts linked), nested tables, timeline, comments, history. Arranged on the page itself while building; the plain page until then. A list's rows can be made compact | Unit `recordLayout.test.ts` · e2e `record-page.spec.ts`, `sales-template.spec.ts` |
| Themes (B180) | twelve ready-made ones and a builder: colours, borders, corners, depth, spacing, fonts served by the instance. Tried on the app before it is saved; worn by its pages, portal, public page, shared views and forms, in light and dark; text is made readable whatever is chosen | `themes.spec.ts`, `appTheme.test.ts`, `theme.test.ts` |
| Issued records (B179) | a table whose records are numbered without gaps and then fixed: number, date, prefix with the year, fields that stay open. Refused on every way of writing a record; formulas keep what they came to | Unit `issued.test.ts`, `constraints.test.ts`, web `issuing.test.ts` · e2e `issued-records.spec.ts` |
| One record made from another (B179) | a list of related records says what a new one copies from the record it is on: a quote's lines into an invoice | Unit `recordLayout.test.ts` · e2e `invoicing-template.spec.ts` |
| A revenue plan (B172) | a field holding what somebody expects: who joins each month and how many stay, price, trial, yearly share, monthly loss, what there is already; worked out by month as recurring and as invoiced, drawn, and set against what came in from any table with a date and an amount | Unit `field-plan` `project.test.ts` · e2e `revenue-plan.spec.ts` |
| The compare view (B171) | the answers to each request side by side: open requests by nearest deadline with a running clock, who should answer and has not, the best of each number and how far off the others are, states and numbers changed in place, the chosen one written on the request | Unit `view-compare` `board.test.ts`, `closing.test.ts` · e2e `compare-view.spec.ts` |
| The matrix view (B170) | a table as a grid of two of its fields (single links or options), a third in each square and changed there; every row and column that could be, so what is missing shows; an empty square makes its record; rows kept to one parent; one option for a whole row or column; how many squares say what | Unit `view-matrix` `grid.test.ts` · e2e `matrix-view.spec.ts` |
| The map view (B169) | every located record the filter leaves (to 5,000), coloured by a field, with other tables as layers over it; overlapping dots gathered into a count; what is within so many km of a record or a point, nearest first; the way by road where the deployment names a router (`ROUTER_URL`) | Unit `view-map` `places.test.ts`, `roadRoute.test.ts` · e2e `map-view.spec.ts` |
| A record's timeline (B168) | its changes (each field's before and after), comments, emails and linked or nested records in one list, newest first, narrowed by kind; a table chooses which of its dates places its records on other timelines, or none. Nothing a reader could not already see | Unit `timeline.test.ts` · e2e `timeline.spec.ts`, `record-email.spec.ts` |
| Portal pages (M60) | notebook pages shown to an app's **portal end-users** — a customer-facing knowledge base. Chosen per page (`config.portalPageIds`), read through the same `loadPublicPage` the public token and the app landing use, so an embedded view draws live data only if it is published in its own right. Not gated on email verification: that guards records, not prose | e2e `portal-pages.spec.ts` |
| Portal invitations (B147) | the maker lets **named people** into a portal, whether or not it takes sign-ups: a pasted list of up to 200 addresses (lines, commas, or `Name <address>`), each answered for — invited, already invited, already has access, not an address. An invitation is an allow-list entry keyed by the address, with **no token and no expiry**; it becomes access when an account that has **proved** that address arrives (emailed link, the platform's door, a social sign-in), carrying the organisation and role it was given, and an unproved address is answered exactly as an uninvited one. Emailed where the deployment sends mail (500 an hour a workspace), and the portal's address is shown to the maker either way — on the workspace's own domain where it has one. The email's link opens the sign-in card with the address filled in and sends nothing by being opened. Pending invitations are listed with revoke and send-again, and go with a deleted app | Unit `portalInvitations.test.ts`, `portalAccess.test.ts`, `portalInvites.test.ts` · e2e `portal.spec.ts` (invited and proved gets in with its organisation and role; unproved, uninvited and revoked do not; the limit; the panel and the arrival) · e2e `custom-domain.spec.ts` (the address and the link on the portal's own domain) |
| Portal social login (B28 / M48 P3) | OAuth sign-in for **portal end-users** (Google, GitHub), enabled per deployment by a client id/secret pair — a half-set pair offers nothing. The provider's verified address is trusted, which is what the portal's data gate wants; the grant is still claimed by the existing `/claim` flow | Unit `socialProviders.test.ts` · e2e `app-quota-labels.spec.ts` |
| Deep-linkable panels & breadcrumb hub (M43) | edit drawers addressed by `?edit=`, the selected table by its own path (`…/t/projects`, once `?table=` — B79) — each a link somebody can send, surviving a reload, and closing on Back. Breadcrumb gains the app's [⋮] hub menu and a table crumb; workspace settings open as a drawer while `/w/:id/settings` stays its own address | e2e `ux-parity-shell.spec.ts` |
| Readable addresses (B79, B90, B92, B103) | `/w/acme/a/crm/t/projects`, `/w/acme/a/crm/dashboards/sales-overview` — names in the address bar, typed ids underneath and still accepted; a previous workspace/app slug still resolves; a table's and a dashboard's name is derived, any script; slugs are numbered apart on create (`crm-2`) rather than refused; an address that names nothing gets a not-found page that does not say whether the thing exists; in the sidebar, Home and each table are links carrying that address (new tab, copy address, `aria-current`), and so is what opens a table, the dashboards or the workflows from the app's front page, in every layout it has; the public links are in names too — `/open/acme/crm`, `/portal/acme/crm` — resolved for a visitor by a lookup that answers only for an app already public, and those are the addresses in the sitemap, the canonical link and the settings panel | Unit `addresses.test.ts`, `slugs.test.ts`, `publicAddress.test.ts` · e2e `addresses.spec.ts`, `public-addresses.spec.ts`, `public-seo.spec.ts` |
| List state in the address (B83) | `?q=harbour&sort=-due-date,name&group=status&page=3&size=25` on a table's address — search, multi-field sort, grouping, page and page size survive a reload and can be sent; fields by name (or id); laid over the active perspective, with `sort=` / `group=` to say "none"; cleared when a saved view is picked | Unit `listAddress.test.ts` · e2e `list-address.spec.ts` |
| Use and build (B80) | an app opens in **use** — tables, pages, dashboards — for everybody, its builder included; "Edit app" brings the schema, settings, documents, email, export and the editing controls on dashboards and workflows, and is not rendered for anybody who may not build. An empty app opens in build. Remembered per app in the browser; an `?edit=` link switches a builder in. The screen asks the server what the reader may do (`GET /workspaces/:id/access`) and renders nothing they cannot use, on the workspace screen too | Unit `access.test.ts`, `buildMode.test.ts` · e2e `build-use.spec.ts` |
| Record form (B81) | "New entry" opens a labelled form in every view, the table included (it was a row of inputs under the columns); a field carries a **description** (under its name), a **unit** (beside the name and in the column header) and a **help** line (under the input), all three written by the v1 importer since B36 and shown nowhere until now; fields move earlier/later in the schema panel; a default is editable after creation and pre-fills the form | Unit `fieldText.test.ts` · e2e `record-form.spec.ts`, `smoke.spec.ts` |
| Dynamic defaults (B89, B104, B107) | a **date** field can default to today, yesterday or tomorrow, a **date & time** to now, a **period** to half an hour starting on the quarter hour nearest now (or the same a day either side), a **user** field to whoever makes the record. The form opens already showing the value, in the reader's own calendar, and it can be changed before saving; a create that leaves the field out (API, import, workflow) has it filled by the server, on the day it is in the **workspace's time zone** (the request's own, if it names one; UTC only for a workspace with no zone). A workspace takes its maker's zone when it is made in a browser, and an owner sees and changes it in workspace settings. "Whoever makes the record" is empty where nobody is signed in (public forms, the portal, workflows). The v1 importer carries legacy's dynamic defaults across | Unit `dynamicDefaults.test.ts`, `prepare.test.ts`, `fieldText.test.ts`, `legacyImport.test.ts` · e2e `dynamic-defaults.spec.ts`, `workspace-zone.spec.ts` |
| Form layout (B86, B88, B106) | a field takes the **whole row, half or a third** of it, can **start a section** with a heading or **start a tab**, and can have its name hidden; inputs in a row line up whatever sits above them; a closed tab with an error is marked and Save opens it; the customer portal's form uses the same frame; text blocks and rich text are wide by default; the record's page reads in the same arrangement as its form, **tabs included**, stays on the open tab between reading and editing, and carries it in its address by name (`?tab=payment-terms`), so a link opens a record on the part it is about; below `sm` everything is full width; a v1 field's forced width is carried across by the importer | Unit `fieldLayout.test.ts` · e2e `record-form.spec.ts` |
| Autosave on edit (B82, B93, B95) | editing an existing record — on its page, in the popup, in the form between a table's rows, from a card or kanban view, or a notebook page — saves as you go: after a pause in typing, on leaving a field, and on close. Only the fields touched are sent, so two people in one record still both keep their change. A value the record may not have is held on the form with its reason; with no connection the edit is kept and sent on reconnect. A status line says which; the button is Done, and there is no Cancel. A **new** record does not save itself — it keeps Save. Two edits that reach the server in the same instant are both kept: the write is conditional on the version of the record it read, and is redone if that has moved. The same holds for an edit that overlaps any other writer of the record — the customer portal, a bulk update, a vote, an inbound webhook, a workflow step, a recalculation | e2e `autosave.spec.ts`, `concurrent-edit.spec.ts`; unit `versionedWrite.test.ts`, `realtime-merge.spec.ts`, `lock-admin.spec.ts` |
| List screen (B84) | grouping, page size and the column picker in one **Display** menu whose label says what is not at its default; the pager appears only when there is more than one page; a row offers View and Edit, with Quick edit, Form and Delete behind a menu; Delete confirms; the first column, when plain text, opens the record; below `lg` the app's menu button names the current table | e2e `list-screen.spec.ts`, `chrome-toggles.spec.ts` |
| Records as cards on a phone (B85) | below `sm` a table's records are cards — the name as a heading that opens the record, its first four non-empty fields by name and unit, a menu with Form and Delete — in place of a table scrolling sideways; the view, perspective and filter buttons show their icon alone while at their default | e2e `list-screen.spec.ts`, `mobile-fit.spec.ts` |
| Code lookup / direct access (B15) | scan or type a code and the record opens — exact match only, over the identifier kinds plus any field declared `unique` (derived from the schema, not configured). A plain input, because warehouse scanners are keyboard wedges; the reader's own type ACL and row-level rule decide what can be found | Unit `lookup.test.ts` · e2e `code-lookup.spec.ts` |
| Helper fields (B15, B108) | `config.hidden`: keeps the value, hides the field — off the form, out of the column list, off the record when it is read, and out of every view, public page, record embed and portal table unless a view is pointed at it on purpose — for the working parts of a calculation. **Not a permission**: still in exports and the API, which is what `config.acl.read` is for | Unit `shownFields.test.ts` · e2e `helper-field.spec.ts` |
| Full-text search | generated tsvector over `data` **and `i18n`** (M58 P2: a record is findable by a word that exists only in its translation, in ⌘K, the in-table q and the relation picker alike; hidden-field translations stay out of reach on every path), websearch syntax. **A search that is a day** (`2026-08-04`) also finds every record whose date & time or event falls on that day in the asker's zone, in a table's search and in ⌘K, never through a field the asker cannot read (B139; ⌘K since #474). **Known limit (B146):** the index holds a date & time as its UTC text, so a day or a partial date (`2026-08`) also matches by that text, which differs from the day shown within the zone's offset of midnight | Live #4 · Unit `searchI18nMigration.test.ts`, `searchDay.test.ts` · e2e `record-i18n.spec.ts`, `search-shown-day.spec.ts`, `global-search-shown-day.spec.ts` |
| Filters | per-kind operators → SQL **and** in memory, from one per-operator specification (`filterOps.ts`) so a rule and a query cannot describe different sets. A date can be compared with a day counted from today (B161: `today`, `yesterday`, `tomorrow`, `today-7`, `today+30`), worked out in the asker's zone each time the filter is read — in views, dashboard widgets, portal and public views, record rules and workflow conditions alike | Unit `filters.test.ts`, `evaluateFilter.test.ts`, `relativeDay.test.ts`, `filterDifferential.test.ts` (206 cases run twice — real Postgres vs the evaluator); e2e `relative-date-filter.spec.ts` |
| Display labels | first text-ish non-empty toText | Unit `display.test.ts` |
| History & restore | BEFORE-snapshots on every write path; restore any version | Live #21 |
| Soft edit locks | 30s TTL, in-memory or Redis (`REDIS_URL`) | Unit `locks.test.ts` · Live #20 |
| Votes: a tally and each person's own vote (B105) | a vote field holds the tally, a whole number; each person has one vote per record and field (up, down or none), can change it, and can read their own back and nobody else's; the tally moves by the difference under the record's lock, so an imported or corrected number is voted on from where it is; who voted is filed under a keyed hash rather than an account id; a form shows the tally and cannot write over it | Unit `votes.test.ts` · e2e `votes.spec.ts`, `concurrent-edit.spec.ts` |
| Aggregate rules — group invariants (B40) | what one parent's children must SUM to (`childAggregates` on a sub-table): debits equal credits, payments within the parent's total, a fixed budget ceiling — optionally guarded by a `when` filter on the parent, so drafting is free and posting is the moment of truth. Atomic per (sub-table, parent) via the advisory-lock pattern; enforced on every write path incl. workflows, imports (per group), webhooks and syncs; exact decimal end to end | Unit `childAggregates.test.ts` · e2e `aggregate-rules.spec.ts` |
| Period locking (B41) | `periodLock {fieldId, until}` on a table: records dated ≤ `until` are settled — no edit/delete, nothing new dated in, sub-table rows settle with their parent. Days read in the workspace zone, or in a date & time field's pinned zone (B115); stored date decides frozen; undated records are never frozen; closing/reopening are config edits in the hash-chained history. All write paths | Unit `periodLock.test.ts` · e2e `period-lock.spec.ts` |
| Who is working — the admin's live editing view (B47) | app-settings panel (`app.edit`): everybody in the app, the screen each is on with a link to the record, and the fields they hold with the time left on each — plus Release, the counterweight to B44's claim that outlives blur (a form left open renews indefinitely and the TTL never fires). Releasing also disarms the holder: the broadcast carries them, their field's draft drops back to the stored value under a notice, and the revoked claim is not silently re-acquired — since locks are advisory, freeing the field alone would let their pending Save clobber the next editor. Audited as `lock.forceReleased`; both stores rekeyed by workspace so the scans are scoped rather than global | Unit `fieldLocks.test.ts` + `presence.test.ts` (workspace-scoped listings, no prefix bleed, forced release names its holder) · e2e `lock-admin.spec.ts` (two browsers: find, release, disarm, and the later Save that does not clobber; plus a member refused both the listing and the release) |
| Presence stack — who is on this screen, and where (B46, B50, B54) | avatar stack of colleagues on a table **or on one record** (capped at four + "N", named on hover, absent entirely when alone), from a 45s-TTL presence store (memory or Redis — cross-instance correct via B45's fan-out) with a 20s heartbeat and an explicit leave on unmount; the place is derived server-side from access-checked ids, and arrival broadcasts only on actual arrival, never per heartbeat. A record is its own place (`<typeId>:<entryId>`), so browsing a table is not the same fact as two people opening the same row; the record stack reaches the full page and the popup alike, and survives B15's `noTitleMenu` by taking a row of its own only when somebody is actually there. **On a record the stack also says where each person is** — B44's field locks read back as labels ("Ana (in Notes)", "Bob (reading)") with a dot on the avatars of the ones actually typing, so a twenty-field form does not have to be scrolled to find out. Grants and refuses nothing | Unit `presence.test.ts` (incl. a record viewer not counting as a table viewer) + `presenceActivity.test.ts` (form order decides when one holder has two locks) · e2e `presence-stack.spec.ts` (two browsers: appears, leaves, a foreign table refused, the colleague on the *other* record of the same table leaving the stack empty, and a reader reading as reading until they focus a field) |
| Realtime fan-out across instances (B45) | with `REDIS_URL` set, every bus event crosses instances through one pub/sub channel (own-origin messages skipped, unreadable ones dropped for rolling deploys, failures logged not thrown), so locks/chips/live reconciliation work on a scaled deployment instead of waiting for the 25s poll; unset leaves single-node behaviour untouched | Unit `eventFanout.test.ts` · e2e `realtime-fanout.spec.ts` (real redis-server, lock via the :3002 instance seen by a :3001 browser; also asserts a record just opened holds no locks, and that the claim under test returned `acquired: true` — a refusal is a 200 that publishes nothing, and asserting only the status is what let B49 hide here for a month) |
| Co-editing merge + cell claims (B44) | every editor saves only the fields its session touched (server merges per field, explicit null clears) so disjoint edits to one record compose; a peer's save reconciles live into every untouched field of a still-open form (richtext excluded — the Yjs doc is the truth); inline cells take the (record × field) lock at the click, renew while open, and refuse a second editor with a named 🔒 chip; locks stay advisory (service failure degrades to editing, never blocks it) | e2e `realtime-merge.spec.ts` (two browsers: disjoint merge + live reconcile + same-cell refusal) |
| Directory provisioning — SCIM 2.0 (B6 P2) | a per-workspace SCIM token an IdP uses to add, rename and remove members: `/Users` with create, `userName eq` filter, PUT/PATCH and DELETE, plus `/ServiceProviderConfig` and `/ResourceTypes` discovery. Its own table rather than an `api_tokens` row (a directory needs a tiny grant, and must not die with the account that made it); deprovisioning ends the MEMBERSHIP and never the account, so authorship in other workspaces survives and re-provisioning lands in the same account; the last owner cannot be stranded. Groups deliberately absent — a `/Groups` endpoint that reported success and did nothing would be worse than none | Unit `scim.test.ts` (incl. Entra's string `"False"` deprovision and a refused filter) · e2e `scim.spec.ts` (token-only, no session: provision → rename → deprovision → account intact; one workspace per token) |
| Unusual-connection detection (B59, B60) | a `GeoIpProviderPlugin` contract with two implementations, because they are not the same trade: **`geoip-maxmind`** reads a local GeoLite2/GeoIP2 file (no network call, no third party — the recommended setting) and **`geoip-http`** calls a service instead (easier to run, and makes that service a processor of your users' addresses). **Off by default**; with no provider the risk score falls back to device and network history, which still catches most of what matters. A provider may not throw and may not hang: a lookup is advisory input to a score, never an authorisation step, so a rate-limited or unreachable service degrades to *unknown* rather than to a locked-out customer. Private addresses are never sent anywhere. `riskOf` weights four signals (new device, new network, country change, impossible travel): impossible travel alone crosses the threshold, a new network alone is near-worthless because phones roam, and a familiar browser in an unfamiliar place gets the email B58 could never send. Nothing blocks a sign-in — a geo signal would lock out more travellers than attackers. `TRUST_PROXY` is what makes the address real behind a reverse proxy; without it every signal here degrades quietly to nothing | Unit `signInRisk.test.ts` (Paris to New York in 40 minutes flagged, in 8 hours not; the 500 km floor that stops GeoIP jitter reading as Mach 4; the weights) + `geoip.test.ts` (every private range) + each provider's own (vendor spellings, a country NAME refused, a missing database degrading) · e2e `geoip-risk.spec.ts` (real HTTP round trip to `geoip-double.mjs`: loopback never sent, a forwarded address recorded as a /24, a 404 from the service not breaking the sign-in) |
| Known devices + new-sign-in notification (B58) | the threat B55–B57 do not touch: a stolen **password**. An intruder holding one signs in normally, from their own machine, and nothing about the request is invalid — the account owner is the only person who can tell it was not them, and only if somebody says so. Every sign-in (password, magic link, SSO, passkey, second factor) converges on one `databaseHooks.session.create.after` hook that recognises the browser by a year-long signed cookie and **nothing else** — a user-agent string is copyable and changes on every update, so it is the label and never the identity. An account's FIRST device is recorded silently (emailing seconds after signup is how a warning becomes noise); every later stranger earns a `system`-category email the owner cannot have muted. A platform-admin account's new device also tells the other `ADMIN_EMAILS`. The account page lists them with the network (a /24, or an IPv6 /48 — an IP is personal data and the question is only *a different network?*) and a Forget button, which makes that browser a stranger again rather than signing anything out | Unit `knownDevice.test.ts` (recognise/notify/first-device-silent, the browser-label order that stops every Chromium reading as Safari, network coarsening refusing to invent) · e2e `known-devices.spec.ts` (the same context signing in twice stays one device, a fresh one becomes two, a stranger cannot forget somebody else's, the account page lists and forgets) |
| Step-up through the identity provider (B61) | the gap B57 shipped with, closed. An account that only ever arrives through an IdP had nothing to prove itself with, so the gate stood down for it — an SSO account could export in bulk with no proof at all. It is now sent back to the IdP with **`prompt=login`** *and* **`max_age=0`**, and both are needed: `prompt` asks for a re-authentication and an IdP may ignore it, while `max_age=0` makes `auth_time` a REQUIRED claim (OIDC Core §3.1.2.1) and therefore makes the re-authentication **checkable** rather than merely requested. An `auth_time` older than five minutes is refused. The state is signed, expiring and **bound to the session that asked for it**, so a stolen redirect cannot prove anything about anybody else's session; the returned identity must be this account's linked `sub`, not merely *an* account at the same IdP; and `returnTo` is a same-origin path with `//` refused explicitly, since a protocol-relative URL is the classic open redirect hiding inside a "starts with /" check | Unit `ssoStepUp.test.ts` (the authorization parameters, state round-trip/tamper/expiry, the open-redirect shapes) · e2e `sso-step-up.spec.ts` (real code exchange and RS256 id_token against `oidc-idp.mjs`: the methods list, the round trip counting as a proof, `prompt`/`max_age` asserted from the IdP's own record of what was asked, a **stale `auth_time` refused**, and one session's state refused to another) |
| Step-up verification on bulk data (B57) | a session answers *who signed in*, once, and then stands for weeks; bulk export is the gesture where that is not enough, because somebody holding a stolen session needs to break nothing else to take a copy of the whole workspace. A fresh proof — a TOTP code where the account has one, the password otherwise — is asked for in front of the per-table export, the app zip, the app export, the backup download and the bulk document print, and stands for `STEP_UP_TTL_MINUTES` (15, `0` disables). Keyed by SESSION, not account: proving it is you on your laptop must not hand freshness to the session opened with your stolen cookie. **Two deliberate exemptions**: an API token (a script cannot answer a prompt, and a token is already scoped and revocable — M38), and an account with nothing to prove with — now only a guest, since **B61** closed the SSO half by sending those accounts back to the deployment's IdP. A recovery code is refused too: it is a last resort, not a routine re-confirmation | Unit `stepUp.test.ts` (freshness, the off switch, clock skew, which methods each account gets) · e2e `step-up.spec.ts` (refused → wrong password → proved → exported → still fresh; all four bulk routes; the guest never asked; a token unasked; the browser prompt and the download that follows it) |
| Passkeys — WebAuthn sign-in (B56) | the only credential here that cannot be phished: the browser checks the domain before it will use the key, so a convincing lookalike site gets nothing. Enrol from the account page (several per account is the point — a laptop, a phone, a hardware key), sign in with no address typed at all (discoverable credentials), remove one without touching the others. The relying-party id is derived from `WEB_URL` rather than configured twice, and the routes are **absent** where that is not an https origin (or localhost), because WebAuthn is a secure-context API and enrolling there would mint credentials the browser later refuses — a failure that surfaces at sign-in. `/api/meta/auth` advertises availability so the button never appears where it could only fail. The list says whether each key is synced or lives on one device, and warns while you still have only one | Unit `passkeyRelyingParty.test.ts` · e2e `passkeys.spec.ts` (Chromium's virtual authenticator — a real authenticator implementation, so the origin check, the signature and `@simplewebauthn/server`'s verification all really run: enrol, sign out, sign in with nothing typed, remove; plus a stranger refused another account's passkey by id) |
| Two-factor authentication (B55) | TOTP with ten single-use recovery codes, for the accounts no directory covers. Enrolling and **arming** are separate: a `two_factors` row exists from the moment a QR code is shown and `verified` flips only when a code from it works, so a half-finished setup challenges nobody. Ten consecutive failures lock the account for fifteen minutes, counted per account rather than per challenge (NIST SP 800-63B section 5.2.2) — otherwise another sign-in buys another ten guesses. Codes and recovery codes share one box, because the moment somebody has lost their phone is the worst one for a UI puzzle. The challenge screen survives the session refetch its own sign-in triggers, and offers a way back out | e2e `two-factor.spec.ts` (real RFC 6238 codes computed in the test — a TOTP checked only against a stub proves the wiring and not the clock: enrol, arm, challenge, reload mid-challenge, cancel, recovery code spent once, wrong code refused, disable) |
| Update check and releases (B151) | **off by default**: with `UPDATE_CHECK=true` each server fetches `simitless.org/latest.json` a minute after boot and daily at a random minute, sending `User-Agent: Simitless/<version>` and nothing else; `/admin` shows the running version, the latest release with its date and notes, and marks it when it or a release since yours fixes a security issue. Off, nothing is scheduled or sent and `/admin` says so. An answer that does not parse, or a non-http(s) notes link, is a failed check. Releases are `vX.Y.Z` tags made by `scripts/release.sh` and published by `release.yml`, which refuses a tag that disagrees with the package version | Unit `updateCheck.test.ts` (versions, the headers sent, verdicts incl. a missed security fix, off sends nothing across three simulated days, the shipped default) · `selfHostScript.test.ts` (the notice names it as off) |
| Self-host SSO — SAML 2.0 (B6 P3) | maker sign-in through an ADFS/Shibboleth-era IdP, for the directories OIDC cannot reach: `SAML_IDP_ENTRY_POINT`/`SAML_IDP_ISSUER`/`SAML_IDP_CERT` complete-or-absent (the certificate is required — SAML's security model IS the signature), SP metadata published for the IdP administrator, assertions verified for signature, issuer, audience and time window, single-use against `saml_assertions` so a captured assertion cannot be replayed, and an address required (a transient NameID is refused rather than turned into an account per sign-in) | Unit `samlProvider.test.ts` (18 cases) · e2e `saml-signin.spec.ts` (real XML-DSIG round-trip against the signing `saml-idp.mjs` double: signed-in, replay refused, tamper refused) |
| Self-host SSO — OIDC (B6) | maker sign-in through the deployment's own IdP (Keycloak, Entra, Okta, Authelia…): `OIDC_ISSUER`/`OIDC_CLIENT_ID`/`OIDC_CLIENT_SECRET` complete-or-absent, discovery-driven, `OIDC_NAME` labels the button, IdP trusted for email-based account linking (a directory user is ONE account), advertised unauthenticated via `/api/meta/auth` | Unit `oidcProvider.test.ts` · e2e `sso-oidc.spec.ts` (real code exchange against the `oidc-idp.mjs` double, RS256) |
| generateSeries workflow action (B43) | one record fans out into a dated schedule (instalments, depreciation, recurring invoices): month steps clamp to short months anchored to the start day, a divided total splits largest-remainder over scaled integers so lines sum back exactly, `{{n}}`/`{{seriesDate}}` per-line tokens; lines attach as real children of the triggering record (sub-table check + cardinality cap), every write through the guarded pipeline, refusal stops the series rather than leaving a hole, count capped at 120; workflow creates now meet the entry quota | Unit `series.test.ts` · e2e `workflow-actions.spec.ts` |
| Runtime plugin writes, editors & catalogue (B42 P2) | a view may declare `write` per view and edit records through the member's own authority — same client call the built-in views make, so ACL/validation/period locks/aggregates/quotas all apply; the capability is checked against the INSTALLED snapshot, never the message, and the frame cannot name a table or delete anything. A plugin may also replace a built-in kind's **editor** (a widget declaring the kinds it stands in for) — the stored value stays the base kind's, so exports, formulas, the API and an uninstall all keep working; the host does not echo a value back to the widget that sent it. `PLUGIN_CATALOGUE_URL` points admins at a browser-fetched list of bookmarks (no server fetch, no SSRF), where a malformed row or a `javascript:` URL is dropped rather than offered | Unit `externalPlugin.test.ts` + `pluginCatalogue.test.ts` · e2e `external-plugins-p2.spec.ts` (real local plugin host: a declared write lands, the same page under an undeclared view is refused, a widget stores a base-kind value, the catalogue installs) |
| Runtime plugin loading — external views (B42) | install a third-party plugin by manifest URL, no rebuild: workspace-settings Plugins section (`workspace.edit` to install, membership to list), views run in a `sandbox="allow-scripts"` iframe fed entries/fields/config over a MessageChannel bridge (push-only, no token ever crosses, resize clamped), perspectives store `ext:<manifest>:<view>` kinds, uninstall degrades to a notice; `@simitless/plugin-sdk/external` is the author-side connector; server stores the shape-validated snapshot and never fetches or executes anything | Unit `externalPlugin.test.ts` · e2e `external-plugins.spec.ts` (real local plugin host, wire protocol by hand) |
| Server aggregation + pivot view (B40) | `GET …/entries/aggregate`: GROUP BY ≤3 fields (dates bucket day/month/year in the requester's zone) with count + sum/avg/min/max, same filters and field ACL as the list; sums are decimal strings. Relation group keys resolve server-side to display labels (ACL-scrubbed), plus a `parentOf` map when the target table has exactly one self-relation. The `pivot` view (kind 24) crosstabs it: two row levels with subtotals, optional column dimension, grand total, live filter bar folded in; subtotals added over BigInt, avg/min/max honestly dashed on subtotal rows; a relation row dimension can roll up its hierarchy (chart of accounts) with exact ancestor sums and a roots-only grand total | Unit `pivot.test.ts` · e2e `entries-aggregate.spec.ts` (incl. browser render) |
| Email a selection (B166) | one per record, or one per address covering all its records (`{{#each}}`, `{{count}}`, `{{sum field}}`); files uploaded with it or taken from each record's file field, 15 MB a message | Unit `recordMail.test.ts`, `email-smtp` `attachments.test.ts` · e2e `record-email.spec.ts` |
| Bulk update/delete | validation + unique-constraint + ACL per row, history recorded | e2e `bulk-update.spec.ts` · Live #20/#22 |
| **A save with no network** (B68) | React Query pauses a mutation when the browser reports itself offline, so a write used to produce no request, no error and nothing on screen. A held write now says "not sent yet" and is sent when the connection returns; a transport failure that *does* fire reports "your change was not saved" rather than the browser's own "Failed to fetch". Both strings are in all 12 locales | e2e `offline-save.spec.ts` |
| Entry quota | `MAX_ENTRIES_PER_WORKSPACE`, applied at **every door that creates a record** — API, import, create link, inbound webhook, workflow action, portal submission and connector sync. `writePaths.test.ts` reads the source and fails on a create path that does not ask | Unit `writePaths.test.ts` · e2e `entry-quota.spec.ts`, `write-path-quotas.spec.ts` · Live #24 |
| PDF sheet export | pdfkit, ACL-scrubbed | Live #24 |

## 6. Calculation engine (M8, M11, M11b)

| Feature | Notes | Tests |
| --- | --- | --- |
| Formula evaluator | safe Pratt parser (no eval), **286 functions + 7 special forms**, grouped catalogue (math/text/dates/finance/encoding/rollups) | Unit `evaluator.test.ts`, `catalog.test.ts`, `registry.test.ts` |
| Formula storage & trace | canonicalised AST stored, not raw text; per-value trace explains a result | e2e `formula-storage.spec.ts`, `formula-trace.spec.ts` |
| Calculation modes | on-write / on-read / manual recompute per field | e2e `calc-modes.spec.ts` |
| Plugin-contributed functions | a field plugin can register formula functions (`registerFormulaFunctions`) | Unit `registry.test.ts` |
| Cross-entry data | `parent()`, `ref()`, `refs()` resolved by the host | Unit `evaluator.test.ts` · Live #15 |
| Reverse references | `backlinks(relField, field)` aggregation | Unit `evaluator.test.ts` · Live #25 |
| Sentiment | `sentiment()`/`sentimentlabel()`, EN+FR lexicon, negators | Unit `evaluator.test.ts` |
| Dependency recompute | transitive, 3 hops, cycle-safe, row-capped | Live #25 |

## 7. Views & perspectives (M4, M12, M13) — 26 view kinds

table (built-in), cards, kanban, kanbanlist, calendar (recurrence-aware),
agenda (recurrence-aware), list families, gallery families, tableh, media
lists, tree, folder, map (interactive Leaflet), matrix, compare, discussion (threaded replies
via self-relation), gantt, singleton panel + full-content page — all 24
legacy display variants covered. Plus **10 app main-view kinds** (lists, sun,
mobile, data, type, dash, puzzle, tab, accordion, buttons) on the
`AppViewPlugin` contract — the app's landing arrangement (M44 P3).

| Feature | Notes | Tests |
| --- | --- | --- |
| Perspectives | saved view + filters per table, view ConfigEditors | Live #9/#16/#17 |
| View eligibility + default view (M43 item 8) | the display picker offers only views the table's children can feed — `ViewPlugin.requires` declares required roles (any listed kind fills one; `"object"` names a sub-table, the new tree view's need), the pure `isViewEligible` gates the picker and the schema panel's "Default view" select alike; `table.config.defaultView` (legacy per-type `as`) is how the table opens, with the switcher a transient override. Menu gated, render not: a perspective naming a kind whose field was deleted still opens | Unit SDK `client.test.ts` · e2e `view-eligibility.spec.ts` |
| Recurrence expansion | shared `expandSpanOccurrences` SDK helper | Unit SDK `client.test.ts` |
| Public sharing | capability tokens, `/p/:token` read-only page, unauthenticated API | Live #19 |

## 8. Dashboards & graphs (M4, M40, M44 Phase 2) — stat + graph widgets on
Apache ECharts, 13 graph types (bar, hbar, line, area, pie, donut, rose,
funnel, treemap, gauge, **heatmap, sankey, histogram**), server-side
aggregation — including **two-field grouping** (M40 P2: `groupBy2` returns
`{key, key2, value}` cells, key-ordered on both axes, capped at 200/400
cells) which is what the two 2-D types draw, and the **2-D histogram**
(M40 P3: `binX`/`binY`/`bins` count records into equal-width bins of two
numeric fields, edges taken from the data's own range and computed once so
labels and placement cannot disagree, the maximum clamped into the last bin,
the grid emitted complete so the axes stay in bin order). Every chart
carries a **toolbox** (export as
image; axis charts also zoom/restore) and every widget takes a **size
preset** (small/medium/tall/wide — wide spans the grid row). Widgets are
`WidgetPlugin`s (`@simitless/widgets`) rather than a hard-coded `kind`
switch — a widget fetches its own data via a `stats` capability (the host
can't know a third party's data need in advance), so a markdown, iframe or
pivot widget needing something other than an aggregation is now possible.
echarts stays out of the main bundle: the plugin registers only from the
already-lazy-loaded dashboard modules, not the eagerly-loaded registry every
other client plugin uses. Live #9. Unit `twoDee.test.ts` (dense heatmap
axes, sankey node collision guard) + `histogram.test.ts` (bin edges, the
maximum's clamp, the collapsed single-bin case, the dense grid). e2e
`dashboard-widgets.spec.ts` + `graph-series.spec.ts` (2-D cells
key-ordered, `—` bucket for blanks, histogram bins over a known range).

## 9. Import & export (M5, M20)

CSV import wizard (client-side parsing via `ImporterPlugin`
— `@simitless/importer-csv` — fuzzy column auto-mapping, per-row errors,
nested-table parent resolution, an Excel date read from the number it holds
whatever format the sheet shows, a cell its field cannot read named in the
row's errors (B126) — Unit `csv.test.ts` + `client.test.ts`, e2e
`import-nested.spec.ts` + `import-csv-ui.spec.ts` + `import-excel-ui.spec.ts`), pluggable **exporters**
(`ExporterPlugin`: CSV + JSON,
table and whole-app scope, `?format=` + `/meta/exporters`; the platform zips
per-table output when an exporter has no app scope), translation columns in
exports (M58 P2), PDF entry sheets. Live #24.

**Building an app from an outside LLM** (B37): `build-with-simitless` is an
agent skill anyone can install into Claude Code, Cursor or the like — when to
prefer a Simitless app over scaffolding a CRUD codebase, and how to build one in
a single `POST …/applications/import` call. `packages/mcp-server` is the same
surface as MCP tools. It ships as a **Claude Code plugin** (`marketplace/`,
B39) that brings the skill and that MCP server together, with a catalogue
mirrored at `/claude-plugin.json`. e2e `skill-build-with-simitless.spec.ts`
walks the skill's own instructions over a personal API token, checks its
frontmatter parses, and checks the two catalogues agree. Live #24.

**Handing over an agent-built app** (B38): an assistant that built in a guest
account mints a one-time link (`POST /api/me/claim-link`); opening it shows what
was built, and signing up there moves the workspaces onto the new account. It is
deliberately not a sign-in link — see DECISIONS.md B38. Unit `guestClaim.test.ts`
(every refusal), e2e `guest-claim.spec.ts` (the hand-over, single use, and the
three boundaries).

**Coming from Simitless v1** (B36): a v1 `*.simitless.zip` — or its
`structure.json` alone — becomes a new app through
`POST /api/workspaces/:id/applications/import/simitless-v1`, or the
**Import from v1** button on the workspace app list. Tables, fields, records,
sub-records, select options and the display kind all come across; attachments
and v1 user references do not yet, and the response names what it could not
carry rather than leaving somebody to find out. Unit `legacyImport.test.ts`,
e2e `import-v1.spec.ts`.

## 10. Workflows (M5, M20) & guided wizards (M57)

| Feature | Notes | Tests |
| --- | --- | --- |
| Triggers | manual, entryCreated, entryUpdated, **schedule (cron)**, read in the workspace's time zone (B112), with each wall-clock time run once on a clock-change day | Unit `scheduler.test.ts`, `workflow-triggers/index.test.ts` · e2e `schedule-zone.spec.ts` · Live #24 |
| Actions | createEntry, updateEntry, webhook (logged to `webhooks_log`), **AI step** (M38), generateSeries (B43), **stop** | Unit `engine.test.ts`, `index.test.ts` |
| **Once for each matching record** (B164) | a schedule or manual trigger may carry `each`, a filter over its table: the steps run once per matching record, which is then the triggering record. 1,000 a run, re-checked at its turn, never two runs of one workflow at once, only the caller's own records when run by hand | e2e `workflow-each.spec.ts`; unit `kinds.test.ts` |
| **Send an email** (B167) | a step that writes to one address, `{{field}}` as the field reads, with the files of a field attached; to anybody through the app's own mail server, otherwise only to people in the workspace | e2e `record-email.spec.ts` |
| **Conditional steps** | any step may carry a `when` filter — the same filter object a view and a `valFilt` constraint carry — and runs only for triggering records that match it; two steps with opposite conditions are the if and the else, `stop` plus a condition is the guard that ends a run early. A condition that cannot be evaluated does not run its step | Unit `stepCondition.test.ts` · e2e `workflow-conditions.spec.ts` |
| Templating | `{{fieldId}}` placeholders, cascade guard | Unit `engine.test.ts` |
| Visual editor (M45a) | linear flowchart with clickable step nodes and insert-between "+" nodes, on a pannable/zoomable `@xyflow/react` canvas (drag-to-reorder deliberately out of scope — ↑↓ buttons cover it); both the trigger and action pickers, and every per-step field, render from the deployment's registries (`GET /meta/workflow-{actions,triggers}`) rather than a fixed four-of-each — a third-party plugin's step looks and edits like a built-in's. Each step also carries an "only when" filter builder, and a conditional step is badged on the collapsed chain | e2e `workflow-editor-ui.spec.ts` |
| **Guided wizards** | human-guided stepped forms (the real legacy "workflow"): welcome/exit text, create/edit/**notify** steps, silent creates, prefill wiring from earlier steps, run journal w/ strict in-order advance, cancel keeps position, resume; editor lives on the same react-flow canvas as workflows (M57 P2); per-wizard start/cancel restriction on top of the workspace-wide `wizard.start`/`wizard.cancel` capabilities | Unit `wizards.test.ts` · e2e `wizards.spec.ts`, `wizard-resume.spec.ts`, `wizards-ui.spec.ts` |

## 11. Collaboration & realtime (M6, M16, Mα, Mβ)

WS invalidation bus scoped to memberships, presence dots, edit-lock banner,
bulk bar (Live #20). **Field-level edit locks** per entry×field, in-memory or
Redis-shared (Unit `fieldLocks.test.ts`). **Rich-text co-editing** with live
multi-cursors over Yjs, authorised per document; a colleague's cursor is a
thin line with their name on a tag above it, out of the text's flow and
readable on any colour (unit `caret.test.ts` · e2e `collab.spec.ts`, see
[COLLAB-EDITING.md](COLLAB-EDITING.md)). A peer's caret and selection carry a
colour derived from their user id, in the six-digit hex the collaboration layer
requires — `hsl()` passed the caret and silently emptied the selection
highlight (Unit `userColor.test.ts`).

## 12. Email (M7, M16, M17, M22 — remainder tracked as M23)

| Feature | Notes | Tests |
| --- | --- | --- |
| Platform transport | `EmailTransportPlugin` (M44 Phase 2): `@simitless/email-smtp` (nodemailer, its own `SMTP_URL`/`EMAIL_FROM`) is the default and only transport a deployment runs at once, first-registered-wins like document rendering; `sendMail` keeps the log-only fallback and `email_log` history for whichever transport is installed | Unit `email.sendMail.test.ts`, `email-smtp` · Live #21 |
| Invitation/reset/verification mails | | Unit `emailTemplates.test.ts` (the wording, in EN and FR, with params escaped) · `email.sendMail.test.ts` (the sending, configured and not) · Live #22 |
| Record emails (CRM) | `{{fieldId}}` templates per record | Unit `emailTemplate.test.ts` · Live #20 |
| **Per-app SMTP, send-as-user** | app's own server, From = acting user, reply-to, self-copy, verify + test-send, admin-only settings | Unit `appSmtp.test.ts` · Live #26 (SMTP sink) |

## 13. Files & storage (M9, M20)

Local-disk driver (static serving) or S3-compatible driver (aws4fetch) with
presign-redirect URLs; upload endpoint w/ sanitized names. Live #24.

## 14. Notifications (M7) — in-app bell, mark-read, severity levels (B24),
invitation notices. Live #8 · Unit `notify.test.ts`.

## 15. History & audit (M17, M41)

`entries_history` (hash-chained, BEFORE-snapshots; an automation's changes
are in it under the workflow's name, B153; connector syncs, inbound webhooks,
create links and the portal write it too, and the writers that do not are
listed with their reasons in B154), `user_actions`,
`webhooks_log`, `email_log`, `error_log`, and **`config_history`** — the
version trail of an app's whole configuration, de-duplicated by digest, with
restore (ids preserved; a restore is itself a version). **App locking &
certification** (M41): freeze the configuration, SHA-256 attestation, live
intact/tampered status, and a one-file audit bundle carrying both chains.
Live #21 · Unit `configHistory.test.ts`, `certify.test.ts`,
`historyAuthor.test.ts`, `connectors/sync.db.test.ts` · e2e
`config-history.spec.ts`, `automation-history.spec.ts`,
`history-writers.spec.ts`.

## 16. Polish (M19, M29) — i18n in **12 locales** (en, fr, de, es, pt, sco, gd,
cy, hu, sv, nb, fi; ~587 typed keys). **Every screen a visitor sees** is
translated: the app portal, a shared view, a published page, the public create
form, an open app with its auto-composed terms, and the invitation link (B52),
which the browser's own language selects with no session anywhere. On the
*maker's* side the data surface is: the records table and its toolbar (B48 P1)
and the schema editor including its HelpTip prose (B48 P2). **42 of 74
substantial screens go through the dictionaries; the other 32 render English
whatever the reader chose** — dashboards, the workflow and wizard editors,
roles, backups, doc templates, notifications and `/admin` among them. That set
is locked by `i18nCoverage.test.ts` so it cannot grow without somebody deciding
it should, and B69 tracks closing it. Full-dictionary lock tests, auto-detect,
switcher, account-locale sync — Unit `i18n.test.ts`, `i18nCoverage.test.ts` ·
e2e `public-locale.spec.ts`), dark theme
(light/dark/system), onboarding welcome + quick tour, a global nav drawer
below `sm` (M43 item 7 — the phone header is one row; the notification bell
stays outside it, since a badge nobody sees is not a badge),
responsive/mobile pass
— the records screen, the breadcrumb trail, the app header and the public
marketing header all fit a 390px phone without the page scrolling sideways,
while the data table keeps its own horizontal scroller (B53, e2e
`mobile-fit.spec.ts`).
Live #23.

## 17. Ops & admin (M20)

Scheduled-workflow scanner (Redis-deduplicated across instances, a Postgres
leader lock without Redis), nightly jobs that run on one instance of a fleet
(Postgres advisory locks — unit `jobLock.test.ts`), liveness `/api/health`
beside readiness `/api/ready` (database and Redis reachable, 503 from
`SIGTERM` — unit `lifecycle.test.ts`), Sentry and OpenTelemetry opt-in, quotas, retention + dormant-account sweeps (B23, both
opt-in and both destructive — see [OPERATIONS.md](OPERATIONS.md)), platform
admin (`/admin`: stats + 90-day history, error and webhook logs, user and
workspace management, quota overrides, broadcast; gated by `ADMIN_EMAILS`),
SEO surface (robots.txt, sitemap.xml, bot-facing meta pages — B25), update
check against the running build, CI (typecheck + tests on every push).
**Activation funnel** (LAUNCH.md §3): a per-account timeline of five
first-times — signed up, first app (template or from scratch, split, because
which door works is a product decision), first record, first invitation, and a
sign-in on a later day — with cohort counts and the *median* time to each. Read
from `user_actions`, `invitations` and `sessions` rather than a new event
stream, so it answers for accounts that predate it; guests are excluded and the
window is bounded, because a cohort question mixed with a year of abandoned
trials answers neither.
**Launch readiness** (LAUNCH.md §2): the settings that fail *silently* — no
mail transport, an unset entry or storage quota, no backup rotation, no
operator terms, nobody in `ADMIN_EMAILS` — answered at boot and on `/admin`.
Three states rather than two: a check the server cannot answer (has a restore
been rehearsed? do the rate limits suit a launch?) reports `decide` and stays
open, because a reassurance nobody earned is worse than a blank.
Live #24 · Unit `retention.test.ts`, `dormancy.test.ts`, `purge.test.ts`,
`seo.test.ts`, `activation.test.ts`, `readiness.test.ts` · e2e `ops.spec.ts`,
`public-seo.spec.ts`, `activation-funnel.spec.ts`.

## 18. Public surfaces (M26, M48, M32, B15, B25)

| Feature | Notes | Tests |
| --- | --- | --- |
| **Your data** (`/your-data`) | the sovereignty argument POSITION.md §4.2 makes, said as mechanisms rather than a promise: per-workspace Postgres routing, an app definition that round-trips through import, CSV/API/MCP for records, AGPL, and **no third party in the client** — no analytics, no font CDN, no avatar service, and the two things that do leave — map tiles, and address search — are both settings, one of which turns off entirely. Carries a "where the seams are" section — snapshots list files rather than copying them, moving a workspace to your own database is an operator action, leaving is not automated end to end, and a map screen draws its tiles from `MAP_TILE_URL` while address search goes to `GEOCODER_URL` — both OpenStreetMap unless an operator points them elsewhere, and `scripts/self-host.sh` says so at the end of the run that brings the stack up | e2e `security-page.spec.ts` · Unit `thirdParties.test.ts` (locks every third-party host in the client, with a reason and whether the browser goes there unprompted) |
| **How to compare** (`/how-to-compare`) | POSITION.md §3.5's comparison page, written as eight questions rather than a competitor table — a table asserts facts about other people's pricing that we cannot verify and that change without telling us. Concedes ecosystem size outright, and splits the mobile question in two: the screens are laid out for a 390px phone and tested, offline capture is the half that is missing | e2e `security-page.spec.ts` |
| **Security page** (`/security`) | the account-protection and data-control posture, said where a prospect can find it — linked from the landing footer, in the sitemap, with a bot-facing meta card. Carries a "what we do not claim" section (no SOC 2 report, self-hosting responsibilities, SSO is per deployment rather than per workspace, a document template being authored HTML trusted inside its workspace, and accessibility being an automated floor rather than an audited claim), because a page that lists only strengths teaches a careful reader to discount all of it | e2e `security-page.spec.ts` |
| Open apps | publish an app read-only at `/open/:ws/:app`, optional passphrase, optional public submissions, auto T&C page | e2e `public-seo.spec.ts`, `files-access.spec.ts` |
| Perspective shares | capability token → `/p/:token` read-only view, unauthenticated API; embeddable (copy-paste `<iframe>` snippet, `?embed=1` drops page chrome) — see [docs/OPERATIONS.md](OPERATIONS.md) §Embedding. A revoked or mistyped link answers with a written notice (`PublicNotice`, shared by all four public readers) rather than the server's own error string | Live #19 · e2e `embed-ui.spec.ts`, `public-dead-links.spec.ts` |
| Per-type create links | server-minted revocable secret → one-record public submission form; embeddable the same way | e2e `create-link.spec.ts`, `embed-ui.spec.ts` |
| **Inbound webhooks** (M45 n8n bridge) | per-table secret URL external systems POST JSON to; key→field mapping with dot-paths, optional match field for upsert, unmapped keys ignored, deliveries logged, rotate/revoke; maker-facing panel in the schema editor to mint/map/revoke — see [docs/INTEGRATIONS.md](INTEGRATIONS.md) | Unit `inboundHooks.test.ts` · e2e `inbound-hooks.spec.ts`, `inbound-hooks-ui.spec.ts` |
| **External end-user portals** (M48) | a second class of identity: app grants that are *not* workspace membership and cost no seat. Sign-up (rate-limited, enumeration-safe, email-verified) or **magic-link** passwordless sign-in; per-table visibility rules — own rows / filter with `{{me.email}}`-style tokens / all rows — plus a submissions toggle, all enforced server-side; maker-side portal-user list with revoke, and invitations for named people (B147, below). The front door names the app it belongs to and offers sign-up only where the app accepts it (public `portal/:ws/:app/meta`, which answers an app's own details only when it actually has a portal — an app with neither sign-up nor an exposed table says it is not available rather than asking a stranger for an account). Somebody who arrives signed in is never shown the sign-in card: the page waits while their access is granted, and where the portal has not let them in it says which account that is and offers a way to sign out and use another (B138). **Organisations + end-user roles** (M48): `portal_orgs` scoped to one app's portal, `portalAccess.mode: "org"` sharing records inside one, and roles (`admin`|`member`) read defensively so the pre-feature `"portal"` default needs no migration; an org **admin** sees the roster (`GET …/org`), a plain member is refused. **An org-less end-user in "org" mode falls back to their own rows, never to all** — absence of information must not widen access. Deleting an org leaves its people their access. **GDPR self-service** (M48): `GET …/export` hands the end-user their account facts plus the rows they *created* (ACL-scrubbed as a viewer, translations included, rate-limited) — rows they merely *see* under access mode "all" are the maker's data and are excluded; `DELETE …/me` ends the grant and, by default, **detaches** their rows (`created_by` severed, records survive) because the maker is the data controller — `config.portalErasure: "delete"` is the maker's opt-in to true deletion, which takes the records' history rows and files with them (B155), and the response states the honest limit (detaching does not reach personal data modelled inside a row). The platform account is never touched. **A stored content-language preference per grant** (M58 P2): the portal opens in the end-user's language on any device with no `?lang=` carried around — explicit `?lang=` still wins for shared links, undeclared languages are refused, and the language switcher writes the choice through `PUT portal/:ws/:app/lang` | Unit `portalAccess.test.ts` + `wire.test.ts` (translations scrubbed before resolution — a hidden field cannot come back through its translation) + `portalPrivacy.test.ts` (erasure mode reads defensively) + `portalOrgs.test.ts` (the scope matrix incl. the org-less fallback; only "admin" is admin) · e2e `portal.spec.ts` (incl. the named front door, the hidden sign-up tab, the app with no portal, the stored language applied/overridden/cleared, and export/erasure: only my own rows exported, detach by default, delete on opt-in, and no copy left in the deleted records' history) · e2e `portal-orgs.spec.ts` (an org shares its records, an org-less user still sees only their own, the roster gated by role, and another app's org refused) |
| **Public template catalogue & demos** (M32) | `/templates` catalogue and a demo page per template rendering its real tables and field kinds, with one-click "use this template" (guest account → workspace → imported app) | Unit `templatePreview.test.ts` · e2e `templates-public.spec.ts` |
| Landing page | generic open-source `/welcome` (concept carousel, template showcase); the branded page overrides it in a commercial build (M47) | — |
| SEO | robots.txt, sitemap.xml (open apps + every template), locale-prefixed bot-facing meta pages with OG/Twitter cards and JSON-LD | Unit `seo.test.ts` · e2e `public-seo.spec.ts` |
| Server-written HTML | the four responses that are not React — the bot meta page, a printable document, a transactional email, an emailed link's landing — escape every value they interpolate, through one `escapeHtml` and a `scriptJson` for the `<script>` case `JSON.stringify` gets wrong | Unit `serverHtml.test.ts` (audits the interpolations, exemptions must state a reason) · `html.test.ts` · e2e `html-injection.spec.ts` |

## 19. Machine access & AI (M33–M36, M38, M39)

| Feature | Notes | Tests |
| --- | --- | --- |
| API tokens | `sim_…` personal tokens over the whole REST surface; **scoped** tokens (per-workspace, read-only) enforced in the session layer | e2e `ops.spec.ts` |
| MCP server | `@simitless/mcp-server` exposes the platform as MCP tools for agents | — |
| AI provider config | per workspace: Anthropic or any OpenAI-compatible endpoint (incl. self-hosted); key write-only. No platform key, no call home | Unit `ai.test.ts` |
| Build-with-AI | describe an app → definition generated, validated and imported through the ordinary path | Unit `ai.test.ts` |
| Ask-your-data | question → answer over the records **this reader** may see: all three read controls resolved before the model is reached — type ACL (403, ahead of the AI-configuration check, so a refusal never depends on whether a provider is set up), row-level security, then the field scrub. Read-only by construction | Unit `ai.test.ts` · e2e `document-acl.spec.ts` |
| AI in the builder | NL→formula (dry-evaluated), suggest-fields, CSV mapping proposal, NL→workflow **draft** (returned for review, never auto-created) | Unit `ai.test.ts` |
| Workflow AI step | an action that calls the model mid-automation | Unit `engine.test.ts` |
| External connectors (M39) | `ConnectorPlugin` contract + `http-json`/`csv-url` connectors: pull external data into a table, on demand or on a cron schedule (read in the workspace's time zone, B112), append or upsert-by-key | Unit `connector-http/index.test.ts`, `connectors/sync.test.ts`, `connectors/scheduler.test.ts` · e2e `connectors.spec.ts` |
| Two-way sync (B173) | a connector whose service can be written to keeps a table and the service in step: fields chosen one by one with their column and direction, records recognised by a field, a setting for who wins when both changed, a preview that writes nothing, no deletion ever spread. Links between records travel where both tables are kept in step (B176). Airtable, HubSpot (B174) and Notion (B177), none yet tried against a real account | Unit `connectors/merge.test.ts`, `connector-airtable/index.test.ts`, `connector-hubspot/index.test.ts`, `connector-notion/twoWay.test.ts`, `connectors/twoWay.db.test.ts` (needs Postgres) · e2e `connectors.spec.ts` (the setting only) |
| Credential vault | workspace secrets AES-256-GCM at rest, never echoed; multi-key pool with per-key rate limits for enrichment/connectors | Unit `credentials.test.ts`, `credentialPool.test.ts` · e2e `credentials.spec.ts` |

Design and risks: [AI.md](AI.md).

## 20. Plugin SDK (`@simitless/plugin-sdk`, MIT)

`defineFieldType` — one declaration per kind carrying a zod value schema, a
zod config schema and the hooks, with both types **inferred** so a plugin
author writes no annotations and a mistyped config key is a compile error
(M62; all 28 built-in field plugins and 56 kinds are on it, and the schemas
become named components in the OpenAPI document). Server field hooks
(validate/deserialize/normalize/generateDefault/compute/
toText/operators), client contract (Input/Cell/ConfigEditor/Stats + contexts),
`ViewPlugin`, `AppViewPlugin`, `ExporterPlugin`, `ConnectorPlugin`,
`WorkflowActionPlugin` (M44 P1 — the engine's actions are a registry;
`@simitless/workflow-actions` ships createEntry/updateEntry/webhook/ai, and the
contract passes *capabilities* rather than database or network access so a
third-party action cannot skip the write pipeline, the SSRF guard or the AI
budget), `WorkflowTriggerPlugin` (M44 P1 — the matching half:
`@simitless/workflow-triggers` ships manual/entryCreated/entryUpdated/schedule,
each either event-driven (`events` + `matches`), time-driven (`isDue`) or
neither, which is what "manual" is; the same change stopped `kind` being a
build-time enum, without which an installed action or trigger could be
dispatched but never saved), `WidgetPlugin` (M44 P2 — `@simitless/widgets`
ships stat/graph; a widget fetches its own data via a `stats` capability
rather than receiving it as a prop, since the host cannot know a
third-party kind's data need in advance; echarts stays out of the main
bundle by registering only from the already-lazy-loaded dashboard modules),
`DocumentRendererPlugin` (M44 P2 — `@simitless/doc-templates`'s `fieldTags`
renderer is the {{fieldId}}/{{#each:…}} syntax document templates have
always had; the DB work behind a tag — loading a record, mapping a field's
kind to markup, the depth/row caps on a nested block — stays in the host
behind `fieldHtml`/`renderEach`, so an alternative syntax reimplements only
parsing. No per-item kind picker exists for this one — a deployment runs
one renderer, `registry.documentRenderer()`, swapped by which package
`plugins.ts` lists),
plugin-contributed formula functions, `expandSpanOccurrences`, and the M47
commercial composition hooks (a closed build injects plugins and a branded
landing without forking). Unit `index.test.ts`, `client.test.ts`,
`defineFieldType.test.ts`, `safeRegex.test.ts`.

---

## Audit findings — status after the follow-up milestones

Everything the 2026-07 audit surfaced has since shipped (each ✅ = merged PR,
live-verified):

| Gap found by the audit | Milestone | Status |
| --- | --- | --- |
| Platform email parity (i18n templates, notification emails, prefs/unsubscribe, quota alerts, broadcast) | M23 | ✅ #30 |
| App rename/icon/delete, JSON export/import, default perspective, recalculate, account deletion | M24 | ✅ #28 |
| Document templates / mail-merge (invoices, labels; barcode/color/image aware). Read controls resolved **per level of the recursion** — printing an invoice is not permission to read its line items — so a hidden field is scrubbed from the page, a denied table is a 403, and a record row-level security hides simply does not render | M25 | ✅ #29 (+ barcodes #32; ACL 2026-08-16, e2e `document-acl.spec.ts`) |
| Public/open apps, join requests, per-app access, geocoding (`GEOCODER_URL`; empty turns address search off) | M26 | ✅ #31 |
| Minor backlog (custom CSS, icons, storage quota, stats history, …) | M27 | ✅ #32 |
| Map shapes (leaflet-draw equivalent, `geoshape` kind) | M28 | ✅ #33 |
| Ops follow-ups (Playwright e2e, OTel, scheduler dedup) | M20b | ✅ #34 |
| Every e2e test also asserts the **browser had nothing to say**: an uncaught exception fails with no allowlist, a console error or warning fails unless a named cause covers it, and a request URL with an empty, `undefined` or `null` path segment fails | B71 | ✅ `tests/e2e/specs/fixtures.ts` |
| **Offline capture**: a new record made with no connection is held on the device (IndexedDB, per account), survives the tab closing, and is sent when the connection returns. A replay the server refuses is **held with the server's own reason**, to edit and retry or discard; a transport failure just waits. Creation only — a queued edit would undo the per-field merge two people editing one record depend on | B77 | ✅ Unit `capture/queue.test.ts` · e2e `offline-capture.spec.ts` |
| **Accessibility**: fifteen screens pass WCAG 2 A and AA on every rule axe can check — colour pairs for light and dark, an accessible name on every control, one `<h1>` naming each screen, a `<main>` on the signed-out door, named navigation landmarks, and both overlays (record popup, edit drawer) declared as real dialogs. One best-practice rule is baselined with a reason; a WCAG rule may never be baselined | B75 / B76 | ✅ e2e `a11y.spec.ts` |
| 12 UI locales (en/fr/de/es/pt/sco/gd/cy/hu/sv/nb/fi) | M29 | ✅ #36 |
| Self-hosted management (users, workspaces, per-workspace quotas in /admin) | M30 | ✅ #37 |
| Anonymous guest accounts with claim-by-sign-up | M31 | ✅ #37 |
| Legacy app-model catalog + template gallery | M21 | ✅ `@simitless/templates` (70 models, CC-BY; two with views, a dashboard, formulas and example records: B175, B179) + in-app gallery |
| Example records in a template (B175) | records under `entries` of a definition, dated from the day the app is made, left out with a tick | Unit `sampleRecords.test.ts` (every template against the installing code) · e2e `sales-template.spec.ts` |
| Invoicing template (B179) | quotes, invoices, credit notes, payments, a dashboard of what is owed and late, three printable documents | e2e `invoicing-template.spec.ts` |
| Platform landing page with live template demos | M32 | ✅ public catalogue + per-template demo pages, one-click launch, sitemap/meta |

**Still open** (tracked in [ROADMAP.md](ROADMAP.md), not audit findings):
M37 the learning app-builder; B173's further services and M39's mirror-mode sync (its credentialed
source kinds — Airtable, Notion — shipped in P3, see DECISIONS.md's M39). M44
is now fully shipped: workflow actions, triggers, dashboard widgets, the
document renderer, email transport, and `ImporterPlugin` (CSV and Excel,
both client-side) are all plugins. R2's
prompt-injection red-team pass and rate limiting on the public surfaces are
both done — see docs/AI.md §5 and OPERATIONS.md §Abuse protection. **M45 is
now fully shipped**: the n8n bridge — outbound webhook action, inbound
webhooks (with a maker-facing UI to mint one), and personal API tokens,
walked through in [docs/INTEGRATIONS.md](INTEGRATIONS.md) — and the visual
editor, now a pannable/zoomable `@xyflow/react` canvas over the same linear
trigger → action chain. **M57 is now fully shipped too (P1+P2)**: wizards
render on that same canvas, gained a `notify` step kind, and per-wizard
start/cancel restriction — see DECISIONS.md's M57 section. M39 P2 is done
too: scheduled sync (cron), upsert-by-key, and a second connector kind
(`csv-url`). The OpenAPI document is done too: every route, every request
body, and now every response shape — including `entries.ts`'s branching
list endpoint — is
published and drift-tested; see DECISIONS.md's OpenAPI entry (Component-audit
backlog item 3).

Intentionally out of scope: payments/Stripe, products/subscriptions,
invoicing/billing, product landing pages, prospects CRM, billing-user flows
(🔒 private per licensing decision — none of it exists in this repo);
Meteor-era plumbing (tracking sessions, keepactive, runAdminCode, geoip,
accounts-templates artifacts) marked 🚫 obsolete.
