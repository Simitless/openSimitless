# Legacy source coverage — the systematic review

**What this is.** A feature-by-feature comparison of the legacy Meteor platform
(`legacy/simitless-pro/src/imports/`, archived in-repo) against this codebase,
produced 2026-07 by reading the legacy **source** module by module — not its
docs. It supersedes the method-level [PARITY-AUDIT.md](PARITY-AUDIT.md) where
they disagree: that audit enumerated Meteor methods, which missed features
living in Blaze templates, field definitions and client tools, and led to two
misreadings (formulas, workflow triggers) that this review corrects.

**Verdicts.**
✅ implemented (equivalent or better) · 🟡 partial (core there, listed pieces
missing) · ❗ was misinterpreted — corrected or re-specified ·
⬜ missing → roadmap entry · 🚫 deliberately not ported ·
🔒 commercial scope (private repo per licensing decision).

Every ⬜/🟡 row names its action: either it shipped as code in this branch
(**code: …**) or it points at a roadmap entry (**→ M…/B…**): still-open
ones live in [ROADMAP.md](ROADMAP.md), shipped ones in
[DECISIONS.md](DECISIONS.md), and either way the entry's spec references the
legacy files.

---

## 1. Field types (`tools/systemfields.js`, `data/client/inputs/`)

Legacy registry: 46 live field codes + capability flags + per-kind filters,
stats, converters.

| Legacy | Verdict | Notes |
| --- | --- | --- |
| Text family (text, textblock, richtext, webcontent, url, email) | ✅ | plugins `field-text`/`-textblock`/`-richtext`/`-web`/`-url`/`-email` |
| `tel`, `parcel`, `password` | ❗→✅ | were silently dropped (FEATURES.md claimed "every legacy field code covered"); **code: added to `@simitless/field-text`** — tel: link cells + loose intl validation; parcel: uppercased tracking refs; password: value stored, `toText` masks so labels/search/refs never leak it |
| Numeric (number, slider, money, order, rating, voting, cumulvote, identicode, identitext) | ✅ | incl. auto-increment seeding (`newFieldInit` equivalent) |
| Date/time (date, datetime, time, startend + recurrence, duration, timezone) | 🟡 | startend stores span; recurrence exceeds legacy. **Downgraded 2026-08-04**: legacy stored datetime/startend as **UTC instants** and rendered zone-aware per viewer (display-zone switcher, `hideTZ`); the new naive wall-clock storage loses cross-timezone exactness → **B35** |
| Selects (valueselect, namedselect, indexselect, buttonselect, dropdownselect, multinamedselect, carouselselect, valuesuggest) | ✅ | incl. the two kinds legacy only planned (carouselselect, valuesuggest) |
| tags, categoriestags, userstags, userselect | ✅ | |
| checkbox, checkicon, toggle | ✅ | |
| latlng, latlngmap | ✅ | + `geoshape` (M28) exceeds legacy (server geocoder was commented out there) |
| file, image, audio, video | ✅ | upload/serving/presign; **B13 shipped** the legacy client-side image downscale + thumbnail pipeline (`uploadZone` port, same 2500×1600/0.75 constants), the full-screen preview overlay (PDF/Office/audio/video), and — P2 — captured video poster frames (closing the TODO legacy itself never did) |
| objectselect, multiselect (+ objectsuggest) | ✅ | |
| color, barcode, button, namedlink | ✅ | barcode adds camera scan (exceeds) |
| calculation | ✅ | tree-stored formulas, 286 functions, per-node trace, init/manual modes — exceeds legacy (last-10-runs `CalculationHistory` replaced by on-demand trace; `calcExplain` prose → builder shows per-node values) |
| Per-field UX (history drawer, stats popup, quick edit, recalculate, conflict banner, fieldLocker) | ✅ | history+restore, stats panels, edit locks, presence |
| **Field-kind conversion** (`data/dataMigration/` — N×N converter matrix over 20 storeAs kinds, lossy flags, format/joint/radix args) | ❗→✅ | **code: M59 shipped** — dry-run preview, batched history-recorded sweep, kind flipped after data; matrix derived from plugin `toText`/`deserialize`/`validate` instead of a hand-written table; lossy drops counted and confirmed; P2 added the format/joint/radix conversion args. File-field conversion remains open (see M59 notes) |
| Capability metadata (canBeMain, inlinable, wide, bulkEditable, importable…) | ✅/🚫 | expressed structurally (plugin hooks, view configs) rather than as a flags table |

