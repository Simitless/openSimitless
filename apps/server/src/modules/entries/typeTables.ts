import type { Sql } from "postgres";

/**
 * One table per object type, inside the workspace's schema.
 *
 * DESIGN-STORAGE.md Option C, and a restoration rather than an invention:
 * legacy kept a Mongo collection per type and ran a real product at 2M+ rows
 * that way (§2b). The measured case against the alternatives is in §3 — partial
 * indexes on a shared table make every insert pay for every other table's
 * fields (~15ns per row per index, 15× slower at ~5,000 of them), and LIST
 * partitioning charges planning against the *total* partition count (9ms per
 * query at 2,000 partitions, before doing any work). Separate tables plan in
 * 0.25ms with 5,000 of them present, because a query names its table and pays
 * nothing for the rest.
 *
 * ## This module is the lifecycle, not the query path
 *
 * Creating and dropping the tables is separable from moving reads and writes
 * onto them, and doing it first means the DDL — the part that is irreversible
 * and hard to test after the fact — lands and is verified on its own. The data
 * path follows.
 *
 * ## Names are derived, never stored
 *
 * A type id is a TypeID (`typ_` + base32), which is already a legal unquoted
 * identifier and already unique within the schema. Deriving the table name from
 * it means there is no mapping table to keep in step, and no way for a name and
 * a type to drift apart. `ent_` and `hst_` prefixes keep them sorted together
 * and obviously ours in `\dt`.
 */

/** Longest identifier Postgres accepts before silently truncating it. */
const MAX_IDENTIFIER = 63;

/**
 * The relation budget for one database.
 *
 * §10 Q4 settled on 10,000 tables per database, after which a workspace moves
 * to its own. Each type costs two tables plus their indexes, and §3B measured
 * where the real walls are: `DROP SCHEMA … CASCADE` over ~5,000 relations
 * already exceeds `max_locks_per_transaction`, and 5,000 tables produce 20,623
 * relations and 59MB of `pg_catalog`.
 *
 * The ceiling is operational headroom, not a measured cliff — §10 leaves "what
 * actually breaks first" open, and it is checked here so the answer is a clear
 * refusal rather than a confusing DDL error somewhere further down.
 */
export const MAX_TYPE_TABLES_PER_DATABASE = 10_000;

function assertTypeId(typeId: string): void {
  // The result is interpolated into DDL. Everything reaching here comes from a
  // TypeID column, so a failure is a programming error — but it is checked
  // rather than trusted, exactly as the schema name is.
  if (!/^typ_[a-z0-9]{1,50}$/.test(typeId)) {
    throw new Error(`refusing to build a table name from "${typeId}"`);
  }
}

/** The table holding one type's records. */
export function tableNameForType(typeId: string): string {
  assertTypeId(typeId);
  const name = `ent_${typeId}`;
  if (name.length > MAX_IDENTIFIER) throw new Error(`table name too long: ${name}`);
  return name;
}

/**
 * The table holding one type's record history.
 *
 * §10 decided history stays **one table per workspace**, not per type: it is
 * append-only and never filtered per field, so splitting it would double the
 * catalog and the DDL lifecycle for no query benefit. This exists for the
 * symmetry legacy had (`data_history_<typeId>`) and is deliberately unused —
 * see `createTypeTable`, which does not create it.
 */
export function historyTableNameForType(typeId: string): string {
  assertTypeId(typeId);
  return `hst_${typeId}`;
}

/** How many relations the schema already holds, for the ceiling check. */
export async function relationCount(sql: Sql, schema: string): Promise<number> {
  const rows = await sql<{ total: number }[]>`
    SELECT count(*)::int AS total
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = ${schema} AND c.relkind IN ('r', 'i')
  `;
  return rows[0]?.total ?? 0;
}

/**
 * Create the table for one type, if it is not already there.
 *
 * The shape mirrors the shared `entries` table exactly, minus `type_id` — a
 * column whose only job was discriminating rows that now live apart. Keeping
 * the rest identical is what lets the data path move over without touching the
 * row shape.
 *
 * Indexes: the scope btree loses `type_id` (implied by the table) and the two
 * GINs carry over unchanged. Per-field expression indexes are NOT created here
 * — they are created on demand when a field is first filtered or sorted, which
 * is §10 Q1's "automatic for novices, controllable for technical users", and
 * they are what this whole change exists to make affordable.
 */
export function createTypeTableStatements(schema: string, typeId: string): string[] {
  const table = tableNameForType(typeId);
  return [
    `
    CREATE TABLE IF NOT EXISTS "${schema}"."${table}" (
      id text NOT NULL,
      workspace_id text NOT NULL,
      app_id text NOT NULL,
      parent_id text,
      data jsonb NOT NULL DEFAULT '{}',
      search tsvector GENERATED ALWAYS AS (jsonb_to_tsvector('simple', data, '["string"]')) STORED,
      i18n jsonb NOT NULL DEFAULT '{}',
      created_by text,
      updated_by text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (workspace_id, id)
    )
  `,
    `CREATE INDEX IF NOT EXISTS "${table}_scope" ON "${schema}"."${table}" (workspace_id, app_id, updated_at DESC)`,
    `CREATE INDEX IF NOT EXISTS "${table}_data" ON "${schema}"."${table}" USING gin (data jsonb_path_ops)`,
    `CREATE INDEX IF NOT EXISTS "${table}_search" ON "${schema}"."${table}" USING gin (search)`,
  ];
}

/**
 * Refuse before the DDL when the database has no room left.
 *
 * Separate from the statements so a caller creating a whole app's worth of
 * tables asks once rather than once per table, and so the check can run
 * outside the transaction that does the creating.
 */
export async function assertRelationBudget(sql: Sql, schema: string, adding = 1): Promise<void> {
  const used = await relationCount(sql, schema);
  if (used + adding > MAX_TYPE_TABLES_PER_DATABASE) {
    throw new Error(
      `this database is at its relation ceiling (${used}); the workspace needs its own`,
    );
  }
}

export async function createTypeTable(sql: Sql, schema: string, typeId: string): Promise<void> {
  await assertRelationBudget(sql, schema);
  for (const statement of createTypeTableStatements(schema, typeId)) {
    await sql.unsafe(statement);
  }
}

/** The statement that drops a type's table. See {@link dropTypeTable}. */
export function dropTypeTableStatement(schema: string, typeId: string): string {
  return `DROP TABLE IF EXISTS "${schema}"."${tableNameForType(typeId)}" CASCADE`;
}

/**
 * Drop a type's table.
 *
 * `CASCADE` because the per-field expression indexes hang off it, and dropping
 * a type is exactly the lifecycle problem legacy recorded as a TODO twice and
 * never solved (§2b) — the index has to go with the field, and the table has to
 * go with the type, or the catalog only grows.
 */
export async function dropTypeTable(sql: Sql, schema: string, typeId: string): Promise<void> {
  await sql.unsafe(dropTypeTableStatement(schema, typeId));
}
