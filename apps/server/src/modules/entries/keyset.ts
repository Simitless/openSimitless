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
  /** 1 ascending, -1 descending. Nulls always sort last, as in the ORDER BY. */
  dir: 1 | -1;
  type: SortKeyType;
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
  // Nulls come after every non-null value in both directions, because every
  // key is NULLS LAST.
  return sql`(${comparison} OR ${key.expr} IS NULL)`;
}

/** Rows tied with `value` on this key, so the next key decides. */
function equalTo(key: SortKey, value: string | null): SQL {
  if (value === null) return sql`${key.expr} IS NULL`;
  return bound(key, value, sql`=`);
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
  return sql`(${sql.join(branches, sql` OR `)})`;
}
