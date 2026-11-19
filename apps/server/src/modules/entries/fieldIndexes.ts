import { PgDialect } from "drizzle-orm/pg-core";
import type { Sql } from "postgres";
import type { DataConnection } from "../../db/routing";
import { tableNameForType } from "./typeTables";
import { isNumericField, numericExpr, sortExpr, textExpr } from "./valueExpr";
import { storageKeyOf } from "./storageEncoding";
import type { FieldRow } from "./validate";

/**
 * Per-field expression indexes: the capability this whole milestone was for.
 *
 * DESIGN-STORAGE.md §2 measured the problem on 2M rows — an equality filter at
 * 410 ms, a sort at 435 ms, both sequential scans, both 0.0–0.1 ms once an
 * expression index exists. §3 explains why that index was not affordable until
 * now: on a shared `entries` table it has to be *partial* (`WHERE type_id = …`),
 * and a partial index's predicate is evaluated on every insert into the table
 * even when it can never match — ~15 ns per row per index, so one table pays for
 * every other table's fields. With a table per type an index is ordinary, scoped
 * by construction, and costs nothing to the tables it does not belong to.
 *
 * ## The lifecycle legacy stalled on
 *
 * §2b found the same feature wanted and abandoned in `legacy/simitless-pro`, the
 * intent recorded verbatim twice in `dataManager.js`:
 *
 *     // TODO const type = Types.findOne({_id: typeId}); (especially text
 *     // fields, but then need to handle field type deletion)
 *
 * The parenthesis is the whole problem, and it is what this module has to answer
 * rather than the `CREATE INDEX` itself. An index outlives the field it indexes
 * unless something drops it, and a field's *kind* can change under it (M59), at
 * which point the expression that was indexed is no longer the expression the
 * query emits — the index stops being used and nothing says so.
 *
 * ## Nothing about an index is stored
 *
 * Not which fields are indexed, not whether a build finished. The name is
 * derived from the field id, and the state is read back out of `pg_index` and
 * `pg_stat_progress_create_index`. This is the same rule `typeTables.ts` follows
 * for table names ("derived, never stored") and for the same reason: a second
 * source of truth is a thing that can disagree with the first. Postgres already
 * knows exactly which indexes exist and which are still building; asking it
 * cannot go stale.
 */

const dialect = new PgDialect();

/**
 * Render a drizzle expression as the SQL text an index definition needs.
 *
 * This used to fold the storage key in itself, because an expression index
 * cannot take a bind parameter and `valueExpr` sent one. `keyLiteral` now
 * inlines the key on the query side too — for the *opposite* reason, that a
 * parameterized key costs the index its match under a generic plan — so both
 * sides are built from one spelling and there is nothing left to substitute.
 *
 * The check stays, inverted: any parameter reaching here is a bug that would
 * otherwise become a syntax error at `CREATE INDEX` time, or worse, an index
 * whose expression does not match the query it was built for.
 */
function inlined(expression: ReturnType<typeof textExpr>): string {
  const query = dialect.sqlToQuery(expression);
  if (query.params.length > 0) {
    throw new Error(
      `index expression carries ${query.params.length} bind parameter(s): ${query.sql}`,
    );
  }
  return query.sql;
}

/** What an index on a field is for; also the suffix that names it. */
export type IndexPurpose = "value" | "sort" | "text";

export interface FieldIndex {
  name: string;
  purpose: IndexPurpose;
  /** The indexed expression, rendered for DDL — WITHOUT its wrapping parens. */
  expression: string;
  /** GIN + trigram for `contains`; btree (the default) for the rest. */
  using: string | null;
  /** Operator class, for the trigram index only. */
  opclass: string | null;
}

/**
 * `CREATE INDEX … ON t ((expr))`, with the parens Postgres requires.
 *
 * A general expression must be double-parenthesised — `ON t (data->>'a')` is a
 * syntax error, because the single parens are the column list. Only a bare
 * function call may go unwrapped, and writing it one way for `lower(...)` and
 * another for everything else is a distinction with nothing to gain.
 */
function indexTarget(index: FieldIndex): string {
  const parenthesised = `(${index.expression})`;
  return index.opclass ? `(${parenthesised} ${index.opclass})` : `(${parenthesised})`;
}

