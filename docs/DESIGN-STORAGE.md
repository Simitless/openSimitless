# Design for review — how record data is stored

**Status: proposal. Nothing here is built.** This is the foundation the rest of
the platform sits on, so it is written to be argued with. Every number below
was measured on Postgres 16 in this repo, and the last section says how to
reproduce each one.

The question: today every record in a data-plane database lives in one
`entries` table, discriminated by `type_id`, with values in a JSONB `data`
column keyed by field id. Should it instead be one table per type, as legacy
had, and what else changes if it is?

---

## 1. What exists today

- One data-plane schema, created by numbered migrations. **No dynamic DDL
  anywhere** — the only `CREATE TABLE` outside the migration files is the
  migration bookkeeping table itself.
- `types` holds one row per table *and* per field (`kind: "object"` = a table,
  `parentId` = the table a field belongs to). Creating a table in the UI is one
  `INSERT`.
- `entries` holds every record of every table of every app in that database.
  Values live in `data` JSONB keyed by the **full field id** (a 28-character
  TypeID).
- Three static indexes: a scope btree `(workspace_id, app_id, type_id,
  updated_at DESC)`, a GIN on `data jsonb_path_ops`, a GIN on the `search`
  tsvector.
- `workspace_databases` maps a workspace to a `database_url`, `NULL` meaning
  the shared default. **Nothing ever writes a non-NULL value** — there is no
  API, no admin action, no move path. Every workspace shares one database
  today. The routing seam is real (`allDataDatabaseUrls()` already fans
  migrations out over distinct URLs); the feature is not.

## 2. Why change

The GIN index serves containment (`@>`). The filter compiler emits
`data->>'<fieldId>'` comparisons and sorts on `lower(data->>'<fieldId>')`,
which it **cannot** serve. So the common operations sequential-scan.

Measured at 2,000,000 rows (`pnpm --filter @simitless/server bench:entries`):

| operation | today | with an expression index |
|---|---|---|
| `eq` on a text field | **410 ms** | 0.0 ms |
| sort by a text field, first page | **435 ms** | 0.1 ms |
| filter + sort together | **249 ms** | 0.1 ms |
| `contains` (ILIKE) | 18 ms | 0.1 ms (GIN trigram) |
| sort, deep page (`OFFSET 100000`) | 922 ms | 165 ms |
| `count(*)` of a filtered set | 189 ms | 192 ms |

Legacy handled this volume comfortably because it created an index per field.
Two rows above are **not** an indexing problem and no option in this document
fixes them — deep pagination needs keyset paging, and `count(*)` needs an
estimate or no count. They are called out again in §8.

## 3. The three options, measured

### Option A — keep one table, add partial expression indexes

`CREATE INDEX … ON entries ((data->>'fld_x')) WHERE type_id = 'typ_y'`. No
structural change; indexes are scoped by predicate.

**This does not scale, and the reason is writes.** A partial index's predicate
is evaluated on every insert into the table even when it can never match.
Inserting 100,000 rows:

| partial indexes on the table (none matching) | time |
|---|---|
| 0 | 526 ms |
| 200 | 789 ms |
| 1000 | 2004 ms |

That is ~15 ns per row per index, linear. One database holding 100 apps × 10
tables × 5 indexed fields is ~5,000 indexes, extrapolating to **~8 s per
100k inserts — 15× slower** than today, paid by every table for every other
table's fields. Import, restore and bulk edit all live on this path.

**Verdict: rejected.** It is the smallest change and it fails on the axis that
matters as soon as a database holds more than a handful of apps.

### Option B — LIST partitioning by `type_id`

One logical `entries` parent, one physical partition per type. Real per-type
indexes and statistics, and cross-type queries still work through the parent.

Attractive until you measure planning, which is charged **per query, against
the total partition count**, not against how many survive pruning:

| partitions in the database | query | planning | execution |
|---|---|---|---|
| 100 | one type (pruned) | 0.37 ms | 0.05 ms |
| 2000 | one type (pruned) | **9.0 ms** | 0.05 ms |
| 2000 | 10 types (`IN`-list, pruned) | **11.0 ms** | 0.25 ms |
| 2000 | all types (no pruning) | **186 ms** | 402 ms |

At 2,000 partitions every request pays ~9 ms of planning before it does any
work. Worse, routine DDL stops working at that scale with default settings:

- creating 5,000 tables in one transaction → `out of shared memory / You might
  need to increase max_locks_per_transaction`
