# Roadmap — future features

**What is still ahead.** This file collects future features and design gems
as they emerge from working conversations, so nothing is lost between
sessions. The at-a-glance table below is the whole map, open work and shipped
work alike; the design sections that follow it are only the open ones.

- **[DECISIONS.md](DECISIONS.md)** holds what each shipped piece of work
  decided, and why. It was split out of this file on 2026-08-23, when the
  fifty-three shipped sections had buried the four open ones.
- **[FEATURES.md](FEATURES.md)** is the source of truth for *what is true
  now* — and it has a test keeping its numbers honest. A roadmap row says
  what a milestone set out to do; it is not a description of the platform.
- [MIGRATION.md](../MIGRATION.md) stays the source of truth for *legacy
  parity*.

Rules of maintenance:

- Every idea lands here first (even one-liners, in the backlog section);
  promoted ideas get a milestone number and a design section.
- When a milestone ships, flip its status in the table, move its design
  section to DECISIONS.md, and update the relevant deep-dive doc (e.g.
  [AI.md](AI.md)); when a risk workstream is addressed, update both this file
  and the "Honest risks" section of AI.md.
- A row must not promise a "section below" that is not below it. The
  Component-audit backlog row promised one for months while the prose it meant
  sat unheaded inside a different section, reachable only by scrolling.

## At a glance

