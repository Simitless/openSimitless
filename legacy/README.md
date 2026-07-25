# Legacy Simitless (`simitless-pro`) — read-only reference

The Meteor/Blaze/MongoDB platform this repository replaces, archived here so
behaviour questions ("how did the old calculation editor work?", "what did
`initcalc` do?") can be answered from the source instead of from memory.

**This is reference material, not code we build.** It is outside the pnpm
workspace globs (`apps/*`, `packages/*`, `plugins/*`, `tests/*`), so nothing
here is typechecked, linted, tested or bundled. Do not import from it. Do not
"fix" it.

`src/package-lock.json` was dropped — it was the single largest file and has no
reference value.

## Where the interesting parts are

| Subject | Path |
| --- | --- |
| Calculation engine (server) | `src/imports/data/calculation/server/` |
| Calculation function inventory (249 entries) | `src/imports/data/calculation/calculationInventory.js` |
| **Graphical formula builder** | `src/imports/data/calculation/client/calculationEditor.*`, `newCalculationNode.*` |
| Per-record calculation trace | `src/imports/data/calculation/client/calculationHistory.*` |
| Field/type options (`calc`, `initcalc`, `manualcalc`, `ro`) | `src/imports/app/client/edition/appType.html` |
| Type/field schema | `src/imports/database/dbschema.js`, `src/imports/database/collections/` |
| Rights and role groups | `src/imports/security/` |
| Locales (12 languages) | `src/imports/locales/i18n/` |
| Views | `src/imports/data/` (per-view folders) |

## Notes taken from it

- `docs/FORMULA-FUNCTIONS.md` §8 — parity gaps in the formula library, and what
  the legacy graphical builder actually stored.
