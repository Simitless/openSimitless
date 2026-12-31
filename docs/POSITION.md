# Position — where this is, what is missing, and what would put it ahead

**Written 2026-08-23, and meant to be kept up** (competitive read revised
2026-10-22, §5). Unlike
[DECISIONS.md](DECISIONS.md), which is history and stays as written, this is a
current view and should be edited when it stops being true. It answers four
questions in order: where the product actually is, what is missing, what would
help commercially most, and what would make Simitless genuinely better than the
alternatives rather than merely comparable to them.

It is written for **both audiences at once** — a paying self-hoster and a
hosted SaaS customer — because almost every item below serves one of them
badly if built only for the other, and the few that genuinely diverge are
marked **(self-host)** or **(SaaS)**.

Facts here are drawn from [FEATURES.md](FEATURES.md) (what exists),
[COMMERCIAL.md](COMMERCIAL.md) (what is decided about money) and
[LEGACY-COVERAGE.md](LEGACY-COVERAGE.md) (what the decade-old product did).
Where a claim is an opinion it says so.

---

## 1. Where this is

**The feature risk is largely retired. The usage risk is entirely intact.**

By count: 56 field kinds, 24 view kinds, 56 plugins, 286 formula functions, 28
capabilities, 12 UI locales, 68 catalogue templates, an OpenAPI document
covering every route and response shape, and an e2e suite in the five hundreds.
Against the legacy product the coverage map has no open rows. Against the
mid-market competitors the table in §5 has very few.

That is the good news and it is also the shape of the risk. **Nobody has used
this in anger.** Every number above measures supply. None of them measures
whether a stranger can sign up, build the thing they came to build, and want to
pay for it — and the platform has no evidence either way, because it has had no
such stranger.

Three things are worth being precise about, because they are easy to overstate
in either direction.

**What is genuinely unusual for this category:**

- **Write-time data integrity.** Aggregate invariants (a group of child rows
  must satisfy a rule — double-entry's "debits equal credits" is the worked
  case), period locking ("close the month" — records dated on or before a
  cutoff stop being editable, on every write path), cross-field constraints,
  and cardinality bounds. No spreadsheet-shaped competitor enforces rules at
  write time; they all let the sheet go wrong and offer a view that shows it.
  This is the difference between a tool a finance team can use and one their
  auditor rejects.
- **The security posture is in the open build.** TOTP + recovery codes,
  passkeys/WebAuthn, OIDC SSO, SAML, SCIM provisioning, step-up verification in
  front of bulk export, known-device recognition with an email on a stranger's
  sign-in, and optional GeoIP risk scoring — none of it behind a paywall, all
  of it AGPL. Most open-core competitors put SSO in the enterprise tier. This
  is a checkable, marketable difference, and today nobody outside this repo
  knows it exists.
- **Per-workspace database routing.** A row in `workspace_databases` can point
  one workspace at a dedicated Postgres — including one the customer hosts.
  Data residency, a noisy-neighbour escape hatch, and a "your data stays in
  your VPC" answer, without running a second deployment. Competitors answer
  this with a separate enterprise product or not at all.
- **Machine access as a first-class surface.** A published OpenAPI document, an
  MCP server, scoped API tokens (per-workspace, read-only), agents-as-users in
  workflows, and a distributable Claude Code plugin whose skill builds apps
  here from somebody else's LLM. The category is racing to bolt a chat box onto
  a table; this is the other and more useful half.

**What is built and ordinary** — necessary, not differentiating: the table/
kanban/calendar/gallery/pivot view set, dashboards and charts, import/export,
document templates and mail-merge, portals for external end-users, custom
domains, notebook pages, comments, presence and co-editing, notifications,
i18n. All of it works; none of it wins a deal on its own.

**What is built but unproven.** The recurring finding of the last three months
is worth naming as a standing risk rather than a set of closed bugs: *breadth
was built faster than it was exercised, and several features were reachable
only in theory.* A 2026-08-23 audit added a second shape to that risk, and it
is the more dangerous one: a rule enforced at almost every door. The entry
quota bound ten create paths and not the portal's — the one an app with open
sign-up exposes to strangers — because the same omission had been found and
fixed in the workflow engine without anybody looking at its siblings. B27's page publishing had routes, capabilities and tests and
no way for a maker to reach any of it. M56 P3 found capability grants that
resolved to nothing. B55's 2FA challenge screen was destroyed by its own
sign-in. Each was found by writing an end-to-end test, never by review. The
suite is now the counterweight and it earns its runtime — but the honest
inference is that **any feature in this repo without an e2e walking a real
browser through it should be assumed not to work**, and that **any rule
enforced by a call rather than by the compiler should be assumed to be missing
somewhere.** `writePaths.test.ts` is the second inference made mechanical;
`config.test.ts` and `docs.test.ts` are the same idea for env keys and doc
numbers.