| # | Feature | Status | Notes |
|---|---|---|---|
| M21 | Template catalog (68 legacy models) + gallery | ✅ | `@simitless/templates` (open) + workspace gallery |
| M32 | Platform landing page w/ template demos | ✅ | landing + public `/templates` catalogue and per-template demo pages, one-click launch, sitemap/meta per template |
| M35 | Integrated AI assistant (build-with-AI, ask-your-data) | ✅ #40 | [AI.md](AI.md) Phase 1 |
| M36 | AI in the builder (NL→formula, import mapping, schema autocomplete) | ✅ #41 | [AI.md](AI.md) Phase 2 |
| B67 / B77 | **Offline capture** (queued writes on a phone) | ✅ | [DECISIONS.md](DECISIONS.md) — shipped on one decision: the phone validates nothing and promises nothing, so the word is *captured*, never saved. That disposes of three of the four questions this row was raised with (sequences allocate on sync; a period lock that closes between capture and sync correctly refuses; aggregate rules are checked on replay), and the fourth got a real answer — a refusal is **held** with the server's own sentence, to edit and retry or throw away. Creation only: a queued *edit* would undo B44's per-field merge |
| M37 | **The learning system** (NN/Bayesian app builder) | ⬜ | section below — the long-term gem |
| M38 | Agents as users (AI workflow step, scoped tokens) | ✅ #43 | [AI.md](AI.md) Phase 4 |
| M39 | External data connectors (pull/sync for aggregation & analysis) | ✅ P1+P2+P3 | [DECISIONS.md](DECISIONS.md) — http-json + csv-url, scheduled sync, upsert-by-key, credentialed sources (Airtable + Notion, `{secret:NAME}` resolution) and a generic per-kind config UI all shipped |
| M40 | Charting engine upgrade (Apache ECharts) | ✅ #42 + P2 + P3 | [DECISIONS.md](DECISIONS.md) — P2 (2026-08-14) closed the leftovers: two-field stats grouping, heatmap + sankey, the zoom/export toolbox, per-widget size presets; P3 (2026-08-15) added the 2-D histogram (binned numeric axes) |
| M41 | App locking, auditability & certification path | ✅ #44 | [DECISIONS.md](DECISIONS.md) |
| R1–R4 | AI risk workstreams (scoped tokens, injection, metering, bias) | 🟡 | section below — R1 ✅ (#43); R2 ✅ red-team pass done; R3 metering ✅ (budgets + usage), hosted credits 🔒; R4 with M37 |
| M42 | Global search (⌘K palette + cross-workspace endpoint) | ✅ #45 | promoted from the backlog |
| M43 | UX parity shell (breadcrumbs, tour, responsive pass) | ✅ | [DECISIONS.md](DECISIONS.md) — the six UX follow-ups are done; items 7 (global nav drawer) and 8 (UI fidelity) stay open by their own terms |
| M44 | Everything-is-a-plugin (SDK extension-point completion) | ✅ | [DECISIONS.md](DECISIONS.md) — field/view/app-view/exporter/connector, **both workflow contracts, dashboard widgets, the document renderer, email transport, and `ImporterPlugin`** shipped (Phase 1+2+3 done). This row's own note had gone stale: `ConnectorPlugin` scheduled sync shipped with M39 P2, and M39 P3 (below) later added `ConnectorPlugin.configFields`, so every extension point this milestone named is now built |
| M45 | Workflows: visual editor + the n8n question | ✅ | [DECISIONS.md](DECISIONS.md) — n8n bridge ✅ [docs/INTEGRATIONS.md](INTEGRATIONS.md); visual editor now a react-flow canvas |
| M48 | **External end-user accounts (app portals)** | ✅ P1+P2+P3 | [DECISIONS.md](DECISIONS.md) — MVP portal, visibility rules/magic link, and OAuth sign-in (B28) shipped |
| M49 | Custom domains (portals at app.customer.com) | ✅ P1+P2 | [DECISIONS.md](DECISIONS.md) — verified domains + public resolver; re-verification/expiry + per-domain session scoping shipped |
| M50 | Permissions / constraints / licences parity audit | ✅ | [DECISIONS.md](DECISIONS.md) — findings folded into M56 + field ACL |
| M56 | Custom roles + granular rights engine | ✅ P1 | [DECISIONS.md](DECISIONS.md) — additive capabilities (Option A) |
| M57 | **Guided workflow wizards** (the real legacy workflow feature) | ✅ P1 | [DECISIONS.md](DECISIONS.md) — runner + editor + run journal shipped; visual editor joins M45 |
| M58 | Per-record multilingual content (`i18n.<lang>.<field>`) | ✅ P1 | [DECISIONS.md](DECISIONS.md) |
| M59 | Field-kind conversion (data migration matrix) | ✅ | shipped — see [DECISIONS.md](DECISIONS.md) |
| M60 | **Notebook pages** (Notion-like docs inside an app) | ✅ | [DECISIONS.md](DECISIONS.md) — P1 shipped (page tree, title/body editing, search, quota, cascade delete); **P2 shipped**: embeds (live table / perspective / dashboard, resolved against the viewer), public page publishing, the app landing page, record embeds, and **comments with `@`-mentions**, **backlinks** and **portal page publishing** — the record-shaped ones (comments, backlinks) reach a page by it being a record |
| M61 | **Record storage rework** (table per type, short keys, workspace schemas) | ✅ | [DESIGN-STORAGE.md](DESIGN-STORAGE.md) — schema per workspace, storage keys, table per type (5a+5b), per-field indexes with the field-editor toggle, keyset paging and the bounded count, all shipped. Re-benchmarking on the real shape (§2) disproved three of the document's own claims and each was then fixed: the list ORDER BY never matched the index every table carries (356.4 ms → 0.0 ms on the commonest query), a cursor never seeked (269.6 ms → 0.1 ms), and every per-field index would have been abandoned the moment the driver prepared a statement. The per-database ceiling question §10 left open was measured and declined on 2026-07-30 — see §10 |
| M62 | **Typed field values** (`defineFieldType`) + data quality | ✅ | [DESIGN-FIELD-TYPES.md](DESIGN-FIELD-TYPES.md) decided; M61 is done so this is unblocked. `defineFieldType` shipped (fixed + config-derived forms) and **all 28 field plugins migrated** (56 kinds), replacing every one of the 41 hand-written narrowings. Parsing the config before every hook fixed a reachable 500 on malformed select configs. §3b's reference-derived form is deliberately unbuilt — see the design doc. The OpenAPI components have shipped: 117 named schemas where there was one. The `Cell` sweep is done: one wire boundary (`modules/entries/wire.ts`), which found **three reachable ACL leaks** including admin-only columns on anonymous public share links, and then the wrap itself — `data` carries `{kind, value}`, an unparseable value arrives as an invalid cell instead of an error, and the OpenAPI document gained the discriminated `Cell` §6 was waiting for (174 named components). P2's data quality is built: the bounded report, the quiet indicator, filter-to-the-issue, and a warning before a config edit strands records — which replaced "migrate where possible", measured to have no customers for a config change. **2026-08-03:** the guest/anonymous read (`routes/open.ts`) was found still returning bare values — the one call site `wire.ts` missed — and moved onto `toCells`, closing the sweep; `routes/io.ts`'s CSV/format export stays bare deliberately, since export formats need flat text via `toText` rather than a wire envelope |
| — | Component-audit backlog (the fourteen numbered items) | ✅ | [DECISIONS.md](DECISIONS.md) — all fourteen shipped |
| — | Legacy-review backlog B13–B28 | ✅ | [DECISIONS.md](DECISIONS.md) — all closed; sourced from [LEGACY-COVERAGE.md](LEGACY-COVERAGE.md) |
| B63 | **The first five minutes of self-hosting** (one command, an upgrade, a backup drill) | ✅ | [DECISIONS.md](DECISIONS.md) — the prod compose stack was runnable and asked for three invented secrets before it would start. `scripts/self-host.sh` generates them in POSIX sh, because a self-hoster's first command should need Docker and nothing else; never overwriting an existing value is a correctness property, not politeness. A published image is what is left |
| B152 | **A visitor at / meets the landing, where the build has one** | ✅ | [DECISIONS.md](DECISIONS.md) — in a build with a branded landing, `/` without a session sent a stranger to the sign-in form before saying what the product was. It now goes to `/welcome`, and `?signin=1` opens the form from every "Sign in" link. The open build, custom domains and signed-in people keep their `/` |
| B151 | **An update check, off until the operator turns it on** | ⬜ | section below — `/admin` says when a newer release exists, from one request a day to simitless.org that carries the running version and nothing else. The project counts the instances that ask, per day and per version. Nothing is sent by default and nothing asks at install, so B74's promise holds for every instance that leaves it off. Releases come first: there are none yet |
| B150 | **A deleted app is taken out of the marketplace** | ✅ | [DECISIONS.md](DECISIONS.md) — B148 left a deleted app's listing published, installable, and with no screen that could take it down. Deleting the app now deletes the listing, as Unpublish does, and the question asked first names the listing and says installed copies are kept. Logged as `marketplace.unpublished` beside `app.deleted`. Installed copies, their provenance rows and a commercial build's price and purchase records are untouched |
| B149 | **A step-up proof ends with the session it is about** | ✅ | [DECISIONS.md](DECISIONS.md) — the record that a session had proved itself (B57) stayed after the session ended: signing out, expiring, being revoked or replaced each left it, and only erasing the account removed it. The row now has a foreign key to its session and goes with it; the migration removes the leftovers first. A proof for a session that ended while the password was being checked is answered 401 and not recorded as a fault |
| B148 | **A deleted app takes its control-plane rows with it** | ✅ | [DECISIONS.md](DECISIONS.md) — deleting an app left its portal users' access, its portal organisations, the visitors' details its open page had collected and its pages' public tokens in the control database until the whole workspace went. `purgeApp` now deletes them, last, so a purge that fails half-way cannot leave a live app with no users. Marketplace listings and install records stay on purpose; a listing whose app is gone can only be unpublished through the API, which is the owner's to decide. A test reads the schema for every table that names an app and fails on one the purge has not been told about |
| B147 | **A maker lets a named person into a portal** | ✅ | [DECISIONS.md](DECISIONS.md) — a portal that takes no sign-ups had a list of who was in and no way to add to it. The maker now pastes addresses (up to 200 at a time) and each is let in once it proves itself: an invitation is an entry on an allow-list, with no token, no expiry, and nothing to forward. It carries an organisation and a role, is emailed where the deployment sends mail, and its link is the portal's own address (on the workspace's domain where it has one) with the invited address filled in |
| B144 | **A hand-over is not a sign-in from a new device** | ✅ | [DECISIONS.md](DECISIONS.md) — the cookie a browser is recognised by belongs to the hostname that set it, so a browser the platform had known for a year arrived on each custom domain as a stranger: a second line under "Devices" and a "new device signed in" email, seconds after the person chose to go there. A session made by the hand-over is no longer recorded as a sign-in; it is written down as a hand-over (B142). An emailed link followed on a custom domain still is one. The platform's device cookie is not copied to the tenant's hostname |
| B143 | **A hand-over replaces the session that browser had** | ✅ | [DECISIONS.md](DECISIONS.md) — a browser already signed in on a custom domain is handed over again each time its owner confirms it is them (B136), and the session it had there used to stay: out of that browser's reach, and one more line in the person's list of active sessions per export. The accept route now ends the confined session the browser's own cookie named, after every refusal and before the cookie is replaced. Another browser's session on the same domain is untouched |
| B142 | **An audit entry says which custom domain it was made through** | ✅ | [DECISIONS.md](DECISIONS.md) — a session collected on a tenant-controlled hostname can be used inside that tenant's own workspace, and what that buys is a trail saying a member did it; the activity log and each record's history now carry the domain the acting session was made on, taken from the session by the server and never from the request, and shown where a person reads them; the agreed part of the sign-in design that was not built |
| B141 | **Re-reading the session does not cost a visitor what they typed** | ✅ | [DECISIONS.md](DECISIONS.md) — for somebody signed out, every re-read of the session (the tab coming back into view, another tab signing in, each step of a sign-in) blanked the page and rebuilt the form, so a typed address, an error, or a second-factor code was lost; the session now reads as pending only until it has been answered once; found from one failure of the two-factor test |
| B140 | **A custom domain is an origin on the port the deployment is on** | ✅ | [DECISIONS.md](DECISIONS.md) — a verified domain was trusted as an origin with no port, so on a deployment reached on one (a self-host on 8443, development) its pages could not sign out and both sockets were refused; the list now includes the domain at the platform's own scheme and port, https only in production, and no other port |
| B138 | **A portal's sign-in card is for somebody who is not signed in** | ✅ | [DECISIONS.md](DECISIONS.md) — the page drew the card on any "no", so somebody arriving signed in saw a sign-in form while their access was granted, and somebody with no access was left on it for good (a loop, on a custom domain); the page now waits while access is worked out and says plainly when there is none, and a failure to find out is its own answer |
| B136 | **A proof of identity is given on the platform and handed to a custom domain** | ✅ | [DECISIONS.md](DECISIONS.md) — exports, backups and generated documents ask for a fresh proof, and a session on a custom domain could never give one, so a member there got a tab of JSON; the prompt there now sends the browser to the platform, which asks in the ordinary way and hands the proof back with the sign-in; the mark is the server's own, never the browser's |
| B135 | **No password is asked for, or taken, on a custom domain** | ✅ | [DECISIONS.md](DECISIONS.md) — a password is the one credential worth the whole account that does not expire, and the pages on a tenant-controlled hostname asked for it; the sign-in page there is now the door through the platform and a portal's card is the emailed link, and the server refuses any request that carries a password there, by the body's fields for the auth library's routes and by name for the platform's own; step 4, the last, of the sign-in design |
| B134 | **A custom domain is signed in to through the platform** | ✅ | [DECISIONS.md](DECISIONS.md) — a passkey, single sign-on and a social provider could not finish on a customer's domain, and somebody signed in on the platform typed their password again on a hostname the tenant controls; the domain's sign-in page now sends the browser to the platform and gets it back with a one-minute, single-use code worth a session confined to that workspace, refused in any browser but the one that asked; somebody the workspace does not know is asked first; step 3 of the sign-in design |
| B133 | **A portal's sign-in link goes to the portal's own domain** | ✅ | [DECISIONS.md](DECISIONS.md) — asked for on `crm.acme.com`, the link is to `crm.acme.com` and signs the customer in there, confined to that workspace; the token carries its scope in its own text, so a link collected on the tenant's hostname and presented on the platform's is worth the same confined session; the verification itself is unchanged; step 2 of the sign-in design |
| B130 | **A session made on a custom domain is for that domain's workspace** | ✅ | [DECISIONS.md](DECISIONS.md) — a session was tied to nothing, so a cookie collected on a tenant-controlled hostname was the person's whole account on the platform's own host; a session made on a custom domain now records its workspace and is refused everywhere else, including the account routes and Better Auth's own; refused unless allowed, so a new route cannot forget; step 1 of the sign-in design |
| B128 | **The domains screen says whether a domain is live** | ✅ | [DECISIONS.md](DECISIONS.md) — "verified" was shown over a domain that opened nothing; after the proof passes the server now asks the name itself, over HTTPS, for a value only this deployment can produce, and the screen says live or not pointing here yet, with the reason; works for an apex and behind a CDN because no DNS record is compared; never withdraws a verification |
| B123 | **An app's custom domains go when the app does** | ✅ | [DECISIONS.md](DECISIONS.md) — deleting an app left its domains in the control database: still verified, still an allowed origin, still counted against the workspace's ten, and claimable by nobody; the purge removes them now and drops the origin cache, and leaves the workspace's own and other apps' alone |
| B122 | **The public pages are short on a custom domain, and the server agrees** | ✅ | [DECISIONS.md](DECISIONS.md) — `crm.acme.com/open` and `/portal` on an app's domain, `apps.acme.com/open/crm` on a workspace's; link previews answer on the short address and name it as canonical; `robots.txt` and `sitemap.xml` on a custom domain are that domain's own, where they used to be the platform's with every tenant's apps; the platform's host is unchanged |
| B121 | **An address on a custom domain leaves out what the domain says** | ✅ | [DECISIONS.md](DECISIONS.md) — `apps.acme.com/a/crm/t/customers` on a workspace's domain, `crm.acme.com/t/customers` on an app's, and `/` is the workspace or the app itself; the markers stay so a table can never have the address of a page; a link opened in a browser that has never been to the host asks what the host is before saying "not found"; nothing changes on the platform's own host; the public pages are not shortened yet |
| B120 | **Settings in `.env` reach the server** | ✅ | [DECISIONS.md](DECISIONS.md) — the shipped compose file passed the server 25 of the 106 documented settings; the other 78 did nothing when set, silently, `CREDENTIALS_SECRET` and the backup schedule among them. The server is now given the whole file, and what the compose file derives still wins |
| B119 | **The domains screen says what to put in DNS** | ✅ | [DECISIONS.md](DECISIONS.md) — it said "point it at this platform" and not at what; each domain now shows its `CNAME` to a name the operator sets (`CUSTOM_DOMAIN_TARGET`, the platform's own host by default), what to do for a bare domain, and that the `TXT` record is the proof that lasts |
| B118 | **The schedule scans read every workspace at once** | ✅ | [DECISIONS.md](DECISIONS.md) — the workflow and connector schedulers opened a connection per workspace every minute: 7 s for 284 workspaces, 24 s for 582, so a run could fire a minute and a half late. One read across all of them now, 70 to 80 ms at 284, and a workspace that cannot be read is logged |
| B117 | **Custom domains are counted, not sold** | ✅ | [DECISIONS.md](DECISIONS.md) — in every plan by the owner's decision; ten a workspace by default, proved or not, because each claimed name can have a certificate ordered out of an allowance the deployment shares; a plan or an operator raises it |
| B111 | **The shipped proxy serves custom domains** | ✅ | [DECISIONS.md](DECISIONS.md) — a second, catch-all Caddy site with the same body as the platform's own and a certificate obtained on first visit, only after the server says the name is verified; the client address settled for a CDN in front, where the documented `TRUST_PROXY=2` was wrong. Checked by `caddy validate` by hand (2026-11-23), not by the suite |
| B109 | **A custom domain opens what it points at** | ✅ | [DECISIONS.md](DECISIONS.md) — a domain can be a whole workspace's as well as one app's, chosen in workspace settings, and `/` on that host goes there; until now nothing in the web app asked which host it was on. Serving customer hosts from the shipped proxy, and how many a workspace may claim, are separate and open |
| B108 | **A helper field is off every screen** | ✅ | [DECISIONS.md](DECISIONS.md) — B15 hid it on the form and in the table only; it was still on the record when read, on cards and other views, public pages, record embeds and the portal. One rule now, applied where fields are handed out; a view pointed at a helper on purpose still gets it |
| B106 | **A record's tabs when it is read, and in its address** | ✅ | [DECISIONS.md](DECISIONS.md) — the read view has the form's tabs instead of laying them end to end, Edit and Done stay on the open one, and the address carries it by name (`?tab=payment-terms`); sub-table tabs move to `?sub=` |
| B105 | **A vote field holds the tally, and each person's vote is beside it** | ✅ | [DECISIONS.md](DECISIONS.md) — two people voting the same way left a record that could not be saved; the field is now a tally moved by the difference, each person has one vote they can change and read back, and who voted is filed under a keyed hash |
| B107 | **A workspace knows its time zone** | ✅ | [DECISIONS.md](DECISIONS.md) — set from its maker's browser when it is made, shown and changed in workspace settings, and the calendar a default of "today" is read in when a record is made with nobody at a screen; it had been UTC for every workspace |
| B104 | **A period can default to half an hour from now** | ✅ | [DECISIONS.md](DECISIONS.md) — legacy's default for every period field, dropped by the importer until now; resolved to the nearest quarter hour as legacy did, in the form and on the server |
| B103 | **The front page's places are links** | ✅ | [DECISIONS.md](DECISIONS.md) — what opens a table, the dashboards or the workflows from an app's front page is a link with the readable address, in every layout; the sidebar's Dashboards and Workflows links no longer keep an id in theirs |
| B102 | **A click on a step canvas sometimes did nothing** | ✅ | [DECISIONS.md](DECISIONS.md) — the workflow and wizard canvases hid every node for a frame on each redraw, and a hidden button does not get the release of a click; the canvas library's measurements are now kept across redraws |
| B101 | **Index builds on one table killed each other** | ✅ | [DECISIONS.md](DECISIONS.md) — two concurrent index builds on one table deadlock and one was dropped without a word; now one index operation at a time per workspace, with a tried (not waited-for) advisory lock between servers |
| B100 | **A table opened from the sidebar kept the last table's view** | ✅ | [DECISIONS.md](DECISIONS.md) — one records area was handed table after table and kept the first one's view, filters and address; now an area per table, and a saved view no longer travels from one table to another |
| B99 | **A table was drawn twice on arrival** | ✅ | [DECISIONS.md](DECISIONS.md) — drawn with no saved view, then again as a new table when the view was known, taking an open form with it; now drawn once, when the view is chosen, or without one if the views cannot be had |
| B98 | **One person typing was saved by everybody** | ✅ | [DECISIONS.md](DECISIONS.md) — a shared rich-text edit was saved by every browser with the record open and read back three or four times by each; now one save by the person who typed, one read each, and a watcher stores the text on leaving only if nobody has |
| B97 | **A colleague's cursor was a line of text in yours** | ✅ | [DECISIONS.md](DECISIONS.md) — other people's cursors in a shared rich-text field were drawn unstyled: the name was a full-width bar through the sentence, and a click on it lost the next 20 ms of typing (a test that failed 1 run in 30). A thin line and a tag now, readable on any colour |
| B96 | **A new workspace is made in one transaction** | ✅ | [DECISIONS.md](DECISIONS.md) — the schema, its bookkeeping and every migration commit together, so a workspace being created is never seen half-made (the cause behind B91); upgrades stay one transaction per migration; migrators are serialised per schema |
| B95 | **The lost edit, on every other write path** | ✅ | [DECISIONS.md](DECISIONS.md) — portal edit, bulk update, votes, webhook upsert, workflow update and both recalculations each rewrote a record from a stale read; one shared versioned write, and a workflow no longer writes back the copy it was triggered with. Open: restore, kind conversion, connector sync |
| B94 | **The admin page took half a minute** | ✅ | [DECISIONS.md](DECISIONS.md) — stats, the workspace list and the webhook log each opened a connection per workspace (27–29 s on 533); read across schemas instead, 0.2–0.6 s. Found by CI as an empty table in an untouched spec |
| B93 | **Two edits at once lost one** | ✅ | [DECISIONS.md](DECISIONS.md) — the record edit route merged against a stale read; the write now carries the row version it read and is redone on a conflict. The other write paths: B95 |
| B92 | **Public addresses in names** (`/open/acme/crm`, `/portal/acme/crm`) | ✅ | [DECISIONS.md](DECISIONS.md) — open apps and portals are reached by workspace and app name; a public lookup that answers only for an app already public and says the same 404 for everything else; sitemap, canonical link and the links in settings are the readable ones. Open: custom domains |
| B91 | **The sitemap failed while a workspace was being made** | ✅ | [DECISIONS.md](DECISIONS.md) — a half-migrated schema broke the cross-workspace read for everyone; a failed batch is now read a schema at a time and the unreadable one left out |
| B90 | **A table in the sidebar is a link** | ✅ | [DECISIONS.md](DECISIONS.md) — Home and tables are real links with the readable address: new tab, copy address, `aria-current`. Open: the front page's table buttons |
| B89 | **Defaults that are worked out** (today, whoever makes the record) | ✅ | [DECISIONS.md](DECISIONS.md) — a date can default to today, yesterday or tomorrow, a datetime to now, a user field to the person creating the record; shown in the form in the reader's own calendar, filled by the server for a create that omits it; v1's dynamic defaults are carried across instead of breaking every create |
| B88 | **Alignment, tabs, a hidden name, and the portal's form** | ✅ | [DECISIONS.md](DECISIONS.md) — one shared field frame; inputs in a row line up; a field can start a tab or hide its name; the customer portal's form shows descriptions, units, widths and sections |
| B87 | **The sitemap cost a connection per workspace** | ✅ | [DECISIONS.md](DECISIONS.md) — found by CI as a timeout in an untouched spec; one read across schemas instead of one connection per tenant, 22 s → 0.2 s on 527 workspaces; and the notes that still said CI was dead |
| B86 | **A field's place on the form** (width, sections) | ✅ | [DECISIONS.md](DECISIONS.md) — a field is the whole row, half or a third; a section heading starts at a field; prose is wide by default; the record's page reads in the same arrangement; v1 widths are carried across |
| B85 | **On a phone a record is a card** | ✅ | [DECISIONS.md](DECISIONS.md) — below `sm` the list is cards (name, four fields, one menu), rendered instead of the table rather than beside it; the first toolbar row fits one line |
| B84 | **The list screen, with less on it** | ✅ | [DECISIONS.md](DECISIONS.md) — one Display menu for grouping, page size and columns; no pager on one page; a row has View, Edit and a menu; Delete asks; the record's name opens it; the phone's app menu names the table |
| B83 | **A list as somebody left it, in the address** (`?q=…&sort=-due-date&page=3`) | ✅ | [DECISIONS.md](DECISIONS.md) — search, sort, grouping, page and page size for the table that is the screen, by field name; composes with a perspective; cleared when a saved view is picked |
| B82 | **An existing record saves as it is edited** (no Save button) | ✅ | [DECISIONS.md](DECISIONS.md) — edits autosave on a pause, on leaving a field and on close; new records keep Save; touched fields only, so co-editing still merges; and a lock nobody released, found on the way |
| B81 | **The record form: a form, and words on it** | ✅ P1 | [DECISIONS.md](DECISIONS.md) — "New entry" is a form in every view; description, unit and help on a field; fields reorder; a default can be changed and is shown. Dynamic defaults: B89 |
| B80 | **Using an app and building it are two screens** ("Edit app") | ✅ | [DECISIONS.md](DECISIONS.md) — apps open in use; build is one button for those allowed and absent for everyone else; the client finally asks what the reader may do. Open: the record form, toolbar density, phone layout |
| B79 | **Addresses a person can read** (`/w/acme/a/crm/t/projects`) | ✅ | [DECISIONS.md](DECISIONS.md) — names in the address bar over a router that still speaks ids; a table is a path; dashboards have addresses; a not-found page; slugs unique on create. Open: list state in the URL, portal/open addresses |
| B78 | **The first run told you to do what it had just done** | ✅ | [DECISIONS.md](DECISIONS.md) — `self-host.sh` asks for the administrator's address and writes it, then told every operator to go and set `ADMIN_EMAILS` by hand and restart. POSITION.md was still listing first-run admin as an open gap on the strength of that sentence: the document deciding what gets built was describing a gap the code had closed, because the code was describing it too |
| B75 | **Nobody had ever checked whether anyone could read it** (WCAG A/AA) | ✅ | [DECISIONS.md](DECISIONS.md) — 183 A/AA violations across 12 screens, now zero. 168 of them were one Tailwind class: `text-gray-400` on white is 2.54:1 against AA's 4.5, and the correct pairing was already here at twelve sites and missing from 448. Dark mode was failing in the *other* direction, so every colour fix is a pair. `a11y.spec.ts` holds the floor and baselines six best-practice rules with reasons; a WCAG rule may never be baselined, and a test says so |
| B76 | **A heading and a landmark on every app screen** | ✅ | [DECISIONS.md](DECISIONS.md) — the four rules turned out to need no design change at all: every app screen already had exactly one heading naming it, written `<h2>` with nothing above it, because the header's wordmark was doing an `<h1>`'s job without being one. Promoting each screen's own title rather than the wordmark is the whole difference between passing the rule and a reader being told where they are. Taking `region` out of the baseline then found the two overlays were not dialogs, and opening the drawer to check found two WCAG A failures on a screen nothing had ever scanned |
| B74 | **What leaves this machine, said at the door** (`GEOCODER_URL`, and the notice) | ✅ | [DECISIONS.md](DECISIONS.md) — asked whether the setup script should warn about telemetry; answering honestly meant checking what actually leaves, which found `nominatim.openstreetmap.org` hard-coded into the address-search route. Heavier than a tile: it sends the address a member **typed**, in full. Now a setting, where empty means off and answers 501 rather than falling back. `scripts/self-host.sh` prints what leaves and how to stop each one — with a test requiring every setting it names to exist, which caught this change's own missing `.env.example` line |
| B73 | **The one host left, made a setting** (`MAP_TILE_URL`) | ✅ | [DECISIONS.md](DECISIONS.md) — B72 got the browser's third-party list down to one, the tile server; this makes that one a deployment setting, with OSM still the default and the readiness check reporting it as a decision nobody has made rather than as a tick. The client never picks: a map draws no tiles until the server says which, because a baked-in default would be fetched in the moment before the configuration arrived. Also replaced the geo cell's OSM embed iframe — a third-party document per table row, and the one thing no setting could have redirected — with one tile from the configured server |
| B72 | **Whose address was that to give?** (Gravatar out, and the list locked) | ✅ | [DECISIONS.md](DECISIONS.md) — an avatar renders for every colleague on a screen, so a browser was handing gravatar.com a hash of a dozen addresses that were not its owner's to give, on self-hosted deployments too. Removed, and generalised: `thirdParties.test.ts` locks every third-party host in the client with a reason and whether the browser goes there on its own. The only automatic one left is openstreetmap.org, on a screen with a map — which `/your-data` now claims *and* concedes, with the e2e holding it to both |
| B71 | **What the browser said** (the console the suite never read) | ✅ | [DECISIONS.md](DECISIONS.md) — 534 tests drive the product through a real browser and none had ever asked it whether it complained. Wiring that up is what surfaced B70's injections, and in the app itself found the collaboration caret colour being refused by y-prosemirror (a peer's selection highlight rendered as nothing while the caret border looked right) and `GET /api/workspaces//members` on every new-record form — one query guarded, its sibling not. An uncaught exception now fails with no allowlist; a console message fails unless a *cause* is named; and a request URL with a hole in it fails. Also cost two gate runs to a wrong measurement: the suite ran 40% slower than the morning's number and the new listener was blamed, when re-running the untouched branch showed the sandbox itself had slowed — a wall clock compared against a different hour is not a measurement |
| B70 | **The HTML the server writes itself** (a name is not markup) | ✅ | [DECISIONS.md](DECISIONS.md) — 534 browser tests had never once asked the browser whether it complained; wiring that up surfaced a `sanitize-html` warning that had been in the boot log since M25, and pulling on it found three injections. `metaPage` escaped its title four times and handed it to `JSON.stringify` the fifth, which leaves `</script>` alone — so an app's own name was live markup on a page anonymous visitors read. A document's `<title>` was never escaped; an email's body was escaped and the `<h2>` built from its subject was not. Three disagreeing escapers became one, and the audit now reads the *interpolations* rather than the escapes, because the escapes all look diligent |
| B69 | **The rest of the app, in twelve languages** | 🟡 counted | [DECISIONS.md](DECISIONS.md) — 42 of 74 substantial screens go through the dictionaries; 32 render English whatever the reader chose, and the docs said "every maker screen". The count is now checked by `i18nCoverage.test.ts` and the claims are corrected. Translating the remainder is deliberately not started — LAUNCH.md's month says build nothing until ten people have used this |
| B68 | **The save that did nothing** (a held write says so, and lands later) | ✅ | [DECISIONS.md](DECISIONS.md) — set out to replace an unhelpful message and found there was none: react-query *pauses* a mutation when the browser is offline, so Save produced no request, no error and nothing on screen. A held write is now announced and sent on reconnect; a transport failure that does fire says the change was not saved, in 12 locales |
| B66 | **Whose failure was it?** (upstream errors stop being ours) | ✅ | [DECISIONS.md](DECISIONS.md) — a green suite left four unexpected 500s in `error_log`: an unreachable AI provider and a stale upload id, both reported as internal faults. The handler was dropping a `statusCode: 502` that had been set all along. Upstream now answers 502/504, a stale upload 409, and neither pollutes the log an operator reads. Includes the mobile row correction — the screens *are* phone-laid-out and tested; offline capture is the actual gap |
| B65 | **The position pages** (`/your-data`, `/how-to-compare`) | ✅ | [DECISIONS.md](DECISIONS.md) — the sovereignty argument said as mechanisms rather than a promise, and a comparison page written as eight questions rather than a competitor table, because a table asserts facts about other people's pricing that we cannot verify. Two questions conceded outright; both pages carry a limits section the e2e refuses to let vanish |
| B64 | **Week 1 of the launch month** (activation funnel, security page, launch readiness) | ✅ | [DECISIONS.md](DECISIONS.md) — none of it a capability: a per-account funnel read from events the platform already records, the security posture said where a prospect can find it, and LAUNCH.md §2's invisible-when-wrong checklist answered by the server in three states, because a question it cannot answer must never come back green |
| B63.5 | **The write-path audit** (every door that creates a record is bounded) | ✅ | [DECISIONS.md](DECISIONS.md) — four guards, twelve write paths, and the entry quota missing from two of them: the portal create path strangers reach through open sign-up, and the connector sync nobody watches. Both were the same omission the workflow engine had already had fixed, with its siblings never looked at — so the fix is a test that reads every write path and fails on one that does not ask, with exemptions that must state a reason |
| B62 | **The conditional step** (a `when` filter on any workflow step) | ✅ | [DECISIONS.md](DECISIONS.md) — the straight line was the commonest wall a real automation hit. A condition on each step rather than a branch node, because the stored shape stays a flat array and two steps with opposite conditions are the if and the else; the same filter object a view and a `valFilt` constraint carry, read by the same evaluator, so a condition means one thing here. A condition that cannot be evaluated fails closed. Iteration is still absent and named as such |
| B61 | **Step-up through the identity provider** | ✅ | [DECISIONS.md](DECISIONS.md) — the gap B57 shipped with, closed. An SSO-only account is sent back to its IdP with `prompt=login` **and** `max_age=0`, because the first is a request an IdP may ignore and the second is what makes the re-authentication checkable. A stale `auth_time` is refused |
| B59 / B60 | **Unusual-connection detection** (GeoIP provider + risk scoring) | ✅ | [DECISIONS.md](DECISIONS.md) — a provider contract with two implementations, because self-hosting a database and sending addresses to a service are not the same trade and neither should be imposed. Off by default. Impossible travel, country change, new network and new device weighted into one score that raises a notification and blocks nothing |
| B58 | **Known devices, and an email when a stranger signs in** | ✅ | [DECISIONS.md](DECISIONS.md) — the threat B55–B57 leave open is a stolen password, used from the intruder's own machine, where nothing about the request is invalid. One hook on session creation, a browser identified by a signed cookie and nothing else, the first device recorded silently and every later one announced |
| B57 | **Step-up verification in front of bulk data** | ✅ | [DECISIONS.md](DECISIONS.md) — a session answers *who signed in* once and then stands for weeks, which is fine everywhere except the routes that hand over a whole table, a whole app or a whole workspace in one request. A fresh proof, keyed by session rather than account, standing fifteen minutes. Two exemptions decided on purpose (API tokens, and accounts with nothing to prove with) and one refusal (recovery codes) |
| B56 | **Passkeys** (WebAuthn), and the Better Auth 1.7 upgrade they required | ✅ | [DECISIONS.md](DECISIONS.md) — the second half of B55's answer to a stolen password, and the only credential the platform has that cannot be phished at all. `@better-auth/passkey` never shipped a 1.6-compatible release, so this carries the 1.6 → 1.7 upgrade with it: one required schema addition (`accounts.issuer`, backfilled), `genericOAuthClient` folded into `signIn.social`, and a provisioning source now named at every `createUser` |
| B55 | **A second factor for maker accounts** (TOTP + recovery codes) | ✅ | [DECISIONS.md](DECISIONS.md) — the platform had SSO, SCIM and SAML for the deployments that have a directory, and for everybody else a password was the whole of the account. TOTP enrolment with ten single-use recovery codes, an arming step that is separate from enrolment, a per-account failure budget, and a sign-in challenge that survives its own arrival — the session refetch the sign-in triggers used to unmount the form holding it. First of the sign-in-security run: passkeys, step-up on bulk export, and unusual-connection detection follow |
| B54 | **Presence that says where** (#12's last line, and the caret that would not) | ✅ | [DECISIONS.md](DECISIONS.md) — the stack knew *who* was on a record and B44's 🔒 chips knew *which fields were held*, at opposite ends of a long form. The locks now read back as the stack's own labels — "Ana (in Notes)", "Bob (reading)", with a dot on the avatars of the people actually typing. The literal backlog line, cursor-level presence outside rich text, is **refused rather than deferred**: outside a concurrent document B44 has already made the field read-only for whoever would see the caret, so it would mark a spot nobody can type in |
| B53 | **The screens fit on a phone** | ✅ | [DECISIONS.md](DECISIONS.md) — a 390-wide walk over both halves of the product found the records screen scrolling **463px sideways**, which put "New entry" off-screen and opened the schema panel into dead space; three flex rows that could not shrink (the records toolbar, the breadcrumb trail, the app header's title) plus the marketing header on every public page. `mobile-fit.spec.ts` is the guard, and it asserts the data table still scrolls inside its own box |
| B52 | **The visitor surfaces, in the visitor's language** | ✅ | [DECISIONS.md](DECISIONS.md) — B48 translated the maker's screens and stopped at the app's doors; the portal, the shared view, the published page, the public create form, an open app and its terms, and the invitation link were all still English. 94 keys × 12 locales, every English value byte-identical, proved by a browser context in `fr-FR` and one in `cy` with no session |
| B51 | **The invitation link, before you have an account** | ✅ | [DECISIONS.md](DECISIONS.md) — a signed-out invitee used to get the platform's ordinary sign-in card with no mention of the invitation, the workspace or the role, which is what every *new* colleague's first click looks like. The invitation is now read from a public endpoint (the token is the grant, as it is for a share) and the auth card renders under it — the shape B38's hand-over link already used |
| B50 | **Presence on the record screen** (#12 P2's last piece) | ✅ | [DECISIONS.md](DECISIONS.md) — two people opening the same record now see each other, on the full page and in the popup alike. The store, the access check and the avatar stack all shipped with B46; nothing ever passed an `entryId`, so this is the placement and nothing else. A record is its own place, not a corner of its table's — the e2e proves it by putting the colleague on the *other* record of the same table |
| B49 | **The autofocus that claimed locks** (`useAutofocusRef`'s default) | ✅ | [DECISIONS.md](DECISIONS.md) — every field Input focused itself on mount, so opening a record put the cursor in its *last* field and claimed that field's edit lock for somebody who typed nothing; the public portal form did it too. One default flipped to match native `autoFocus`. This was also what made `realtime-fanout.spec.ts` intermittently red for a month: the field the colleague's browser was holding was the one the spec tried to lock, and a refused claim is a 200 that publishes nothing |
| B48 | **Translating the maker's data surface** (records + schema editor, in 12 locales) | ✅ P1+P2 | [DECISIONS.md](DECISIONS.md) — `EntriesArea` and `EntriesTable` are through the dictionaries: 92 keys × 12 locales, with the assembled-sentence fragments rewritten as whole sentences (a count sits in a different place in half these languages) and every English value byte-identical, so the e2e suite proves nothing moved. **P2 shipped**: `SchemaPanel` too — 131 more keys, including the 18 HelpTip prose blocks P1 deferred, prose-with-markup split into fragments the JSX re-assembles rather than flattened. No English-only screen is left **on the data surface** — the count for the whole app is in B69, which found 35 of them |
| B47 | **Who is working** (the admin's live editing view, and force-release) | ✅ | [DECISIONS.md](DECISIONS.md) — an app admin sees everybody in the app, the screen each is on with a link to it, and the fields they hold with the time left, and can take a field back. The counterweight to B44: a drafted field renews its claim for as long as its form stays open, so a form left open over lunch holds a field until that laptop closes. Releasing also *disarms the holder's draft* — locks are advisory, and freeing the field without telling the holder would let their pending Save land on the next editor's value |
| B46 | **Presence stack** (#12 P2: who is on this screen) | ✅ | [DECISIONS.md](DECISIONS.md) — an avatar stack of the colleagues on a table, from a TTL'd presence store (Redis when configured, so it is correct across instances now that B45 fans the events out). Presence grants and refuses nothing: it is what tells you somebody is here *before* you start typing, where B44's chip only speaks once two people are already in the same field |
| B45 | **Realtime fan-out** (the bus across instances) | ✅ | [DECISIONS.md](DECISIONS.md) — with `REDIS_URL` set, every realtime event reaches every instance's websockets through one pub/sub channel, matching the lock stores that already share state through Redis; without it, single-node behaviour is unchanged. Proved by a two-instance e2e: a lock taken through one instance surfaces as B44's chip in a browser connected to the other, within push latency |
| B44 | **Co-editing depth P1** (#12: merge + cell claims) | ✅ | [DECISIONS.md](DECISIONS.md) — two sessions editing different fields of one record both survive: forms save only what their session touched and the server merges per field; a peer's save flows live into every untouched field of a still-open form; inline cells take the (record × field) lock at the click and refuse a second editor with a named chip |
| B6 | **Self-host SSO + directory** (sign-in through your own IdP, and SCIM provisioning) | ✅ P1+P2+P3 | [DECISIONS.md](DECISIONS.md) — one OIDC provider per deployment from four env vars (Keycloak, Entra, Okta, Authelia…), complete-or-absent like the social providers; discovery does the endpoint work, the IdP is a trusted email authority for account linking, and the sign-in button carries the deployment's own name for it. per-workspace IdPs deliberately later. **P2 shipped**: SCIM 2.0 user provisioning — a per-workspace directory token that adds, renames and removes members, where deprovisioning ends the membership and never the account. **P3 shipped**: SAML 2.0 sign-in for the ADFS/Shibboleth-era directories OIDC cannot reach — the assertion is verified for signature, issuer, audience and time window, spent exactly once so a captured one cannot be replayed, and required to carry an actual address rather than a transient id |
| B43 | **generateSeries workflow action** (schedules that add up) | ✅ | [DECISIONS.md](DECISIONS.md) — one record fans out into a dated series: instalments under a loan, depreciation lines, recurring invoices; month steps clamp to short months without drifting, a divided total splits largest-remainder so the lines sum back exactly, and every line goes through the same guarded write pipeline (period locks, aggregate rules, quotas, cardinality) |
| B42 | **Runtime plugin loading** (external views, writes, editors) | ✅ P1+P2 | [DECISIONS.md](DECISIONS.md) — install a third-party plugin into a workspace by manifest URL, no rebuild: its views run in members' browsers inside a sandboxed iframe fed over a MessageChannel bridge; the server never fetches or executes anything (backlog #11's browser half — the server registry stays build-time, deliberately). **P2 shipped**: a view may declare `write` and edit records through the member's own authority; a plugin may replace a built-in kind's *editor* (a widget, not a new kind — the value stays the base kind's and stays valid after an uninstall); and `PLUGIN_CATALOGUE_URL` gives admins somewhere to discover plugins, as bookmarks rather than blessings |
| B41 | **Period locking** (close the month) | ✅ | [DECISIONS.md](DECISIONS.md) — `periodLock {fieldId, until}` on a table: records dated on or before `until` are settled (no edit, no delete, nothing new dated in, lines settle with their parent), read in the workspace zone, enforced on every write path; closing and reopening are config edits, so they land in the hash-chained config history |
| B40 | **Aggregate invariants + the pivot view** (the accounting test) | ✅ | [DECISIONS.md](DECISIONS.md) — write-time rules a GROUP of children must satisfy (double-entry's "debits equal credits", guarded by a parent condition so drafting stays free and posting is the moment of truth), enforced atomically on every write path; plus a `/entries/aggregate` endpoint (grouped sums in exact decimal, relation keys resolved to labels + a self-parent map) and a `pivot` view with subtotals that never touch float arithmetic — including a chart-of-accounts tree rollup over a self-referential relation |
| B39 | **A marketplace for the skill** (Claude Code plugin) | ✅ | [DECISIONS.md](DECISIONS.md) — this repository *is* the marketplace (`.claude-plugin/marketplace.json` at the root), listing a plugin that carries the skill *and* the MCP server, mirrored at `simitless.com/claude-plugin.json`. Installing it rather than reading it found two silent failures: the skill's frontmatter never parsed, and an inline `mcpServers` block is ignored |
| B38 | **Guest hand-over link** (an agent builds, the person claims) | ✅ | [DECISIONS.md](DECISIONS.md) — a one-time link that moves a guest account's workspaces onto a real account, deliberately NOT a sign-in link |
| B37 | **Building apps from somebody else's LLM** (agent skill + MCP) | ✅ P1 | [DECISIONS.md](DECISIONS.md) — a distributable `build-with-simitless` skill whose description does the persuading, walked end to end by a spec; found and fixed two live bugs in the path (MCP ids, the AI prompt's select config) |
| B36 | **Simitless v1 importer** (the win-back mechanic) | ✅ P1 | [DECISIONS.md](DECISIONS.md) — a v1 `*.simitless.zip` becomes an app here: tables, fields, records, sub-records, select options and the display kind. Attachments and v1 user references are P2 and are *named* in the import report |

---

## B151 — An update check, off until the operator turns it on

_Issue 504. Decided by the owner on 2026-12-15; nothing is built yet. B151
because no open pull request held a number when this was claimed._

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

**Open.** Where the counting runs on simitless.org (today the name
redirects to GitHub; a small site on the project's server with a daily
count from its access log is the likely shape), and whether the daily
figures are published.

---

## M37 — The learning app-builder (NN / Bayesian)

*The original Simitless vision: an AI — not an LLM — that **learns** how apps
are built and assists or automates the building. Historically blocked by
data scarcity. Everything gathered about it lives here.*

### Why it becomes possible now

1. **The representation is right.** A Simitless app is a small, discrete,
   strongly-typed graph: types over a **56-kind field vocabulary**, 23 view
   kinds, relations, formulas. That is orders of magnitude more learnable
   than source code — classical ML (Bayesian networks, small NNs) works on
   exactly this kind of object. A whole real app fits in ~10³ tokens.
2. **LLMs can be the data factory.** The historical blocker — never enough
   training data — lifts: an LLM can synthesize thousands of plausible,
   labeled app definitions per domain (M35's generator doubles as the
   corpus builder). Real usage then corrects the synthetic prior.

### Data strategy

- **Seed corpus**: the M21 template catalog (68 real, battle-tested legacy
  models) — ground truth for what real users actually build.
- **Synthetic corpus**: LLM-generated definitions per domain/industry,
  validated by the import schema (invalid samples rejected for free).
- **Telemetry corpus** (opt-in, anonymized): schema-level signals only —
  kind co-occurrence, field naming, relation patterns, view choices,
  which AI suggestions get accepted/edited/rejected. **Never user data.**
- Canonicalization: definitions normalized (stable field ordering, names
  lowercased/lemmatized, ids stripped) so models see structure, not noise.

### Concrete, buildable models (cheap, offline, self-host friendly)

- **Field-suggestion model**: P(next field kind + name | table name, fields
  so far). Start with n-gram/Naive-Bayes baseline over kind sequences, then
  a Bayesian network over (table-name tokens × kind co-occurrence), then a
  tiny transformer if warranted. Powers "suggest fields" in the designer at
  zero latency, zero API cost.
- **Template retrieval**: embed definitions; "describe your business" →
  nearest templates. Works as soon as M21 lands.
- **Schema critic**: learned patterns flag anti-patterns — select fields
  that should be relations, unrelated tables, empty-heavy fields.
- **Evaluation**: held-out field-completion accuracy against the real
  corpus; accept-rate of suggestions in production as the online metric.

### Architecture: LLM as teacher, small model as student

The LLM (M35) handles open-ended generation; the trained model handles the
high-frequency, low-latency in-builder suggestions. Every accepted/edited
LLM generation becomes a labeled training example. Over time the student
absorbs more of the traffic and cost-per-generated-app trends toward zero.
The student ships **with** the platform: offline, private, no API key — a
real differentiator for self-hosters and a moat nobody generating raw code
can copy (they have no structured corpus).

### Risks / guardrails

Synthetic-data bias (textbook apps) — keep real telemetry in the loop;
cold start — seed with M21 + synthetic only until opt-in volume exists;
drift — retrain on a schedule, version the model artifact like a migration.

### Strategy outline (2026-08-09) — **not final, and cannot be**

Written because the shape is worth agreeing on early; deliberately stopping
short of decisions that need data nobody has yet. The platform has no organic
usage, so every number below is a placeholder with a note about what would
replace it.

**The ordering constraint that decides everything.** This is a data problem
wearing an ML costume. You cannot evaluate a model without a held-out set of
*real* apps, and you cannot get real apps without users. So the sequencing is
forced:

| Phase | Gate that opens it | What it produces |
| --- | --- | --- |
| **0 — Collect** | nothing; buildable now | the opt-in telemetry pipeline, canonicalisation, and a corpus that accumulates from day one of launch |
| **1 — Measure** | ~weeks of real usage | a baseline: what people actually build, and how often the LLM's suggestions are accepted, edited or thrown away |
| **2 — Baseline model** | a held-out set large enough to mean something | n-gram / Naive Bayes field suggestion, evaluated against the real corpus, shipped only if it beats "suggest nothing" |
| **3 — Student** | phase 2 beating the baseline, and enough accepted LLM generations to train on | the small model absorbing the high-frequency suggestions; LLM keeps the open-ended work |
| **4 — Offline** | phase 3 good enough to stand alone | the student ships *with* the platform: no API key, no latency, no cost — the self-host differentiator |

**Phase 0 is built** (2026-08-09). `schema_events` collects, behind two
consent gates that must both be open: `SCHEMA_TELEMETRY` (deployment, default
off) and `workspaces.settings.schemaTelemetry` (per workspace, default off).
`modules/ai/canonical.ts` is the canonical form — ids stripped, ordering and
case normalised, config **keys** kept and their **values** dropped, because a
default value or a filter can quote a real customer. `GET
/api/admin/telemetry/schema` counts the corpus (the phase-1 gate) and
`…/export` streams it as NDJSON without a database dump.

One deliberate departure from the sketch below: **no lemmatisation or
stemming.** "Invoices" → "invoice" needs per-language rules and this platform
runs in twelve locales, so a crude English plural-strip would be wrong for
most of the corpus and *irreversibly* so. Stemming is a modelling decision,
revisable at training time against a real corpus; discarding the original
token is not. Collection destroys only what is certainly noise.

Rows are **pseudonymous, not anonymous** — an HMAC of the workspace id, so a
deletion request stays serviceable (and fires automatically on purge). Calling
that anonymous would be a lie; see `0039_schema_events.sql`.

**The consent is asked for, not assumed** (2026-08-09). An optional checkbox at
signup, separate from the required terms box; the answer lands on the user
(`users.schema_telemetry`, nullable so "declined" and "never asked" stay
distinguishable) and seeds `settings.schemaTelemetry` on workspaces created
afterwards, never on ones that already exist. Both the account screen and
workspace settings show a toggle. Withdrawing at the workspace deletes what it
already contributed rather than merely stopping the next event.

The original reasoning, unchanged:

**Phase 0 is the only phase to build now**, and it is worth building now
precisely because it is cheap and its value compounds: every day it is not
collecting is a day of corpus that does not exist. It is also the phase with
the sharpest privacy constraints, which is another reason not to bolt it on
later — see the guardrails above: **schema-level signals only, never user
data**, opt-in, and anonymised at the point of collection rather than in a
later pass.

**What phase 0 needs, concretely:** a canonical form for an app definition
(stable field ordering, names lower-cased and lemmatised, ids stripped) so two
apps that are structurally the same hash the same; an events table for
suggestion outcomes (shown / accepted / edited / rejected, with the suggestion
and the final value); and an export that produces the corpus without a
database dump.

**The decision this outline will NOT make.** Whether the student model is worth
building at all depends on a number nobody has: how much of the AI traffic is
the high-frequency, low-variety kind that a small model can absorb. If most of
the value turns out to be in open-ended generation — "build me a CRM" — then
the LLM does that work forever and the student is a footnote. If most of it is
"what field comes next", the student is the moat. **R3's per-feature cost
accounting is what answers this**: `ai_usage` records feature and cost per
call, so a month of real usage says directly where the money goes and therefore
what is worth replacing.

Revisit when there is a month of organic data. Not before — an ML plan built on
synthetic usage would be a plan for a product nobody has used.

---

## R1–R4 — AI risk workstreams (tracked from [AI.md](AI.md) §4)

| # | Risk | Mitigation workstream | Status |
|---|---|---|---|
| R1 | Tokens carry full user access | **Scoped tokens**: per-workspace + read-only scopes on `api_tokens`, enforced in `requireUser`; UI scope picker. Precedes any hosted "connect your agent" marketing. | ✅ M38 (#43): per-workspace + read-only scopes enforced everywhere; UI picker + badges |
| R2 | Prompt injection via record data | Assistant prompts must wrap record content in data-only framing; no raw HTML into prompts; tool allow-list per assistant feature; "ask" endpoints never write. Red-team checklist before hosted launch. | ✅ pass done 2026-07-27 ([AI.md §5](AI.md)): found and fixed the AI step writing model output past validation, and the workflow webhook action having no SSRF guard; ask prompt scoped to provided data; properties pinned by tests |
| R3 | AI cost control | BYO key externalizes it for self-host; hosted metered credits need billing integration | ✅ open half shipped (2026-08-08, below); 🔒 credits + checkout stay in the pro repo. Pricing options, undecided: [COMMERCIAL.md](COMMERCIAL.md) |
| R4 | Synthetic-data bias (M37) | Real telemetry weighted above synthetic in training; eval against the M21 real-app corpus only | ⬜ (with M37) |

### R3 open half — a platform key, and spend measured in money (2026-08-08)

Two things stood between this and a hostable AI product, and neither was
billing.

**Every workspace had to bring its own key.** `aiConfigOf` read
`workspaces.settings.ai` and returned null when it was unset, so on a hosted
deployment every AI feature was dead until each new user went and got an API
key. That is a large ask of somebody evaluating a low-code tool, and it is the
*first* thing they meet — before they have seen anything work. `AI_PROVIDER` /
`AI_MODEL` / `AI_API_KEY` now give the platform its own provider, used by any
workspace that has not configured one. The open build still defaults to unset,
so a self-hoster's BYO-key setup is untouched; what changes is that BYO-key
becomes the *escape valve* for people who want their own billing rather than
the toll gate everybody pays.

Two places had to learn the difference, and both would have been quiet bugs:
`PUT /workspaces/:id/ai` carries a blank submitted key forward from the
previous config, and reading that through `aiConfigOf` would have copied the
**operator's** credential into a workspace's settings — where a workspace
admin could keep using it after the platform rotated or withdrew it. And the
settings form pre-filled from the status endpoint, so an admin pressing Save on
a platform-provided deployment would have adopted the operator's model as their
own config with no key behind it, breaking AI that was working. Both now read
the workspace's *own* config (`workspaceAiConfig`), and the status endpoint
reports `source` so the UI can say "provided by the platform" rather than
implying the workspace set it up.

**The budget counted the wrong thing.** `AI_TOKENS_PER_DAY_PER_WORKSPACE` is a
ceiling in tokens, and a token is not a unit of cost: between a small model and
a frontier one the same token differs by more than an order of magnitude, and
output tokens cost several times input tokens. A workspace on a cheap model
hits a token ceiling long before it has spent anything worth bounding; one on
an expensive model burns a month of margin while still under it.

So `ai_usage` now carries `cost_microcents`, priced per call from a table
(`modules/ai/pricing.ts`), and `AI_MAX_SPEND_PER_DAY_PER_WORKSPACE` bounds
money. Four decisions in that module worth keeping:

- **Micro-cents, integers.** Money in floats accumulates error and this column
  is summed over every call a workspace ever makes. A coarser unit rounds a
  small completion to zero, which is a meter that reads zero.
- **Priced at the time of the call and stored**, not derived on read. Rate
  cards change; re-pricing last quarter's calls at today's rates reports
  something nobody was ever charged.
- **Prefix matching, longest wins.** Providers append dates
  (`claude-haiku-4-5-20251001`); a table keyed on exact ids stops matching the
  day a model is refreshed, and nothing looks wrong — the calls just quietly
  become free.
- **The built-in table is a starting point, not a fact.** `AI_PRICES`
  overrides it entirely, and the boot log says which is in use, because a stale
  compiled-in rate card means billing people wrong for months with nothing to
  notice. An unpriced model costs `AI_PRICE_DEFAULT_*`, which defaults to zero
  — right for a self-hoster on a local model that genuinely costs nothing per
  token, and wrong for anyone selling AI, who should set it so an unrecognised
  model is bounded rather than unmetered.

The boot line also warns on the one combination that costs real money by
surprise: a platform key configured with no spend cap behind it.

**Still in the pro repo, by design:** credit balances, checkout, invoices,
plan entitlements. Nothing here needs a payment processor — it is the meter, and
a meter is what the open build owes a self-hoster too.
