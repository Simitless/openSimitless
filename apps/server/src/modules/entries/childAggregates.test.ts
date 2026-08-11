import { childAggregatesOf } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { aggregateRefusal } from "./childAggregates";

/**
 * The pure halves: config parsing (a malformed rule must drop, not throw) and
 * the refusal wording — the sentence a bookkeeper reads at the moment a post
 * is refused, which deserves the same care as any UI string.
 */

const balanced = {
  id: "r1",
  name: "Balanced",
  sumFieldId: "typ_01k00000000000000000000001",
  op: "eq" as const,
  against: { kind: "sum" as const, fieldId: "typ_01k00000000000000000000002" },
};

describe("childAggregatesOf", () => {
  it("reads well-formed rules and drops malformed ones without throwing", () => {
    const rules = childAggregatesOf({
      childAggregates: [
        balanced,
        { id: "broken", op: "between", sumFieldId: "nope" },
        "not even an object",
        {
          id: "r2",
          sumFieldId: "typ_01k00000000000000000000003",
          op: "lte",
          against: { kind: "const", value: 10_000 },
        },
      ],
    });
    expect(rules.map((rule) => rule.id)).toEqual(["r1", "r2"]);
  });

  it.each([null, undefined, {}, { childAggregates: "x" }, { childAggregates: 42 }])(
    "answers [] for config %j",
    (config) => {
      expect(childAggregatesOf(config)).toEqual([]);
    },
  );

  it("parses the parentField comparison", () => {
    const rules = childAggregatesOf({
      childAggregates: [
        {
          id: "r3",
          sumFieldId: "typ_01k00000000000000000000004",
          op: "lte",
          against: { kind: "parentField", fieldId: "typ_01k00000000000000000000005" },
          when: { match: "all", conditions: [] },
        },
      ],
    });
    expect(rules).toHaveLength(1);
    expect(rules[0]?.against.kind).toBe("parentField");
  });
});

describe("aggregateRefusal", () => {
  const names = { sumField: "Debit", against: 'sum of "Credit"', childName: "Lines" };

  it("is silent when the sums satisfy the rule", () => {
    expect(aggregateRefusal(balanced, names, "1200", "1200")).toBeNull();
    expect(aggregateRefusal({ ...balanced, op: "lte" }, names, "900", "1000")).toBeNull();
    expect(aggregateRefusal({ ...balanced, op: "gte" }, names, "1100", "1000")).toBeNull();
  });

  it("names the rule, both sums, and the sub-table when it refuses", () => {
    expect(aggregateRefusal(balanced, names, "1200", "1100")).toBe(
      '"Balanced": sum of "Debit" (1200) must equal sum of "Credit" (1100) across "Lines"',
    );
  });

  it("wordings: lte reads as a ceiling, gte as a floor", () => {
    const noName = { ...balanced, name: undefined };
    expect(aggregateRefusal({ ...noName, op: "lte" }, names, "1200", "1000")).toContain(
      "must not exceed",
    );
    expect(aggregateRefusal({ ...noName, op: "gte" }, names, "900", "1000")).toContain(
      "must be at least",
    );
  });

  it("a maker's own message replaces the generated wording entirely", () => {
    const custom = { ...balanced, message: "Débits et crédits doivent s'équilibrer." };
    expect(aggregateRefusal(custom, names, "1", "2")).toBe(
      "Débits et crédits doivent s'équilibrer.",
    );
  });

  it("decimal sums compare exactly as Postgres wrote them", () => {
    // "0.30" and "0.3" are the same number even though the strings differ —
    // and 0.1 + 0.2 style dust cannot appear, because summing happened in
    // SQL numeric, not in JS floats.
    expect(aggregateRefusal(balanced, names, "0.30", "0.3")).toBeNull();
    expect(aggregateRefusal(balanced, names, "0.30", "0.31")).not.toBeNull();
  });
});
