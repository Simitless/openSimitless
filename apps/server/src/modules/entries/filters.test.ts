import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { translateFilters } from "./filters";
import type { FieldRow } from "./validate";

const fields: FieldRow[] = [
  { id: "f-name", kind: "text", name: "Name", config: {} },
  { id: "f-price", kind: "number", name: "Price", config: {} },
  { id: "f-status", kind: "dropdownselect", name: "Status", config: { options: ["a", "b"] } },
];

describe("translateFilters", () => {
  it("builds conditions for supported operators", () => {
    const { conditions, errors } = translateFilters(
      fields,
      [
        { fieldId: "f-name", op: "contains", value: "drill" },
        { fieldId: "f-price", op: "gte", value: 10 },
        { fieldId: "f-price", op: "between", value: [1, 5] },
        { fieldId: "f-status", op: "notEmpty" },
      ],
      registry,
    );
    expect(errors).toEqual([]);
    expect(conditions).toHaveLength(4);
  });

  it("rejects operators the field type does not declare", () => {
    const { conditions, errors } = translateFilters(
      fields,
      [{ fieldId: "f-name", op: "gt", value: "x" }],
      registry,
    );
    expect(conditions).toHaveLength(0);
    expect(errors[0]).toContain('does not support operator "gt"');
  });

  it("rejects unknown fields and malformed between", () => {
    const { errors } = translateFilters(
      fields,
      [
        { fieldId: "ghost", op: "eq", value: 1 },
        { fieldId: "f-price", op: "between", value: [1] },
      ],
      registry,
    );
    expect(errors).toHaveLength(2);
  });
});
