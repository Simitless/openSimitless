import { sql, type SQL } from "drizzle-orm";

/**
 * Cursor pagination for the entry list.
 *
 * `OFFSET n` makes the database walk and discard n rows before returning
 * anything, so the cost of a page grows with how deep it is — and an index
 * does not help, because it removes the sort, not the walk.
 *
 * A cursor is meant to replace "skip 100,000 rows" with "start after this one",
 * so that a page costs the same at row 2,000,000 as at row 20.
 *
 * ## It does not do that yet, and the number that said otherwise was wrong
 *
 * This docblock used to report 209.5 ms → 0.1 ms from `bench:entries`. That
 * benchmark's "cursor" case was a hand-written `lower(data->>'name') > 'm'` —
 * one comparison against the indexed expression — not the predicate below.
 * Re-measured on 2M rows with the real one (docs/DESIGN-STORAGE.md §8):
 *
 *     sort, deep page (OFFSET 100000)   255.7 ms
 *     sort, same page by cursor         278.2 ms
 *
 * The predicate is an OR of branches, and Postgres promotes only a plain
 * comparison to an index condition, so this becomes a Filter: the scan starts
 * at the beginning of the index and discards every row before the cursor —
 * `OFFSET`'s walk, plus the cost of evaluating the OR on each discarded row.
 * A composite index does not change it; the shape of the predicate has to.
 *
 * What the cursor still buys, and why it is not being reverted: a page taken
 * this way cannot repeat or skip rows when writes land mid-walk, which an
 * offset cannot promise at any speed. §8 lists the three candidate fixes.
 *
 * ## Why the predicate is spelled out rather than using ROW comparison
 *
 * Postgres supports `ROW(a, b) < ROW(x, y)`, which would be tidier, but it
 * requires every key to sort the same direction and has no way to express
 * `NULLS LAST`. This list allows a per-key direction and every key is
 * `NULLS LAST` (a JSONB field is absent on plenty of rows), so the comparison
 * is written out lexicographically:
 *
 *     (k1 after v1)
 *     OR (k1 = v1 AND k2 after v2)
 *     OR (k1 = v1 AND k2 = v2 AND k3 after v3)
 *
 * where "after" and "=" both account for the key's direction and for nulls.
 *
 * ## Why values travel as text
 *
 * The sort expressions produce `numeric` and `text`, and the driver returns
 * `numeric` as a string to preserve precision. Rather than guess a JS type on
 * the way back in, a cursor carries every value as a string and each comparison
 * casts the parameter to the key's own SQL type. One rule, no driver-dependent
 * edges.
 */

/** The SQL type a sort expression produces, so the cursor can cast back to it. */
export type SortKeyType = "numeric" | "text" | "timestamptz";

export interface SortKey {
  /** The expression sorted on — byte-identical to the one in ORDER BY. */
  expr: SQL;
  /** 1 ascending, -1 descending. */
  dir: 1 | -1;
  type: SortKeyType;
  /**
   * Whether this expression can actually be null.
   *
   * A JSONB field is absent on plenty of rows, so a field sort is nullable and
   * has to say `NULLS LAST` and carry null branches in the predicate. The
   * tiebreakers are not: `updated_at` and `id` are `NOT NULL` columns, and
   * saying so is what lets the ordering match an index — see
   * {@link orderByFor}. Defaults to nullable, because that is the answer that
   * is merely slow rather than wrong.
   */
  nullable?: boolean;
}

/** Nulls need ordering and null-handling only where they can occur. */
const isNullable = (key: SortKey) => key.nullable !== false;

/**
 * The `ORDER BY` for a sort, spelled so an index can serve it.
 *
 * **`NULLS LAST` only where nulls are possible**, and that is not a detail.
 * Postgres's default for `DESC` is `NULLS FIRST`, so an index built
 * `(… updated_at DESC)` cannot satisfy `ORDER BY updated_at DESC NULLS LAST` —
 * the orderings genuinely differ, and the planner will not use the index even
 * when the column is `NOT NULL` and the two are indistinguishable in the data.
 * Every type's table carries an `(workspace_id, app_id, updated_at DESC)` index
 * for exactly this ordering, and the route asked for `DESC NULLS LAST`, so that
 * index went unused on the default list — a sequential scan and a top-N sort of
 * the whole table for every unsorted page. Measured on 500k rows: **75.0 ms
 * with `NULLS LAST`, 0.1 ms without it**, same rows, same order out.
 *
 * Lives here rather than in the route because the ORDER BY, the keyset
 * predicate and the index all have to describe one ordering; two of them
 * agreeing and the third not is the silent-scan failure this module keeps
 * running into.
 */
