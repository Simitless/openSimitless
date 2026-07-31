import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  cursorPlan,
  decodeCursor,
  encodeCursor,
  keysetCondition,
  orderByFor,
  type SortKey,
} from "./keyset";

const key = (name: string, dir: 1 | -1, type: SortKey["type"] = "text"): SortKey => ({
  expr: sql.raw(name),
  dir,
  type,
});

/**
 * The generated SQL, rendered by the same dialect that will run it.
 *
 * Walking `queryChunks` by hand looks simpler and is wrong — the fragments
 * nest, so a hand-walk silently flattens to punctuation and every assertion
 * below passes against an empty string.
 */
const dialect = new PgDialect();
function sqlOf(fragment: ReturnType<typeof keysetCondition> | undefined): string {
  if (!fragment) return "";
  return dialect.sqlToQuery(fragment).sql.replaceAll(/\s+/g, " ").trim();
}

describe("cursor encoding", () => {
  it("round-trips values, nulls included", () => {
    const values = ["abc", null, "2026-07-28T10:00:00.000Z"];
    expect(decodeCursor(encodeCursor(values), 3)).toEqual(values);
  });

  it("refuses a cursor whose key count does not match the sort", () => {
    // The bug this prevents is quiet: a cursor taken while sorted by name and
    // replayed while sorted by date would return a plausible wrong slice, and
    // surface months later as "records are missing".
    expect(decodeCursor(encodeCursor(["a", "b"]), 3)).toBeNull();
  });

  it("refuses anything that is not a list of strings and nulls", () => {
    expect(decodeCursor("not base64 at all!!", 1)).toBeNull();
    expect(decodeCursor(Buffer.from('{"a":1}').toString("base64url"), 1)).toBeNull();
    expect(decodeCursor(Buffer.from("[1,2]").toString("base64url"), 2)).toBeNull();
  });
});

describe("the keyset predicate", () => {
  it("compares a single ascending key, treating nulls as last", () => {
    const clause = sqlOf(keysetCondition([key("name", 1)], ["m"]));
    // Past "m" means greater — or null, since nulls sort after every value.
    expect(clause).toContain("name > ");
    expect(clause).toContain("name IS NULL");
  });

  it("reverses the comparison for a descending key", () => {
    const clause = sqlOf(keysetCondition([key("name", -1)], ["m"]));
    expect(clause).toContain("name < ");
    expect(clause).toContain("name IS NULL");
  });

  it("expands lexicographically, so a tie is broken by the next key", () => {
    const clause = sqlOf(keysetCondition([key("a", 1), key("b", -1)], ["x", "y"]));
    // Two branches: past a, or tied on a and past b.
    expect(clause).toContain("a > ");
    expect(clause).toContain("a = ");
    expect(clause).toContain("b < ");
    expect(clause.indexOf("a = ")).toBeLessThan(clause.indexOf("b < "));
  });

  it("casts each parameter to the key's own type", () => {
    // The sort expressions produce numeric and text, and the driver hands
    // numerics back as strings; casting at the comparison keeps one rule
    // instead of a type guess per driver version.
    const clause = sqlOf(
      keysetCondition(
        [key("price", 1, "numeric"), key("seen", -1, "timestamptz"), key("id", -1)],
        ["10.5", "2026-07-28T00:00:00.000Z", "ent_1"],
      ),
    );
    expect(clause).toContain("::numeric");
    expect(clause).toContain("::timestamptz");
    expect(clause).toContain("::text");
  });

  it("has no rows after a null key, because null already sorts last", () => {
    // Nothing follows a null on that key; the keys after it decide the order
    // among the nulls, which is what the tie branches are for.
    const clause = sqlOf(keysetCondition([key("name", 1), key("id", -1)], [null, "ent_5"]));
    expect(clause).toContain("false");
    // Tied on a null name, so the id decides.
    expect(clause).toContain("name IS NULL");
    expect(clause).toContain("id < ");
  });

  it("returns nothing when the cursor does not line up with the keys", () => {
    expect(keysetCondition([key("a", 1)], [])).toBeUndefined();
    expect(keysetCondition([], [])).toBeUndefined();
  });
});

