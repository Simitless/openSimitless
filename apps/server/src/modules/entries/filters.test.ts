import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { translateFilters } from "./filters";
import type { FieldRow } from "./validate";

// Real ids and real storage keys. The fixtures used to be `f-name`, which no
// field ever has — and `keyLiteral` refuses to inline anything that is not a
// key or a TypeID, precisely so a stray value cannot reach SQL text.
const fields: FieldRow[] = [
  { id: "typ_01kym9wg83ewntrgwz5vhydrf1", kind: "text", name: "Name", config: {}, storageKey: "a" },
  {
    id: "typ_01kym9wg83ewntrgwz5vhydrf2",
    kind: "number",
    name: "Price",
    config: {},
    storageKey: "b",
  },
  {
    id: "typ_01kym9wg83ewntrgwz5vhydrf3",
    kind: "dropdownselect",
    name: "Status",
    config: { options: ["a", "b"] },
    storageKey: "c",
  },
];
const [NAME, PRICE, STATUS] = fields.map((f) => f.id) as [string, string, string];

describe("translateFilters", () => {
  it("builds conditions for supported operators", () => {
    const { conditions, errors } = translateFilters(
      fields,
      [
        { fieldId: NAME, op: "contains", value: "drill" },
        { fieldId: PRICE, op: "gte", value: 10 },
        { fieldId: PRICE, op: "between", value: [1, 5] },
        { fieldId: STATUS, op: "notEmpty" },
      ],
      registry,
    );
    expect(errors).toEqual([]);
    expect(conditions).toHaveLength(4);
  });

  it("rejects operators the field type does not declare", () => {
    const { conditions, errors } = translateFilters(
      fields,
      [{ fieldId: NAME, op: "gt", value: "x" }],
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
        { fieldId: PRICE, op: "between", value: [1] },
      ],
      registry,
    );
    expect(errors).toHaveLength(2);
  });
});

/**
 * Found while benchmarking (ROADMAP item 14). A numeric comparison used to
 * compile to a bare `(data->>'x')::numeric`, which Postgres refuses the moment
 * any scanned row holds a non-numeric string — an empty one is enough — and
 * that surfaces as a 500 on an ordinary filter request.
 *
 * It is easy to reach because "is this comparison numeric?" is decided by the
 * JSON type of the submitted value, not by the field's kind: filtering a text
 * field with `{"value": 2024}` casts that entire column.
 */
describe("a numeric filter over values that are not all numbers", () => {
  const numericOps = [
    { op: "eq" as const, value: 10 },
    { op: "neq" as const, value: 10 },
    { op: "gt" as const, value: 10 },
    { op: "gte" as const, value: 10 },
    { op: "lt" as const, value: 10 },
    { op: "lte" as const, value: 10 },
    { op: "between" as const, value: [1, 5] },
  ];

  it("never emits an unguarded ::numeric cast", () => {
    for (const { op, value } of numericOps) {
      const { conditions, errors } = translateFilters(
        fields,
        [{ fieldId: PRICE, op, value }],
        registry,
      );
      expect(errors, op).toEqual([]);
      const sqlText = JSON.stringify(conditions[0]);
      // The guard must be present wherever the cast is.
      expect(sqlText, op).toContain("CASE WHEN");
      expect(sqlText, op).toContain("ELSE NULL END");
    }
  });

  it("guards a text field filtered with a numeric value", () => {
    // The reachable case: a number typed into the filter box of a text column.
    const { conditions, errors } = translateFilters(
      fields,
      [{ fieldId: NAME, op: "eq", value: 2024 }],
      registry,
    );
    expect(errors).toEqual([]);
    expect(JSON.stringify(conditions[0])).toContain("CASE WHEN");
  });
});
