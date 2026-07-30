import { sql, type SQL } from "drizzle-orm";
import { storageKeyOf } from "./storageEncoding";
import type { FieldRow } from "./validate";

/**
 * The SQL expressions that reach into a record's `data`, in one place.
 *
 * There are exactly three, and every one of them is written **twice** in a
 * working system: once by the query (a filter, a sort) and once by the index
 * built to serve it. Postgres matches an expression index to a query by
 * comparing the parsed expressions, so the two spellings have to agree
 * exactly — and when they do not, nothing fails. The index is simply never
 * used, the query silently falls back to a sequential scan, and the only
 * symptom is that the 410 ms → 0.0 ms in DESIGN-STORAGE.md §2 does not happen.
 *
 * That is the same class of silent divergence `storageKeyOf` exists to prevent
 * between readers and writers, and it gets the same treatment: one definition,
 * imported by both sides, so they cannot drift.
 */

/**
 * Field kinds whose JSONB value sorts and compares numerically.
 *
 * Lives here rather than in the entries route because the index builder needs
 * the same answer: a numeric field gets ONE index (the guarded expression below
 * serves filtering and sorting alike), a text field needs two.
 */
export const NUMERIC_SORT_KINDS = new Set([
  "number",
  "money",
  "rating",
  "slider",
  "duration",
  "voting",
  "cumulvote",
  "order",
]);

/**
 * A storage key spelled as a SQL **literal**, never a bind parameter.
 *
 * This is the difference between an index that works and one that exists.
 * `` sql`data->>${key}` `` sends `data->>$1`, and an expression index is on
 * `data->>'a'` — matching the two requires the planner to know what `$1` is,
 * which it does in a *custom* plan and does not in a *generic* one. Postgres
 * moves a prepared statement onto a generic plan at its sixth execution, and a
 * list route is exactly the query that runs a sixth time.
 *
 * Measured (DESIGN-STORAGE.md §2, `bench:entries`): forced onto generic plans,
 * every one of the benchmark's twelve query cases sequential-scanned, and the
 * `eq` that runs in 0.0 ms took 232.6 ms. Nothing was broken in production, and
 * the only reason was a driver default — drizzle's postgres-js session sends
 * everything through `client.unsafe(text, params)`, and postgres.js `unsafe`
 * defaults to `prepare: false`. Enabling prepared statements, or moving to a
 * driver that prepares by default, would have silently undone the whole of §5:
 * indexes that exist, report ready, and are never used.
 *
 * A literal cannot drift that way. The key is checked rather than trusted
 * because the result goes into SQL text — every key is either issued by
 * `issueStorageKey` (`a`, `b`, … `aa`) or, for a field that predates one, the
 * field's own TypeID, and nothing else can reach here.
 *
 * `fieldIndexes.ts` already did exactly this for DDL, under the same guard,
 * because an index expression cannot take a parameter at all. Now the query and
 * the index are built from one spelling instead of two that have to be kept
 * equivalent.
 */
export function keyLiteral(key: string): SQL {
  if (!/^[a-z]{1,8}$/.test(key) && !/^typ_[a-z0-9]{1,50}$/.test(key)) {
    throw new Error(`refusing to inline "${key}" into SQL`);
  }
  return sql.raw(`'${key}'`);
}

/** The raw text of a field's value: what equality, ranges and ILIKE compare. */
export function textExpr(field: Pick<FieldRow, "id" | "storageKey">): SQL {
  return sql`data->>${keyLiteral(storageKeyOf(field))}`;
}

/**
 * The numeric reading of a JSONB field, or NULL when the stored text is not a
 * number.
 *
 * A bare `(data->>'x')::numeric` throws `invalid input syntax for type numeric`
 * the moment *any* row in the scanned set holds a non-numeric string — an empty
 * string is enough — and that error surfaces as a 500 on an ordinary filter
 * request. Non-numeric rows become NULL here, so they fail the comparison
 * instead of failing the request.
 *
 * DESIGN-STORAGE.md §5 carries the same constraint over to indexes, from the
 * other direction: the bare cast refuses to **build** an index at all if any row
 * holds a non-numeric string. So the guarded form is not merely safer, it is the
 * only one that can be indexed — and using it for filters, sorts and the index
 * means a single index serves all three.
 */
export function numericExpr(rawKey: string): SQL {
  const key = keyLiteral(rawKey);
  // `\\.` is deliberate. In a JS template literal `\.` is not an escape
  // sequence, so it collapses to a bare `.` — which in a regex matches ANY
  // character. That is how this guard shipped, and it made the guard admit
  // exactly what it exists to reject: `1x5` matches `[0-9]*.?[0-9]+`, reaches
  // the cast, and raises `invalid input syntax for type numeric` — the 500 the
  // CASE was written to prevent. Reachable through an ordinary request, since
  // whether a comparison is numeric is decided by the submitted value's JSON
  // type, so filtering a TEXT field with a number casts that column.
  return sql`CASE WHEN (data->>${key}) ~ '^-?[0-9]*\\.?[0-9]+([eE][+-]?[0-9]+)?$' THEN (data->>${key})::numeric ELSE NULL END`;
}

/**
 * What `ORDER BY` sorts a field on: numerically when the kind is numeric,
 * case-insensitively otherwise.
 *
 * The cursor's keyset predicate compares this same expression, which is why the
 * entries route builds its sort keys from here rather than inline — a keyset
 * predicate that is not byte-identical to the ordering it pages through returns
 * a plausible but wrong slice.
 */
export function sortExpr(field: Pick<FieldRow, "id" | "storageKey" | "kind">): SQL {
  const key = storageKeyOf(field);
  return NUMERIC_SORT_KINDS.has(field.kind)
    ? numericExpr(key)
    : sql`lower(data->>${keyLiteral(key)})`;
}

/** Whether this field's values sort and compare as numbers. */
export function isNumericField(field: Pick<FieldRow, "kind">): boolean {
  return NUMERIC_SORT_KINDS.has(field.kind);
}
