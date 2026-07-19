# @simitless/templates

The open-source **starter-app catalogue** — 68 ready-made application
definitions that ship with the AGPL platform, so a fresh install has useful
apps to start from (CRMs, inventories, trackers, directories, planners…).

## What's in here

- `catalog/*.simitless.json` — one application definition per template, in the
  import format (`definitionSchema` v1: tables + fields, with relations).
- `catalog/index.json` — the manifest (name, description, icon, table/field
  counts) the gallery lists.
- `src/index.ts` — `listTemplates()` / `getTemplateDefinition(slug)`.
- `scripts/build-catalog.mjs` — the one-time ETL from the legacy MongoDB dump.

Templates carry **schema only** — no records, no external icons, no
computed-field formulas. They are instantiated through the normal application
import (`POST /workspaces/:id/applications/import`), which remaps every id, so a
template never collides with existing apps.

## Provenance & licensing

Migrated from the legacy Simitless model catalogue (the `model:true`
applications in the production database). They are schema definitions — generic
business/personal app structures — and ship under the platform's **AGPL-3.0**
licence. They contain no customer data and no brand assets (the registered logo
lives only in the closed commercial layer).

## Regenerating the catalogue

```bash
# 1. restore the mongodump into a throwaway mongo and export the model apps:
#    { apps: [applications where model:true], types: [their types] }  → models-export.json
# 2. rebuild:
node scripts/build-catalog.mjs ../../path/to/models-export.json catalog
```

The ETL prints a report: templates emitted, apps skipped (no tables/fields),
dropped formulas, and any unmapped legacy field-codes.
