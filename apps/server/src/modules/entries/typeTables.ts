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
 * The relation budget for one workspace's schema.
 *
 * **Named for what it does, which is not what it used to say.** This was
 * `MAX_TYPE_TABLES_PER_DATABASE`, and §6 and §10 Q4 both describe it as a
 * per-database ceiling — but it has only ever been checked against
 * `relationCount(sql, schema)`, which filters on one `nspname`. A database
 * holding fifty workspaces of 9,000 relations each passed it untouched. §10
 * recorded that as consequence 2 of the ceiling measurement; this is the half
 * that makes the name match the check.
 *
 * There is deliberately **no per-database ceiling beside it**. §10 measured a
 * database to 56,000 relations — four times what had been tried — and found
 * `pg_catalog` at 187 MB, a 5.2 s schema dump and a 40 ms autovacuum scan:
 * linear and mild, with nothing to put a refusal in front of. The hard wall
 * nearby is the lock table, and it is per *transaction* (2,502 tables), which
 * no path in this codebase approaches — migrations run one schema per
 * transaction, the reaper drops one workspace at a time, backups are per
 * workspace.
 *
 * The number itself is unchanged at 10,000 and is still operational headroom
 * rather than a measured cliff — §3B's `DROP SCHEMA … CASCADE` wall was the
 * thing it appeared to protect against, and batched dropping removed that
 * (see `dropWorkspaceSchema`). What changed underneath it is the *count*: now
 * that `relationCount` charges for the TOAST pair as the lock manager does, a
 * type costs seven relations rather than five, so the same 10,000 admits
 * **~1,428 types per workspace** where it used to admit 2,000. That is a
 * tightening, deliberately, because seven is what a type actually costs; the
 * budget is one constant away if it should be spent differently.
 */
export const MAX_RELATIONS_PER_WORKSPACE_SCHEMA = 10_000;

/**
 * What one type costs the catalog: the table, its primary-key index, the three
 * indexes `createTypeTableStatements` builds, and the TOAST table and index its
 * `jsonb` columns get.
 *
 * Per-field expression indexes are on top of this and are not predictable in
 * advance (§5 creates them on demand), which is fine — they are counted by
 * `relationCount` once they exist. This constant is only for reserving space
 * *before* the DDL runs.
 */
export const RELATIONS_PER_TYPE = 7;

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

/**
 * How many relations the schema already holds, for the ceiling check.
 *
 * **Including the TOAST pair, which does not live in the schema.** A table with
 * `jsonb` and `tsvector` columns gets a TOAST table and an index on it, and
 * both live in `pg_toast` — so a query filtered on `nspname = <schema>` cannot
 * see them, and this one under-reported every type by two relations. §10
 * measured the difference and `dropWorkspaceSchema` depends on it: the lock
 * manager charges for TOAST relations like any other, which is why a schema of
 * 1,000 types could not be dropped in one statement while the count said it
 * held only 5,000 relations.
 *
 * Measured on Postgres 16, ten types created by `createTypeTable`: 50
 * relations in the schema, plus 10 TOAST tables and 10 TOAST indexes — five
 * counted where seven are charged.
 *
 * Counting them here makes the budget mean the same thing as the constraint it
 * exists to stay under. It does not need a `relkind` filter of its own: a TOAST
 * table is `relkind = 't'` and its index `'i'`, and reaching them through
 * `reltoastrelid` already restricts both to tables in this schema.
 */
export async function relationCount(sql: Sql, schema: string): Promise<number> {
  const rows = await sql<{ total: number }[]>`
    SELECT (
      (SELECT count(*)
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = ${schema} AND c.relkind IN ('r', 'i'))
      +
      (SELECT count(*)
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = ${schema} AND c.reltoastrelid <> 0)
      +
      (SELECT count(*)
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN pg_index i ON i.indrelid = c.reltoastrelid
        WHERE n.nspname = ${schema})
    )::int AS total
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
 *
 * `search` concatenates the vectors of `data` AND `i18n` (M58 P2): a record
 * whose French title is the only place a word appears must still be findable
 * by it. One combined vector rather than a second column + second index
 * because every consumer wants "match anywhere" — nothing searches only
 * translations — and the `simple` config is already language-agnostic, so
 * there is no per-language stemming to keep apart. Existing tables are
 * rebuilt to this expression by data migration 0038.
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
      search tsvector GENERATED ALWAYS AS (
        jsonb_to_tsvector('simple', data, '["string"]')
        || jsonb_to_tsvector('simple', i18n, '["string"]')
      ) STORED,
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
 * Refuse before the DDL when the workspace's schema has no room left.
 *
 * Separate from the statements so a caller creating a whole app's worth of
 * tables asks once rather than once per table, and so the check can run
 * outside the transaction that does the creating.
 *
 * `adding` is counted in relations the same way the budget is, so a caller
 * passing a number of *tables* would under-reserve by the six other relations
 * each one brings. {@link RELATIONS_PER_TYPE} converts.
 */
export async function assertRelationBudget(sql: Sql, schema: string, adding = 1): Promise<void> {
  const used = await relationCount(sql, schema);
  if (used + adding > MAX_RELATIONS_PER_WORKSPACE_SCHEMA) {
    throw new Error(
      `this workspace is at its relation ceiling (${used} of ${MAX_RELATIONS_PER_WORKSPACE_SCHEMA}); it needs its own database`,
    );
  }
}

export async function createTypeTable(sql: Sql, schema: string, typeId: string): Promise<void> {
  await assertRelationBudget(sql, schema, RELATIONS_PER_TYPE);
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
