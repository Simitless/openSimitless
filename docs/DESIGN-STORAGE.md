# Design for review — how record data is stored

**Status: reviewed, decided, and built.** Storage keys (§4), the demo reaper,
schema per workspace (§6), **table per type** (§3, Option C), per-field index
management with its field-editor toggle (§5), the bounded count (§8) and the
re-benchmark (§9 item 8) have all shipped. The refactor §9b said two of the
steps shared was smaller than estimated for one and larger for the other; both
corrections are recorded there.

Nothing in §9 is outstanding: the last item was a *field-sorted* cursor still
walking where an unsorted one seeks, and §8 records the two-phase fix that
closed it.

Corrections outnumber the original claims in places, and deliberately so: every
number here was measured on Postgres 16 in this repo, and re-measuring on the
shape that actually shipped disproved three things this document once asserted
(§2). §11 says how to reproduce each one. This is the foundation the rest of
the platform sits on, so it was written to be argued with. The decisions taken
in review are collected in §10; the sections above record the evidence behind
them.

The question this answered: every record in a data-plane database used to live
in one `entries` table, discriminated by `type_id`, with values in a JSONB
`data` column keyed by field id. Should it instead be one table per type, as
legacy had, and what else changes if it is?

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

Two rows above are **not** an indexing problem and no option in this document
fixes them — deep pagination needed keyset paging, and `count(*)` needed an
estimate or no count. Both have since been done, separately from the storage
work; see §8 for the measured results.

Those numbers describe the table as it was: one shared `entries`, scoped by
`type_id`, keyed by full field ids. Re-measured on the shape that shipped
below.

### Re-measured on the real shape (2026-07-30), and what it caught

§9 item 8. The benchmark was rewritten before it was re-run, because the old
one measured a table that no longer exists — it built a single `bench_entries`,
put `type_id` in every predicate, keyed the JSONB by 26-character field ids and
indexed numbers with the bare `(…)::numeric` cast §5 forbids. It also **wrote
its own SQL**, which is the more important fault: a benchmark that spells the
query itself is measuring a query nobody runs, and it fails in the direction
that flatters, since an expression index matches only an expression spelled the
same way. It now builds every query out of the modules the server uses —
`translateFilters` with the real plugin registry, `sortExpr`, `keysetCondition`,
`boundedCount` — and the table and indexes out of `createTypeTableStatements`
and `indexesFor`.

Postgres 16, 2,000,000 rows in one type's table, best of 3, same box for both
columns (so these compare with each other, not with the 2026-07-25 figures
above):

| case | static indexes only | + per-field indexes | plan |
|---|---|---|---|
| `eq` on a text field | 209.8 ms | **0.0 ms** | Index Scan |
| `eq` on a low-cardinality field (1 in 4) | 251.4 ms | 267.6 ms | Seq Scan — planner declines, correctly |
| numeric range (1%) | 685.9 ms | **18.5 ms** | Bitmap Heap Scan |
| `contains` (ILIKE), 1 row in 6 | 503.7 ms | 475.8 ms | Bitmap Heap Scan — trigram used, barely helps |
| `contains` (ILIKE), selective | 558.2 ms | **19.3 ms** | Bitmap Heap Scan |
| sort by a text field, first page | 840.6 ms | **0.1 ms** | Index Scan |
| filter + sort together | 390.6 ms | **0.2 ms** | Index Scan |
| sort, deep page (`OFFSET 100000`) | 1373.9 ms | 255.7 ms | Index Scan |
| sort, deep page **by cursor** | 1040.9 ms | 278.2 ms | Index Scan — see §8, this is the finding |
| `count(*)` of a filtered set | 220.8 ms | 383.5 ms | slower *with* the index |
| the same count, bounded | 19.6 ms | **14.0 ms** | `LIMIT 10001` subquery |

Building all 13 indexes for 5 fields took 69 s `CONCURRENTLY` and grew the
table from 1220 MB to 1758 MB — the heap is 608 MB, so **the indexes are
now larger than the data**. That is the price §5's "index on demand" was
chosen to avoid paying for every field of every type up front, and it is worth
restating with a number attached.

