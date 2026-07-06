import { describe, expect, it } from "vitest";
import { PluginRegistry } from "@simitless/plugin-sdk";
import fieldNumber from "@simitless/field-number";
import fieldText from "@simitless/field-text";
import { validateEntryData, type FieldRow } from "./validate";

const registry = new PluginRegistry();
registry.register(fieldText);
registry.register(fieldNumber);

const fields: FieldRow[] = [
  { id: "f-name", kind: "text", name: "Name", config: { required: true } },
  { id: "f-price", kind: "number", name: "Price", config: { min: 0 } },
  { id: "f-notes", kind: "text", name: "Notes", config: {} },
];

describe("validateEntryData", () => {
  it("accepts a valid payload", () => {
    expect(validateEntryData(fields, { "f-name": "Drill", "f-price": 12.5 }, registry)).toEqual(
      [],
    );
  });

  it("reports missing required fields", () => {
    const errors = validateEntryData(fields, { "f-price": 3 }, registry);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.fieldId).toBe("f-name");
  });

  it("delegates constraint checks to the field-type plugin", () => {
    const errors = validateEntryData(fields, { "f-name": "x", "f-price": -1 }, registry);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.message).toContain("must be >= 0");
  });

  it("rejects keys that match no field", () => {
    const errors = validateEntryData(fields, { "f-name": "x", ghost: 1 }, registry);
    expect(errors.some((error) => error.fieldId === "ghost")).toBe(true);
  });

  it("rejects unknown field kinds", () => {
    const withUnknown: FieldRow[] = [
      ...fields,
      { id: "f-alien", kind: "alien", name: "Alien", config: {} },
    ];
    const errors = validateEntryData(withUnknown, { "f-name": "x", "f-alien": 1 }, registry);
    expect(errors.some((error) => error.message.includes('unknown field kind'))).toBe(true);
  });
});
