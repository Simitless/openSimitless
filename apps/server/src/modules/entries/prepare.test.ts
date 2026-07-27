import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { prepareEntryData } from "./prepare";
import { readOnlyFieldErrors } from "./acl";
import type { FieldRow } from "./validate";

/**
 * Calculation modes (legacy calc / initcalc / manualcalc) at the prepare
 * layer, against the REAL registry — the same objects production uses. The
 * e2e suite proves the routes; this proves the semantics without a database,
 * so it runs everywhere.
 */

const priceField: FieldRow = { id: "f-price", kind: "number", name: "Price", config: {} };
const calcField = (mode?: string): FieldRow => ({
  id: "f-total",
  kind: "calculation",
  name: "Total",
  config: { formula: "{{f-price}} * 2", ...(mode ? { mode } : {}) },
});

const run = (
  fields: FieldRow[],
  data: Record<string, unknown>,
  options: { isCreate: boolean; phase?: "create" | "write" | "recalculate" },
) => prepareEntryData(fields, data, registry, options);

describe("calculation modes", () => {
  it("auto (default) computes on create, write and recalculate", () => {
    const fields = [priceField, calcField()];
    expect(run(fields, { "f-price": 10 }, { isCreate: true })["f-total"]).toBe(20);
    expect(run(fields, { "f-price": 10, "f-total": 99 }, { isCreate: false })["f-total"]).toBe(20);
    expect(
      run(fields, { "f-price": 10, "f-total": 99 }, { isCreate: false, phase: "recalculate" })[
        "f-total"
      ],
    ).toBe(20);
  });

  it("init computes at creation only; later writes keep the stored value", () => {
    const fields = [priceField, calcField("init")];
    expect(run(fields, { "f-price": 10 }, { isCreate: true })["f-total"]).toBe(20);
    // A hand-corrected 99 survives an ordinary write…
    expect(run(fields, { "f-price": 500, "f-total": 99 }, { isCreate: false })["f-total"]).toBe(99);
    // …and an explicit recalculation (it must not destroy corrections).
    expect(
      run(fields, { "f-price": 500, "f-total": 99 }, { isCreate: false, phase: "recalculate" })[
        "f-total"
      ],
    ).toBe(99);
  });

  it("manual computes only on explicit recalculation", () => {
    const fields = [priceField, calcField("manual")];
    expect(run(fields, { "f-price": 10 }, { isCreate: true })["f-total"]).toBeUndefined();
    expect(run(fields, { "f-price": 10 }, { isCreate: false })["f-total"]).toBeUndefined();
    expect(
      run(fields, { "f-price": 10 }, { isCreate: false, phase: "recalculate" })["f-total"],
    ).toBe(20);
  });
});

describe("read-only fields", () => {
  const fields: FieldRow[] = [
    { id: "f-serial", kind: "text", name: "Serial", config: { readOnly: true } },
    { id: "f-note", kind: "text", name: "Note", config: {} },
  ];

  it("refuses a change, allows an unchanged echo and untouched siblings", () => {
    const previous = { "f-serial": "SN-1", "f-note": "a" };
    expect(readOnlyFieldErrors(fields, previous, { "f-serial": "SN-2" })).toHaveLength(1);
    expect(readOnlyFieldErrors(fields, previous, { "f-serial": "SN-1", "f-note": "b" })).toEqual(
      [],
    );
    expect(readOnlyFieldErrors(fields, previous, { "f-note": "b" })).toEqual([]);
  });

  it("treats setting a previously-empty read-only value as a change", () => {
    // Write-once means once: filled at create or never through the API.
    expect(readOnlyFieldErrors(fields, {}, { "f-serial": "SN-1" })).toHaveLength(1);
  });
});