export function orderByFor(keys: SortKey[]): SQL[] {
  return keys.map((key) => {
    if (!isNullable(key)) return key.dir === -1 ? sql`${key.expr} DESC` : sql`${key.expr} ASC`;
    return key.dir === -1 ? sql`${key.expr} DESC NULLS LAST` : sql`${key.expr} ASC NULLS LAST`;
  });
}

/** A decoded cursor: one string (or null) per sort key, in order. */
export type CursorValues = (string | null)[];

/**
 * Encode the sort-key values of the last row on a page.
 *
 * Not signed, and it does not need to be: a cursor only names a position in an
 * ordering the caller is already allowed to read. Every access rule, filter and
 * scope lives in the WHERE clause the cursor is added to, so a forged cursor
 * moves the reader within their own result set and nowhere else.
 */
export function encodeCursor(values: CursorValues): string {
  return Buffer.from(JSON.stringify(values), "utf8").toString("base64url");
}

/**
 * Decode a cursor, or `null` if it is unreadable or does not match the sort.
 *
 * The key count has to match: a cursor taken under one sort order and replayed
 * under another would silently return the wrong slice of rows rather than
 * failing, which is the sort of bug that gets reported as "records are
 * missing" months later.
 */
export function decodeCursor(cursor: string, expectedKeys: number): CursorValues | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== expectedKeys) return null;
  if (!parsed.every((value) => value === null || typeof value === "string")) return null;
  return parsed as CursorValues;
}

/** `expr` compared against a cursor value, cast to the key's own type. */
function bound(key: SortKey, value: string, operator: SQL): SQL {
  const parameter =
    key.type === "numeric"
      ? sql`${value}::numeric`
      : key.type === "timestamptz"
        ? sql`${value}::timestamptz`
        : sql`${value}::text`;
  return sql`${key.expr} ${operator} ${parameter}`;
}

/** Rows strictly past `value` on this key, honouring direction and NULLS LAST. */
function strictlyAfter(key: SortKey, value: string | null): SQL {
  // A null key sorts last, so everything after it on this key is also null —
  // and among those the ordering is decided by the keys that follow.
  if (value === null) return sql`false`;
  const comparison = bound(key, value, key.dir === -1 ? sql`<` : sql`>`);
  // Nulls come after every non-null value in both directions, because a
  // nullable key is NULLS LAST. On a key that cannot be null the disjunct is
  // dead weight — and not free: an OR is what stops the planner turning this
  // into an index condition.
  if (!isNullable(key)) return comparison;
  return sql`(${comparison} OR ${key.expr} IS NULL)`;
}

/** Rows tied with `value` on this key, so the next key decides. */
function equalTo(key: SortKey, value: string | null): SQL {
  if (value === null) return sql`${key.expr} IS NULL`;
  return bound(key, value, sql`=`);
}

/**
 * A comparison every branch of the predicate implies, AND'ed alongside it so
 * the planner has something it can seek with.
 *
 * The lexicographic form is an `OR` of branches, and Postgres promotes only a
 * plain comparison against the indexed expression to an index condition — so
 * the predicate alone is a *filter*, and the scan starts at the beginning of
 * the index and discards every row before the cursor. That is the walk a
 * cursor exists to avoid, and measuring it is what found this: at 100,000 rows
 * deep the cursor cost 278.2 ms against the 255.7 ms `OFFSET` it replaces.
 *
 * Every branch either compares the first key strictly (`k1 > v1`) or ties it
 * (`k1 = v1`), so `k1 >= v1` holds in all of them and adding it changes no
 * result — it only gives the index a starting point. Measured on 500k rows,
 * field-sorted: 228.4 ms as a filter, **0.1 ms** with this bound, one row
 * discarded instead of 100,050.
 *
 * **Only for a key that cannot be null.** On a nullable key the bound would
 * also exclude the null-keyed rows that sort after every value, and rows
 * silently missing from a page is worse than a slow page. Those sorts keep the
 * filter until the two-phase walk that can page the null tail separately is
 * built (DESIGN-STORAGE.md §8).
 */
