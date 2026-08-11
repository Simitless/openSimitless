import { describe, expect, it } from "vitest";
import { addDecimal, buildPivot, type PivotConfig } from "./pivot";

/**
 * The reason this file exists is one number: 0.1 + 0.2. A pivot that shows
 * 0.30000000000000004 in a subtotal has told a bookkeeper not to trust any
 * cell on the page. Everything here defends exact decimal arithmetic and the
 * crosstab's honesty about what CAN be subtotalled.
 */

describe("addDecimal", () => {
  it("adds the float counter-example exactly", () => {
    expect(addDecimal("0.1", "0.2")).toBe("0.3");
  });
  it("handles mixed scales, negatives, and cancellation", () => {
    expect(addDecimal("100.25", "-0.25")).toBe("100");
    expect(addDecimal("-1.5", "0.75")).toBe("-0.75");
    expect(addDecimal("300.3", "-300.3")).toBe("0");
    expect(addDecimal("2", "3")).toBe("5");
  });
  it("null means no value, not zero", () => {
    expect(addDecimal(null, null)).toBeNull();
    expect(addDecimal("5", null)).toBe("5");
    expect(addDecimal(null, "-5")).toBe("-5");
  });
});

const config: PivotConfig = {
  rows: [{ fieldId: "acc" }],
  column: { fieldId: "month", bucket: "month" },
  measures: [{ fieldId: "amt", fn: "sum" }],
};

const group = (
  acc: string,
  month: string,
  count: number,
  sum: string,
): {
  key: Record<string, string | null>;
  count: number;
  measures: Record<string, string | null>;
} => ({
  key: { acc, month },
  count,
  measures: { "amt:sum": sum },
});

describe("buildPivot", () => {
  it("crosstabs: columns in first-seen order, a row per key, exact row totals", () => {
    const table = buildPivot(config, {
      truncated: false,
      groups: [
        group("cash", "2026-01", 2, "0.1"),
        group("cash", "2026-02", 1, "0.2"),
        group("sales", "2026-01", 1, "-300.3"),
      ],
    });
    expect(table.columns).toEqual(["2026-01", "2026-02", "__total"]);
    const cash = table.rows.find((row) => row.labels[0] === "cash" && row.depth === 0);
    expect(cash?.cells["2026-01"]?.values["amt:sum"]).toBe("0.1");
    expect(cash?.cells.__total?.values["amt:sum"]).toBe("0.3");
    expect(cash?.cells.__total?.values.count).toBe("3");

    const grand = table.rows.at(-1);
    expect(grand?.depth).toBe(1);
    // 0.1 + 0.2 - 300.3 — exact through three additions of mixed scale.
    expect(grand?.cells.__total?.values["amt:sum"]).toBe("-300");
  });

  it("two row dimensions get subtotal rows per first-level prefix", () => {
    const two: PivotConfig = {
      rows: [{ fieldId: "acc" }, { fieldId: "sub" }],
      measures: [{ fieldId: "amt", fn: "sum" }],
    };
    const table = buildPivot(two, {
      truncated: false,
      groups: [
        { key: { acc: "cash", sub: "a" }, count: 1, measures: { "amt:sum": "1.1" } },
        { key: { acc: "cash", sub: "b" }, count: 1, measures: { "amt:sum": "2.2" } },
        { key: { acc: "fees", sub: "a" }, count: 1, measures: { "amt:sum": "5" } },
      ],
    });
    const subtotal = table.rows.find((row) => row.depth === 1 && row.labels[0] === "cash");
    expect(subtotal?.labels).toEqual(["cash", null]);
    expect(subtotal?.cells[""]?.values["amt:sum"]).toBe("3.3");
    const grand = table.rows.at(-1);
    expect(grand?.cells[""]?.values["amt:sum"]).toBe("8.3");
  });

  it("an average cannot be re-averaged: subtotals show null there, leaves keep it", () => {
    const avg: PivotConfig = {
      rows: [{ fieldId: "acc" }, { fieldId: "sub" }],
      measures: [{ fieldId: "amt", fn: "avg" }],
    };
    const table = buildPivot(avg, {
      truncated: false,
      groups: [
        { key: { acc: "cash", sub: "a" }, count: 2, measures: { "amt:avg": "10" } },
        { key: { acc: "cash", sub: "b" }, count: 8, measures: { "amt:avg": "20" } },
      ],
    });
    const leaf = table.rows.find((row) => row.depth === 0 && row.labels[1] === "a");
    expect(leaf?.cells[""]?.values["amt:avg"]).toBe("10");
    const subtotal = table.rows.find((row) => row.depth === 1);
    // 10 and 20 averaged is NOT 15 when the groups hold 2 and 8 rows — the
    // honest subtotal is a dash.
    expect(subtotal?.cells[""]?.values["amt:avg"]).toBeNull();
  });

  it("records with no value group under a dash column, not a crash", () => {
    const table = buildPivot(config, {
      truncated: false,
      groups: [{ key: { acc: "cash", month: null }, count: 1, measures: { "amt:sum": "7" } }],
    });
    expect(table.columns[0]).toBe("—");
  });
});
