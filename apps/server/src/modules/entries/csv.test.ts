import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { applyColumnOption, entriesToCsv, rowsToEntryData } from "./csv";
import type { FieldRow } from "./validate";

const fields: FieldRow[] = [
  { id: "f-name", kind: "text", name: "Name", config: {} },
  { id: "f-price", kind: "money", name: "Price, incl. VAT", config: { currency: "EUR" } },
  { id: "f-tags", kind: "tags", name: "Tags", config: {} },
  { id: "f-done", kind: "checkbox", name: "Done", config: {} },
];

describe("entriesToCsv", () => {
  it("renders via plugin toText and escapes commas/quotes", () => {
    const csv = entriesToCsv(
      fields,
      [
        {
          data: {
            "f-name": 'Drill "Pro", 18V',
            "f-price": 129.9,
            "f-tags": ["tools", "power"],
            "f-done": true,
          },
        },
      ],
      registry,
      "UTC",
    );
    const [header, row] = csv.split("\r\n");
    expect(header).toBe('Name,"Price, incl. VAT",Tags,Done');
    expect(row).toBe('"Drill ""Pro"", 18V",129.90 EUR,"tools, power",yes');
  });
});

describe("rowsToEntryData", () => {
  it("deserializes cells through plugins and skips unmapped columns", () => {
    const [payload] = rowsToEntryData(
      fields,
      ["f-name", null, "f-price", "f-tags", "f-done"],
      [["Hammer", "ignored", "19,5", "a; b", "oui"]],
      registry,
      "UTC",
    );
    expect(payload).toEqual({
      "f-name": "Hammer",
      "f-price": 19.5,
      "f-tags": ["a", "b"],
      "f-done": true,
    });
  });
});

describe("applyColumnOption (B19 per-column converters)", () => {
  it("normalises comma decimals with thousands separators", () => {
    expect(applyColumnOption("1 234,56", { decimalComma: true })).toBe("1234.56");
    expect(applyColumnOption("1.234,56", { decimalComma: true })).toBe("1234.56");
    expect(applyColumnOption("-42,5", { decimalComma: true })).toBe("-42.5");
    // Non-numeric text passes through untouched.
    expect(applyColumnOption("hello, world", { decimalComma: true })).toBe("hello, world");
  });

  it("converts day-first and month-first dates to ISO", () => {
    expect(applyColumnOption("31/12/2026", { dateFormat: "dmy" })).toBe("2026-12-31");
    expect(applyColumnOption("1.2.2026", { dateFormat: "dmy" })).toBe("2026-02-01");
    expect(applyColumnOption("12/31/2026", { dateFormat: "mdy" })).toBe("2026-12-31");
    // Already ISO: untouched (no d/m/y match).
    expect(applyColumnOption("2026-12-31", { dateFormat: "dmy" })).toBe("2026-12-31");
  });

  it("rewrites a custom list separator to commas", () => {
    expect(applyColumnOption("a | b | c", { split: "|" })).toBe("a,b,c");
    expect(applyColumnOption("plain", null)).toBe("plain");
  });

  it("threads options through rowsToEntryData", () => {
    const [payload] = rowsToEntryData(
      fields,
      ["f-price", "f-tags"],
      [["1 234,56", "x|y"]],
      registry,
      "UTC",
      [{ decimalComma: true }, { split: "|" }],
    );
    expect(payload).toEqual({ "f-price": 1234.56, "f-tags": ["x", "y"] });
  });
});
