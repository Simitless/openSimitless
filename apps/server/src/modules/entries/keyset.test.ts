import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { decodeCursor, encodeCursor, keysetCondition, type SortKey } from "./keyset";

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
function sqlOf(fragment: ReturnType<typeof keysetCondition>): string {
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
