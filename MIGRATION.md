# Migration status: simitless-pro → Platform

Honest accounting of what has been ported from the legacy codebase
(simitless-pro: ~98K lines, Meteor 2.8 / Blaze / MongoDB) and what remains.
**Current state: the foundation is built and verified; the vast majority of
platform features are not yet ported.** The legacy `src/imports/` tree is
the executable spec for everything below.

## Done ✅

| Area | Legacy | New home |
|---|---|---|
| Monorepo, tooling, CI-ready layout | `.meteor/`, implicit | root, Turborepo |
| Plugin/addon architecture | implicit per-field patterns | `packages/plugin-sdk` (MIT) |
| DB layer: control/data planes, workspace routing | single Mongo | `apps/server/src/db/` |
| Entries storage (partitioned, JSONB, FTS) | `database/collections` (Mongo) | `data/0001_init.sql` |
| Workspaces CRUD (minimal) | `workspace/` | `routes/workspaces.ts` |
| Applications CRUD (minimal) | `database/collections/applications.js` | `routes/applications.ts` |
| Types tree CRUD (minimal) | `database/collections/types.js` | `routes/types.ts` |
| Entries CRUD + plugin validation + search | `data/input/` (partial) | `routes/entries.ts` |
| Field types: text, number | `data/input/client/actions/stats/*` (pattern) | `plugins/field-*` |
| Realtime invalidation | DDP pub/sub | `realtime.ts` + `/ws` |
| Dev & prod environments | `meteor build` scripts | Docker Compose files |

## Not started ❌ (the bulk of the platform)

**Platform core**
- [ ] Auth (Better Auth; migrate Meteor `bcrypt(sha256)` hashes) — stub only (`auth.ts`)
- [ ] Roles & permissions (`security/`), invitations (`invitations/`)
- [ ] Remaining field types: date, GPS, file, color, range, duration, HTML,
      barcode, … (legacy `data/input/client/actions/stats/` lists them all)
- [ ] Field-type **UI components** (input widget, cell renderer, stats panel) —
      the SDK's client-side contract doesn't exist yet
- [ ] Edit locks (`editlocks`), history/audit (`*_history` collections, `tools/history`)
- [ ] Quotas (`tools/quotas`), user status/presence (`tools/userStatus`)

**Data features**
- [ ] Perspectives / views (`data/perspective/`) — table, calendar, kanban, map
- [ ] Dashboards (`data/dash/`), graphs (`data/graph/`, d3)
- [ ] Calculations (`data/calculation/`), transforms (`data/transform/`)
- [ ] Import (CSV, `data/import/`) / export (`data/export/`)
- [ ] Workflows: triggers, steps, actions (`workflows/`)

**Product / business (likely stays closed-source)**
- [ ] Payments & billing (Stripe, `payments/`, `sell/stripeOAuth`)
- [ ] Marketplace & templates (`sell/marketplace`, `sell/product`, `landings`)
- [ ] Prospects/CRM (`sell/prospects`), admin panel (`admin/`)

**Client app**
- [ ] The actual product UI — legacy has ~315 Blaze templates; the new web
      app is a one-page shell (workspace list + live events)
- [ ] i18n (EN/FR, `locales/`, `*/i18n/`)
- [ ] Notifications (`notifications/`), emails (`emails/`, nodemailer)

**Operations**
- [ ] Mongo → Postgres ETL for existing production data (one-time script)
- [ ] Tests (legacy had mocha; new repo has none yet), CI pipeline
- [ ] File uploads (legacy Slingshot/S3 → presigned S3 or local volume)

## Suggested order

1. Auth + memberships enforcement (everything depends on it)
2. Field-type client contract in the SDK + table view — proves the plugin
   model end-to-end in the UI
3. Port remaining field types one by one (each is small once the pattern exists)
4. Perspectives, then dashboards/graphs
5. Import/export, then workflows
6. ETL from the legacy Mongo dump