---

## 2. What is missing

Grouped by what the absence actually costs.

### 2.1 Blocks a paid launch

| Gap | Why it blocks | Where it lives |
| --- | --- | --- |
| No billing loop | Nothing can be sold. Meters, prices, spend ceilings and plan *enforcement* are built; balances, checkout, invoices, dunning and the plan *content* are deliberately in the pro repo and not written | pro repo, per [COMMERCIAL.md](COMMERCIAL.md) §4 |
| Nothing has been priced against real usage | Five of COMMERCIAL.md's open questions are answerable only from a week of real traffic. Guessing them is how a free tier bankrupts a business or fails to convert | needs users, not code |
| **(SaaS)** Per-workspace SSO | SSO is configured per *deployment* (four env vars). That is exactly right for self-host and useless for hosted: an enterprise SaaS customer needs their own IdP for their own workspace. Deliberately deferred at B6 P1; still deferred | open repo |
| No trial-to-paid instrumentation | The funnel — landing → template → first app → invite → second user — is not measured anywhere, so there is no way to tell which step loses people | open repo |

### 2.2 Blocks self-host adoption

| Gap | Why it blocks |
| --- | --- |
| ~~No packaged first run~~ | Closed 2026-08-23: `./scripts/self-host.sh` generates the secrets, writes `.env`, brings the stack up and waits for `/api/health` — Docker the only prerequisite. What is still missing is a **published image**, so a first run compiles from source and takes minutes rather than seconds |
| ~~No upgrade story a stranger trusts~~ | Closed 2026-08-23: [SELF-HOSTING.md](SELF-HOSTING.md) §2 — but the claim it rested on ("migrations run before the server listens") was true only of the control plane, and workspace schemas were never migrated on upgrade. Closed properly 2026-09-26: the compose stack's one-shot `migrate` service migrates every workspace schema and must exit 0 before the server starts, so a server answering `/api/ready` does mean "the schema is current" |
| ~~Backup/restore is not rehearsed in public~~ | Closed 2026-08-23: [SELF-HOSTING.md](SELF-HOSTING.md) §3, written to be *run* — including the second-project trick for rehearsing a restore without colliding with the live volumes. A backup nobody has restored is a hypothesis |
| ~~No first-run admin~~ | Mostly closed, and the row outlived the fix: `./scripts/self-host.sh` has asked for the administrator's address since B63 and writes it before the stack boots, so the first run of the supported path needs no edit and no restart. Admin stays **deployment-level** — an account still cannot grant itself the role, which is the property worth keeping. What is left is narrower than this row claimed: somebody who blanks the prompt, or who runs the compose file directly, still edits `.env` and restarts |
| SOC 2 / audit evidence **(both)** | The primitives are there (hash-chained config history, audit log, per-recursion-level read controls). What is missing is the export and the paperwork a buyer's security review asks for: an evidence pack, a SIEM-shaped audit export, a retention statement |

### 2.3 Costs deals, quietly

- **Workflows branch, and loop over a table.** ~~Trigger → action → action, no
  conditions~~ — closed 2026-08-23: a step carries a `when` filter and runs only
  for records that match, so two steps with opposite conditions are the if and
  the else, and `stop` plus a condition is the early exit. What is still absent
  is a step that runs once per row of a *related* table (a whole workflow can
  run once per matching record since 2026-12-31, B164) and any branch that
  rejoins. The n8n bridge remains the answer for the genuinely
  complicated half, and is no longer the answer to "send a different email if
  the amount is over £1,000".
- **Integration breadth is a bridge, not a catalogue.** Webhooks in, webhooks
  out, personal tokens and an n8n recipe — architecturally the right call, and
  it loses the comparison table against a competitor listing four hundred named
  connectors. The gap is presentational as much as technical: a handful of
  named, one-click integrations (Slack, Google Sheets, Stripe, Gmail) would
  answer the question the table is really asking.
