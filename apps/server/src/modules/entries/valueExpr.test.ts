import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { isNumericField, numericExpr, sortExpr, textExpr } from "./valueExpr";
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
