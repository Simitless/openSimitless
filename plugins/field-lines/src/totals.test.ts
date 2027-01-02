import { describe, expect, it } from "vitest";
import plugin, { asLines, decimalsOf, type Row, totals } from "./index";
import { round } from "./totals";

const row = (price: number, more: Partial<Row> = {}): Row => ({
  label: "Work",
  quantity: 1,
  price,
  rate: 20,
  ...more,
});
const kind = plugin.fieldTypes?.[0];

describe("priced lines (B179)", () => {
  it("rounds halves away from zero, also the ones a float stores short", () => {
    expect(round(1.005, 2)).toBe(1.01);
    expect(round(-1.005, 2)).toBe(-1.01);
    expect(round(2.675, 2)).toBe(2.68);
    expect(Object.is(round(-0.001, 2), 0)).toBe(true);
  });

  it("works tax out per rate, on the sum and not on each line", () => {
    const sum = totals([row(0.33), row(0.33), row(0.33)], 2);
    expect(sum).toMatchObject({ net: 0.99, tax: 0.2, total: 1.19 });
  });

  it("keeps rates apart, the highest first", () => {
    const sum = totals(
      [row(100, { rate: 5.5 }), row(200, { quantity: 2, discount: 10 }), row(50, { rate: 0 })],
      2,
    );
    expect(sum.taxes).toEqual([
      { rate: 20, net: 360, tax: 72 },
      { rate: 5.5, net: 100, tax: 5.5 },
      { rate: 0, net: 50, tax: 0 },
    ]);
    expect(sum).toMatchObject({ net: 510, tax: 77.5, total: 587.5 });
  });

  it("follows the currency's own decimals", () => {
    expect(decimalsOf("EUR")).toBe(2);
    expect(decimalsOf("JPY")).toBe(0);
    expect(decimalsOf("no such")).toBe(2);
    expect(totals([row(33.4)], 0).total).toBe(40);
  });

  it("never takes the totals it is sent, and changes nothing the second time", () => {
    const zone = { zone: "UTC" };
    const sent = { rows: [row(100)], net: 1, tax: 1, total: 1, taxes: [] };
    const kept = kind?.normalize?.(sent as never, {}, zone);
    expect(kept).toMatchObject({ net: 100, tax: 20, total: 120 });
    expect(kind?.normalize?.(kept as never, {}, zone)).toEqual(kept);
  });

  it("refuses a line without a description, or with an impossible rate", () => {
    const check = (one: Row) => kind?.validate({ rows: [one] } as never, {});
    expect(check(row(1))?.ok).toBe(true);
    expect(check(row(1, { label: " " }))).toMatchObject({ ok: false });
    expect(check(row(1, { rate: 120 }))).toMatchObject({ ok: false });
    expect(asLines({ rows: "x" })).toBeNull();
  });

  it("writes a table for a document, and no markup of whoever typed", () => {
    const value = kind?.normalize?.(
      { rows: [row(100, { label: "<b>Work</b>" })] } as never,
      {},
      { zone: "UTC" },
    );
    const html = kind?.toHtml?.(value as never, {}, { zone: "UTC" }) ?? "";
    expect(html).toContain("&lt;b&gt;Work");
    expect(html).toContain("€120.00");
    expect(kind?.toText?.(value as never, {}, { zone: "UTC" })).toBe("1 line, 120.00 EUR");
  });
});
