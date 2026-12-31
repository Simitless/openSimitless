# Identifiers — the TypeID contract

**Decision (2026-07-27).** Every entity identifier on the platform is a
**typed id**: a short prefix naming the entity, an underscore, and a 26-char
Crockford-base32 encoding of a **UUIDv7** — e.g. `app_01h455vb4pex5vsknk084sn02q`.
This is the [TypeID](https://github.com/jetify-com/typeid) formalisation of
Stripe-style ids. Implementation and registry: `packages/core/src/ids.ts`
(`newId`, `idSchema`, `isId`, `entityOf`).

**Why.** The platform is operated through APIs, MCP tools and LLM agents;
identifiers constantly cross context boundaries (prompts, satellite-app
configs pinned to one `appId`/`typeId`, webhook payloads, logs, support
threads). A typed id is self-describing in every one of those places, and the
server rejects a cross-wired id **with an error that names both entities** —
the mistake becomes detectable at the boundary instead of failing deep in a
query. UUIDv7 keeps ids time-ordered, so text primary keys stay
b-tree-friendly on a mutualized instance.

## The registry

| Entity | Prefix | | Entity | Prefix |
|---|---|---|---|---|
| user | `usr` | | application | `app` |
| session | `ses` | | type (tables & fields) | `typ` |
| account | `acc` | | entry (record) | `rec` |
| verification | `ver` | | perspective | `psp` |
| userEmail | `uem` | | docTemplate | `doc` |
| workspace | `ws` | | entryHistory | `hst` |
| customRole | `rol` | | configHistory | `cfg` |
| appGrant | `grt` | | webhookLog | `whl` |
| invitation | `inv` | | workflow | `wfl` |
| notification | `ntf` | | wizard | `wiz` |
| userAction | `act` | | wizardRun | `run` |
| apiToken (row) | `tok` | | connector | `con` |
| joinRequest | `jrq` | | credential | `crd` |
| emailLog | `eml` | | dashboard | `dsh` |
| errorLog | `elg` | | opaque fallback | `oid` |
| workspaceDatabase | `wdb` | | customDomain | `dom` |
| workspaceBackup | `bak` | | marketplaceListing | `mkl` |
| prospect | `prs` | | termsAcceptance | `tac` |
| pageTiming | `ptm` | | comment | `cmt` |
| orphanObject | `orp` | | entryLink | `lnk` |
| entryEmail | `ema` | | | |

Rules:

- **One prefix per entity, registered in `ids.ts`, never reused.** The unit
  tests enforce uniqueness. New entities add a row here and there together.
- **Identifiers vs secrets.** Typed ids are public, non-secret names.
  Bearer strings someone can *use* — `sim_…` API tokens, perspective share
  tokens, create-link secrets, verification tokens — are **secrets**, keep
  their own conventions, and never join this registry.
- **Strict — bare UUIDs are not accepted.** The switch landed pre-launch with
  no rows to keep, and an escape hatch would blunt the whole point: any uuid
  would satisfy any entity's validator. `isId`, `idSchema` and `anyIdSchema`
  all reject a bare uuid. A database created before the switch has to be
  recreated, not migrated in place.
- **Validation at the boundary.** Route inputs use `idSchema("entity")`,
  which produces errors like *"expected a type id (typ_…) but received a
  application id (app_…)"* — written to teach the caller (human or LLM).
- **Storage.** Plain `text` columns; ids are minted app-side
  (`$defaultFn(() => newId(...))` in the drizzle schemas, Better Auth's
  `generateId` for auth models). The suffix decodes to a real UUID if a
  subsystem ever needs one.
