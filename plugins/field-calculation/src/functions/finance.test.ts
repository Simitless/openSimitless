import { describe, expect, it } from "vitest";
import { evaluateFormula } from "../evaluator";

/**
 * Expected values are Excel's, for a loan of 1000 over 10 periods at 10% —
 * numbers small enough to check by hand and standard enough to compare against
 * any spreadsheet.
 *
 * The signs matter as much as the magnitudes: Excel's convention is that money
 * leaving your account is negative, and getting it backwards is the classic
 * finance-function bug, so every assertion here pins the sign.
 */
const run = (formula: string) => evaluateFormula(formula, {});
const near = (formula: string, expected: number, digits = 6) =>
  expect(run(formula) as number, formula).toBeCloseTo(expected, digits);

const PAYMENT = -162.745394883;

describe("time value of money", () => {
  it("computes the payment on a loan, as a negative outflow", () => {
    near("pmt(0.1, 10, 1000)", PAYMENT);
    // A real mortgage: 200k over 30 years at 5% is about 1073.64 a month.
    near("pmt(0.05 / 12, 360, 200000)", -1073.643246, 5);
    // Zero interest degrades to plain division, not a divide-by-zero.
    near("pmt(0, 10, 1000)", -100);
    expect(run("pmt(0.1, 0, 1000)")).toBeNull();
  });

  it("computes future and present value, which invert each other", () => {
    near("fv(0.1, 10, -100)", 1593.742460);
    near("pv(0.1, 10, -100)", 614.456711);
    near("fv(0, 10, -100)", 1000);
    near("pv(0, 10, -100)", 1000);
    // pv of the payment stream is the loan itself.
    near(`pv(0.1, 10, ${PAYMENT})`, 1000, 5);
  });

  it("solves for the number of periods and for the rate", () => {
    near(`nper(0.1, ${PAYMENT}, 1000)`, 10, 6);
    near("nper(0, -100, 1000)", 10);
    expect(run("nper(0.1, 0, 1000)")).toBeNull();
    near(`rate(10, ${PAYMENT}, 1000)`, 0.1, 8);
  });

  it("splits a payment into interest and principal that add back up", () => {
    // Period 1 interest on 1000 at 10% is exactly 100, paid out.
    near("ipmt(0.1, 1, 10, 1000)", -100);
    near("ppmt(0.1, 1, 10, 1000)", PAYMENT + 100);
    for (const period of [1, 5, 10]) {
      near(`ipmt(0.1, ${period}, 10, 1000) + ppmt(0.1, ${period}, 10, 1000)`, PAYMENT, 6);
    }
    // Out-of-range periods are null, not a silently wrong number.
    expect(run("ipmt(0.1, 0, 10, 1000)")).toBeNull();
    expect(run("ipmt(0.1, 11, 10, 1000)")).toBeNull();
  });

  it("handles payments at the start of the period (annuity due)", () => {
    // Paying upfront is cheaper: the payment is the ordinary one ÷ (1+rate).
    near("pmt(0.1, 10, 1000, 0, 1)", PAYMENT / 1.1);
    // …and the first payment accrues no interest at all.
    near("ipmt(0.1, 1, 10, 1000, 0, 1)", 0);
    for (const period of [1, 4, 10]) {
      near(
        `ipmt(0.1, ${period}, 10, 1000, 0, 1) + ppmt(0.1, ${period}, 10, 1000, 0, 1)`,
        PAYMENT / 1.1,
        6,
      );
    }
  });
});

describe("investment appraisal", () => {
  it("discounts a cashflow series (first flow is one period out, as in Excel)", () => {
    near("npv(0.1, 100, 100, 100)", 248.685199);
    near("npv(0, 100, 100)", 200);
    // The initial outlay sits outside npv, by the same convention.
    near("-200 + npv(0.1, 100, 100, 100)", 48.685199);
  });

  it("finds the internal rate of return, and refuses impossible series", () => {
    // -100 + 60/(1+r) + 60/(1+r)² = 0 → r ≈ 13.0662%, which Excel agrees with.
    const irrOf = (flows: number[]) => evaluateFormula("irr({{f-flows}})", { "f-flows": flows });
    expect(irrOf([-100, 60, 60]) as number).toBeCloseTo(0.130662, 6);
    expect(irrOf([-1000, 500, 500, 500]) as number).toBeCloseTo(0.23375, 4);
    // A series with no sign change has no rate — null, not a wild number.
    expect(irrOf([100, 60, 60])).toBeNull();
    expect(irrOf([-100, -60])).toBeNull();
    expect(irrOf([100])).toBeNull();
    expect(irrOf([])).toBeNull();
    // The rate it returns really does zero the NPV.
    const rate = irrOf([-100, 60, 60]) as number;
    expect(-100 + 60 / (1 + rate) + 60 / (1 + rate) ** 2).toBeCloseTo(0, 8);
  });

  it("discounts irregularly-dated cashflows", () => {
    const values = { "f-flows": [-1000, 1100], "f-dates": ["2026-01-01", "2027-01-01"] };
    // One year apart at 10% — the 1100 discounts back to exactly 1000.
    expect(evaluateFormula("xnpv(0.1, {{f-flows}}, {{f-dates}})", values) as number).toBeCloseTo(
      -1000 + 1100 / 1.1 ** (365 / 365),
      6,
    );
  });
});

describe("depreciation", () => {
  it("does straight-line, sum-of-years and declining-balance", () => {
    near("sln(10000, 1000, 5)", 1800);
    expect(run("sln(10000, 1000, 0)")).toBeNull();
    near("syd(10000, 1000, 5, 1)", 3000);
    near("syd(10000, 1000, 5, 5)", 600);
    near("ddb(10000, 1000, 5, 1)", 4000);
    near("ddb(10000, 1000, 5, 2)", 2400);
    expect(run("ddb(10000, 1000, 5, 6)")).toBeNull();
  });

  it("never depreciates below the salvage value", () => {
    // By period 5 the book value has already reached salvage; the remaining
    // charge must be 0, not a further 40% of the floor.
    const total = [1, 2, 3, 4, 5]
      .map((period) => run(`ddb(10000, 1000, 5, ${period})`) as number)
      .reduce((a, b) => a + b, 0);
    expect(total).toBeLessThanOrEqual(9000 + 1e-9);
    expect(run("ddb(10000, 1000, 5, 5)") as number).toBeGreaterThanOrEqual(0);
  });
});
