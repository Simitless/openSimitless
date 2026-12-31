import { describe, expect, it } from "vitest";
import plugin, { addMonths, against, asPlan, type Plan, project } from "./index";

const base: Plan = {
  start: "2026-11",
  months: Array.from({ length: 14 }, () => ({ joined: 0, rate: 50 })),
  price: 100,
  trial: 0,
  trialPaid: false,
  yearly: 0,
  uplift: 0,
  churn: 0,
  opening: { monthly: 0, yearly: 0 },
  before: [],
};
const joining = (...joined: number[]) =>
  base.months.map((month, at) => ({ ...month, joined: joined[at] ?? 0 }));

it("addMonths crosses a year", () => {
  expect(addMonths("2026-11", 2)).toBe("2027-01");
  expect(addMonths("2026-01", -1)).toBe("2025-12");
});

describe("project", () => {
  it("turns those who join into customers after their trial, at that month's rate", () => {
    const months = joining(10);
    months[3] = { joined: 0, rate: 20 };
    const rows = project({ ...base, months, trial: 3, trialPaid: true });
    expect(rows.slice(0, 5).map((row) => row.onTrial)).toEqual([10, 10, 10, 0, 0]);
    expect(rows.slice(0, 5).map((row) => row.recurring)).toEqual([1000, 1000, 1000, 200, 200]);
    // Three months invoiced on joining, and then by the month.
    expect(rows.slice(0, 5).map((row) => row.invoiced.total)).toEqual([3000, 0, 0, 200, 200]);
  });

  it("counts the trials that were running when it starts", () => {
    const rows = project({ ...base, trial: 3, before: [6, 4, 2] });
    expect(rows.slice(0, 4).map((row) => row.converted)).toEqual([3, 2, 1, 0]);
  });

  it("invoices a year at once and again a year later, less those who left", () => {
    const rows = project({ ...base, months: joining(2), yearly: 100, churn: 10 });
    expect(rows[0]?.recurring).toBe(100);
    expect(rows[0]?.invoiced.yearly).toBe(1200);
    expect(rows[1]?.invoiced.yearly).toBe(0);
    expect(rows[12]?.invoiced.yearly).toBeCloseTo(1200 * 0.9 ** 12);
  });

  it("starts from what there is, less what is lost, and charges more by the month", () => {
    const rows = project({
      ...base,
      months: joining(2),
      uplift: 20,
      churn: 10,
      opening: { monthly: 1000, yearly: 500 },
    });
    expect(rows[0]?.lost).toBeCloseTo(150);
    expect(rows[0]?.recurring).toBeCloseTo(1350 + 120);
    // Nobody knows when they renew: a twelfth each month.
    expect(rows[0]?.invoiced.yearly).toBeCloseTo(450);
  });
});

it("against leaves out the month that is running", () => {
  const planned = ["2026-11", "2026-12", "2027-01"].map((month) => ({ month, amount: 100 }));
  const { rows, gap } = against(planned, { "2026-11": 130, "2027-01": 5 }, "2027-01");
  expect(rows).toEqual([
    { month: "2026-11", planned: 100, actual: 130 },
    { month: "2026-12", planned: 100, actual: 0 },
  ]);
  expect(gap).toBe(-70);
});

it("the field refuses what is not a plan and what cannot be", () => {
  const [field] = plugin.fieldTypes ?? [];
  const ok = (value: unknown) => field?.validate(value as never, {}).ok;
  expect(ok(base)).toBe(true);
  expect(ok({ ...base, churn: 120 })).toBe(false);
  expect(ok({ ...base, start: "2026-13" })).toBe(false);
  expect(ok({ ...base, months: [] })).toBe(false);
  expect(asPlan({ start: "2026-11" })).toBeNull();
  expect(field?.toText?.(base as never, {}, { zone: "UTC" })).toBe(
    "2026-11, 14 months: 0 → 0 a month",
  );
});