/**
 * The indexes one field wants.
 *
 * A **numeric** field needs one: the guarded numeric expression serves equality,
 * ranges and sorting alike, which is the payoff for filters and sorts having
 * been made to emit the same guarded form (§5).
 *
 * Every other field needs two, because its filter and its sort genuinely
 * compare different things — `data->>'a'` for equality and ranges,
 * `lower(data->>'a')` for ordering and prefix matching.
 *
 * `contains` (`ILIKE '%…%'`) wants a third, a GIN trigram index, and gets one
 * only where the `pg_trgm` extension is installed. `trigramOpclass` supplies
 * the operator class already spelled so this connection can resolve it, or
 * null; passing the name rather than a flag is what keeps the check and the
 * DDL asking the same question.
 */
export function indexesFor(field: FieldRow, trigramOpclass: string | null): FieldIndex[] {
  const key = storageKeyOf(field);
  if (isNumericField(field)) {
    return [
      {
        name: indexName(field.id, "value"),
        purpose: "value",
        expression: inlined(numericExpr(key)),
        using: null,
        opclass: null,
      },
    ];
  }
  const list: FieldIndex[] = [
    {
      name: indexName(field.id, "value"),
      purpose: "value",
      expression: inlined(textExpr(field)),
      using: null,
      opclass: null,
    },
    {
      name: indexName(field.id, "sort"),
      purpose: "sort",
      expression: inlined(sortExpr(field)),
      using: null,
      opclass: null,
    },
  ];
  if (trigramOpclass) {
    list.push({
      name: indexName(field.id, "text"),
      purpose: "text",
      expression: inlined(textExpr(field)),
      using: "gin",
      opclass: trigramOpclass,
    });
  }
  return list;
}

const SUFFIX: Record<IndexPurpose, string> = { value: "v", sort: "s", text: "t" };

/**
 * The index's name, derived from the field id.
 *
 * A field id is a TypeID (`typ_` + 26 base32), so `ix_<fieldId>_v` is 35
 * characters — comfortably inside Postgres's 63-byte identifier limit, which
 * matters because a longer name is silently TRUNCATED rather than rejected, and
 * two truncated names would collide two fields onto one index. Field ids are
 * unique across the workspace, so the name needs no table component.
 */
export function indexName(fieldId: string, purpose: IndexPurpose): string {
  if (!/^typ_[a-z0-9]{1,50}$/.test(fieldId)) {
    throw new Error(`refusing to build an index name from "${fieldId}"`);
  }
  const name = `ix_${fieldId}_${SUFFIX[purpose]}`;
  if (name.length > 63) throw new Error(`index name too long: ${name}`);
  return name;
}

/**
 * The trigram operator class, spelled so this connection can actually resolve
 * it — or null where `pg_trgm` is not installed at all.
 *
 * "Is the extension installed?" is the wrong question, and asking it shipped a
 * silent failure. `pg_extension` is a database-wide catalog, so it answers yes
 * from any connection; but `CREATE EXTENSION pg_trgm` puts `gin_trgm_ops` in
 * `public`, and a data connection's `search_path` is the workspace schema
 * *alone* — `routing.ts` leaves `public` off deliberately, so an unprovisioned
 * workspace fails loudly instead of silently reading whatever `public` holds.
 * The unqualified name therefore does not resolve, and the DDL raises
 * `42704 operator class "gin_trgm_ops" does not exist`.
 *
 * That error is worse than the missing index it costs. The trigram index is
 * built LAST, so the throw skipped the `ANALYZE` that follows the loop — and
 * without that analyze an expression index is invisible to the planner, which
 * is not *most* of the benefit but none of it. On a standard install (the
 * extension in `public`) every text field's indexes were built and then
 * ignored, reported "ready" by the catalog the whole time.
 *
 * So the answer is the *qualified* name, which resolves regardless of the path,
 * rather than a boolean that degrades a working extension to absent.
 */
export async function trigramOpclass(sql: Sql): Promise<string | null> {
  const rows = await sql<{ schema: string }[]>`
    SELECT n.nspname AS schema
      FROM pg_extension e
      JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'pg_trgm'
  `;
  const schema = rows[0]?.schema;
  // The schema comes from the catalog rather than from anything a user typed,
  // and is quoted anyway because the result goes into DDL.
  return schema ? `"${schema.replace(/"/g, '""')}".gin_trgm_ops` : null;
}

export type IndexState = "ready" | "building" | "absent";

