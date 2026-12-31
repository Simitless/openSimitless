import type { Plan } from "./index";

/** B172 — what a plan comes to, month by month. */

export interface PlanMonth {
  /** `YYYY-MM`. */
  month: string;
  joined: number;
  /** Still in their trial at the end of the month. */
  onTrial: number;
  converted: number;
  /** Monthly revenue, at the month's end, by what it is paid on. */
  trial: number;
  monthly: number;
  yearly: number;
  recurring: number;
  /** Of last month's recurring revenue. */
  lost: number;
  /** What is invoiced: a trial for its length and a year for the year, at the start. */
  invoiced: { trial: number; monthly: number; yearly: number; total: number };
}

export function addMonths(month: string, count: number): string {
  const [year = 1970, number = 1] = month.split("-").map(Number);
  const at = year * 12 + (number - 1) + count;
  return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`;
}

/**
 * Those who join are on trial for `trial` months, then so many in a hundred
 * become customers, some paying by the month and some by the year. Each month
 * loses a share of the customers of the one before.
 *
 * Fractions of a customer are kept. This is what to expect on average, and
 * rounding every month would lose most of a small company's growth.
 */
export function project(plan: Plan): PlanMonth[] {
  const { trial, before } = plan;
  // Who joined in month `at`; the months before the plan starts count too, as
  // their trials end inside it. `before` ends with the month just before.
  const joinedIn = (at: number): number =>
    at >= 0 ? (plan.months[at]?.joined ?? 0) : (before[before.length + at] ?? 0);
  const kept = 1 - plan.churn / 100;
  let { monthly, yearly } = plan.opening;
  // Nothing says when existing yearly customers renew, so theirs is spread.
  let openingYearly = yearly;
  /** Each month's new yearly customers, invoiced again every twelve. */
  const renewing: { from: number; revenue: number }[] = [];

  return plan.months.map(({ joined, rate }, at) => {
    const had = monthly + yearly;
    monthly *= kept;
    yearly *= kept;
    openingYearly *= kept;
    for (const group of renewing) group.revenue *= kept;
    const lost = had - monthly - yearly;

    const converted = (joinedIn(at - trial) * rate) / 100;
    const onYearly = (converted * plan.yearly) / 100;
    monthly += (converted - onYearly) * plan.price * (1 + plan.uplift / 100);
    yearly += onYearly * plan.price;
    renewing.push({ from: at, revenue: onYearly * plan.price });

    let onTrial = 0;
    for (let ago = 0; ago < trial; ago++) onTrial += joinedIn(at - ago);
    const trialPrice = plan.trialPaid ? plan.price : 0;
    const invoiced = {
      trial: trial > 0 ? joined * trial * trialPrice : 0,
      monthly,
      yearly:
        openingYearly +
        12 *
          renewing
            .filter((group) => (at - group.from) % 12 === 0)
            .reduce((sum, group) => sum + group.revenue, 0),
    };
    return {
      month: addMonths(plan.start, at),
      joined,
      onTrial,
      converted,
      trial: onTrial * trialPrice,
      monthly,
      yearly,
      recurring: onTrial * trialPrice + monthly + yearly,
      lost,
      invoiced: { ...invoiced, total: invoiced.trial + invoiced.monthly + invoiced.yearly },
    };
  });
}

/** The plan beside what came in, for the months that are over. */
export function against(
  planned: { month: string; amount: number }[],
  actual: Record<string, number>,
  now: string,
): { rows: { month: string; planned: number; actual: number }[]; gap: number } {
  const rows = planned
    // A month that is running would always look like a shortfall.
    .filter(({ month }) => month < now)
    .map(({ month, amount }) => ({ month, planned: amount, actual: actual[month] ?? 0 }));
  return { rows, gap: rows.reduce((sum, row) => sum + row.actual - row.planned, 0) };
}
