# @simitless/templates

The open-source **starter-app catalogue** — 69 ready-made application
definitions that ship with the AGPL platform, so a fresh install has useful
apps to start from (CRMs, inventories, trackers, directories, planners…).

## What's in here

- `catalog/*.simitless.json` — one application definition per template, in the
  import format (`definitionSchema` v1: tables + fields, with relations).
- `catalog/index.json` — the manifest (name, description, icon, table/field
  counts) the gallery lists.
- `src/index.ts` — `listTemplates()` / `getTemplateDefinition(slug)`.
- `scripts/build-catalog.mjs` — the one-time ETL from the legacy MongoDB dump.

The 68 migrated templates carry **schema only** — no records, no external icons,
no computed-field formulas. `sales-and-tenders` was written by hand and shows what
the format can hold: views, a dashboard, formulas, and **example records** under
`entries` (`{id, typeId, parentId?, data}`, values keyed by field id). A date there
is its distance from the day the app is made: `@today`, `@today-30`,
`@today+2T09:30`, `@month-1`; `@me` is whoever makes it. Everybody in them is made
up. Keep it that way, with `.example` addresses and numbers reserved for fiction.

They are instantiated through the normal application
import (`POST /workspaces/:id/applications/import`), which remaps every id, so a
template never collides with existing apps.

## Provenance & licensing

Migrated from the legacy Simitless model catalogue (the `model:true`
applications in the production database). They are generic business/personal app
structures — no customer data, and no trademark (the registered logo lives only
in the closed commercial layer).

Two licences apply:

- **`catalog/` content** — the definitions (`*.simitless.json`), the manifest
  and the branded icons (`icons/*.webp`) — is **CC-BY-4.0** (© Simitless). Reuse
  and adapt freely, including commercially, with attribution. See
  [`catalog/LICENSE`](catalog/LICENSE).
- **package code** (`src/`, `scripts/`) is **AGPL-3.0-only**, like the platform.

The icons are the original per-app icons from the legacy platform, downscaled to
160×160 webp.

## Regenerating the catalogue

```bash
# 1. restore the mongodump into a throwaway mongo and export the model apps:
#    { apps: [applications where model:true], types: [their types] }  → models-export.json
# 2. rebuild:
node scripts/build-catalog.mjs ../../path/to/models-export.json catalog
```

That rewrites `index.json` from the dump: put the entries of the templates written
by hand back afterwards.

The ETL prints a report: templates emitted, apps skipped (no tables/fields),
dropped formulas, and any unmapped legacy field-codes.