/**
 * What Postgres says about this field's indexes right now.
 *
 * `indisvalid` goes true only when a `CONCURRENTLY` build completes, so an
 * index that is present but not valid is not usable. Whether a backend is
 * working on it *this instant* comes from `pg_stat_progress_create_index`, and
 * that is what "indexing…" means — a real state a maker can watch rather than a
 * flag someone remembered to set. §5 calls that a UI requirement, and it is
 * only honest if it comes from the thing actually doing the work.
 *
 * There used to be a fourth state, `failed`, for an index that is invalid with
 * no build running. **Postgres cannot support that claim.** `DROP INDEX
 * CONCURRENTLY` clears `indisvalid` as its first act and then waits for every
 * open snapshot, so an ordinary drop looks exactly like wreckage — for as long
 * as the wait takes, which is bounded only by the longest-running reader.
 * Nor is there another column to tell them apart: a drop's first phase and a
 * build that died in its second scan both leave `indisvalid = false,
 * indisready = true`. Measured: unticking "indexed" on a 50k-row table showed
 * "index failed" for four seconds of a perfectly successful drop.
 *
 * So an invalid index reports as `absent`, which is what it means to a maker
 * either way — there is no index serving this field right now — and is true in
 * both cases. Both resolve without anyone acting on the message: a drop
 * finishes, and wreckage is cleared and rebuilt by the next demand.
 */
export async function indexStatesOf(
  sql: Sql,
  schema: string,
  fieldIds: string[],
): Promise<Map<string, IndexState>> {
  const states = new Map<string, IndexState>();
  if (fieldIds.length === 0) return states;
  // One catalog query for every field, not one per field: the field editor asks
  // about a whole table at once.
  const rows = await sql<{ name: string; valid: boolean; building: boolean }[]>`
    SELECT c.relname AS name,
           i.indisvalid AND i.indisready AS valid,
           EXISTS (SELECT 1 FROM pg_stat_progress_create_index p WHERE p.index_relid = c.oid)
             AS building
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_index i ON i.indexrelid = c.oid
    WHERE n.nspname = ${schema} AND c.relname LIKE 'ix\_typ\_%'
  `;
  const byField = new Map<string, { valid: boolean; building: boolean }[]>();
  for (const row of rows) {
    // `ix_<fieldId>_<suffix>` — take the field id back out of the name.
    const match = /^ix_(typ_[a-z0-9]+)_[vst]$/.exec(row.name);
    if (!match?.[1]) continue;
    byField.set(match[1], [...(byField.get(match[1]) ?? []), row]);
  }
  for (const fieldId of fieldIds) {
    const found = byField.get(fieldId);
    if (!found || found.length === 0) states.set(fieldId, "absent");
    else if (found.some((row) => row.building)) states.set(fieldId, "building");
    // Every index the field has must be usable before the field is: a valid
    // `_v` alongside an invalid `_s` means sorting still falls back to a scan.
    else if (found.some((row) => !row.valid)) states.set(fieldId, "absent");
    else states.set(fieldId, "ready");
  }
  return states;
}

/** The state of one field's indexes. See {@link indexStatesOf}. */
export async function indexStateOf(sql: Sql, schema: string, fieldId: string): Promise<IndexState> {
  return (await indexStatesOf(sql, schema, [fieldId])).get(fieldId) ?? "absent";
}

/**
 * In-flight builds, so a table being filtered on repeatedly does not queue a
 * build per request while the first is still running.
 *
 * Process-local, which is enough for what it guards: the DDL below is idempotent
 * and `CONCURRENTLY` is safe to attempt twice, so a second server racing this
 * one costs a wasted build, not a wrong result. That is true of the *same*
 * index asked for twice, and it is all this set is for. Two *different*
 * indexes on one table are another matter — see `oneAtATime`.
 */
const building = new Set<string>();