function seekBound(key: SortKey, value: string | null): SQL | undefined {
  if (value === null || isNullable(key)) return undefined;
  return bound(key, value, key.dir === -1 ? sql`<=` : sql`>=`);
}

/** The same bound, for a nullable key — safe only alongside {@link CursorPlan}'s tail. */
function unsafeSeekBound(key: SortKey, value: string): SQL {
  return bound(key, value, key.dir === -1 ? sql`<=` : sql`>=`);
}

/**
 * The condition selecting rows that come after the cursor position.
 *
 * The final key must be unique and never null — the entry id — or a page
 * boundary that lands between two identical rows will either repeat them or
 * skip them. The caller guarantees that by always appending id to the sort.
 */
export function keysetCondition(keys: SortKey[], values: CursorValues): SQL | undefined {
  if (keys.length === 0 || keys.length !== values.length) return undefined;
  const branches: SQL[] = [];
  for (let index = 0; index < keys.length; index++) {
    const ties = keys.slice(0, index).map((key, earlier) => equalTo(key, values[earlier] ?? null));
    const after = strictlyAfter(keys[index]!, values[index] ?? null);
    branches.push(ties.length === 0 ? after : sql`(${sql.join([...ties, after], sql` AND `)})`);
  }
  const predicate = sql`(${sql.join(branches, sql` OR `)})`;
  // Redundant by construction, and the whole difference between a seek and a
  // walk. See {@link seekBound}.
  const seek = seekBound(keys[0]!, values[0] ?? null);
  return seek ? sql`(${seek} AND ${predicate})` : predicate;
}

/**
 * How to fetch the page after a cursor — in one query, or two.
 *
 * A nullable leading key splits the ordering into two blocks: every row that
 * has a value, in order, and then every row that does not (`NULLS LAST`). The
 * bound that makes a scan seek — `k1 >= v1` — is exactly what cannot be said
 * about the second block, because a null compares to nothing. Adding it would
 * make the page fast and silently drop every null-keyed row; leaving it off
 * makes the predicate an `OR` the planner will not turn into an index
 * condition, so the scan starts at the beginning of the index and discards
 * every row before the cursor (measured: 269.6 ms at 2M rows, against the
 * 251.1 ms `OFFSET` it replaces).
 *
 * Neither, then. The two blocks are two queries: seek through the non-null
 * one, and when it runs out, page the null tail on its own. Both are index
 * conditions — `k1 >= v1` and `k1 IS NULL` — and each is measured at 0.1 ms
 * where the single-query form took 228.4 ms (DESIGN-STORAGE.md §8).
 *
 * The tail needs no predicate beyond `IS NULL`: the cursor is in the non-null
 * block, so *every* null-keyed row sorts after it and none has been returned
 * yet. Once the walk crosses into the tail, the cursor's own leading value is
 * null, this returns a single query again, and the ordinary lexicographic
 * predicate pages through the tail on the tiebreakers.
 */
export interface CursorPlan {
  /**
   * One predicate covering every row after the cursor, tail included.
   *
   * Correct but not seekable when the leading key is nullable. For callers that
   * take a single `WHERE` and do not paginate — the id list and the bounded
   * count — where splitting into two queries would change what they answer.
   */
  inclusive: SQL;
  /** Rows after the cursor inside the leading key's non-null block. Seekable. */
  primary: SQL;
  /** The null tail, when the cursor is still in the non-null block. */
  tail?: SQL;
}

export function cursorPlan(keys: SortKey[], values: CursorValues): CursorPlan | undefined {
  const inclusive = keysetCondition(keys, values);
  if (!inclusive) return undefined;
  const first = keys[0]!;
  const value = values[0] ?? null;
  // A non-nullable leading key already seeks (`keysetCondition` adds the
  // bound), and a null leading value means the walk is inside the tail
  // already — where `k1 IS NULL` is itself an index condition.
  if (!isNullable(first) || value === null) return { inclusive, primary: inclusive };
  return {
    inclusive,
    primary: sql`(${unsafeSeekBound(first, value)} AND ${inclusive})`,
    tail: sql`${first.expr} IS NULL`,
  };
}
