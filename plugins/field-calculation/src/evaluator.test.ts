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
    expect(evaluateFormula("year({{f-date}})", data)).toBe(2026);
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
    expect(Object.keys(FUNCTIONS).length).toBeGreaterThanOrEqual(130);
  });

  it("covers the long-tail text/number/array functions", () => {
    expect(evaluateFormula('titleize("hello world")', data)).toBe("Hello World");
    expect(evaluateFormula('camelize("hello-world_foo")', data)).toBe("helloWorldFoo");
    expect(evaluateFormula('levenshtein("kitten", "sitting")', data)).toBe(3);
    expect(evaluateFormula('initials("François Fournier")', data)).toBe("FF");
    expect(evaluateFormula('lpad(7, 3, "0")', data)).toBe("007");
    expect(evaluateFormula("clamp(150, 0, 100)", data)).toBe(100);
    expect(evaluateFormula('switch({{f-name}}, "drill", "tool", "other")', data)).toBe("tool");
    expect(evaluateFormula("sortdesc({{f-tags}})", data)).toEqual(["b", "a"]);
    expect(evaluateFormula('quarter("2026-07-07")', data)).toBe(3);
    expect(evaluateFormula("withvat(100, 20)", data)).toBe(120);
    expect(evaluateFormula('striptags("<b>hi</b> there")', data)).toBe("hi there");
  });

  it("computes geodata distances", () => {
    const geo = { "f-a": { lat: 48.8566, lng: 2.3522 }, "f-b": { lat: 45.764, lng: 4.8357 } };
    const km = evaluateFormula("distance({{f-a}}, {{f-b}})", geo) as number;
    expect(km).toBeGreaterThan(390);
    expect(km).toBeLessThan(400);
    expect(evaluateFormula("latof({{f-a}})", geo)).toBe(48.8566);
  });
});

describe("cross-entry functions", () => {
  const ctx = {
    parent: { "p-name": "Parent order", "p-discount": 10 },
    refs: {
      "rel-single": { "t-price": 100, "t-name": "Widget" },
      "rel-multi": [{ "t-price": 10 }, { "t-price": 20 }, { "t-price": 30 }],
    },
  };

  it("reads parent fields", () => {
    expect(evaluateFormula('parent("p-name")', data, ctx)).toBe("Parent order");
    expect(evaluateFormula('{{f-price}} * (100 - parent("p-discount")) / 100', data, ctx)).toBe(90);
  });

  it("reads referenced records via ref()", () => {
    expect(evaluateFormula('ref("rel-single", "t-name")', data, ctx)).toBe("Widget");
    expect(evaluateFormula('ref("rel-single", "t-price") * {{f-qty}}', data, ctx)).toBe(300);
  });

  it("aggregates over refs()", () => {
    expect(evaluateFormula('sum(refs("rel-multi", "t-price"))', data, ctx)).toBe(60);
    expect(evaluateFormula('count(refs("rel-multi", "t-price"))', data, ctx)).toBe(3);
    expect(evaluateFormula('max(refs("rel-multi", "t-price"))', data, ctx)).toBe(30);
  });

  it("degrades to null/empty without a context", () => {
    expect(evaluateFormula('parent("p-name")', data)).toBeNull();
    expect(evaluateFormula('sum(refs("rel-multi", "t-price"))', data)).toBe(0);
  });
});

describe("sentiment (M11b)", () => {
  it("scores positive, negative and neutral text", () => {
    expect(evaluateFormula('sentiment("this is great and amazing")', data)).toBe(1);
    expect(evaluateFormula('sentiment("terrible awful broken")', data)).toBe(-1);
    expect(evaluateFormula('sentiment("the sky is blue")', data)).toBe(0);
  });

  it("handles negators and french words", () => {
    expect(evaluateFormula('sentiment("not good")', data)).toBe(-1);
    expect(evaluateFormula('sentimentlabel("produit génial, vraiment parfait")', data)).toBe(
      "positive",
    );
    expect(evaluateFormula('sentimentlabel("service nul et lent")', data)).toBe("negative");
    expect(evaluateFormula('sentimentlabel("livraison mardi")', data)).toBe("neutral");
  });
});

describe("backlinks (M11b)", () => {
  const ctx = {
    backlinks: {
      "rel-from-orders": [{ "o-total": 10 }, { "o-total": 32 }],
    },
  };
  it("aggregates values from referencing records", () => {
    expect(evaluateFormula('sum(backlinks("rel-from-orders", "o-total"))', data, ctx)).toBe(42);
    expect(evaluateFormula('count(backlinks("rel-from-orders", "o-total"))', data, ctx)).toBe(2);
  });
  it("degrades to empty without a context", () => {
    expect(evaluateFormula('sum(backlinks("rel-from-orders", "o-total"))', data)).toBe(0);
  });
});

describe("Excel operators", () => {
  /**
   * The NL→formula prompt has always told the model that `^` and `&` are
   * available; until they were added, every formula the model produced with
   * one was rejected by the tokenizer as an "unexpected character".
   */
  it("supports ^ for power, right-associatively", () => {
    expect(evaluateFormula("2 ^ 3", data)).toBe(8);
    expect(evaluateFormula("2 ^ 3 ^ 2", data)).toBe(512); // 2^(3^2), not (2^3)^2
    expect(evaluateFormula("2 * 3 ^ 2", data)).toBe(18); // ^ binds tighter than *
    // Unary minus binds tighter than ^, so this is (-2)^2 — Excel's answer,
    // which differs from most programming languages.
    expect(evaluateFormula("-2 ^ 2", data)).toBe(4);
  });

  it("supports & for concatenation, which never adds", () => {
    expect(evaluateFormula('{{f-name}} & " x" & {{f-qty}}', data)).toBe("drill x3");
    expect(evaluateFormula("1 & 2", data)).toBe("12"); // `+` would give 3
    expect(evaluateFormula("1 + 2 & 3", data)).toBe("33"); // + binds tighter than &
    expect(evaluateFormula('"a" & "b" = "ab"', data)).toBe(true); // & beats =
  });
});