- **Offline capture covers creating, not editing** (B77, 2026-09-11 — this
  entry used to read "no offline capture"). A new record made with no signal is
  held on the device, survives the app closing, and is sent when the connection
  returns; a replay the server refuses is kept with its reason rather than
  discarded. Inspections, stock counts and site visits are therefore served.
  What is still absent is *amending* a record offline, and deliberately so: an
  edit sends only the fields that session touched, which is what lets two
  people work on one record at once, and a queued whole-object edit would undo
  exactly that.
- **The marketplace has no third parties in it.** Runtime plugin loading, an
  MIT SDK on npm, an install-by-manifest-URL flow and a `PLUGIN_CATALOGUE_URL`
  for admins to discover plugins all exist — and no catalogue ships, because
  there is nothing yet to put in one. An ecosystem with no members is a
  feature, not an ecosystem.
- **M37, the learning app-builder,** remains the only unbuilt milestone, and
  R4 (synthetic-data bias) waits with it. Phase 0 — collecting schema events
  behind consent — is built. The rest is deliberately not started, and the
  design says plainly that whether the student model is worth training cannot
  be decided until the corpus exists.

---

## 3. What would help commercially most

Ranked by expected return per unit of work, with the reasoning stated so a
reader can disagree with the ranking rather than the list.

**1. Ten real users, before anything else is built.** Not a feature. Every
pricing question in COMMERCIAL.md, every funnel question in §2.1, and the
entire "built but unproven" risk in §1 resolve the moment real people use this
badly in ways nobody predicted. The cheapest version: the 68-template catalogue
is already public and already launches into a working app — put it in front of
ten people who have the problem, watch, and write down where they stop.

**2. Per-workspace SSO (SaaS), and the rest of the self-host packaging.** These
are the two doors. The self-host half is now most of the way through — one
command, generated secrets, an upgrade that is a restart, a rehearsable backup
drill — and what remains is a **published image**, so the first run is a pull
rather than a build. The SaaS half is untouched: an enterprise customer still
cannot bring their own IdP, because SSO is configured per deployment. That one
is bounded work — OIDC discovery, SAML verification and SCIM are all built and
only need their configuration moved from deployment scope to workspace scope.

**3. ~~Workflow branching.~~** Shipped 2026-08-23 — a per-step condition rather
than a branch node, which keeps the stored shape a flat array and gets the
if/else, the filter and the guard out of one control a maker already knows from
views. Iteration over a table's matching records followed on 2026-12-31 (B164).

**4. Close the billing loop in the pro repo.** Half of it is already in the
open repo and enforced — `PLAN_LIMITS`, the entitlements provider hook, spend
ceilings in money, storage and bandwidth counters per workspace. What is
missing is the till. This is deliberately ranked below the first three because
a till with nobody at the counter earns nothing.

**5. ~~Say what is already true.~~** Shipped 2026-09-03: `/security`,
`/your-data` and `/how-to-compare`, linked from the landing footer and
crawlable. The comparison page deliberately is **not** a competitor table —
that would assert facts about other people's pricing that we cannot verify and
that change without telling us, and one stale row makes the whole page read as
marketing. It is eight questions instead, two of which are conceded outright.
What remains of this item is distribution rather than writing: the pages exist
and nobody has been sent to them.

**6. Three named integrations.** Slack, Google Sheets, Stripe — as first-class
connector plugins rather than webhook recipes. Enough to answer the
integrations question in a sales conversation without conceding the point.

Explicitly **not** on this list, and worth saying why:

- *More field kinds or view kinds.* 56 and 24 are past the point of diminishing
  return; a 57th kind wins nothing that the 56th did not.
- *Starting M37.* It is the long-term gem and it is also the thing most likely
  to absorb a quarter and produce a demo. Its own design section says the
  decision cannot be made before the corpus exists — and the corpus needs §3's
  item 1.
- *A native mobile app.* Real market, wrong moment: it doubles the surface to
  maintain before the web product has proven it converts.

---

## 4. What would make Simitless truly ahead

The items above make it competitive. These would make it the obvious choice for
somebody who has looked at everything else. Each is stated with the reason it
is defensible — a differentiator a competitor can copy in a quarter is a
feature, not a position.

