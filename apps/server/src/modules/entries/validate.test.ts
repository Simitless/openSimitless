import { describe, expect, it } from "vitest";
import { PluginRegistry } from "@simitless/plugin-sdk";
import fieldNumber from "@simitless/field-number";
import fieldText from "@simitless/field-text";
import { NO_RULES } from "./constraints";
import { conditionHolds, validateEntryData, type FieldRow } from "./validate";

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
    expect(
      validateEntryData(fields, { "f-name": "Drill", "f-price": 12.5 }, registry, NO_RULES),
    ).toEqual([]);
  });

  it("reports missing required fields", () => {
    const errors = validateEntryData(fields, { "f-price": 3 }, registry, NO_RULES);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.fieldId).toBe("f-name");
  });

  it("delegates constraint checks to the field-type plugin", () => {
    const errors = validateEntryData(fields, { "f-name": "x", "f-price": -1 }, registry, NO_RULES);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.message).toContain("must be >= 0");
  });

  it("rejects keys that match no field", () => {
    const errors = validateEntryData(fields, { "f-name": "x", ghost: 1 }, registry, NO_RULES);
    expect(errors.some((error) => error.fieldId === "ghost")).toBe(true);
  });

  it("rejects unknown field kinds", () => {
    const withUnknown: FieldRow[] = [
      ...fields,
      { id: "f-alien", kind: "alien", name: "Alien", config: {} },
    ];
    const errors = validateEntryData(
      withUnknown,
      { "f-name": "x", "f-alien": 1 },
      registry,
      NO_RULES,
    );
    expect(errors.some((error) => error.message.includes("unknown field kind"))).toBe(true);
  });

  it("enforces a regex pattern on string values", () => {
    const withPattern: FieldRow[] = [
      { id: "f-name", kind: "text", name: "Name", config: { required: true } },
      { id: "f-code", kind: "text", name: "Code", config: { pattern: "^[A-Z]{3}$" } },
    ];
    expect(
      validateEntryData(withPattern, { "f-name": "x", "f-code": "ABC" }, registry, NO_RULES),
    ).toEqual([]);
    const bad = validateEntryData(
      withPattern,
      { "f-name": "x", "f-code": "ab" },
      registry,
      NO_RULES,
    );
    expect(bad).toHaveLength(1);
    expect(bad[0]?.fieldId).toBe("f-code");
  });

  it("ignores an invalid stored pattern (never blocks saves)", () => {
    const withBadPattern: FieldRow[] = [
      { id: "f-name", kind: "text", name: "Name", config: { pattern: "([" } },
    ];
    expect(validateEntryData(withBadPattern, { "f-name": "anything" }, registry, NO_RULES)).toEqual(
      [],
    );
  });

  it("applies requiredIf only when its condition holds", () => {
    const withRequiredIf: FieldRow[] = [
      { id: "f-type", kind: "text", name: "Type", config: {} },
      {
        id: "f-reason",
        kind: "text",
        name: "Reason",
        config: { requiredIf: [{ fieldId: "f-type", op: "eq", value: "other" }] },
      },
    ];
    // Condition not met → reason optional.
    expect(validateEntryData(withRequiredIf, { "f-type": "normal" }, registry, NO_RULES)).toEqual(
      [],
    );
    // Condition met, reason missing → error.
    const errors = validateEntryData(withRequiredIf, { "f-type": "other" }, registry, NO_RULES);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.fieldId).toBe("f-reason");
  });
});

describe("conditionHolds", () => {
  it("evaluates the supported operators", () => {
    expect(conditionHolds({ fieldId: "a", op: "eq", value: 1 }, { a: 1 })).toBe(true);
    expect(conditionHolds({ fieldId: "a", op: "neq", value: 1 }, { a: 2 })).toBe(true);
    expect(conditionHolds({ fieldId: "a", op: "empty" }, { a: "" })).toBe(true);
    expect(conditionHolds({ fieldId: "a", op: "notEmpty" }, { a: "x" })).toBe(true);
    expect(conditionHolds({ fieldId: "a", op: "gt", value: 3 }, { a: 5 })).toBe(true);
    expect(conditionHolds({ fieldId: "a", op: "lt", value: 3 }, { a: 5 })).toBe(false);
    expect(conditionHolds({ fieldId: "a", op: "contains", value: "b" }, { a: "abc" })).toBe(true);
  });
});
