import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { entriesToCsv, rowsToEntryData } from "./csv";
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
    );
    expect(payload).toEqual({
      "f-name": "Hammer",
      "f-price": 19.5,
      "f-tags": ["a", "b"],
      "f-done": true,
    });
  });
});
