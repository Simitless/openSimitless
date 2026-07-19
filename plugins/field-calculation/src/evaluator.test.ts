import { describe, expect, it } from "vitest";
import { evaluateFormula, FUNCTIONS } from "./evaluator";

const data = {
  "f-name": "drill",
  "f-price": 100,
  "f-qty": 3,
  "f-tags": ["a", "b"],
  "f-date": "2026-07-07",
};

describe("evaluateFormula", () => {
  it("does arithmetic with field references and precedence", () => {
    expect(evaluateFormula("{{f-price}} * {{f-qty}} + 1", data)).toBe(301);
    expect(evaluateFormula("({{f-price}} + 20) * 2", data)).toBe(240);
    expect(evaluateFormula("-{{f-qty}} + 1", data)).toBe(-2);
    expect(evaluateFormula("10 / 0", data)).toBeNull();
  });

  it("handles strings and concat", () => {
    expect(evaluateFormula('concat(upper({{f-name}}), "!")', data)).toBe("DRILL!");
    expect(evaluateFormula('{{f-name}} + " x" + {{f-qty}}', data)).toBe("drill x3");
  });

  it("supports logic and comparisons", () => {
    expect(evaluateFormula('if({{f-price}} >= 100, "premium", "budget")', data)).toBe("premium");
    expect(evaluateFormula("and({{f-price}} > 50, not(isEmpty({{f-name}})))", data)).toBe(true);
    expect(evaluateFormula('coalesce({{missing}}, "fallback")', data)).toBe("fallback");
  });

  it("works with numbers, rounding and aggregates", () => {
    expect(evaluateFormula("round({{f-price}} * 1.196, 2)", data)).toBe(119.6);
    expect(evaluateFormula("sum(1, 2, 3) + avg(2, 4)", data)).toBe(9);
    expect(evaluateFormula("percent({{f-price}}, 20)", data)).toBe(20);
  });

  it("works with dates and arrays", () => {
    expect(evaluateFormula('year({{f-date}})', data)).toBe(2026);
    expect(evaluateFormula('dateAdd({{f-date}}, 7, "day")', data)).toBe("2026-07-14");
    expect(evaluateFormula('dateDiff({{f-date}}, "2026-07-17", "day")', data)).toBe(10);
    expect(evaluateFormula("count({{f-tags}})", data)).toBe(2);
    expect(evaluateFormula('join("-", {{f-tags}})', data)).toBe("a-b");
    expect(evaluateFormula('contains({{f-tags}}, "b")', data)).toBe(true);
  });

  it("returns #ERR strings instead of throwing", () => {
    expect(String(evaluateFormula("nope(1)", data))).toContain("#ERR");
    expect(String(evaluateFormula('concat("unterminated', data))).toContain("#ERR");
    expect(String(evaluateFormula("1 +", data))).toContain("#ERR");
  });

  it("ships a meaningful function library", () => {
    expect(Object.keys(FUNCTIONS).length).toBeGreaterThanOrEqual(40);
  });
});