/**
 * B101 — one index operation at a time in a workspace.
 *
 * Two `CREATE INDEX CONCURRENTLY` on the same table deadlock, and not
 * occasionally: six fields of one table indexed together lost an index each,
 * every time it was tried. The first build holds the table's SHARE UPDATE
 * EXCLUSIVE lock for its whole length, and in its last phase waits for every
 * transaction older than itself to end. The second build is such a
 * transaction, and what it is doing is waiting for that lock. Postgres picks
 * one and kills it. A `DROP INDEX CONCURRENTLY` or the `ANALYZE` below meets
 * a build the same way, because they take the same lock.
 *
 * It went unseen because nothing fails. The build is off the request path,
 * its error goes to the console, and the field is simply left without an
 * index: a filter that is slow on a large table, with nothing to say why,
 * until something asks for that index again.
 *
 * Per workspace rather than per table. A table would be enough for the
 * deadlock, but dropping a field's indexes does not know which table they
 * are on, and builds on different tables already wait for each other's
 * snapshots, so little runs side by side to begin with.
 *
 * Two layers, because there may be more than one server:
 *
 * - **In this process**, a queue per workspace. Nothing is held while
 *   waiting in it, which matters: an import can ask for thirty fields'
 *   indexes at once, and thirty waiters each holding a connection would
 *   empty the pool.
 * - **Between processes**, a session advisory lock, taken by *trying*
 *   rather than by waiting. A backend blocked in `pg_advisory_lock` is a
 *   transaction with a snapshot, which is exactly what the build holding
 *   the lock then waits for — the same deadlock, moved. A try that fails
 *   returns at once and leaves nothing behind.
 */
const queues = new Map<string, Promise<void>>();
const LOCK_POLL_MS = 250;

async function oneAtATime<T>(
  connection: DataConnection,
  work: (sql: Sql) => Promise<T>,
): Promise<T> {
  const { schema } = connection;
  const ahead = queues.get(schema) ?? Promise.resolve();
  const mine = ahead.then(() => holdingTheWorkspace(connection, work));
  // The queue carries on past a failure: one index that cannot be built must
  // not strand every build asked for after it.
  const settled = mine.then(
    () => undefined,
    () => undefined,
  );
  queues.set(schema, settled);
  void settled.then(() => {
    if (queues.get(schema) === settled) queues.delete(schema);
  });
  return mine;
}

async function holdingTheWorkspace<T>(
  { sql, schema }: DataConnection,
  work: (sql: Sql) => Promise<T>,
): Promise<T> {
  // One connection for the lock and everything done under it: a session lock
  // belongs to the session that took it, and the pool would otherwise hand
  // the unlock to a different one.
  const session = await sql.reserve();
  try {
    for (;;) {
      const [attempt] = await session<{ held: boolean }[]>`
        SELECT pg_try_advisory_lock(hashtext('simitless.index'), hashtext(${schema})) AS held
      `;
      if (attempt?.held) break;
      await new Promise((resolve) => setTimeout(resolve, LOCK_POLL_MS));
    }
    try {
      return await work(session);
    } finally {
      await session`SELECT pg_advisory_unlock(hashtext('simitless.index'), hashtext(${schema}))`;
    }
  } finally {
    session.release();
  }
}

/**
 * Fields whose indexes this process has already seen finished.
 *
 * Without it every filtered list request would re-run the catalog checks and a
 * no-op `CREATE INDEX … IF NOT EXISTS` — cheap individually, pointless on a
 * table someone is paging through. Staleness is harmless in the one direction
 * it can go: an index dropped by something else means a rebuild is missed until
 * the process restarts, and the two paths that drop indexes on purpose (field
 * delete, kind conversion) clear the entry themselves.
 */
const ready = new Set<string>();

/** Forget a field's cached "ready", so the next demand rebuilds it. */
export function forgetFieldIndexes(schema: string, fieldId: string): void {
  ready.delete(`${schema}:${fieldId}`);
  building.delete(`${schema}:${fieldId}`);
}

/**
 * Build the indexes a field wants, off the request path.
 *
 * Fire-and-forget, mirroring `scheduleEnrichment` and `scheduleRecompute` — and
 * legacy's `Meteor.defer`, which §2b noted was worth copying outright. §5
 * requires it: `CREATE INDEX CONCURRENTLY` on a large table takes seconds, and
 * no request should wait for one.
 *
 * That deferral is also the "explicit opt-out for bulk paths" §5 asks for. An
 * import or a restore never blocks on index building because *nothing* blocks
 * on index building; the work lands after the rows do.
 */
export function scheduleFieldIndexes(
  connection: DataConnection,
  field: FieldRow,
  typeId: string,
): void {
  void ensureFieldIndexes(connection, field, typeId).catch((error) =>
    console.error(`[index] ${field.id} failed:`, error),
  );
}

export async function ensureFieldIndexes(
  connection: DataConnection,
  field: FieldRow,
  typeId: string,
): Promise<void> {
  const { schema } = connection;
  const guard = `${schema}:${field.id}`;
  if (ready.has(guard) || building.has(guard)) return;
  building.add(guard);
  try {
    await oneAtATime(connection, (sql) => buildFieldIndexes(sql, schema, field, typeId));
    ready.add(guard);
  } finally {
    building.delete(guard);
  }
}

