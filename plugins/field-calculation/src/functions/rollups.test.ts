import { describe, expect, it } from "vitest";
import { evaluateFormula } from "../evaluator";

/**
 * These exercise the shape rollups actually meet in production: a list of
 * VALUES, which is what `backlinks("relFieldId","fieldId")` and `refs(…)`
 * return. The `ctx` form below is the real thing, not a stand-in.
 */
const data = { "f-totals": [50, 150, 250], "f-status": ["paid", "due", "paid"] };
const ctx = {
  backlinks: {
    "f-order": [
      { "f-total": 50, "f-status": "paid", "f-label": "a" },
      { "f-total": 150, "f-status": "due", "f-label": "b" },
      { "f-total": 250, "f-status": "paid", "f-label": "c" },
    ],
  },
};
const run = (formula: string) => evaluateFormula(formula, data);
const overOrders = (formula: string) => evaluateFormula(formula, data, ctx);

describe("conditional rollups", () => {
  it("sums, counts and averages with an explicit operator", () => {
    expect(run('sumif({{f-totals}}, ">", 100)')).toBe(400);
    expect(run('countif({{f-totals}}, ">", 100)')).toBe(2);
    expect(run('averageif({{f-totals}}, ">", 100)')).toBe(200);
    expect(run('maxif({{f-totals}}, ">", 100)')).toBe(250);
    expect(run('minif({{f-totals}}, ">", 100)')).toBe(150);
  });

  it("accepts the spreadsheet criteria-string spelling too", () => {
    expect(run('sumif({{f-totals}}, ">100")')).toBe(400);
    expect(run('countif({{f-status}}, "paid")')).toBe(2);
    expect(run('countif({{f-totals}}, ">=150")')).toBe(2);
    expect(run('countif({{f-status}}, "<>paid")')).toBe(1);
  });

  it("works over a real backlinks() rollup", () => {
    expect(overOrders('sumif(backlinks("f-order", "f-total"), ">", 100)')).toBe(400);
    expect(overOrders('countif(backlinks("f-order", "f-status"), "paid")')).toBe(2);
    expect(overOrders('sum(backlinks("f-order", "f-total"))')).toBe(450);
  });

  it("returns null, not 0, when nothing matches an average", () => {
    expect(run('averageif({{f-totals}}, ">", 9999)')).toBeNull();
    expect(run('maxif({{f-totals}}, ">", 9999)')).toBeNull();
    expect(run('sumif({{f-totals}}, ">", 9999)')).toBe(0);
  });

  /**
   * An unrecognised operator must NOT fall through to "matches everything" —
   * a typo would then silently return a plausible-looking total.
   */
  it("errors on an unknown operator rather than matching everything", () => {
    expect(String(run('sumif({{f-totals}}, "=>", 100)'))).toContain("#ERR");
  });

  it("filters, and tests any/every/none", () => {
    expect(run('filterby({{f-totals}}, ">", 100)')).toEqual([150, 250]);
    expect(run('any({{f-totals}}, ">", 200)')).toBe(true);
    expect(run('every({{f-totals}}, ">", 200)')).toBe(false);
    expect(run('none({{f-totals}}, ">", 999)')).toBe(true);
    expect(run("any({{f-totals}})")).toBe(true);
    // Vacuous truth, as in every other language.
    expect(run("every(sequence(0))")).toBe(true);
  });
});

describe("shaping and ordering", () => {
  it("plucks and sorts, tolerating scalars where a key is expected", () => {
    expect(run('pluck({{f-totals}}, "anything")')).toEqual([50, 150, 250]);
    expect(run("sortby({{f-status}})")).toEqual(["due", "paid", "paid"]);
    expect(run('sortby({{f-totals}}, "", "desc")')).toEqual([250, 150, 50]);
  });

  it("sorts and picks by key over objects", () => {
    // Object lists are what a future records() accessor would hand over.
    const objects = { "f-rows": ctx.backlinks["f-order"] };
    expect(evaluateFormula('pluck({{f-rows}}, "f-label")', objects)).toEqual(["a", "b", "c"]);
    expect(evaluateFormula('getfield(maxby({{f-rows}}, "f-total"), "f-label")', objects)).toBe("c");
    expect(evaluateFormula('getfield(minby({{f-rows}}, "f-total"), "f-label")', objects)).toBe("a");
    expect(
      evaluateFormula('pluck(sortby({{f-rows}}, "f-total", "desc"), "f-label")', objects),
    ).toEqual(["c", "b", "a"]);
  });

  it("returns null from maxby/minby on an empty list", () => {
    expect(run('maxby(sequence(0), "x")')).toBeNull();
    expect(run('minby(sequence(0), "x")')).toBeNull();
  });

  it("groups and counts distinct values", () => {
    expect(run("groupcount({{f-status}})")).toEqual({ paid: 2, due: 1 });
  });
});

describe("generation and lookup", () => {
  it("generates sequences and ranges, bounded", () => {
    expect(run("sequence(3)")).toEqual([1, 2, 3]);
    expect(run("sequence(3, 0, 10)")).toEqual([0, 10, 20]);
    expect(run("sequence(0)")).toEqual([]);
    expect((run("sequence(999999)") as number[]).length).toBe(10_000);
    expect(run("rangearray(1, 5, 2)")).toEqual([1, 3, 5]);
    expect(run("rangearray(3, 1)")).toEqual([3, 2, 1]);
    expect(run("rangearray(1, 5, 0)")).toEqual([]);
  });

  it("takes, drops, multiplies pairwise, looks up and accumulates", () => {
    expect(run("take({{f-totals}}, 2)")).toEqual([50, 150]);
    expect(run("drop({{f-totals}}, 2)")).toEqual([250]);
    expect(run("sumproduct({{f-totals}}, sequence(3))")).toBe(50 + 300 + 750);
    expect(run('lookup("due", {{f-status}}, {{f-totals}})')).toBe(150);
    expect(run('lookup("missing", {{f-status}}, {{f-totals}})')).toBeNull();
    expect(run("cumulative({{f-totals}})")).toEqual([50, 200, 450]);
    expect(run("rank(150, {{f-totals}})")).toBe(2);
    expect(run('rank(150, {{f-totals}}, "asc")')).toBe(2);
    expect(run("rank(999, {{f-totals}})")).toBeNull();
  });
});