- `DROP TABLE` of a 2,000-partition parent → the same error
- `DROP SCHEMA … CASCADE` over 5,000 tables → the same error

Partition maintenance itself is cheap (create 36 ms, drop 3 ms), but the
planning tax and the lock ceiling are structural.

**Verdict: viable only if partition count per database stays in the low
hundreds**, which means one database per workspace — and that cannot hold for
free/demo workspaces (see §6). Rejected as the general answer, still the right
answer *inside* a dedicated database if we ever want it.

### Option C — one table per type ✅ recommended

A real table per object type, named deterministically, inside a **schema per
workspace**. A query names its table directly, so nothing is charged for the
tables it does not touch:

| layout | query one table | planning |
|---|---|---|
| 5,000 separate tables in one database | index scan | **0.25 ms** |
| 2,000 partitions in one database | index scan | 9.0 ms |

36× cheaper planning than partitioning at comparable scale, and it does not
degrade as neighbouring tenants grow. Indexes are naturally scoped with no
predicate, so Option A's write tax disappears entirely. Each table gets its own
planner statistics, and dropping a type is `DROP TABLE`.

A schema per workspace additionally makes workspace-level operations
first-class: back up a workspace = dump one schema; delete = drop one schema
(in batches, §7); **move a workspace to its own database = restore that schema
there**, which is exactly the BYO path §6 wants.

Costs, honestly:

- **DDL on type create/delete**, where today it is one `INSERT`. Importing a
  10-table template becomes ~10 `CREATE TABLE`s (~360 ms).
- **Catalog growth.** 5,000 tables → 20,623 relations → 59 MB of `pg_catalog`.
  Fine; but it grows with tenants × tables and inflates `pg_dump`, autovacuum
  scheduling and relcache memory. Needs a ceiling and a reaper (§7).
- **Creating tables is not free at bulk**: 5,000 individual `CREATE TABLE`
  statements took 42 s.
- **One code path becomes two**: a table-name resolver, identifier quoting, and
  DDL that must be correct under concurrency.

## 4. Field storage keys

Independent of the above, and worth fixing while there is no data. JSONB stores
key names in **every row**, and the keys today are full 28-character TypeIDs.
Same 500,000 rows, same values, only the key names differing:

| JSONB keys | table size |
|---|---|
| `fld_01j0name0000000000000000` (28 chars) | **144 MB** |
| `a`, `b`, `c`, … | **74 MB** |

Roughly **half the table is repeated field-id strings**.

**Proposal: a short `storage_key` assigned per field at creation**, stored on
the field's row in `types`, unique within its parent table (`a`…`z`, `aa`…).
Not a hash of the id:

- A prefix of the TypeID is the worst option — the underlying UUIDv7 is
  time-ordered, so ids minted together share leading characters.
- Hashing fixes the distribution but still needs collision handling, and buys
  nothing: we already load the field rows to compile filters and sorts, so the
  mapping is in hand at query time.

Sequential is collision-free by construction, shortest possible, and stable.
The field id stays the public identifier everywhere — API, formulas,
perspectives, templates; only the storage encoding changes.

## 5. What this means for indexes

With one table per type, an index is ordinary:

```sql
CREATE INDEX ON <workspace>.<table> ((data->>'a'));            -- equality/range
CREATE INDEX ON <workspace>.<table> (lower(data->>'a'));       -- sort, contains-prefix
CREATE INDEX ON <workspace>.<table> USING gin ((data->>'a') gin_trgm_ops);  -- ILIKE %…%
```

One constraint carried over from the benchmark: **a numeric index must use the
regex-guarded expression**, not `((data->>'a')::numeric)` — the bare cast
refuses to *build* if any row holds a non-numeric string. Filters and sorts now
emit exactly that guarded expression, so a single index serves both.

Open question for review: create indexes for **every** field, as legacy did, or
only for fields the maker marks filterable/sortable? Legacy's answer was
simpler and worked. Mine would be: index on first use plus an explicit toggle,
built with `CREATE INDEX CONCURRENTLY` off the request path.

## 6. Workspace isolation

The two decisions are coupled, and this is the part I am least sure about.

- Paying workspaces on their **own database** is the clean story: BYO, data
  residency, blast-radius isolation, and partitioning becomes viable inside it.
- Free, guest and demo workspaces **cannot** each have a database — the landing
  page mints a real app per one-click demo from an anonymous session.