/** The build itself. Only ever run through `oneAtATime`. */
async function buildFieldIndexes(
  sql: Sql,
  schema: string,
  field: FieldRow,
  typeId: string,
): Promise<void> {
  const table = tableNameForType(typeId);
  const opclass = await trigramOpclass(sql);
  // One index failing must not cost the others their statistics.
  //
  // Every build below is independent, but the ANALYZE that follows serves all
  // of them — so letting the first failure propagate meant one broken index
  // silently disabled every index this field has. That is not hypothetical:
  // the trigram build is last, and it failed on every standard install until
  // `trigramOpclass` replaced the extension check. Failures are collected and
  // rethrown after the analyze instead, so what did build is usable and the
  // error is still loud.
  const failures: unknown[] = [];
  for (const index of indexesFor(field, opclass)) {
    try {
      // A CONCURRENTLY build that failed leaves an INVALID index behind, and
      // `IF NOT EXISTS` would then skip it forever — the field would look
      // indexed and never be. Clear the wreckage first.
      const [existing] = await sql<{ valid: boolean }[]>`
        SELECT i.indisvalid AS valid FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_index i ON i.indexrelid = c.oid
        WHERE n.nspname = ${schema} AND c.relname = ${index.name}
      `;
      if (existing && !existing.valid) {
        await sql.unsafe(`DROP INDEX CONCURRENTLY IF EXISTS "${schema}"."${index.name}"`);
      }
      // CONCURRENTLY cannot run inside a transaction block, so this goes
      // through the raw client rather than a drizzle transaction.
      await sql.unsafe(
        `CREATE INDEX CONCURRENTLY IF NOT EXISTS "${index.name}" ON "${schema}"."${table}" ` +
          `${index.using ? `USING ${index.using} ` : ""}${indexTarget(index)}`,
      );
    } catch (error) {
      failures.push(error);
    }
  }
  // ANALYZE after building, or the index gets built and then ignored.
  //
  // Postgres gathers statistics for an EXPRESSION index only on the ANALYZE
  // that follows its creation (§4b relies on exactly this — it is why an
  // expression index estimates as well as a real column). Until then the
  // planner has no idea how selective `data->>'a' > 5` is, falls back to a
  // default guess of a third of the table, and picks a sequential scan over
  // the index it was just handed. Measured: a filter matching 0.18% of 60,000
  // rows seq-scanned before this line and index-scanned after it.
  //
  // SHARE UPDATE EXCLUSIVE, so readers and writers are unaffected; and this
  // whole function is off the request path anyway.
  await sql.unsafe(`ANALYZE "${schema}"."${table}"`);
  // Only a clean run is cached: a field with a failed index must be retried
  // on the next demand, not remembered as done.
  if (failures.length > 0) throw failures[0];
}

/**
 * Drop every index belonging to a field.
 *
 * The half legacy never wrote. Called when a field is deleted, and before a
 * kind conversion rebuilds them — after a conversion the stored values, and
 * often the expression itself, are no longer what the old index holds.
 *
 * `CONCURRENTLY` here too: dropping an index takes an ACCESS EXCLUSIVE lock on
 * the table otherwise, which would stall every reader of a table whose only
 * crime was having a field deleted.
 */
export async function dropFieldIndexes(connection: DataConnection, fieldId: string): Promise<void> {
  const { schema } = connection;
  forgetFieldIndexes(schema, fieldId);
  // In the same queue as the builds (B101): a concurrent drop takes the lock a
  // concurrent build holds, and the two deadlock exactly as two builds do.
  await oneAtATime(connection, async (sql) => {
    for (const purpose of ["value", "sort", "text"] as IndexPurpose[]) {
      await sql.unsafe(
        `DROP INDEX CONCURRENTLY IF EXISTS "${schema}"."${indexName(fieldId, purpose)}"`,
      );
    }
  });
}

export function scheduleDropFieldIndexes(connection: DataConnection, fieldId: string): void {
  void dropFieldIndexes(connection, fieldId).catch((error) =>
    console.error(`[index] dropping ${fieldId} failed:`, error),
  );
}

/** Has a maker marked this field indexed in the field editor (§10 Q1)? */
export function isIndexRequested(field: Pick<FieldRow, "config">): boolean {
  return ((field.config ?? {}) as { indexed?: unknown }).indexed === true;
}