**Superseded in part, later the same day.** The table above measures the code
as it was when the benchmark was rewritten. Finding 1 below led to the ordering
fix in §8, which changes several of these rows: an unsorted first page goes to
**0.0 ms** (it is not in the table because the old benchmark never measured the
product's commonest query), the default-ordering cursor to **0.0 ms**, and `eq`
on a unique text field *regresses* to 799.9 ms until its expression index
exists. §8 has the whole comparison; this table stays as the before.

Three things the run found that the old benchmark could not:

1. **Cursor paging does not do what §8 claims.** The full correction is there —
   and chasing it found that the `_scope` index every type's table carries was
   never usable by any list query, because the ORDER BY asked for
   `DESC NULLS LAST` and the index is `DESC`. Fixed; §8 has the numbers.
2. **A generic plan abandons every index.** Every expression reaches `data`
   through a *parameter* — the route sends `data->>$1`, because that is what
   drizzle builds from `` sql`data->>${key}` `` — while the index is on the
   literal `data->>'a'`. Matching them needs the planner to know the parameter's
   value, which a custom plan does and a generic plan does not. Forced onto
   generic plans (`plan_cache_mode`, via `PREPARE` + `EXPLAIN EXECUTE`, which is
   the only form that shows a cached plan) **all 12 query cases sequential-scan**:
   the `eq` that runs in 0.0 ms takes 232.6 ms.

   Nothing is wrong today, and the reason is a driver default rather than a
   decision: drizzle's postgres-js session sends every query through
   `client.unsafe(text, params)`, and postgres.js `unsafe` defaults to
   `prepare: false`. Nothing in `apps/server` calls drizzle's `.prepare()`
   either. So every execution is planned with the storage key in hand. Turning
   prepared statements on, or moving to a driver that prepares by default, would
   silently undo the whole of §5 — an index that exists, reports ready, and is
   never used.

   ✅ **Fixed (2026-07-30): the key is a literal now.** `keyLiteral` in
   `valueExpr.ts` inlines it under the same guard `fieldIndexes.ts` already used
   for DDL (`[a-z]{1,8}`, or a TypeID for a field that predates a key), and
   every SQL path into `data` goes through it — filters, sorts, uniqueness,
   recompute, the search fallback. Re-measured at 2M with `plan_cache_mode =
   force_generic_plan`, against the same run's figures above:

   | case, on a generic plan | before | after |
   |---|---|---|
   | `eq` on a text field | 232.6 ms, Seq Scan | **0.1 ms, Index Scan** |
   | sort by a text field, first page | 837.4 ms, Seq Scan | **0.3 ms, Index Scan** |
   | filter + sort together | 399.1 ms, Seq Scan | **0.7 ms, Index Scan** |
   | `contains`, selective | 582.1 ms, Seq Scan | **24.0 ms, Bitmap Heap Scan** |

   **What this does and does not fix.** The key was making the index
   *unmatchable*; that is gone, and an index is now found on a generic plan
   exactly as on a custom one. What remains is ordinary generic-plan
   estimation: with the comparison *value* still a parameter — as it should be
   — Postgres cannot judge selectivity, so on a generic plan it declines the
   index for a numeric range (770.2 ms, Seq Scan) and bitmaps a
   low-cardinality `eq` (469.6 ms). Those are the planner making a defensible
   choice without statistics, not an index it cannot see. Custom-plan
   performance is unchanged, which is the case production actually runs.

   The two sides now share one spelling instead of two that had to be kept
   equivalent: `fieldIndexes.inlined` no longer substitutes anything, and
   asserts there is nothing left to substitute.
3. **§4's saving is smaller than §4 says**, because the table grew: 608 MB
   keyed by storage key against 919 MB keyed by field id — **34%**, where §4
   measured 49% on a narrower table. The `search` tsvector and `i18n` are the
   same size either way, so they dilute what the short keys save. The saving is
   real and still worth having; the number in §4 is not the number today.

## 2b. What legacy actually did (checked, not remembered)

I asserted earlier — in the roadmap, in the benchmark script and in §2 of the
first draft of this document — that legacy "created an index per field". **That
is wrong.** Reading `legacy/simitless-pro` shows something more interesting.

**A collection per object type, created lazily.**
`DataManager.getCollection(typeId)` returns `new Mongo.Collection('data_' +
typeId)`, built on first access, for any type whose kind is an object — so
sub-tables get their own collection too. History is parallel:
`data_history_<typeId>`. Deleting a type calls `_dropCollection()`. Schema
lived apart, in a single `types` collection, with ~26 static indexes.

**The indexes each data collection got** (`dataManager.js:44-55`), built inside
`Meteor.defer` so they were off the request path:

```
orgId, appId, typeId, on, mod, modBy, by, modby,
{mod: -1}, {mod: -1, override: 1}, override,
{"$**": "text"}          ← wildcard TEXT index over every string field
```

**There are no per-field indexes**, and it was not an oversight — the intent is
recorded twice, verbatim, at `dataManager.js:42` and `:80`:

```js
// TODO const type = Types.findOne({_id: typeId}); (especially text fields,
// but then need to handle field type deletion)
```

So the feature was wanted, and stalled on exactly the problem this design has
to solve: **the lifecycle of an index when the field it indexes is changed or
deleted.**

### What that changes

| | legacy | the platform then | this proposal, now shipped |
|---|---|---|---|
| storage unit | collection per type | one shared `entries` table | table per type |
| metadata indexes | ~11 per collection | scope btree | per table |
| free-text | `$**` text index | `search` tsvector GIN | unchanged |
| per-field indexes | **none** (TODO) | none | **new capability** |
| index lifecycle | drop with collection | n/a | must handle field delete/convert |

Three consequences worth stating plainly:

1. **Option C is a restoration, not an invention.** Table per type *is* what
   legacy had, which is a strong argument for it: it ran a real product at 2M+
   rows for years.
2. **Per-field indexes are new.** They are not parity, so they need their own
   justification rather than "legacy did it" — which §2's measurements supply
   (410 ms → 0.0 ms on a single-type table of 2M rows).
3. **Legacy's "seamless filtering" was mostly collection scoping plus the text
   index, not per-field indexes.** The default list sorts by modification date,
   which `{mod: -1}` served; free-text search was served by `$**`; arbitrary
   per-field filtering fell back to a collection scan of *that table only*.
   This is inference from the code, not something the code states — but it fits
   what is there, and it means the 2M-row experience was a scan over one
   table's documents rather than an index lookup.

One more thing legacy shares with us: Mongo stores field names in every
document, and legacy used raw type ids as document keys, so it paid the same
per-row key cost §4 measures. The short internal names elsewhere in that
codebase (`ro`, `displ`, `prts`, `mod`) were the same instinct applied by hand.

Two details worth copying outright: indexes were built **deferred, off the
request path**, and there was a `doNotIndex` escape hatch for paths that did
not want the cost.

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

## 4b. Why values stay JSONB rather than becoming real columns

Once each type has its own table, real typed columns become *possible*, so the
question has to be answered rather than assumed. **Decision: keep JSONB.**

The worry that motivated checking was planner statistics — a JSONB expression
being opaque where a column is not. Measured on 500k rows with 1% skew:

| | estimated rows | actual | plan |
|---|---|---|---|
| JSONB, no expression index | 3,126 | 5,000 | parallel seq scan, 24 ms |
| JSONB **+ expression index** | **5,333** | 5,000 | index scan, 3.6 ms |
| real column | 5,250 | 5,000 | index-only scan, 2.5 ms |

Postgres keeps statistics on expression indexes, so estimate quality is
effectively the same as a column's (7% vs 5% error). **Where columns genuinely
win is the index-only scan** — 2.5 ms vs 3.6 ms, roughly 30%, because the value
is in the index and the heap is never visited. That is the honest case for
columns, and it is real.

It is outweighed by a hard failure mode. Postgres allows 1,600 columns per
table **including every column ever dropped**; slots are never reclaimed
without recreating the table. Simulating ordinary maker behaviour — add a
field, delete it, repeat:

```
after 1,599 add/drop cycles:
ERROR:  tables can have at most 1600 columns
```

That table has zero live fields beyond its primary key and can never accept
another one. In a product whose whole point is fiddling with fields, that is a
wall a curious user can hit by experimenting, and the only repair is rebuilding
the table and copying the data.

Three further reasons it would not be a clean swap even without that:

- **M59 kind conversion** becomes `ALTER COLUMN TYPE` — an `ACCESS EXCLUSIVE`
  lock rewriting the whole table. As JSONB it is an `UPDATE`: batchable, and it
  does not lock readers out.
- **Plugin field kinds would need a storage contract.** Every plugin would have
  to declare a Postgres type plus a migration path when it changes one — a new
  SDK obligation and a versioning hazard for third-party plugins, working
  against M44.
- **It would be a hybrid regardless.** Tags and multi-relations are not
  scalars, and M58 i18n (`i18n.<lang>.<fieldId>`) is nested by construction.
  Those stay JSONB either way.

The storage argument is largely spent by §4 as well: short keys already take
the same data from 144 MB to 74 MB, which is most of what dropping key
repetition would have bought.

If a specific hot field ever needs an index-only scan,
`GENERATED ALWAYS AS (…) STORED` gives a real typed column derived from the
JSONB — worth knowing exists, not worth doing pre-emptively, and it inherits
the same slot-churn ceiling for whichever fields it is applied to.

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

**Decided: index on demand, and let an advanced maker decide too.** An index is
created the first time a field is actually filtered or sorted on, and the field
editor carries a toggle so someone designing an app can mark a field indexed up
front — automatic for people who do not know what an index is, controllable for
people who do.

That makes indexing state visible, which is a UI requirement rather than a
detail: the field editor shows whether a field is indexed, and **whether the
index is still building**. `CREATE INDEX CONCURRENTLY` on a large table takes
seconds, so "indexing…" is a real state a maker can observe, not an instant
flag.

Lifecycle — the thing legacy stalled on:

- field deleted → drop its indexes in the same operation
- field kind converted (M59) → drop and rebuild with the new expression; the
  conversion already rewrites every value, so this adds no new class of work
- always `CONCURRENTLY`, always off the request path, mirroring legacy's
  `Meteor.defer`, with an explicit opt-out for bulk paths (import, restore)
  exactly like legacy's `doNotIndex`
- **one at a time in a workspace** (B101, 2026-11-19): two concurrent builds
  on one table deadlock, as do a build and a concurrent drop. Until then each
  field's build ran on its own and several fields indexed together each lost
  an index

### Built (2026-07-29), and two things it turned up

`entries/fieldIndexes.ts`, with the expressions moved into `entries/valueExpr.ts`
so a query and the index meant to serve it cannot be spelled differently. That
sharing is the whole design: Postgres matches an expression index to a query by
comparing parsed expressions, and when they disagree **nothing fails** — the
index is simply never used and the only symptom is that §2's 410 ms → 0.0 ms
does not happen. Verified by `EXPLAIN` rather than by inspection: equality on
text, a range on a number, and sorts on both all reach an `Index Scan`.

Per field, one index if the kind is numeric (the guarded expression serves
filter and sort alike, which is what §5 above was aiming at) and two otherwise,
since `data->>'a'` and `lower(data->>'a')` are genuinely different comparisons.
The trigram index for `contains` is created only where `pg_trgm` is installed,
because a data migration may not create an extension (§9b's correction) — it
degrades to absent rather than failing the build. The **operator class is
schema-qualified**; see the correction below for what happens when it is not.

Nothing about an index is stored. The name derives from the field id and the
state is read back from `pg_index` and `pg_stat_progress_create_index`, so
"indexing…" is the build actually in progress rather than a flag someone
remembered to set.

**An expression index is invisible to the planner until the next `ANALYZE`.**
Postgres gathers statistics for one only on the analyze that *follows* its
creation — which is the same mechanism §4b leans on when it says expression
indexes estimate as well as real columns. Before that the planner has no
selectivity for `data->>'a' > 5`, guesses a third of the table, and picks a
sequential scan over the index it was just given: measured on a filter matching
0.18% of 60,000 rows, a seq scan before the `ANALYZE` and a bitmap index scan
after. Building an index without analysing is therefore not "most of the
benefit", it is none of it, and the build now analyses.

**The numeric guard had never worked.** `numericExpr` reads
`'^-?[0-9]*\.?[0-9]+…'` in the source, but `\.` is not an escape sequence in a
JS template literal, so it collapsed to `.` — matching *any* character. The
guard exists precisely so a non-numeric value becomes NULL instead of reaching
the cast, and with the dot unescaped `1x5` satisfied it, reached
`(data->>'b')::numeric`, and raised `invalid input syntax for type numeric` —
the 500 the CASE was written to prevent. Reachable through an ordinary request,
since whether a comparison is numeric is decided by the submitted value's JSON
type: filtering a **text** field with a number casts that column. It also made
the numeric index unbuildable on such data, for the reason §5 gives above. Fixed
with the escape it always meant to have, and pinned by a test that asserts the
emitted SQL, since the defect is invisible in the TypeScript.

One smaller thing: `indexed` now survives an M59 kind conversion. The convert
route rebuilds a field's config from a whitelist of generic options
(`required`, `unique`, `readOnly`, `acl`, `defaultValue`) and `indexed` was not
on it, so converting a field silently un-indexed it — whether a maker wants a
field indexed is a statement about the field, not about its kind.

### Correction (2026-07-30): building the field editor found three defects above

Written while building the UI half of §5, and every one of them was found by
running the thing rather than by reading it.

**"Is the extension installed?" was the wrong question, and it cost every text
index its statistics.** `CREATE EXTENSION pg_trgm` puts `gin_trgm_ops` in
`public`, and a data connection's `search_path` is the workspace schema *alone*
— §6's routing leaves `public` off deliberately, so an unprovisioned workspace
fails loudly instead of silently reading whatever `public` holds. But
`pg_extension` is a database-wide catalog, so the availability check answered
yes from a connection that could not resolve the name. The DDL then raised
`42704 operator class "gin_trgm_ops" does not exist`.

The missing trigram index was the smaller half of the damage. It is built
**last**, so the throw skipped the `ANALYZE` that follows the loop — and by the
paragraph above, an expression index without that analyze is not most of the
benefit but none of it. On any standard install, every text field's indexes were
built and then ignored, while the catalog reported them "ready" the whole time:
exactly the silent divergence this section exists to prevent, reintroduced by
the one check that was allowed to ask a different question than the DDL.

Visible in the database afterwards, which is how it was confirmed: of the tables
carrying field indexes, the twelve built after the fix have both their trigram
index and their `ANALYZE`; the three built before it have neither.

Two changes. The availability check now returns the **qualified operator class**
(`"public".gin_trgm_ops`) rather than a boolean, so the check and the DDL cannot
ask different questions. And an index that fails no longer costs the others
their statistics: failures are collected, the `ANALYZE` runs regardless, and the
error is rethrown after it. One broken index used to silently disable every
index a field has.

**`failed` was a state Postgres cannot support.** The state machine had four
values, and the fourth read "present but not valid, with no build running" as
the wreckage of a build that died. It is equally an ordinary `DROP INDEX
CONCURRENTLY`, which clears `indisvalid` as its *first* act and then waits for
every open snapshot — a wait bounded by the longest-running reader, not by
anything this code controls. Nor is there another column to separate them: a
drop's first phase and a build that died in its second scan both leave
`indisvalid = false, indisready = true`.

Measured: unticking "indexed" on a 50k-row table with one open reader showed a
red **"index failed"** for four seconds of a completely successful drop. So the
state is gone. An invalid index reports as `absent`, which is true in both cases
and is what it means to a maker either way — there is no index serving this
field right now — and both resolve with nobody acting on the message: a drop
finishes, and wreckage is cleared and rebuilt by the next demand.

**"Indexing…" needed a companion for the other direction.** The readout polls
while a build is in progress, which is what makes it honest. A *drop* has no
such signal — `pg_stat_progress_create_index` reports builds only — so turning
the toggle off left the panel showing "indexed" for a field whose index was
already gone, the single refetch on save having landed before the concurrent
drop finished. The field editor now also polls for a bounded window after any
schema change. Both conditions expire; an idle schema editor makes no requests.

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

**Decided:** schema per workspace always; `workspace_databases.database_url`
selects which server that schema lives on; promoting a workspace is
dump-schema → restore-elsewhere → flip the routing row.

**Ceiling: 10,000 relations per workspace schema**, past which a workspace is
moved to its own server. The number is a starting point chosen for operational
headroom, not a measured limit: query planning is demonstrably fine at 5,000
tables (0.25 ms), so the real constraint will be `pg_dump` duration, autovacuum
scheduling and relcache memory. Those three were measured after this was
written; see §10, where all three turn out to be fine and the real wall is
somewhere else entirely.

**Corrected (2026-07-30).** This paragraph said "10,000 tables per database"
and the guard never enforced anything of the sort — it has only ever counted
relations in one schema. The constant is now
`MAX_RELATIONS_PER_WORKSPACE_SCHEMA`, and it counts the TOAST pair each table
brings, so a type costs the seven relations the lock manager charges rather
than the five that were visible in the schema. At 10,000 that is **~1,428 types
per workspace**, where the same number previously admitted 2,000. Whether a
*per-database* ceiling should exist as well is **answered below: no** — nothing
measured breaks at 56,000 relations in one database, and the wall in the
vicinity is per transaction rather than per database.

**History stays one table per workspace, not one per type.** It is append-only,
rarely read, and never filtered per field, so it gains nothing from per-type
splitting — and splitting it would double both the catalog and the DDL
lifecycle for no benefit. It keeps its `type_id` column.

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

**The id → table problem — decided: require the `typeId`.** Several routes take
an entry id without a type (`/entries/:entryId`), and with per-type tables that
is not enough to know where to look. Measured:

| approach | DB time | round trips | storage | write cost |
|---|---|---|---|---|
| `typeId` supplied | **0.04 ms** | 1 | none | none |
| `entry_index(id, type_id)` | 0.28 ms | 2 | 72 MB per 750k records | a second write per insert |
| fan-out over 15 tables | 1.7 ms | 1 | none | none |

An earlier draft proposed `entry_index` to keep URLs stable. **That premise was
wrong: there are no users, so there are no URLs to keep stable**, and the index
table is worse on every axis — ~96 bytes per record, a second write on every
insert and delete, and a second round trip. It is dropped from the design.

This is safe because nothing internal is left holding a bare id: relation
fields declare `targetTypeId` in their config, and backlinks already query on
it (`routes/entries.ts:589`), so every internal path that has a record id also
knows its table.

**Built as `?typeId=` on every route whose path carries a bare entry id** —
detail, patch, delete, backlinks, the PDF export, the edit and field locks, the
vote, the portal update, the collab websocket join — plus a `typeId` field on
the bulk-update, bulk-delete, email and manual-workflow-run bodies. Two routes
needed nothing: **history and restore**, because `entries_history` keeps its
`type_id` column (§6 leaves history as one table per workspace), so a snapshot
names its own table. On the client the type moved into the record's address
(`/w/:ws/a/:app/t/:typeId/e/:entryId`); every way in — a table's Open link, ⌘K,
a backlink chip, a wizard step — already knew which table it was pointing at.

Operational rules that fall out of §3's lock findings: **create and drop tables
in batches, never thousands in one transaction** — this applies to workspace
deletion, app deletion and restore.

## 8. Not solved by any of this

Stated plainly so it is not assumed away:

- **Deep pagination.** `OFFSET 100000` still walks the index (922 ms → 165 ms,
  no better than 5.6×). Cursor paging was claimed to address it at 209.5 ms →
  0.1 ms, and **that number was measured on a predicate the route does not
  send** (first correction below). ✅ **Addressed for the default ordering**
  (second correction): 286.7 ms → 0.0 ms at 2M rows, along with the ordinary
  first page, which was never using the index either — 356.4 ms → 0.0 ms. ✅
  **And with a field sort too**, once the null tail became its own query:
  269.6 ms → 0.1 ms.
- **`count(*)`.** 189 ms → 192 ms with an index — unchanged, because the
  matching set must be counted however it is reached. ✅ **Addressed** by
  bounding it instead: counting inside a `LIMIT 10001` subquery lets Postgres
  stop early, measured **126 ms → 7 ms** on 2M rows, and the API reports
  `totalIsExact: false` so the UI shows "10,000+" rather than a number that
  reads as a fact.
- **Demo churn.** One-click demos create real apps from anonymous sessions;
  under Option C that is real DDL and permanent catalog growth. **Decided:
  demo apps get the same treatment as any other app, plus a reaper** — a
  scheduled sweep that finds guest/demo workspaces with no sign-in and no
  writes for N days and drops their schema, in batches (see the lock ceiling
  in §3B). Same cron shape as the backup and dormant-account sweeps already
  running. The alternative — a second, unindexed storage path for demos —
  would mean two record-storage code paths forever, which is too high a price
  for demo traffic. **The reaper is a prerequisite, not a follow-up:** without
  it the catalog only grows.

### Correction (2026-07-30): the cursor does not seek

Re-running the benchmark against the real query (§2) put the cursor at
**278.2 ms** where the offset it replaces takes **255.7 ms**. It is not an
improvement; at this depth it is slightly worse, because it does the same walk
*and* evaluates a large `OR` on every row it discards.

The 0.1 ms came from a different query. The old benchmark's "cursor" case was
`lower(data->>'name') > 'm'`, with a comment saying the literal "stands in for
a real cursor" — one comparison against the indexed expression, which Postgres
turns into an `Index Cond` and seeks with. What `keysetCondition` emits is the
lexicographic form, and it is a `Filter`:

```
        predicate                             plan          rows discarded    time
  keysetCondition (what the route sends)   Filter             100,050       223.6 ms
  lower(data->>'a') > 'person 190040'      Index Cond               0         0.2 ms
```

Both were measured on the same 200k table with the same index in place, at the
same position — the second is the first's own first branch, alone.

**Why.** Postgres promotes a predicate to an index condition when it is a
comparison against the indexed expression. An `OR` of branches is not one, so
the whole predicate becomes a filter and the scan starts at the beginning of
the index. Two things put the `OR` there, and both are load-bearing:
every key carries an `IS NULL` disjunct (a JSONB field is absent on plenty of
rows, and every key is `NULLS LAST`), and the ties are spelled out
lexicographically because a `ROW` comparison cannot express per-key directions
or `NULLS LAST` — which §8's own docblock in `keyset.ts` explains, correctly,
as the reason for the shape.

**It is not the index's fault.** A composite
`(lower(data->>'a'), updated_at DESC, id DESC)`, built and analysed, changed
nothing: the planner did not even choose it, and the predicate stayed a filter
discarding the same 100,050 rows. So this is not fixed by indexing differently.

Three candidate fixes were listed here, and measuring them answered a bigger
question than the one asked; see the next subsection.

- **Drop the dead disjuncts.** `updated_at` and `id` are `NOT NULL` columns, so
  their `IS NULL` branches can never match. ✅ Done below.
- **Make the sort expression non-nullable** (`coalesce` to a sentinel that
  sorts last), which turns any ordering into a plain `ROW` comparison but
  changes what the index has to be built on and conflates "absent" with the
  sentinel value. Not done.
- **Page the nulls separately** — seek through the non-null block, then the
  `IS NULL` tail — correct and fast, and the most code. ✅ Done; this is what a
  field-sorted cursor needed, and the extra query turns out to be one per walk
  rather than one per page.

### Fixed (2026-07-30), and the ordering was hiding something worse

Chasing the first candidate — drop the `IS NULL` branches on keys that cannot
be null — turned up the reason the *whole default list* was slow, cursor or no
cursor.

**Every type's table carries `(workspace_id, app_id, updated_at DESC)`, and no
list query could use it.** Postgres's default for `DESC` is `NULLS FIRST`, so
`ORDER BY updated_at DESC NULLS LAST` — which is what the route emitted, for
every key, because a JSONB field genuinely can be null — describes an ordering
that index does not have. The planner will not use an index for an ordering it
does not provide, even when the column is `NOT NULL` and the two orderings can
only ever produce the same rows. So the default page sequential-scanned two
million rows and top-N sorted them, and the index sat there being maintained by
every insert and read by nothing.

Measured at 2,000,000 rows, warm, same data, plans from `EXPLAIN (ANALYZE)`:

| query | before | after | plan after |
|---|---|---|---|
| first page, no filter, no sort | **356.4 ms** | **0.0 ms** | Index Scan on `_scope` |
| deep page by cursor (100,000 in) | 286.7 ms | **0.0 ms** | Index Scan on `_scope` |
| deep page by `OFFSET 100000` | 386.0 ms | 42.8 ms | Index Scan on `_scope` |

The first row is the query this product runs more than any other. It touched
77,884 buffers and now touches 5.

Three changes, all in `keyset.ts`, and a `SortKey` that now says whether it can
be null:

1. **`NULLS LAST` only where nulls are possible.** `orderByFor` builds the
   ORDER BY, so the spelling that has to match the index lives next to the
   predicate that has to match the ordering.
2. **No null branches on a key that cannot be null.** Dead weight, and not
   free — an `OR` is exactly what stops the planner forming an index
   condition.
3. **A redundant bound the predicate already implies.** Every branch either
   compares the first key strictly or ties it, so `k1 >= v1` holds in all of
   them; AND-ing it changes no result and gives the scan a starting point.
   **Only for a non-nullable key** — on a nullable one it would also exclude
   the null-keyed rows that sort last, and a page silently missing rows is
   worse than a slow page.

**A field-sorted cursor is still a walk** (269.6 ms at 2M): its leading key is
nullable, so it gets no bound. That is the two-phase option above — seek the
non-null block, then page the `IS NULL` tail — and it is now the only one of
the three left. ✅ **Done, same day; see below.**

### Then the two-phase walk, and the field sort seeks too (2026-07-30)

The third candidate, built. A nullable sort key splits the ordering into two
blocks — every row that has a value, in order, then every row that does not
(`NULLS LAST`) — and the bound that makes a scan seek is exactly what cannot be
said about the second block, because a null compares to nothing. So the blocks
are two queries rather than one predicate:

| what runs | plan | at 2M rows |
|---|---|---|
| `k1 >= v1 AND <lexicographic>` | `Index Cond` on the sort index | **0.1 ms**, 1 row discarded |
| `k1 IS NULL` (the tail) | `Index Cond` on the same index | **0.5 ms**, 0 discarded |

The field-sorted deep page goes **269.6 ms → 0.1 ms**, which is the same figure
the bare-range reference reached — the number §8 originally published for a
cursor, now produced by the predicate the route actually sends.

**The second query is rare, not per page.** The tail runs only when the rows
that have a value run out mid-page. Walking a 5,000-row table 50 at a time —
one row in five with no value at all — took **102 queries across 101 pages**:
one extra, at the boundary. Once the walk crosses into the tail the cursor's own
leading value is null, `cursorPlan` returns a single query again, and
`k1 IS NULL` is an index condition on its own.

`cursorPlan` returns the split *and* the original single predicate, because two
callers must not be split: the id list (`idsOnly`) and the bounded count answer
about a whole result set rather than a page, and running them as two queries
would change what they answer.

Verified the same way as the ordering fix, since this is where a keyset bug goes
unnoticed: paging an entire table 50 at a time returns every row exactly once,
under the default ordering and under a nullable field sort in **both**
directions, with a fifth of rows holding no sort value and names repeating every
700 rows to force ties.

**What this cost.** With the ordering finally matching, the planner will use
`_scope` for a filtered query too, walking it in `updated_at` order looking for
matches. When the filter is *selective* and the field has no expression index
yet, that walk is longer than the sequential scan it replaced: `eq` on a unique
text field measured 209.8 ms before and 799.9 ms after. It is transient by
design — §10 Q1 builds the index on first filter, after which the same query is
0.0 ms — but it is a real regression for the first request against an
unindexed field, and worth knowing before someone reports it as one.

Verified for correctness, not only speed: paging an entire 5,000-row table 50
at a time returns every row exactly once, under the default ordering and under
a nullable field sort in both directions, with a fifth of the rows holding no
sort value at all and names repeating every 700 rows to force ties.

## 9. Sequencing

There are no users and no data, so there is no backfill, no dual-read and no
compatibility window — the migrations are simply rewritten.

**Revised after starting it (2026-07-27).** The original sequence assumed
storage keys, workspace schemas and table-per-type were three separable
changes. Building the first two showed they are not: **all three need the same
refactor**, and only the parts that avoid it are genuinely independent.

Shipped, and genuinely independent:

1. ✅ **`storage_key` on every field** — keys issued by all three creation
   paths (type route, app import, config rollback), never reused. Values are
   *not* yet written under them; see below.
2. ✅ **The demo/guest reaper** — must exist before anything creates tables per
   type, or catalog growth from anonymous demo traffic has no way back.

4. ✅ **Schema per workspace** — shipped, and it turned out to need none of
   the shared refactor; see the correction in §9b for what it cost instead.

Shipped since, through the refactor described in §9b:

3. ✅ **Values encoded by storage key** (the rest of step 1) — migration 0030.
5. ✅ **Table per type**, in two parts: **5a** created and dropped a table with
   each type while nothing read it, so the irreversible DDL landed and was
   verified on its own; **5b** moved every query onto those tables, required
   `typeId` on the entry routes, reworked the cross-type sites from §7, and
   migration 0031 moved the rows and dropped `entries`. History stays one
   table per workspace.

Then, and unaffected:

6. ✅ **Index management** — on-demand creation, the field-editor toggle and
   indexing state, `CONCURRENTLY`, dropped with the field, rebuilt on
   conversion. Server side shipped; the field-editor UI follows.
7. 🟡 **Keyset pagination and the count strategy** — both shipped, both
   independent of the refactor above. The bounded count does what it claimed
   (220.8 ms → 14.0 ms re-measured). Cursor paging did not: its 0.1 ms was
   measured on a predicate the route never sends. Now fixed **for the default
   ordering** — 286.7 ms → 0.0 ms, and the ordinary first page with it,
   356.4 ms → 0.0 ms, because the `_scope` index had never been usable by any
   list query — and for a field sort too, once the null tail became its own
   query: 269.6 ms → 0.1 ms. Both corrections are in §8.
8. ✅ **Re-run `bench:entries` against the real shape and publish the numbers**
   — rewritten to build its queries out of the server's own modules rather than
   restating them, and published in §2. That rewrite is what found item 7's
   correction, the generic-plan hazard and §4's smaller saving.
9. ✅ **Stop parameterizing the storage key** (§2, finding 2) — `keyLiteral`,
   used by every SQL path into `data`. The indexes no longer depend on the
   driver's `prepare: false` default: forced onto generic plans, an `eq` that
   sequential-scanned at 232.6 ms now index-scans at 0.1 ms. `fieldIndexes.ts`
   stopped substituting parameters and now asserts there are none.

## 9b. The one refactor steps 3–5 share

Every data query today reaches for a **statically bound table object**: 40
files do `const { entries, types } = dataSchema`, and `dataDbForWorkspace()`
hands back a connection that assumes those names resolve. Each of the three
blocked steps needs that binding to become dynamic, for a different reason:

| step | what it needs the table binding to depend on |
|---|---|
| values by storage key | the type's **fields**, to translate keys on read and write |
| schema per workspace | the **workspace**, to qualify the schema |
| table per type | the **type**, to pick the table |

Doing them separately means sweeping the same ~70 call sites three times, and
each sweep carries the same hazard: a site given the wrong context still
compiles. A wrong `fields` silently maps values to the wrong field; a wrong
schema silently reads another workspace's data. Both are far worse than a
crash.

**So they become one change**, and the shape of it is:

`dataDbForWorkspace(workspaceId)` stops returning a bare `db` and returns a
resolver — the workspace's schema, a `tableFor(typeId)` that yields the
type's table object, and the field rows needed to translate storage keys.
Call sites take their tables from the resolver instead of from the module
import. The static `dataSchema` export stays only for the control plane and
the migration definitions.

Two things make that tractable rather than reckless:

- **Delete the static export from the data path** so the compiler, not grep,
  finds every site. This already worked once: branding the stored data type
  turned "80-ish places, find them yourself" into a list of 69 exact
  locations across 20 files.
- **Land it behind the e2e suite**, which exercises record round-trips on
  every field kind. During step 1 it was the e2e run — not code review — that
  revealed two of the three field-creation paths were not issuing keys
  (88 of 126 fields), so the suite demonstrably catches this class of miss.

Estimated at a few hundred edits, nearly all mechanical, but not safely
scriptable: the context each site needs is exactly what a script cannot infer.

Steps 1 and 2 above are already landed and stand on their own even if the
combined refactor is deferred or rejected.

### Correction (2026-07-28): schema-per-workspace needs none of this

The table above is wrong on its middle row. **Schema per workspace does not
need the call-site sweep at all**, and it shipped without one.

Drizzle emits table names **unqualified** — `select "id" from "widgets"` — so a
`search_path` set when a connection opens routes every existing query, with no
change to any call site. Checked with a probe before any code was written: two
pools pinned to two schemas, forty interleaved queries, zero crossings.

The hazard that made the sweep look necessary — a pooled connection carrying
one workspace's `search_path` into another's query — is designed out rather
than guarded: **the pool is keyed by (schema, url)**, so a connection in
workspace A's pool is only ever handed A's queries, and nothing mutates a live
connection's `search_path`.

What it did cost, none of which was in the estimate:

- **Sweeps that scanned a whole database** (retention, workflow scheduler,
  sitemap, admin totals) became per-workspace loops — 5 sites, and the shape
  went from O(databases) to O(workspaces).
- **Connection budget.** A pool per workspace exhausted Postgres's
  100-connection default on the first full e2e run. Pools are now small, idle
  connections are returned quickly, the cache is capped at 16 and evicts
  least-recently-used, and sweeps use a single-use connection per workspace
  instead of the cache.
- **Boot time.** Migrating every workspace schema at boot is
  O(workspaces × migrations) — minutes at 242 workspaces on a dev database.
  Data migrations moved out of boot into the deploy step; boot migrates the
  control plane only.
- **One migration was not schema-relative.** `0028_typeids.sql` converted uuid
  columns by looping over `information_schema.columns WHERE table_schema =
  'public'`, which matched nothing in a workspace schema — it reported success
  and left every id column as uuid. A grep for `public.` did not find it,
  because it was a bare string literal. `migrations.test.ts` now checks both
  spellings.

Steps 3 and 5 — values by storage key, and table per type — **do** still need
the sweep, for the reasons in the table. This correction narrows it, it does
not remove it.

### Measured before starting step 5 (2026-07-28): the cross-type surface, and why it is smaller than it looks

§7 estimated **21 cross-type query sites**. Classifying every `entries`
statement in the server by whether it is scoped to a single type gives:

| | statements |
|---|---|
| single-type (a table-per-type query, straightforwardly) | **46** |
| cross-type (needs a fan-out, a union, or a type lookup) | **35** |

35 rather than 21, and three of them are in `resolveComputeContext`, which runs
on **every entry write** because that is what feeds computed fields:

```ts
// parent — by entry id alone
.from(entries).where(and(eq(entries.workspaceId, ws), eq(entries.id, parentId)))

// relation targets — ids that may span several types at once
.from(entries).where(and(eq(entries.workspaceId, ws), inArray(entries.id, wanted)))
```

I raised this as a decision to take, on the reading that an entry id with no
type in hand needs either a fan-out over every table or an id → type lookup —
which is what `entry_index` would have been, and §10 Q3 dropped `entry_index`.

**That was wrong: neither of them needs a lookup, because the schema already
knows the answer in both cases.**

- **Parent.** An entry's `parentId` points at an entry of *its own type's parent
  type*, and that is `types.parentId` — one row in the schema, already loaded
  wherever the type is. Nothing per-record is required.
- **Relation targets.** Every relation kind (`objectselect`, `objectsuggest`,
  `multiselect`) records `config.targetTypeId`, so each relation field already
  names the table its values live in. Group the wanted ids by field rather than
  pooling them into one set, and each group queries exactly one table.

So `entry_index` stays dropped, no `parent_type_id` column is added, and
relation values stay bare ids. **Nothing is denormalised**, which also settles
the trade-off that prompted the question: a copied type id would go stale the
day a table is re-parented, whereas deriving it from `types` cannot.

The one real cost, stated rather than buried: `resolveComputeContext` currently
pools every relation field's ids into a single `inArray` query, and becomes one
query per distinct target type. That is bounded by the number of relation fields
on the type — typically one or two, never by the number of tables in the
workspace — so it is a small constant on the write path rather than a fan-out.

Backlinks need no change at all: that loop already iterates the *referencing
fields*, each of which names its owning type, so under table-per-type it gets
faster.

### Correction (2026-07-28): what step 5b actually cost

The three predictions above held. Two things the estimate missed did not.

**The statement count was 84, not 81, and the split was different.** Removing
`entries` from `dataSchema` and letting the compiler enumerate the work gave
30 files. The cross-type surface behaved exactly as predicted — parent from
`types.parentId`, relation targets from `config.targetTypeId`, backlinks
unchanged, no `entry_index` — and `resolveComputeContext` is the shape §9b
describes. What was under-counted is the **workspace- and app-scoped sweeps**:
quota counts, admin totals, ⌘K, backups, app purge and config rollback. Each is
now "ask `types` which tables exist, then visit those", which is a new module
(`entries/typeScope.ts`) rather than a line-for-line swap.

Two of those are worth stating because they are on hot paths:

- **The quota count** runs before *every* record create. Summed one query per
  table it would cost a workspace's whole table list per insert, so it is one
  statement adding scalar subqueries — the round-trip count is unchanged.
- **The app purge** stops deleting rows and starts dropping tables, one
  statement at a time, per §3B's lock ceiling.

**Step 5a left two paths creating types with no table**, and nothing could
notice until something read them. `insertAppFromDefinition` (app import, backup
restore, the AI generator and every one-click template demo) and the config
rollback both insert `types` rows directly, and neither called
`createTypeTable`. While no query named those tables the gap was invisible; the
first read after 5b would have found nothing and reported an empty table. Both
now create the tables in the same transaction as the rows that declare them,
which is also what makes an import all-or-nothing rather than half-storage.

The lesson generalises past this milestone: **splitting an irreversible DDL
change from the code that uses it hides the sites that create schema without
creating storage.** The split was still right — the DDL landed and was verified
alone — but "nothing reads it yet" also means "nothing checks it yet", and the
second half has to go looking.

**Two silent-decode bugs already on `main` were found by the grouping, not by a
test.** `routes/open.ts` and `routes/public.ts` both decoded a *referenced*
record with the *reading* type's field list — the first hazard in §9b's list,
which compiles perfectly and maps values to the wrong fields. Pooling
referenced ids into one set is what made that possible; grouping them by the
target table each relation field declares makes the right field list the only
one in scope. The database check that would have caught them is cheap and is
now the standard one for this milestone: every JSONB key in every `ent_` table
must be a `storage_key` (or field id) of a field of *that* table. Across the
e2e suite's 91 tables and 123 records: zero exceptions, zero object types
without a table, zero tables without a type.

## 10. Decisions

Settled in review (2026-07-27):

| # | question | decision |
|---|---|---|
| 1 | index every field, or only marked? | **On demand** — indexed on first filter/sort, plus a field-editor toggle and visible indexing state. Automatic for novices, controllable for technical makers. |
| 2 | schema per workspace, or prefixed names? | **Schema per workspace.** |
| 3 | `entry_index`, or `typeId` in the route? | **`typeId` required.** `entry_index` dropped — justified by URL stability, and there are no URLs yet. Re-examined for table-per-type (§9b) and still dropped: the parent's type comes from `types.parentId` and a relation's target from `config.targetTypeId`, so no id → type lookup is needed. |
| 4 | ceiling on tables per database | **10,000**, then move the workspace to its own server. History as one table per workspace keeps that budget for real tables. *(Amended 2026-07-30: it is 10,000 relations per workspace **schema** — the only thing ever enforced — and counting TOAST makes that ~1,428 types. A per-database ceiling was then measured and **declined**; see below.)* |
| 5 | do demo apps get the full treatment? | **Yes, plus a reaper** that drops abandoned guest/demo schemas. Prerequisite, not follow-up. |
| — | JSONB or real columns? | **JSONB** (§4b) — expression indexes match a column's planner estimates; columns bring a 1,600-slot ceiling that ordinary field churn can exhaust. |

### Answered (2026-07-29): what actually breaks first — none of the three

The question left open above named three candidates and asked for them to be
measured. Measured (`pnpm --filter @simitless/server bench:ceiling`, Postgres 16,
stock settings), **all three are comfortably fine at the ceiling and past it**:

| types | relations | `pg_catalog` | `pg_dump --schema-only` | `pg_dump` | relcache/backend | autovac launcher scan | `ANALYZE` all |
|---|---|---|---|---|---|---|---|
| 500 | 2,500 | 21 MB | 0.4 s | 0.4 s | 21 MB | 7 ms | 0.4 s |
| 1,000 | 5,000 | 32 MB | 0.5 s | 0.6 s | 33 MB | 6 ms | 0.5 s |
| **2,000** | **10,000** ← the ceiling | 53 MB | **1.0 s** | 1.2 s | 50 MB | **12 ms** | 0.8 s |
| 4,000 | 20,000 | 96 MB | 3.0 s | 2.5 s | 100 MB | 22 ms | 1.4 s |

A 1-second schema dump and a 12 ms launcher scan against a 60-second naptime are
not limits. Relcache is the only one that grows in a way worth watching — ~5 MB
per 1,000 relations, and it is **per backend** — but the pool is keyed by
(schema, url) (§9b), so a backend only ever serves one workspace and therefore
only caches *that workspace's* relations. At a realistic 20 types per workspace
that is ~100 relations, well under a megabyte.

**The thing that actually breaks first is deleting a workspace**, and it is a
lock-table limit, not any of the three:

| types in ONE workspace | relations | `DROP SCHEMA … CASCADE` |
|---|---|---|
| 800 | 4,000 | 1.0 s |
| 1,000 | 5,000 | **fails** — out of shared memory |
| 1,600 | 8,000 | **fails** |

The arithmetic is exact. The lock table holds
`max_locks_per_transaction × max_connections` = **6,400** entries, `DROP SCHEMA
… CASCADE` is one statement and therefore one transaction that locks every
relation at once, and a type costs **seven** relations rather than the five
`relationCount` counts — the table, its primary-key index, the three indexes
`createTypeTable` makes, **plus the TOAST table and TOAST index** its `jsonb`
columns get. TOAST relations live in `pg_toast`, so they are outside the
workspace schema and outside the count, but the lock manager charges for them.
6,400 / 7 ≈ **914 types in one workspace**, and the observed cliff sits between
800 and 1,000.

Three consequences, in order of how much they matter:

1. **§7's own rule was never applied to workspace deletion.** It says "create
   and drop tables in batches, never thousands in one transaction — this applies
   to workspace deletion, app deletion and restore", and `dropWorkspaceSchema`
   was a single `DROP SCHEMA … CASCADE`. Dropping the tables 50 per statement
   first removes the wall entirely: 1,400 types drop in 1.7 s, where the single
   statement cannot complete at all. Done.
2. **The ceiling is on the wrong axis, and misnamed.**
   `MAX_TYPE_TABLES_PER_DATABASE` is checked against `relationCount(sql, schema)`,
   which filters on a single `nspname` — so it is enforced **per workspace
   schema**, not per database as §6 and §10 Q4 both say. A database holding 50
   workspaces of 9,000 relations each passes it untouched. **Done
   (2026-07-30):** renamed `MAX_RELATIONS_PER_WORKSPACE_SCHEMA`, which is what
   was always being checked. The per-database question is separate and still
   open below.
3. **10,000 was above the wall it was meant to keep us under.** With deletion
   batched the wall is gone, so the number can stay where it is for
   catalog-growth reasons — but it was never protecting against the failure it
   appeared to.

The honest summary: query planning, dumps, autovacuum and relcache all scale
fine here, and the real constraint on a shared database was a *lock* held by a
single convenience statement. Nothing in the storage design was wrong; one line
of it had simply not been implemented.

### Follow-up (2026-07-30): the count now charges what the locks do

Consequence 2 is done, and finishing it surfaced the arithmetic above as a
*code* problem rather than a documentation one. `relationCount` read
`pg_class` filtered on the workspace's `nspname`, and the TOAST table and its
index live in `pg_toast` — so the guard counted five relations per type where
the lock manager charges seven. The measurement that opens this section had
already established the seven; nothing had propagated it into the count.

Verified against Postgres 16 rather than reasoned about: ten types created by
the real `createTypeTable` produce 50 relations in the schema, 10 TOAST tables
and 10 TOAST indexes — 70, exactly 7 each. `relationCount` reaches them through
`reltoastrelid` and now returns 70.

The same unit error was in the reservation. `assertRelationBudget(…, adding)`
is in *relations*, and all three callers passed a number of *tables* — app
import, config rollback and `createTypeTable` itself — so importing an app of
100 tables reserved room for 100 relations and then created 700. A
`RELATIONS_PER_TYPE` constant converts at each call site.

Two consequences worth stating, since both change behaviour:

- **The effective budget tightened**, from 2,000 types per workspace to
  ~1,428, because the same 10,000 now buys seven relations per type instead of
  five. That is the honest reading of a number that was always meant to bound
  catalog growth; nothing observed is near either figure. Raising it to 14,000
  would restore the old type budget exactly, and is a one-constant decision if
  the type count matters more than the relation count.
- **The guard now sees per-field indexes**, which it always should have —
  they are relations in the schema, up to three per indexed field (§5), and a
  workspace that indexes heavily reaches the ceiling sooner than one that does
  not. That is the ceiling doing its job rather than a new cost.

The relation column in the ladder above was recorded with the old count, at
5× types; the same ladder measured today reports 7×. The `pg_catalog`, dump
and relcache figures beside it are measurements of the database and are
unaffected.

### Answered (2026-07-30): no, there should not be a per-database ceiling

The question left open was whether the relation ceiling should be per-database
as well as per-schema, and what the number would be. Measured
(`bench:ceiling`, `LEVELS=2000,4000,8000`, Postgres 16, stock settings), the
answer is that **there is no per-database cliff to put a number on**, and the
one hard wall in the vicinity is not per-database at all.

| types in one database | relations | `pg_catalog` | `pg_dump --schema-only` | `pg_dump` | relcache/backend | autovac scan | `ANALYZE` all |
|---|---|---|---|---|---|---|---|
| 2,000 | 10,000 | 59 MB | 4.1 s | 1.6 s | 58 MB | 9 ms | 0.7 s |
| 4,000 | 20,000 | 101 MB | 2.4 s | 2.7 s | 100 MB | 15 ms | 1.0 s |
| 8,000 | 40,000 | 187 MB | 5.2 s | 4.9 s | 200 MB | 40 ms | 1.6 s |

That is **56,000 relations** counting the TOAST pair each type brings, four
times the largest figure previously measured, and everything is linear and
mild: a five-second schema dump, a 40 ms launcher scan against a 60-second
naptime, 187 MB of catalog. Nothing fails.

**The wall that does exist is per *transaction*, not per database.** A single
transaction touching tables one after another dies at **2,502 → 2,503 tables**
with `out of shared memory` — ~2.56 lock entries per table against a
6,400-entry pool, because a plain `SELECT` locks the table, its TOAST relation
and any index it opens. Bisected rather than derived: the formula
`max_locks_per_transaction × max_connections` gives the pool's *initial* size,
not a hard limit, which is why `pg_dump` of the whole database succeeded at
**8,605 tables** — it takes one lock per table rather than two and a half.

So the per-database question resolves into: does anything hold thousands of
relations across workspaces in one transaction? **No.** `migrateAll` runs each
schema's migrations in its own transaction (`db/migrate.ts`), the reaper drops
one workspace at a time in batches, and backups are per workspace. The single
operation whose cost is genuinely per-database is `pg_dump` of the whole
database, and its 4.9 s at 8,000 types is an operational duration rather than a
limit.

**Decision: no per-database relation ceiling.** A second hard refusal would
guard against nothing that was measured. What is worth watching instead is
`pg_dump` duration, and it belongs in operations rather than in a constant.

Two things this leaves worth knowing:

- **Relcache is 200 MB per backend at 8,000 types** — but only for a backend
  that touches every table, which the connection pool prevents by construction:
  it is keyed by (schema, url), so a backend only ever serves one workspace and
  caches only that workspace's relations. At a realistic 20 types per workspace
  that is under a megabyte. The number is the worst case of a design that is
  not used, not a cost anything pays.
- **The per-schema ceiling stays**, for the reason it was introduced: the
  `DROP SCHEMA … CASCADE` wall is real, per workspace, and reachable.

## 11. Reproducing the measurements

- Filter/sort benchmark (§2, §8): `pnpm --filter @simitless/server bench:entries`
  (`ROWS=200000` for a quick pass, `KEEP=1` to leave the schema behind, `KEYS=0`
  to skip the §4 sizing) — `apps/server/scripts/bench-entries.ts`. Builds one
  type's table with `createTypeTableStatements`, fills it with rows keyed by
  storage key, and measures the SQL the server itself produces:
  `translateFilters` against the real plugin registry, `sortExpr`,
  `keysetCondition`, `boundedCount`, indexes from `indexesFor`. It reports the
  same cases three times — on the static indexes alone, with the per-field
  indexes, and forced onto generic plans via `PREPARE` + `EXPLAIN EXECUTE` —
  plus the §4 key-encoding sizes. Nothing in it restates an expression the
  server already defines, which is the point: the previous version wrote its
  own SQL and consequently published a cursor number no request could produce.
- Partial-index write cost (§3A): create a table, add N partial indexes whose
  predicates match nothing, time `INSERT … generate_series(1,100000)`.
- Partition planning (§3B): `CREATE TABLE … PARTITION BY LIST (type_id)` with N
  partitions, `EXPLAIN (ANALYZE, SUMMARY)` a pruned and an unpruned query.
- Separate-table planning (§3C): create N tables in their own schema (one
  statement each, not one transaction), `EXPLAIN (ANALYZE, SUMMARY)` one of them.
- Storage keys (§4): two tables, same rows and values, long vs short JSONB
  keys, compare `pg_total_relation_size`.
- Columns vs JSONB statistics (§4b): a skewed column, `ANALYZE`, then compare
  `EXPLAIN ANALYZE` estimated vs actual rows with no index, with an expression
  index, and against a real column.
- The column ceiling (§4b): loop `ALTER TABLE … ADD COLUMN` / `DROP COLUMN`
  1,599 times, then try to add one more.
- id → table (§7): time a direct primary-key lookup, an `entry_index` hop pair,
  and a `UNION ALL` fan-out across 15 tables.
- What breaks first at scale (§10): `pnpm --filter @simitless/server bench:ceiling`
  — `apps/server/scripts/bench-ceiling.ts`. Builds types with the real
  `createTypeTable`, so the DDL and the relation count are the shipped ones, and
  measures `pg_dump`, `pg_catalog` growth, per-backend relcache, the autovacuum
  launcher scan and `ANALYZE` at each level, then finds two walls by bisection:
  the `DROP SCHEMA … CASCADE` cliff in a single schema, and how many tables one
  transaction can touch across the whole database. `LEVELS=` overrides the
  ladder (`LEVELS=2000,4000,8000` produced the per-database answer in §10);
  note that going past ~1,428 types **in one schema** trips the relation guard,
  which is why the ladder spreads them across schemas of `TYPES_PER_SCHEMA`.