So the shared database must remain, and must hold many workspaces. That is
precisely the case Option B fails and Option C handles. Schema-per-workspace
gives isolation inside the shared database and a clean promotion path out of
it.

**Proposal:** schema per workspace always; `workspace_databases.database_url`
selects which server that schema lives on; promoting a workspace is
dump-schema → restore-elsewhere → flip the routing row.

## 7. What breaks

56 query sites across 32 files touch `entries`. Roughly 21 are **cross-type** —
scoped by workspace or app but not by type — and each needs a decision:

| site | today | under Option C |
|---|---|---|
| `routes/entries.ts` fetch by id | `WHERE id = …` | needs the type to know the table — see below |
| `routes/search.ts` (⌘K) | one query over `entries` | `UNION ALL` over the workspace's tables, or a search index |
| `modules/backups.ts` | select all entries of an app | iterate the app's tables |
| quota counts | `count(*)` per workspace | sum per table, or a maintained counter |
| `modules/entries/unique.ts` | uniqueness within a type | *simpler* — a real unique index becomes possible |
| relation resolution / `enrich.ts` | ids across tables | resolve per target table |

**The id → table problem** deserves its own decision. Several routes take an
entry id without a type (`/entries/:entryId`). Options: a small
`entry_index(id, type_id)` table per workspace schema (one tiny btree lookup,
keeps URLs stable); or require the type in the path (breaks existing links and
the API); or encode the type into the entry id (abuses the id scheme). I lean
to the index table and would like it challenged.

Operational rules that fall out of §3's lock findings: **create and drop tables
in batches, never thousands in one transaction** — this applies to workspace
deletion, app deletion and restore.

## 8. Not solved by any of this

Stated plainly so it is not assumed away:

- **Deep pagination.** `OFFSET 100000` still walks the index (922 ms → 165 ms,
  no better than 5.6×). Needs keyset paging — separate piece of work.
- **`count(*)`.** 189 ms → 192 ms. Unchanged, because the matching set must be
  counted however it is reached. Needs an estimate, a cached counter, or
  dropping the total from big lists.
- **Demo churn.** One-click demos create real apps; under Option C that is real
  DDL and permanent catalog growth. Needs either a reaper for abandoned demo
  workspaces or a separate unindexed sandbox path. **This is a prerequisite,
  not a follow-up.**

## 9. Sequencing

There are no users and no data, so there is no backfill, no dual-read and no
compatibility window — the migrations are simply rewritten.

1. `storage_key` on fields + the resolver (independent of §3; smallest change,
   immediate ~2× storage win).
2. Schema per workspace, still one `entries` table inside it — isolates the
   routing/naming work from the table-shape work.
3. Table per type + the table-name resolver + the `entry_index`, with the
   cross-type sites from §7 reworked.
4. Index management: create on mark-filterable, `CONCURRENTLY`, drop with the
   field.
5. Keyset pagination and the count strategy.
6. Re-run `bench:entries` against the real shape and publish the numbers.

Steps 1 and 2 are independently useful and safe to land even if step 3 is
rejected.

## 10. Questions I want answered before building

1. **Index every field, or only marked ones?** Legacy indexed everything and it
   worked; that is a real data point against my more cautious instinct.
2. **Is schema-per-workspace worth it**, or is a flat namespace with prefixed
   table names simpler to operate? Schemas give clean dump/restore; prefixes
   give one fewer concept.
3. **`entry_index`, or change the URLs?** I lean to keeping URLs stable.
4. **Ceiling on tables per database** before we force a workspace onto its own
   server — needs a number, and I do not have one yet.
5. **Do demo apps get the full treatment?** If not, they need a second storage
   path, which is a real cost of Option C.

## 11. Reproducing the measurements

- Filter/sort benchmark (§2, §8): `pnpm --filter @simitless/server bench:entries`
  (`ROWS=200000` for a quick pass) — `apps/server/scripts/bench-entries.ts`.
- Partial-index write cost (§3A): create a table, add N partial indexes whose
  predicates match nothing, time `INSERT … generate_series(1,100000)`.
- Partition planning (§3B): `CREATE TABLE … PARTITION BY LIST (type_id)` with N
  partitions, `EXPLAIN (ANALYZE, SUMMARY)` a pruned and an unpruned query.
- Separate-table planning (§3C): create N tables in their own schema (one
  statement each, not one transaction), `EXPLAIN (ANALYZE, SUMMARY)` one of them.
- Storage keys (§4): two tables, same rows and values, long vs short JSONB
  keys, compare `pg_total_relation_size`.
