import { describe, expect, it } from "vitest";
import { evaluateFormula } from "../evaluator";

const data = { "f-scores": [4, 8, 15, 16, 23, 42], "f-empty": [] };
const run = (formula: string) => evaluateFormula(formula, data);
const near = (formula: string, expected: number, digits = 9) =>
  expect(run(formula) as number).toBeCloseTo(expected, digits);

describe("trigonometry", () => {
  it("works in radians and converts degrees", () => {
    near("sin(0)", 0);
    near("cos(0)", 1);
    near("sin(pi() / 2)", 1);
    near("degrees(pi())", 180);
    near("radians(180)", Math.PI);
    near("atan2(1, 1)", Math.PI / 4);
    near("e()", Math.E);
  });
});

describe("integer and rounding maths", () => {
  it("distinguishes int (toward -inf) from trunc (toward zero)", () => {
    expect(run("int(-2.5)")).toBe(-3);
    expect(run("trunc(-2.5)")).toBe(-2);
  });

  it("rounds up and down away from / toward zero, with digits", () => {
    expect(run("roundup(2.1)")).toBe(3);
    expect(run("roundup(-2.1)")).toBe(-3);
    expect(run("roundup(2.111, 2)")).toBe(2.12);
    expect(run("rounddown(2.9)")).toBe(2);
    expect(run("rounddown(-2.9)")).toBe(-2);
    expect(run("mround(17, 5)")).toBe(15);
    expect(run("mround(18, 5)")).toBe(20);
    expect(run("mround(18, 0)")).toBe(0);
  });

  it("does gcd, lcm, factorials and combinatorics", () => {
    expect(run("gcd(12, 18)")).toBe(6);
    expect(run("gcd(12, 18, 24)")).toBe(6);
    expect(run("lcm(4, 6)")).toBe(12);
    expect(run("lcm(4, 0)")).toBe(0);
    expect(run("factorial(5)")).toBe(120);
    expect(run("factorial(0)")).toBe(1);
    expect(run("factorial(-1)")).toBeNull();
    // 171! overflows a double — null beats Infinity in a stored cell.
    expect(run("factorial(171)")).toBeNull();
    expect(run("combin(5, 2)")).toBe(10);
    expect(run("permut(5, 2)")).toBe(20);
    expect(run("quotient(7, 2)")).toBe(3);
    expect(run("quotient(7, 0)")).toBeNull();
    expect(run("sumsq(3, 4)")).toBe(25);
  });
});

describe("statistics", () => {
  it("takes both loose arguments and a single array", () => {
    expect(run("median(1, 2, 3)")).toBe(2);
    expect(run("median({{f-scores}})")).toBe(15.5);
    expect(run("product(2, 3, 4)")).toBe(24);
  });

  /**
   * The array form is the one that matters here: backlinks() returns a list of
   * values, so a blank cell on a related record arrives as "" or null. Reading
   * those as 0 would quietly drag every average down.
   */
  it("skips blanks rather than reading them as zero", () => {
    const withGaps = { "f-list": [10, null, "", 20] };
    expect(evaluateFormula("avg({{f-list}})", withGaps)).toBe(7.5); // legacy avg: blanks are 0
    expect(evaluateFormula("median({{f-list}})", withGaps)).toBe(15);
    expect(evaluateFormula("counta({{f-list}})", withGaps)).toBe(2);
    expect(evaluateFormula("countblank({{f-list}})", withGaps)).toBe(2);
  });

  it("computes sample and population spread, and keeps them distinct", () => {
    // Sample (n-1) is larger than population (n) — the classic mix-up.
    near("variance(2, 4, 4, 4, 5, 5, 7, 9)", 4.571428571, 6);
    near("variancep(2, 4, 4, 4, 5, 5, 7, 9)", 4);
    near("stdevp(2, 4, 4, 4, 5, 5, 7, 9)", 2);
    near("stdev(2, 4, 4, 4, 5, 5, 7, 9)", 2.13808993, 6);
    // A single value has no sample spread, and must not be 0 or NaN.
    expect(run("stdev(5)")).toBeNull();
    expect(run("stdevp(5)")).toBe(0);
  });

  it("computes percentiles and quartiles by interpolation", () => {
    expect(run("percentile({{f-scores}}, 0)")).toBe(4);
    expect(run("percentile({{f-scores}}, 1)")).toBe(42);
    expect(run("percentile({{f-scores}}, 0.5)")).toBe(15.5);
    expect(run("quartile({{f-scores}}, 2)")).toBe(15.5);
    expect(run("quartile({{f-scores}}, 0)")).toBe(4);
    expect(run("quartile({{f-scores}}, 4)")).toBe(42);
  });

  it("finds the most frequent value, including for text", () => {
    expect(run('mode("a", "b", "a")')).toBe("a");
    expect(run("mode(1, 2, 2, 3)")).toBe(2);
    expect(run("countunique(1, 1, 2)")).toBe(2);
  });

  it("returns null rather than NaN on empty input", () => {
    for (const fn of ["median", "stdev", "stdevp", "variance", "geomean", "harmean"]) {
      expect(run(`${fn}({{f-empty}})`), fn).toBeNull();
    }
    expect(run("percentile({{f-empty}}, 0.5)")).toBeNull();
  });

  it("computes the other means", () => {
    near("geomean(1, 4, 16)", 4);
    near("harmean(1, 2, 4)", 12 / 7, 9);
    // Undefined for non-positive values — null, not NaN.
    expect(run("geomean(1, 0)")).toBeNull();
  });
});
