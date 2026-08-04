import type { Sql } from "postgres";
import { dataDbForWorkspace } from "../../db/routing";
import type { FieldRow } from "./validate";

/**
 * B30 — sequential identifiers (legacy `globalIncr`/`numIncr`/`upIncr`).
 *
 * An identifier field with `sequence: true` numbers its records 1, 2, 3…
 * instead of the default timestamp+noise generation — the accounting-style
 * need (invoice numbers, membership ids) the random form cannot serve.
 * `prefix` and `pad` make the legacy pattern declarative: legacy inferred
 * "INV-0007 → INV-0008" from the previous value's shape (`numIncr`); here
 * prefix "INV-" + pad 4 states it.
 *
 * The counter lives in one small table per workspace schema, one row per
 * (field, scope), allocated with a single atomic upsert. This deliberately
 * fixes what the legacy max()+1 scan got wrong: two concurrent creates
 * cannot draw the same number, and deleting the highest record does not
 * re-issue its number. Like a Postgres sequence, a create that fails
 * *after* allocation leaves a gap rather than reusing the number — the
 * safe behaviour for anything audit-shaped.
 *
 * `perParent: true` scopes the counter to the record's parent (legacy's
 * *default* for sub-records; `globalIncr` was its opt-out): each parent's
 * sub-records number from 1 independently.
 */

const SEQUENTIAL_KINDS = new Set(["identicode", "identitext"]);

export interface SequentialConfig {
  prefix?: string;
  sequence?: boolean;
  /** First number handed out (default 1). Changing it later does not rewind. */
  start?: number;
  /** Zero-pad to this many digits: 3 → "007". */
  pad?: number;
  /** Count within the parent record instead of the whole table. */
  perParent?: boolean;
}

/** The fields this entry needs a sequence number allocated for. */
export function sequenceTargets(fields: FieldRow[], data: Record<string, unknown>): FieldRow[] {
  return fields.filter((field) => {
    if (!SEQUENTIAL_KINDS.has(field.kind)) return false;
    const config = (field.config ?? {}) as SequentialConfig;
    if (config.sequence !== true) return false;
    const value = data[field.id];
    return value === undefined || value === null || value === "";
  });
}

/** "INV-" + 7 + pad 3 → "INV-007". Pure so it can be tested without a database. */
export function formatSequential(config: SequentialConfig, value: number): string {
  const pad =
    typeof config.pad === "number" && Number.isFinite(config.pad)
      ? Math.min(Math.max(Math.trunc(config.pad), 0), 30)
      : 0;
  return `${config.prefix ?? ""}${String(value).padStart(pad, "0")}`;
}

/**
 * The counters table, created on first use in each workspace schema.
 *
 * Not counted against the relation budget: it is one fixed table per schema
 * (plus its primary-key index), not something that grows with types — and
 * refusing an entry *write* over a DDL budget meant for type creation would
 * be the wrong failure.
 */
const COUNTERS_DDL = (schema: string) => `
  CREATE TABLE IF NOT EXISTS "${schema}"."field_counters" (
    field_id text NOT NULL,
    scope text NOT NULL DEFAULT '',
    value bigint NOT NULL,
    PRIMARY KEY (field_id, scope)
  )
`;

const bootstrapped = new Set<string>();

/** Test hook: forget which schemas already have their counters table. */
export function forgetCounterTables(): void {
  bootstrapped.clear();
}

/**
 * Fill every empty sequential-identifier field on a new entry, mutating
 * `data` in place and returning it.
 *
 * Runs after `prepareEntryData` (whose `generateDefault` deliberately left
 * these fields empty) and before validation, so the allocated value goes
 * through the same unique/pattern checks as a typed-in one. A caller-supplied
 * value wins: supplying your own number skips allocation entirely, exactly
 * like overriding any other generated default.
 *
 * Resolves the workspace connection itself, *after* finding there is work —
 * the common case (no sequential fields) costs one array scan and nothing
 * else, and call sites stay one line.
 */
export async function applySequences(
  workspaceId: string,
  fields: FieldRow[],
  data: Record<string, unknown>,
  options: { parentId?: string | null } = {},
): Promise<Record<string, unknown>> {
  const targets = sequenceTargets(fields, data);
  if (targets.length === 0) return data;

  const { sql, schema } = await dataDbForWorkspace(workspaceId);
  if (!bootstrapped.has(schema)) {
    await sql.unsafe(COUNTERS_DDL(schema));
    bootstrapped.add(schema);
  }

  for (const field of targets) {
    const config = (field.config ?? {}) as SequentialConfig;
    const scope = config.perParent === true ? (options.parentId ?? "") : "";
    const start =
      typeof config.start === "number" && Number.isFinite(config.start)
        ? Math.trunc(config.start)
        : 1;
    // First allocation inserts `start`; every one after increments. Atomic:
    // concurrent creates serialise on the row and each gets its own number.
    const rows = await allocate(sql, schema, field.id, scope, start);
    const allocated = Number(rows[0]?.value ?? start);
    data[field.id] = formatSequential(config, allocated);
  }
  return data;
}

function allocate(sql: Sql, schema: string, fieldId: string, scope: string, start: number) {
  return sql<{ value: string }[]>`
    INSERT INTO ${sql(schema)}.field_counters (field_id, scope, value)
    VALUES (${fieldId}, ${scope}, ${start})
    ON CONFLICT (field_id, scope)
    DO UPDATE SET value = field_counters.value + 1
    RETURNING value
  `;
}

/** Field deleted → its counters are meaningless; drop the rows, keep the table. */
export async function dropSequenceCounters(workspaceId: string, fieldId: string): Promise<void> {
  const { sql, schema } = await dataDbForWorkspace(workspaceId);
  // The table may not exist yet in this schema; that is not an error.
  try {
    await sql`DELETE FROM ${sql(schema)}.field_counters WHERE field_id = ${fieldId}`;
  } catch {
    /* no counters table: nothing to drop */
  }
}