describe("keys that cannot be null", () => {
  const notNull = (name: string, dir: 1 | -1, type: SortKey["type"] = "text"): SortKey => ({
    expr: sql.raw(name),
    dir,
    type,
    nullable: false,
  });

  it("drops the null branches, which can never match", () => {
    const clause = sqlOf(keysetCondition([notNull("updated_at", -1, "timestamptz")], ["t"]));
    expect(clause).toContain("updated_at < ");
    expect(clause).not.toContain("IS NULL");
  });

  it("adds the bound every branch already implies, so the scan can seek", () => {
    // Without it the predicate is an OR, which Postgres will not turn into an
    // index condition — the scan starts at the beginning of the index and
    // discards every row before the cursor, which is the walk the cursor is
    // supposed to replace. Measured on 500k rows: 75.0 ms → 0.1 ms.
    const clause = sqlOf(
      keysetCondition(
        [notNull("updated_at", -1, "timestamptz"), notNull("id", -1)],
        ["2026-07-28T00:00:00.000Z", "ent_5"],
      ),
    );
    expect(clause).toContain("updated_at <= ");
    expect(clause.indexOf("updated_at <= ")).toBeLessThan(clause.indexOf("updated_at < "));
  });

  it("never adds that bound to a nullable key", () => {
    // It would exclude the null-keyed rows that sort after every value, and a
    // page quietly missing rows is worse than a slow page.
    const clause = sqlOf(keysetCondition([key("name", 1), notNull("id", -1)], ["m", "ent_5"]));
    expect(clause).not.toContain("name >= ");
    expect(clause).toContain("name IS NULL");
  });
});

describe("the cursor plan", () => {
  const notNull = (name: string, dir: 1 | -1, type: SortKey["type"] = "text"): SortKey => ({
    expr: sql.raw(name),
    dir,
    type,
    nullable: false,
  });

  it("is one query when the leading key cannot be null", () => {
    const plan = cursorPlan(
      [notNull("updated_at", -1, "timestamptz"), notNull("id", -1)],
      ["2026-07-28T00:00:00.000Z", "ent_5"],
    );
    expect(plan?.tail).toBeUndefined();
    expect(sqlOf(plan?.primary)).toBe(sqlOf(plan?.inclusive));
  });

  it("splits a nullable leading key into a seekable block and its null tail", () => {
    const plan = cursorPlan([key("name", 1), notNull("id", -1)], ["m", "ent_5"]);
    // The bound is what makes the first query a seek; it also excludes every
    // null-keyed row, which is exactly why the tail is a second query.
    expect(sqlOf(plan?.primary)).toContain("name >= ");
    expect(sqlOf(plan?.tail)).toBe("name IS NULL");
    // The inclusive form keeps the nulls in one predicate, for the callers that
    // cannot run two queries.
    expect(sqlOf(plan?.inclusive)).not.toContain("name >= ");
    expect(sqlOf(plan?.inclusive)).toContain("name IS NULL");
  });

  it("reverses the bound for a descending nullable key", () => {
    // Nulls sort last in both directions, so the tail is unchanged and only the
    // comparison flips.
    const plan = cursorPlan([key("name", -1), notNull("id", -1)], ["m", "ent_5"]);
    expect(sqlOf(plan?.primary)).toContain("name <= ");
    expect(sqlOf(plan?.tail)).toBe("name IS NULL");
  });

  it("is one query again once the walk is inside the tail", () => {
    // A null leading value means every remaining row has a null key, and
    // `IS NULL` is an index condition on its own — there is nothing to split.
    const plan = cursorPlan([key("name", 1), notNull("id", -1)], [null, "ent_5"]);
    expect(plan?.tail).toBeUndefined();
    expect(sqlOf(plan?.primary)).toContain("name IS NULL");
  });

  it("returns nothing when the cursor does not line up with the keys", () => {
    expect(cursorPlan([key("a", 1)], [])).toBeUndefined();
  });
});

describe("the ORDER BY", () => {
  it("says NULLS LAST only where a null is possible", () => {
    // Postgres's default for DESC is NULLS FIRST, so `DESC NULLS LAST` is a
    // different ordering from the `(… updated_at DESC)` index every type's
    // table carries — and the planner will not use the index for it, even
    // though the column is NOT NULL and the two can only produce the same
    // rows. That mismatch cost the default list a sequential scan and a
    // top-N sort of the whole table.
    const rendered = orderByFor([
      key("name", 1),
      { expr: sql.raw("updated_at"), dir: -1, type: "timestamptz", nullable: false },
    ]).map((fragment) => dialect.sqlToQuery(fragment).sql.trim());
    expect(rendered[0]).toBe("name ASC NULLS LAST");
    expect(rendered[1]).toBe("updated_at DESC");
  });
});