**4.1 The integrity story, made explicit and sold.** Write-time invariants,
period locks and per-recursion read controls already exist and are already
better than the category. What does not exist is the *framing*: a "your
accountant will accept this" mode — a locked app with an evidence pack, an
export of the hash-chained config history, and a template set for the ledgers,
invoices and depreciation schedules the primitives were built for. Defensible
because it is architectural: a competitor whose model is a spreadsheet cannot
add write-time invariants without breaking every existing sheet.

**4.2 Data sovereignty as a product, not a deployment note.** _Said, at
`/your-data`, on 2026-09-03 — including the three seams between "nothing is
locked" and "leaving is a button"._ Per-workspace
database routing plus AGPL plus an export that round-trips means a customer can
start hosted, move to their own Postgres, and later take the whole thing
in-house without losing anything. The hosted-only products cannot offer that
continuity. Grist and NocoDB do have both a hosted and a self-hosted half
(corrected 2026-10: this paragraph used to say the open ones did not), but
neither moves a customer's own database across that line; leaving one means
an export and a reinstall, not changing where the data already lives. Making
it explicit ("start here, leave whenever, keep everything") turns the
licensing choice into a sales argument.

**4.3 The LLM-facing surface, finished.** The MCP server, the Claude Code
plugin and scoped agent tokens are already unusual. The finished version is a
platform where *an agent is a first-class builder and operator*: it can create
the schema, populate it, run a workflow, read back a dashboard, and be bounded
while doing it. The bounding is the differentiator, not the access — scoped
tokens, capability grants, per-workspace spend ceilings and an audit log that
records what the agent did are exactly the controls a company needs before it
lets an LLM near its operational data, and they are already built. The gap is
that this is presented as an integration rather than as the point.

**4.4 Templates that are apps, not tables.** 68 catalogue models already
launch. The step beyond the category is a template that arrives *working* — a
portal, a workflow, a dashboard and a document template together, so a
newcomer's first ten minutes end with something they could hand to a colleague.
Competitors ship starter bases; a starter *business process* is a different
promise, and the platform has every part needed to make it.

**4.5 M37, eventually.** An app builder that learns from a real corpus of app
definitions is the genuinely hard-to-copy thing on this list, because the moat
is the corpus rather than the model. It stays last on purpose: its value is
real, its timing is wrong until there are users generating the corpus, and its
own design section refuses to promise the outcome.

---

## 5. The competitive read

Opinion, stated as such; the table is as of 2026-08, with the open-source rows
revised 2026-10 after two changes in that corner of the market (§5.1). "≈"
means comparable, "+" means Simitless is ahead, "−" means behind.

| Against | Their strength | Where this stands |
| --- | --- | --- |
| **Airtable** | Ecosystem, polish, brand, integrations catalogue | − ecosystem and mobile; ≈ core data/views; **+** write-time integrity, self-host, per-workspace DB, SSO not paywalled, AGPL |
| **Notion** | Documents, adoption, network effects | − document polish and community; ≈ notebook pages and embeds; **+** typed data, permissions depth, portals, API/automation |
| **Softr / Glide / Stacker** | Portal UX, speed to a client-facing app | ≈ portals, custom domains, external accounts; **+** the data platform underneath is ours, not a rented Airtable base |
| **Baserow / Teable** | Open source, self-host, momentum with developers | ≈ open-source posture; **+** SSO/SAML/SCIM/passkeys/step-up all in the open build, write-time invariants, formula depth, portals, plugin SDK |
| **NocoDB** | Self-host, large install base, Airtable-like UI | **+** still open source: NocoDB left AGPL for a source-available "Sustainable Use License" from v0.301.0 (2026-01-09), which requires a licence to offer it as a paid or managed service or to redistribute it in a commercial platform; **+** the same open-build security and integrity lead as the row above |
| **Grist** | Formula power, Python, spreadsheet fidelity; **the French state's choice** — part of La Suite numérique (DINUM/ANCT), ~20,000 monthly users in January 2026, ten times a year earlier | ≈ formulas (286 functions); **+** portals for external users, workflows, integrity and certification, multi-tenant hosting with per-workspace databases; − spreadsheet fidelity; − public-sector legitimacy, which Grist now owns in France |
| **Retool / Budibase / Appsmith** | Internal-tool builders, developer reach | − custom-UI flexibility; **+** no-code reach, records-first model, external portals, template catalogue |

