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
 * The boolean reading of a JSONB field, or NULL when the stored value is not
 * one.
 *
 * Guarded for the same reason as {@link numericExpr}, and it was reachable the
 * same way: whether a comparison is boolean is decided by the *submitted*
 * value's JSON type, so `{"op":"eq","value":true}` against a text column
 * compiled to a bare `(data->'x')::boolean`, and Postgres answers a jsonb
 * string with `cannot cast jsonb string to type boolean` — a 500 on an
 * ordinary filter request. A non-boolean now reads as NULL and fails the
 * comparison instead of failing the request.
 */
export function booleanExpr(rawKey: string): SQL {
  const key = keyLiteral(rawKey);
  return sql`CASE WHEN jsonb_typeof(data->${key}) = 'boolean' THEN (data->${key})::boolean ELSE NULL END`;
}

/** Whether the record carries this key at all — what empty/notEmpty ask first. */
export function presentExpr(rawKey: string): SQL {
  return sql`(data ? ${keyLiteral(rawKey)})`;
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

/**
 * The stored `datetime` shape, as a SQL-side regex. Mirrors `INSTANT_PATTERN`.
 *
 * `[.]` rather than `\.` on purpose. Escaping a dot through a JS template
 * literal *and* a SQL string literal is the bug this file already carries a
 * paragraph about — `numericExpr` shipped with the dot unescaped, so its guard
 * admitted the very input it existed to reject. A character class means the
 * same thing to the regex engine and survives both layers unchanged.
 */
const INSTANT_SQL_RE = "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$";

/** A stored `date`: a day with no time, the same one for every reader. */
const DAY_SQL_RE = "^[0-9]{4}-[0-9]{2}-[0-9]{2}$";

/** How far a datetime is rounded down before it becomes a group. */
export type DateBucket = "day" | "month" | "year";

const BUCKET_FORMAT: Record<DateBucket, string> = {
  day: "YYYY-MM-DD",
  month: "YYYY-MM",
  year: "YYYY",
};

/**
 * B35 P3 — the calendar bucket a stored instant falls in, read in `zone`.
 *
 * Grouping a `datetime` used to group by the raw stored string, which is a
 * distinct value per *millisecond*: a hundred meetings produced a hundred
 * buckets of one, and the chart was a picket fence. That was true before B35
 * too (the naive form was distinct per minute), so this is a long-standing
 * weakness rather than something instants introduced — but instants are what
 * make it fixable, because there is now a well-defined moment to round down.
 *
 * Which day an instant belongs to depends on where you are, so the truncation
 * happens *after* converting into the zone — `AT TIME ZONE` on a `timestamptz`
 * yields the local reading, and `to_char` then keeps only the part that names
 * the bucket.
 *
 * Guarded like `numericExpr`, and for the same reason: a bare
 * `(data->>'x')::timestamptz` throws the moment any row in the scanned set
 * holds something that is not an instant — an empty string is enough — and
 * that surfaces as a 500 on an ordinary dashboard load. What is neither an
 * instant nor a day becomes NULL and falls into the "—" bucket instead of
 * failing the request.
 *
 * A `date` is a day everywhere (B172), so it is cut and never converted. It
 * used to be read as "not an instant": every invoice of a plain date field was
 * in the "—" bucket of a pivot by month, with nothing on screen saying so.
 */
export function dateBucketExpr(rawKey: string, zone: string, bucket: DateBucket): SQL {
  const key = keyLiteral(rawKey);
  // The regex, zone and format ride as bound parameters. `numericExpr` inlines
  // its regex because an expression index is built on that exact text and a
  // parameter would stop the index matching; nothing indexes a group-by
  // bucket, so binding is both safe and the safer default.
  return sql`CASE WHEN (data->>${key}) ~ ${INSTANT_SQL_RE} THEN to_char((data->>${key})::timestamptz AT TIME ZONE ${zone}, ${BUCKET_FORMAT[bucket]}) WHEN (data->>${key}) ~ ${DAY_SQL_RE} THEN left(data->>${key}, ${BUCKET_FORMAT[bucket].length}::int) ELSE NULL END`;
}

/**
 * One half of a `startend` span, as comparable text.
 *
 * A span is stored as `{start, end}`, so `data->>key` is the JSON object's
 * text — comparing *that* to a date is meaningless, which is why `startend`
 * declared no comparison operators at all until now. Reaching one level in
 * gives the same fixed-width instant a scalar `datetime` holds, and the same
 * text comparison then works on it.
 */
export function spanPartExpr(rawKey: string, part: "start" | "end"): SQL {
  // The part is inlined rather than bound. It comes from this union type and
  // never from a request, so there is nothing to inject — and the alternative
  // puts two constant strings into the parameter list of every span filter,
  // where they sit between the bounds that actually vary and make the query
  // harder to read in a log than it needs to be.
  return sql`data->${keyLiteral(rawKey)}->>${sql.raw(`'${part}'`)}`;
}
