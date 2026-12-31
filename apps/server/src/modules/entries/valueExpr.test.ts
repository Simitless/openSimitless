import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { dateBucketExpr, isNumericField, numericExpr, sortExpr, textExpr } from "./valueExpr";
import type { FieldRow } from "./validate";

const dialect = new PgDialect();
const render = (expression: ReturnType<typeof textExpr>) => dialect.sqlToQuery(expression).sql;
const field = (kind: string, storageKey: string | null = "a"): FieldRow => ({
  id: "typ_01kym9wg83ewntrgwz5vhydrfz",
  kind,
  name: "F",
  config: {},
  storageKey,
});

describe("the numeric guard", () => {
  /**
   * The guard exists so a non-numeric value becomes NULL instead of reaching
   * the cast. It shipped with the dot UNESCAPED — `\.` is not an escape
   * sequence in a JS template literal, so it collapsed to `.`, which matches
   * any character. `1x5` then satisfied the regex, reached `::numeric`, and
   * raised the 500 the CASE was written to prevent.
   */
  it("escapes the decimal point, so the dot is a dot and not 'any character'", () => {
    expect(render(numericExpr("a"))).toContain("[0-9]*\\.?[0-9]+");
  });

  it("rejects what it is meant to reject", () => {
    // The same regex, evaluated here rather than in Postgres.
    const guard = /^-?[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?$/;
    for (const numeric of ["42", "-3", "1.5", "-.5", "2e10", "1E-4"]) {
      expect(guard.test(numeric), numeric).toBe(true);
    }
    for (const notNumeric of ["1x5", "", "abc", "1 5", "--1"]) {
      expect(guard.test(notNumeric), notNumeric).toBe(false);
    }
  });
});

describe("one definition, used by query and index alike", () => {
  it("sorts a numeric field on the same expression a numeric filter compares", () => {
    // This is what lets ONE index serve filtering and sorting on a number
    // (DESIGN-STORAGE.md §5). If these two ever diverge the index is silently
    // used for only one of them.
    expect(render(sortExpr(field("number")))).toBe(render(numericExpr("a")));
  });

  it("sorts a text field case-insensitively, which a filter does not", () => {
    // Genuinely different expressions, hence two indexes for a text field.
    expect(render(sortExpr(field("text")))).toBe("lower(data->>'a')");
    expect(render(textExpr(field("text")))).toBe("data->>'a'");
  });

  it("spells the key as a literal, never as a bind parameter", () => {
    // `data->>$1` cannot be matched to an index on `data->>'a'` unless the
    // planner knows what `$1` is — true of a custom plan, false of a generic
    // one, and Postgres switches at the sixth execution of a prepared
    // statement. Measured: forced onto generic plans every benchmark case
    // sequential-scanned (DESIGN-STORAGE.md §2). The literal cannot drift.
    for (const expression of [
      textExpr(field("text")),
      sortExpr(field("text")),
      sortExpr(field("number")),
      numericExpr("a"),
    ]) {
      expect(dialect.sqlToQuery(expression).params).toEqual([]);
    }
  });

  it("falls back to the field id when no storage key has been issued", () => {
    // Mid-backfill rows are keyed by field id; storageKeyOf handles it, and the
    // expression has to follow or the index would name a key nothing uses.
    expect(render(textExpr(field("text", null)))).toBe("data->>'typ_01kym9wg83ewntrgwz5vhydrfz'");
  });

  it("refuses to inline anything that is not a key", () => {
    // The result goes into SQL text, so it is checked rather than trusted —
    // the same rule table and schema names follow.
    for (const bad of ["a'; DROP TABLE entries; --", "A", "", "a b", "aaaaaaaaa"]) {
      expect(() => textExpr({ id: bad, storageKey: bad }), bad).toThrow(/refusing to inline/);
    }
  });

  it("knows which kinds are numeric", () => {
    expect(isNumericField(field("money"))).toBe(true);
    expect(isNumericField(field("text"))).toBe(false);
  });
});

/**
 * B35 P3 — grouping a datetime by a calendar bucket.
 *
 * The guard is the same shape `numericExpr` carries and exists for the same
 * reason: a bare `(data->>'x')::timestamptz` throws the moment any row in the
 * scanned set holds something that is not an instant, and an empty string is
 * enough. On a dashboard that surfaces as a 500 rather than an empty bar.
 */
describe("the date bucket", () => {
  const render = (bucket: Parameters<typeof dateBucketExpr>[2]) =>
    dialect.sqlToQuery(dateBucketExpr("a", "Europe/Paris", bucket));

  it("guards the cast, so a dirty row becomes NULL rather than a 500", () => {
    const { sql } = render("day");
    expect(sql).toContain("CASE WHEN");
    expect(sql).toContain("ELSE NULL END");
  });

  it("escapes the dot as a character class, not a backslash", () => {
    // `\.` through a JS template AND a SQL string literal is how numericExpr
    // shipped a guard that admitted what it existed to reject. `[.]` survives
    // both layers meaning the same thing.
    const { params } = render("day");
    expect(params[0]).toContain("[.]");
    expect(params[0]).not.toContain("\\");
  });

  it("truncates in the zone, after converting into it", () => {
    // The order is the whole point: convert, then truncate. Truncating the
    // instant first would give UTC's day to everybody.
    const { sql, params } = render("day");
    expect(sql).toContain("AT TIME ZONE");
    expect(params).toContain("Europe/Paris");
    expect(params).toContain("YYYY-MM-DD");
  });

  it("cuts a plain day without converting it", () => {
    const { sql, params } = render("month");
    expect(sql).toMatch(/WHEN .* THEN left\(data->>'a', \$\d+::int\) ELSE NULL END$/);
    expect(params.at(-1)).toBe("YYYY-MM".length);
  });

  it("carries a format per granularity", () => {
    expect(render("month").params).toContain("YYYY-MM");
    expect(render("year").params).toContain("YYYY");
  });
});