The honest summary of that table: **there is no competitor this loses to on
capability, and several it loses to on adoption.** That is the correct problem
to have and it is not solved by building more.

### 5.1 Is there room for an open Simitless? (2026-10)

**Yes, but not as "another open-source Airtable".** That slot is full: Grist
owns the sovereign, open, hosted-in-France spreadsheet-database for the public
sector, and Baserow, Teable and NocoDB own "self-hostable Airtable" for
developers and ops teams. Being open is table stakes in this category, not a
differentiator. The room that is left is narrower, and one change has just
widened it.

**Where the room is.**

- **NocoDB stopped being open source.** Internal use of it stays free, but an
  agency, freelancer or integrator who builds and runs tools *for clients*
  now needs a licence. That is exactly the Studio customer of
  [COMMERCIAL.md](COMMERCIAL.md) §2bis — "one workspace per client is an
  agency's natural unit" — and a genuinely AGPL alternative is a real answer
  to the question they are now being asked.
- **Grist is a spreadsheet; Simitless is an application platform.** Grist's
  strength is formulas and spreadsheet fidelity. What Simitless has that
  Grist does not lead with: portals for external users, workflows,
  write-time integrity with app locking and certification, and multi-tenant
  hosting with a database per workspace. The position is "build the
  business application your clients or members use", not "a better
  spreadsheet".
- **Sovereignty you can leave with** (§4.2): start hosted, move to your own
  Postgres, take everything in-house. Grist shares the sovereignty argument;
  it does not offer that continuity as a product.

**Where not to fight.**

- **Not head-on against Grist in the French public sector.** It has the
  state behind it. Interoperate instead: an import from Grist lets Simitless
  sit beside it rather than against it.
- **Not on raw "open self-host" for developers** against NocoDB, Baserow and
  Teable — their home ground, and a contest decided by community size.

**What follows from it.**

1. **One beachhead:** French agencies, independent consultants and
   associations that build client-facing applications. The legacy product's
   network of service providers (LEGACY-COVERAGE.md) is the same story told
   ten years earlier.
2. **A NocoDB importer and a "moving from NocoDB" page, now,** while the
   licence change is fresh. The licence question is what brings these users
   to look; an importer is what lets them stay.
3. **Licensing in order before leaning on it.** "Really AGPL" is only a
   strong argument if it is unimpeachable: a contributor licence agreement,
   the review of the AGPL platform combined with the proprietary commercial
   build that the September audit raised (Commercial repo,
   `docs/AUDIT-2026-09.md`, C-R6), and §2bis's rule that nothing is ever
   removed from self-host.
4. **Distribution is the bottleneck, not features** — the conclusion of the
   table above, unchanged. The cheapest progress is the Studio offer and the
   first few agencies on it, not new capabilities.

Sources (checked 2026-10-22):
[NocoDB licence](https://nocodb.com/docs/self-hosting/license),
[OSOR on Grist in La Suite numérique](https://interoperable-europe.ec.europa.eu/collection/open-source-observatory-osor/news/grist-joins-suite-numerique-public-administration).

---

## 6. Suggested order

The dated version of this, for the four weeks from 2026-08-24, is
[LAUNCH.md](LAUNCH.md) — which starts at item 1 below and stops at item 3,
because the rest needs numbers this month is meant to produce.


1. Ten real users on the existing product; instrument the funnel while they
   arrive. (§3.1, §2.1)
2. Write the security and sovereignty pages — the cheapest differentiation
   available. (§3.5, §4.2)
2a. _Added 2026-10:_ a NocoDB importer and a "moving from NocoDB" page, while
   that licence change is fresh; aimed at agencies and integrators, the
   Studio customer. (§5.1)
3. Per-workspace SSO **(SaaS)**; the one-command deployment **(self-host)** is
   done, a published image is what is left of it. (§3.2)
4. ~~Workflow branching~~ — done, iteration included. (§3.3)
5. The integrity framing: locked-app evidence pack plus the ledger template
   set. (§4.1)
6. Close the billing loop in the pro repo, priced from what steps 1–5
   measured. (§3.4)
7. Three named integrations. (§3.6)
8. Revisit M37 against the corpus step 1 produced. (§4.5)
