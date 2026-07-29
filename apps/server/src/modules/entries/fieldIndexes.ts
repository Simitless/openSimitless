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

/** Render a drizzle expression as the SQL text an index definition needs. */
function inlined(expression: ReturnType<typeof textExpr>): string {
  const query = dialect.sqlToQuery(expression);
  // Expression indexes cannot take bind parameters, so the storage key — the
  // only parameter these expressions carry — is folded in. Every parameter here
  // is a storage key (`a`, `b`, … `aa`) issued by `issueStorageKey`, so the
  // quoting below is a formality; it is done anyway because the result goes
  // into DDL, exactly as the schema and table names are checked rather than
  // trusted.
  let index = 0;
  return query.sql.replace(/\$\d+/g, () => {
    const value = query.params[index++];
    if (typeof value !== "string" || !/^[a-z]{1,8}$/.test(value)) {
      throw new Error(`refusing to inline "${String(value)}" into an index expression`);
    }
    return `'${value}'`;
  });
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
 * only where the `pg_trgm` extension is installed — see `trigramAvailable`.
 */
export function indexesFor(field: FieldRow, withTrigram: boolean): FieldIndex[] {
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
  if (withTrigram) {
    list.push({
      name: indexName(field.id, "text"),
      purpose: "text",
      expression: inlined(textExpr(field)),
      using: "gin",
      opclass: "gin_trgm_ops",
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

/** Is `pg_trgm` installed in this database? Trigram indexes need it. */
export async function trigramAvailable(sql: Sql): Promise<boolean> {
  const rows = await sql<{ ok: boolean }[]>`
    SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') AS ok
  `;
  return rows[0]?.ok ?? false;
}

export type IndexState = "ready" | "building" | "failed" | "absent";

/**
 * What Postgres says about this field's indexes right now.
 *
 * `indisvalid` goes true only when a `CONCURRENTLY` build completes, so an
 * index that is present but not valid is either still building or the wreckage
 * of a build that failed. `pg_stat_progress_create_index` tells those apart: a
 * row there means a backend is working on it this instant.
 *
 * "indexing…" is therefore a real state a maker can watch rather than a flag
 * someone remembered to set — §5 calls that a UI requirement, and it is only
 * honest if it comes from the thing actually doing the work.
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
    else if (found.some((row) => !row.valid)) states.set(fieldId, "failed");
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
 * one costs a wasted build, not a wrong result.
 */
const building = new Set<string>();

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
  const { sql, schema } = connection;
  const guard = `${schema}:${field.id}`;
  if (ready.has(guard) || building.has(guard)) return;
  building.add(guard);
  try {
    const table = tableNameForType(typeId);
    const withTrigram = await trigramAvailable(sql);
    for (const index of indexesFor(field, withTrigram)) {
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
    ready.add(guard);
  } finally {
    building.delete(guard);
  }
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
  const { sql, schema } = connection;
  forgetFieldIndexes(schema, fieldId);
  for (const purpose of ["value", "sort", "text"] as IndexPurpose[]) {
    await sql.unsafe(
      `DROP INDEX CONCURRENTLY IF EXISTS "${schema}"."${indexName(fieldId, purpose)}"`,
    );
  }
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