## 2. Views & display (`systemfields` object kinds, `workspace/client/views/`)

| Legacy | Verdict | Notes |
| --- | --- | --- |
| table, tableh, cards, cardssm, tree, kanbanlist, calendar, agenda, map, gallery×3, folder, audiolist, videolist, discussion, checklist/bulletlist/orderlist/indexlist | ✅ | 21 view kinds as plugins (`table` itself is built-in); gantt shipped (legacy only planned it). **B32 P1 shipped** kanban drag-between-columns and orderlist drag-reorder (both with keyboard equivalents, backed by an atomic renumber endpoint). The `folder` kind had been a tree skin rather than legacy's file-folder browser; **B32 rebuilt it** as the tiled wall it is and moved it out of `view-tree` |
| `panel` (singleton sub-record shown inline), `fullcontent` (one record fills the page) | ✅ | **B14 shipped** — `@simitless/view-singleton`, 23 view kinds total |
| **Configurable record label** (`displ`/`displc` arrays on a type) | ❗→✅ | new side used a "first text-ish field" heuristic only; **code: `config.displayFields`** on object types — ordered field list honoured by `displayValueOf` everywhere labels appear (relations, search, refs, public pages), chip-picker UI in the schema panel |
| Per-type display options (~40 keys: openScreen, popMode, noTitleMenu cascade, direct barcode access…) | 🟡 | colour, page size, portal, ACL exist; **B15 shipped** the 9 list/table chrome toggles (search/bulk/columns/count/page-size/import/export/view-switch/title); **B15 P2 shipped** the popup editor + its cascade (`EntryPopup.tsx`/`EntryDetail.tsx`), **P3** guest capture (interstitial + prospects), **P4** sub-table-as-tab, **P5** inline cell editing + accordion form; **`displc` display colour shipped** (`config.displayColorField` — a colour field, or any select carrying `config.optionColors`, tints each record where a view shows one; resolved at read time rather than denormalised onto every record as legacy did, which is why legacy's propagation TODO never got written); still open: the smaller standalone items (direct barcode access, hidden-helper-field spike) — see **B15**. Separately, the per-**field** display options (`opts.*`) shipped as **B30** |
| `linkcreate` — per-type public create URL (`?createRecord=<secret>`) | ✅ | **B15 shipped** — server-minted secret, rotate/revoke, `/create/:ws/:secret` public form through the full validation pipeline |
| App main-screen views (lists/sun/mobile/data/type/dash/puzzle/tab/accordion/buttons) | ✅ | `@simitless/app-views`, all 10 kinds (M44 P3); **sun** redrawn as the legacy scene (sky and land, card piles, the app's book, arrows; the lost `assets.simitless.net` pictures redrawn as SVG), mobile tiles on a narrow screen (#521); each pile with its record count and a new-record link, given to who may add (#523) |
| Per-app theming from one brand colour (`appColors.js` palette generator: contrast/complement/split-complement + 7 lighten/darken steps as CSS custom properties) | ✅ | **B16 shipped** — ported with legacy variable names intact (old custom CSS keeps working), applied on app/open/portal pages |
| Filters (per-kind operator sets, AND/OR tree, geo_within) | ✅ | filter tree + per-kind operators → SQL |
| Sort/group/columns/pagination, keyboard nav | ✅ | |
| Stats (14 types incl. deviation, domainDistrib, timeDistrib) | ✅ | per-kind Stats panels |
| Perspectives (saved limit/sort/text/filter/columns/group/display-override; public+private defaults; ownership transfer on delete; `?ppv=` URL load) | ✅ | **B17 shipped** — applying a perspective already restored view kind/filters/table state; now the URL carries `?ppv=` (shareable deep link, honoured on load, beats the default) |
| Bulk actions | 🟡 | select/bulk edit/delete/email ✅; **B18 shipped** bulk doc-template render (print/PDF) + CSV of selection; **B18 P2 shipped** select-all-matching (`idsOnly` returns every matching id + total, capped, then acts on the whole match set); **filter-to-selection shipped** (2026-08-03, found missing by a legacy-source audit); **stats-over-selection shipped** (2026-08-07) by lifting the selection out of `EntriesTable` into `EntriesArea`, so the panel, the table and the view plugins all read one ticked set |
| Graphs/dashboards | ✅ | ECharts 10 types (M40) vs legacy nvd3 6 (whose renderer was dead code in the final snapshot — nvd3 absent from the manifest, draw call commented out). **B31 shipped** the mechanics the type count hid: x/y multi-series raw-point mode (one x — numeric or date/datetime — vs ≤10 numeric y fields, cap now server-enforced where legacy only hid the add button), per-widget filters on both modes, sort/limit on grouped mode, guarded numeric casts. Legacy series cache modes 🚫 (stale snapshots that existed to avoid re-fetching 200k rows client-side; server queries make them moot); pin-graph-to-landing follows landings (B27) |

## 3. Formulas & calculated fields — ❗ corrected before this review

The original misreading (formula features assumed equivalent because a parser
existed) is what triggered this review. Now: JSON-tree storage (the legacy
`calcModel` idea, kept), graphical builder + text editor over one storage,
286 functions vs legacy ~137, per-node trace endpoint, init/manual/auto modes,
read-only fields, enrichment fields with provenance + credential store +
multi-key rate-limited pools. See [FORMULA-FUNCTIONS.md](FORMULA-FUNCTIONS.md),
[ENRICHMENT-SERVICES.md](ENRICHMENT-SERVICES.md).

## 4. Workflows (`workflow/`, `tools/workflowConfig.js`) — ❗ re-read from source

The second misreading, reversed by the source: legacy "workflows" were
**human-guided wizards**, not automations. Only the `manual` trigger and the
`create`/`edit` step kinds were ever live (datatrigger/datacheck/pagecheck/
filecheck triggers and type/context/user/valid/notify/email steps are all
commented out; their settings templates are empty stubs).

| Legacy | Verdict | Notes |
| --- | --- | --- |
| Automation triggers/actions | ✅ | new engine (manual, entryCreated, entryUpdated, cron schedule; createEntry/updateEntry/webhook/ai actions) **exceeds everything legacy actually shipped** |
| **Guided wizard runner** — welcome/exit text, ordered create/edit form steps, variable wiring between steps (`src: def|prev`, sibling constraints, `getFromEarlierSteps`), per-run journal (`workflow_run`: execOrder, per-step output, done/doneBy, cancel keeps position), "validate to next step" gating, rights workflow-view/start/cancel | ❗→✅ | **code: M57 P1 shipped** — wizards + run journal, silent creates, prefill wiring, strict in-order advance through the ordinary entry routes ("validate to next step" = the entry write succeeding), cancel keeps position, viewer start refusal; **M57 P2 shipped** per-wizard capability grants (`wizard.start`/`wizard.cancel` + `restrictedTo`, migration 0032); only sibling-constraint wiring remains |

## 5. Data platform (`data/`, `tools/dataManager`, import/export)

| Legacy | Verdict | Notes |
| --- | --- | --- |
| CRUD, validation, defaults, per-field history + restore | ✅ | |
| Value-history **diff rendering** | 🚫 | legacy had the same TODO (never implemented) |
| CSV import wizard (PapaParse streaming, per-column converter settings, parent column, quota estimate) | 🟡 | import + mapping + per-row errors + AI mapping ✅; **fuzzy auto-mapping** was exact-match only — **code: legacy `tools/likeliness.js` Levenshtein ported** (`apps/web/src/fuzzyMatch.ts`) so near-miss headers map; **B19 shipped** per-column converters (comma decimals, D/M/Y dates, custom separators) + parent-column/global-parent nested import. Dedupe/URL-source were "Coming Soon" stubs in legacy too 🚫 |
| Export | ✅ | CSV + JSON + zip app export via `ExporterPlugin` (legacy was CSV-only); PDF sheets; doc templates |
| `.simitless.zip` app export/import with ID substitution | ✅ | M24 JSON/zip round-trip with id remapping |
| Transform models (document templates: `{#type:id#}`, nested loops, barcode tags; print/PDF/rich) | ✅ | `doc_templates` + renderers (M25), including nested `{{#each:container:template}}` loops over sub-tables *and* relation fields (depth-capped); **B18** added bulk render |
| Full-text search (Mongo `$text` + score sort), Snowball stem highlight, fuzzy Levenshtein | ✅/🟡 | tsvector + websearch + ⌘K global search ✅; **B20 shipped** hit highlighting in the palette |
| Editing conveniences (throttled inputs vs remote overwrite, field locks, quick edit) | ✅ | |
| Per-record positions tracking (`trackingCentrale` background GPS into a field at an interval) | ✅ | **B21 shipped** the in-form toggle + the background centrale (P2): cross-navigation record tracking with floating pill, wake lock, reload-resume, sign-out stop |

## 6. Accounts & security (`security/`)

| Legacy | Verdict | Notes |
| --- | --- | --- |
| Email/password + verification + reset, error masking against enumeration | ✅ | Better Auth |
| Anonymous guests + guest→account merge | ✅ | M31 claim-by-sign-up |
| OAuth (9 providers declared, **handler commented out** — never live) | 🚫/⬜ | legacy never shipped it. M48 P2 has since landed as visibility rules + **magic-link** sign-in, so social/OIDC login now needs its own number: portal social login (M48 P3) and self-host SSO (B6) |
| 2FA / lockout | n/a | legacy had **none** (source-confirmed); **shipped B55** — TOTP + ten single-use recovery codes, enrolment separate from arming, ten failures per account earn a fifteen-minute lock; **B56** adds passkeys (WebAuthn), which the legacy platform had no equivalent of at all |
| Rights engine (30+ right codes, role groups, per-object override cascade data→type→app→org, defaults, locked-admin guards) | ✅ | M56 capability grants + role floors + type ACL + row-level security + field ACL. **M56 P2 finished the guard sweep**: P1 had migrated only a representative set, leaving connectors, backups, AI, SMTP, the portal, the audit bundle and app locking on bare `requireRole` — ranks no custom role could satisfy. Eight new keys carry those, each at the floor that guarded it before (`app.lock` stays owner). Zero `requireRole` calls remain in the route layer. **Per-type/per-app scoped overrides shipped** (2026-08-07, control migration `0033`): `custom_roles.scoped_capabilities` narrows a grant to one app or one table — legacy's per-object override cascade, expressed additively, with a grant on a table covering its fields |
| Billing-user transfer handshake | 🔒 | commercial |
| Sessions list + logout-other-clients, multi-email per account | ✅ | **B22 shipped**: sessions screen (device, IP, revoke each / all others) + secondary emails with verification and promote-to-primary; login stays on the primary |
| Avatar (upload + Gravatar), referral codes | ✅/🔒 | **B22 shipped** avatar (upload → Gravatar → initials); **B72 dropped the Gravatar link** — it sent a hash of every colleague's address, from the viewer's browser, on every screen with a member on it. Upload → initials; referrals commercial |
| Concurrent-session quota + waiting room (+10% peak tolerance, org-billing alerts) | 🔒 | seat quotas are commercial; entry/storage quotas exist |
| Dormant-account retention crons (mark @10 months, delete +2, warning email) | ✅ | **B23 P2 shipped**: opt-in daily sweep — warn by email, grace period, delete via the normal ownership-safe path; `undeletable` admin flag |
| DDP rate limit (25 calls/s/connection) | ✅ | per-credential limiter + AI rate limits, and backlog **#9 shipped** the shared per-IP fixed-window limiter on the public surfaces (`modules/rateLimit.ts`) |
| `runAdminCode` server eval, geoip via third party, Tawk/Hotjar embeds | 🚫 | deliberately not ported |

## 7. Collaboration, notifications, email (`workflow/notifications`, `emails/`, `tools/userStatus`)

| Legacy | Verdict | Notes |
| --- | --- | --- |
| Presence (online/idle tri-state, per-connection), edit locks + "X is editing" tags, mutualized subscriptions | ✅ | WS bus + presence dots + lock banners |
| In-app notifications | ✅ | **B24 shipped** — severity levels w/ bell accents, same-day dedup (`tooOften`), presence-aware email (criticals always email) |
| Email templates (9), type-driven opt-outs (`profile.pref.email.*`), signed unsubscribe links, EmailSent audit | ✅ | M23 i18n templates, prefs/unsubscribe, `email_log` |
| Invitations (merge on re-invite, partial revocation) | ✅ | token invites w/ roles; **merge-on-reinvite shipped with B24** (pending invitation updated instead of stacked) |
| Per-app SMTP + send-as-user | ✅ | + encrypted at rest (exceeds) |

## 8. Platform, ops & misc (`app/`, `db/`, `tools/`, `components/`)

| Legacy | Verdict | Notes |
| --- | --- | --- |
| App options (open, market, passProtect, guest capture, per-app SMTP, custom CSS, white-label flags) | 🟡 | open/openSubmit/passphrase/custom CSS ✅; `market` superseded by a real publish/install marketplace → **B29 shipped**; guest capture and the popup-editor cascade **shipped** (B15 P2/P3); the white-label flags (`wl`→`config.whiteLabel`, `greyhead`→`config.greyHeader`) **shipped** (B32) — attribution only; resale stays commercial. Audit note: `passphraseSensitive` is declared config but `open.ts` compares passphrases exactly — dead config, needs the one-line enforcement or removal |
| Model/template system (catalog, quotas, tags/jobs wizard) | ✅/🔒 | M21 template gallery, also shown on the public marketplace under the workspaces' listings (legacy's marketplace was where ready-made apps were found); model marketplace economics commercial |
| Landing pages (sections, live chart embed, publish) | 🟡 | **B27 P1 shipped** (2026-08-07): the three pieces were already built and unreachable — sections/prose are an M60 notebook page, the live embed is M60 P2's embed node, and publishing is `page_shares` + `/public/page/:token`, which had no UI and no reader. P1 added the publish control and `/p/page/:token`; embeds render as iframes onto each embedded view's *own* public share, so an unpublished one draws nothing. **P2 shipped**: `config.landingPageId` names one page as the app's front door, served token-free at `/open/:ws/:app` (and so at its M49 domain) — public even when the app is not open and not behind its passphrase, because the landing is where a maker explains there is one, and neither widens anything: it is the same loader the token route uses (M32 shipped only the **platform** landing + template catalogue) |
| **Per-record multilingual content** (`i18n.<lang>.<field>` on data + resolution chain + edit-language switch + completeness colouring) | ❗→✅ | **code: M58 P1 shipped** — sibling `entries.i18n` map, translatable-field flag, app content languages, per-language tabs w/ completeness colouring, `?lang=` resolution on public pages, ACL-scrubbed like data; **M58 P2 also shipped**: `?lang=` visitor switcher on public pages and translations flattened into extra export columns |
| SSR SEO (OpenGraph/JSON-LD/sitemap/hreflang/robots) | ✅ | **B25 shipped**: server-rendered meta pages for link bots (Caddy-routed), robots.txt + sitemap.xml of open apps, client head tags, optional locale URL segment on public routes |
| Language handling (browser detect, profile lang + suggest-to-switch, locale-prefixed URLs) | ❗→✅/🟡 | browser detect existed; profile locale was write-only (emails) — **code: account-locale sync** (adopt silently on fresh devices, one-time suggest banner in the *suggested* language on conflict, never forced). Locale in URLs is deliberately **not** ported to private app routes (a shared link would force the sharer's language on the recipient); public surfaces get an optional locale segment with B25 (hreflang) and app content availability joins M58 |
| Legal: licences catalogue (13 codes + compat matrix), auto-generated T&C | ✅ | data licences shipped (M50-gap closed); **B25 shipped** the auto T&C page for open apps + the compat matrix (relicensing warning on table overrides) |
| Admin backoffice (20 screens: stats, day stats, sessions+perf, prospects, models, errors, webhooks, mailing, invoices) | ✅/🔒 | /admin stats/users/workspaces/emails ✅; **B26 shipped** error-log (5xx capture, control migration 0019) + webhook-log screens; prospects are now **open-source** (B15 P3 guest capture, per-app lead list); invoices/mailing-templates commercial. Audit caveat: the legacy live-ops subset (sessions list + counts, `historySessions` perf archive, server status) has no equivalent → **B32** |
| File preview (PDF iframe, **Office Online embed**, audio/video players, keyboard nav) | ✅ | **B13 shipped** — overlay with all four inline modes + download card, Esc close; P2 added multi-file ←/→ navigation over gallery sets |
| Retention crons (history cleanup @6 months, quota divergence repair, day stats, HistorySessions purge) | ✅ | purge on delete ✅; **B23 shipped** opt-in daily retention (history + activity log) + the dormant-account cycle (P2 follow-up); **orphaned storage objects shipped** (2026-08-07) — until then nothing ever deleted an uploaded file (`StorageDriver` had no `remove`), so a deleted record or purged workspace leaked its files forever. Mark-and-sweep with a grace period, because a deleted record can be rolled back |
| PWA install prompt, forced-reload on deploy, DDP progress bar, QR-of-page popup, social share, WordPress contextual help, info-collect bot, print stylesheet | ✅/🚫 | **backlog #10 shipped** (manifest + service worker + offline banner, DECISIONS.md); **B26 shipped** deploy-reload (update banner + staggered hidden-tab reload); print CSS ✅ (doc templates); the rest 🚫 (era-specific chrome) |
| Utility layer (uniqueColor, contrastColor, sanitizeHtml, deepDiff, dotted paths, reactive vars, timesync, SSR renderer…) | ✅/🚫 | equivalents exist where needed (sanitize-html, structured history diffs); Meteor-specific plumbing 🚫 |
| Stripe billing, VAT engine, resale pricing, plans-from-Stripe-metadata | 🔒 | commercial repo, unchanged decision |

---

## Copyable-code register

The user owns the legacy copyright; code taken directly is tracked here:

| Legacy source | Where it landed |
| --- | --- |
| `tools/likeliness.js` (Levenshtein fuzzy match) | `apps/web/src/fuzzyMatch.ts` (ported to TS; per-word matching fixed — see file header) |
| `tools/systemfields.js` field semantics (tel/parcel/password) | `plugins/field-text/src/index.ts` |
| `appColors.js` palette generator | `apps/web/src/appColors.ts` (+ tests) — B16 shipped |
| `workflowConfig.js` step/variable-wiring model | spec basis only (no code copied) — landed as `modules/wizards.ts` + `wizardStepSchema` in M57 |

## What this review changed in code (highlights)

1. **Configurable record labels** — `config.displayFields` (legacy `displ`),
   honoured by every label site + schema-panel picker + tests.
2. **Three missing field kinds** — `tel`, `parcel`, `password` (registry test
   now locks 56 kinds).
3. **Fuzzy CSV auto-mapping** — legacy Levenshtein port + tests.

The review then drove the whole B13–B26 series (media pipeline & preview,
singleton views, per-type option sweep, app-colour palette, webmail deep
links, secondary emails, retention & dormancy, notification severities, SEO
surface, ops screens…), plus M57 wizards, M58 per-record i18n and M59 kind
conversion — each recorded inline above with a **code:** note.

Everything else above carries an M-number (major) or B-number (backlog) —
in [ROADMAP.md](ROADMAP.md) while open, in [DECISIONS.md](DECISIONS.md) once
shipped — with the legacy file paths as the spec reference.

---

## Addendum — 2026-08-03 full verification pass

A four-way audit (data layer, app level, platform surface, plus a row-by-row
re-verification of THIS document against code) ran after the B15 P2–P5 /
B29 wave. Verdict on the document itself: **no overstated rows** — every ✅
spot-checked resolved to real code; all drift ran the conservative
direction (rows claiming open what had shipped), corrected above. Gaps the
audit newly identified, none previously itemized anywhere:

| Gap (legacy source) | Size | Disposition |
| --- | --- | --- |
| Per-field display options — the live `opts.*` keys: boolean valTrue/valFalse, rating icon, datetime countdown/hideNow, select hideDefault, textblock blockH, image imgH/imgW, gallery hideDetails, calendar `recent`, relation `showfullLink`, tag maxchar, number step | large | ✅ **B30** shipped; dead-in-legacy keys (`opts.columns`, checkbox theme, toggle visual, hideTZ, inlineAct) deliberately not ported — see DECISIONS.md B30 |
| Sequential identifier counters (`opts.globalIncr/numIncr/upIncr`, methodsData.js) — per-parent/global sequential numbering | medium | ✅ **B30** shipped: atomic `field_counters` upsert per workspace schema (fixes legacy's concurrency-duplicate and reissue-after-delete bugs); `sequence/start/pad/prefix/perParent` config |
| Graph series mechanics — multi-series x/y plotting, per-graph filter/sort/limit | medium | → **B31** |
| Kanban drag-between-columns; orderlist drag-reorder | small | → **B32** |
| `folder` view = file-folder browser semantics (file autofield, bulk create) | small | ✅ **B32**: rebuilt as the tiled file browser legacy actually had (thumbnail or format icon per record, whole folder browsable with ←/→), moved from `view-tree` — where it had been a hierarchy with a 📁 icon — to `view-gallery`. Per-tile select is now possible — `ViewProps` gained `selected` / `onToggleSelect` with the 2026-08-07 selection lift — and `view-cards` draws it; the folder tiles have not been given one yet. Bulk create-by-upload is still **not** ported: `ViewProps` has no create affordance |
| User-to-user notification replies (notifications.js:210 mini-messaging) + a full notifications page (bell-dropdown only today) | small | → **B32** |
| In-app feedback widget (`sendFeedbackEmail`) + exit-feedback email on account deletion (legacy usersecurity.js:159) | small | → **B32** |
| Aggregate `/invitations` screen with accept **and reject** | small | → **B32** |
| Admin live-ops screens (sessions list/counts, perf archive, server status) | small | ✅ **B32**: server status (cgroup-aware, where legacy read the host's memory), sessions (connected and signed-in counted separately, which legacy could not do), and the perf archive (`recordPageTimeStats` → percentiles per route, with the path masked to a pattern rather than stored as the URL) |
| Account-activity panel (created/modified/last-login/IP) | small | → **B32** |
| `valFilt` cross-field value constraints + object cardinality constraints (`appTypeObjectConstraints`) | medium | ✅ **shipped 2026-08-07**: `table.config.constraints` (`{when, must}`, both ordinary filter trees, written with the same builder a view uses) enforced on every one of the eleven write paths — `validateEntryData` takes the rules as a required argument, so the compiler asks each of them. The design decision the note flagged was answered the way the note argued for: one per-operator specification carrying the SQL and in-memory spellings side by side (`filterOps.ts`), held together by a differential suite that runs every case against a real Postgres and against the evaluator. Cardinality is `config.childCount` on a sub-table, `max` on create and `min` on delete. See DECISIONS.md's valFilt section |
| Export completeness: legacy `exportApplication` files/history options | small | unscheduled |
| Discussion view in-thread attachments | small | ✅ **B32**: attachment fields render inside the message via the field's own Cell (so B13's preview overlay and B30's `previewHeight` apply). Legacy's composer upload zone is **not** ported — `ViewProps` has no create affordance, so messages are still written through the record form |
| `passphraseSensitive` declared but never enforced (open.ts compares exact) | bug | ✅ **B32 P1**: key removed — it could not work where it lived (the passphrase is hashed, so case-sensitivity is decided at hash time, while the flag sat in an independently-editable config bag). Passphrases now compare trimmed + case-folded, with the raw hash still tried so existing ones keep working |
| Email opt-out categories 3→2 (the "help/suggestions" stream) | tiny | accept (no sender exists) |
| Signup T&C/privacy acceptance with versioned consent records (legacy ran client trackers — Hotjar/Matomo/APM — the new build deliberately doesn't) | medium | ✅ **B33** shipped (#206) |
| Separate username handle (`updateUsername`) | tiny | accept (product decision 2026-08-04: email + real names suffice; may return with social/share features, GitHub-style) |
| Styled 404, per-app invitations | tiny | accept (era chrome / superseded) |
| Contextual-help tooltips — legacy's ❔ popover component appeared in **62 templates**; ported help text survived only as native `title` attrs (invisible on touch, ~invisible to keyboards/screen readers, no discoverability hint) | small | ✅ **B32 P2**: `HelpTip` shipped in `@simitless/plugin-sdk/client` — a focusable ❔ popover (click/tap/Enter, hover previews, Escape closes in the capture phase so the drawer behind it survives, announced as a note). Every explanatory `title` on a **setting** — across the app and the field/view plugins — is now a ❔. Titles that *name* a control stay: icon-only buttons (where the title is the accessible name) and the extra sentence on text buttons whose own label already says what they do |
| dateformat + accessibility prefs (screenreader/contrast/bigtext) | — | comments-only in legacy (never shipped there), so not a *regression* — but wanted anyway. ✅ **B34** shipped: date **order** + month style asked as intent and rearranged from `Intl` parts (so a non-Latin script keeps its own digits, separators and month names) rather than as legacy's six Western string templates; a high-contrast theme and a text-size step, both defaulting to the device's `prefers-contrast` / browser font size, both stored on the account because they are needs rather than tastes. Legacy's "screenreader mode" is deliberately superseded by the semantic-HTML/ARIA work rather than ported as a separate mode |

## Deliberately not ported — the consolidated register

Every 🚫 decision in one place, with its reason. Anything here was weighed
against the audit's bar ("100% coverage unless it's truly diminishing the
platform value, was a mistake or is unfinished") and landed on the wrong
side of it. If a reason stops holding, the item goes back on the backlog —
that is what happened to `hideTZ`, recorded at the bottom as a correction.

### Dead or broken in legacy source (never actually worked)

| Legacy item | Why not ported |
| --- | --- |
| `opts.columns` (meta-column set: parent/on/by/displ/mod/modby) | Inert in production legacy: a data migration moved `opts` from array to object and the consumer (`filterTools.js:70`) still read the pre-migration shape — the toggles saved state and did nothing. Column control shipped properly as B15's chrome toggles + `search.columns`. |
| Checkbox `opts.theme` / toggle `opts.visual` | Settings selectors were bound to the wrong key (`opts.icon`) with `opts` out of template scope — the saved value never showed as selected; checkbox additionally had a handler with no matching element and a default nothing read. |
| `identitext` alphanumeric odometer (`upIncr`, `alphaIncrement.js`) | Four distinct bugs: lowercase carry char in uppercase-only mode, `'z'` incrementing to `'{'`, first record left blank then series starting at "a", and `"null"` emitted on numIncr overflow. Sequential mode's declarative prefix+pad covers the real uses (B30). |
| `voting`/`cumulvote` `{icon, min, max}` defaults | Seeded at type creation, read by nothing; `thumbs` isn't even a valid glyph name in the icon set legacy used. |
| `hideDetails` on discussion view | Toggle rendered but its handler was commented out and the template never read the key (works on gallery, which IS ported). |
| `opts.inlineAct` on `latlngmap` | The settings switch leaked in via template reuse; `latlngmap` never read the key (and on `latlng` it gated an action row whose actions all exist as first-class features now). |
| Value-history diff rendering | Legacy carried the same TODO, never implemented. |
| CSV import dedupe / URL-source | "Coming Soon" stubs in legacy too. |
| OAuth social login (9 providers declared) | Handler commented out — never live in legacy. Superseded by magic-link (M48 P2); social/OIDC tracked forward as M48 P3 / B6, not as parity. |
| `categoriestags` `hideDefault` | The toggle existed but its data templates never rendered a "(Default)" marker to hide. |
| `carouselselect` opts wiring | The whole field kind was commented out in `systemfields.js`. |

### Superseded by a structurally better equivalent

| Legacy item | What replaced it |
| --- | --- |
| Capability metadata flags table (canBeMain, inlinable, wide…) | Expressed structurally: plugin hooks, view configs, `defineFieldType` schemas. |
| Number `valMin`/`valMax` (client-side HTML hints only, no server check) | `config.min`/`max` enforced by the plugin's `validate` on the server **and**, since the B30 follow-up, live in the browser through the same shared `validateEntryData` — strictly stronger than legacy on both sides. |
| Sequential max()+1 counter scans (`globalIncr`/`numIncr`) | Atomic per-(field, scope) counter table (B30) — fixes legacy's duplicate-under-concurrency and reissue-after-delete faults while keeping the semantics. |
| Legacy graph series cache modes | Server-side aggregation makes the cache layer moot (B31 tracks the series *mechanics* gap, which is real). |
| Meteor-specific plumbing (reactive vars, DDP progress bar, timesync, SSR renderer, forced-reload internals) | Platform equivalents where the need survives (update banner, service worker, structured history diffs); the rest is era chrome. |
| `runAdminCode` server eval, third-party geoip, Tawk/Hotjar embeds | Security liability / tracker embeds the open build deliberately excludes (see B33: consent surface exists if client analytics ever return). |
| PWA install prompt, QR-of-page popup, social share, WordPress help bot | Era-specific chrome; the durable parts (offline shell, deploy reload, print CSS) shipped. |

### Corrections — items that were HERE and moved back to the backlog

| Item | Why it moved |
| --- | --- |
| `opts.hideTZ` (+ the datetime timezone model behind it) | B30 initially filed this as "timezone-naive by design". **Wrong call, corrected 2026-08-04**: legacy stored datetime as UTC instants (ISO strings via `moment.tz(...).toISOString()`) and rendered them zone-aware per viewer, with a per-view display-zone switcher (`event_changeTimeZone`) that `hideTZ` hid. The new platform's naive wall-clock storage shows every viewer the same wall time — i.e. *different instants* — which loses legacy's cross-timezone exactness. Filed as **B35** (UTC-instant storage + zone-aware display + switcher + `hideTZ`), where the port can also fix what legacy got wrong: the `date` kind's off-by-one west of UTC, the fetch-window/display-zone disagreement in calendar, and the never-persisted zone choice. |
