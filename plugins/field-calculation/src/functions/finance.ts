import { arr, date, num, numbers, type FormulaMap } from "../values";

/**
 * Time-value-of-money and depreciation functions, Excel-compatible.
 *
 * Sign convention follows Excel: money you pay out is negative, money you
 * receive is positive. `pmt(0.05/12, 360, 200000)` is therefore about -1073.64
 * — a payment leaving your account. Getting this backwards is the classic
 * finance-function bug, so the tests pin the signs.
 *
 * `type` is 0 for payments at the END of each period (the default, an ordinary
 * annuity) and 1 for the beginning (an annuity-due, e.g. rent paid upfront).
 *
 * The two iterative functions (`rate`, `irr`) run a **fixed** number of
 * Newton/bisection steps and return null on non-convergence, never looping on
 * user input — and, being fixed, they are deterministic, which the stored
 * computed value depends on.
 */

const MAX_ITERATIONS = 128;
const TOLERANCE = 1e-10;

/** (1+r)^n, with the r=0 case that most of these formulas special-case. */
const growth = (rate: number, periods: number): number => (1 + rate) ** periods;

/** Future value of a series — the shared kernel of pmt/fv/pv/nper. */
function futureValue(
  rate: number,
  periods: number,
  payment: number,
  present: number,
  type: number,
) {
  if (rate === 0) return -(present + payment * periods);
  const factor = growth(rate, periods);
  return -(present * factor + (payment * (1 + rate * type) * (factor - 1)) / rate);
}

export const FINANCE_FUNCTIONS: FormulaMap = {
  /** pmt(rate, nper, pv, fv?, type?) — the periodic payment of a loan. */
  pmt: (rate, nper, pv, fv, type) => {
    const r = num(rate);
    const n = num(nper);
    const present = num(pv);
    const future = num(fv ?? 0);
    const due = num(type ?? 0);
    if (n === 0) return null;
    if (r === 0) return -(present + future) / n;
    const factor = growth(r, n);
    return -((present * factor + future) * r) / ((1 + r * due) * (factor - 1));
  },

  /** fv(rate, nper, pmt, pv?, type?) — what a savings plan is worth at the end. */
  fv: (rate, nper, pmt, pv, type) =>
    futureValue(num(rate), num(nper), num(pmt), num(pv ?? 0), num(type ?? 0)),

  /** pv(rate, nper, pmt, fv?, type?) — today's worth of a future stream. */
  pv: (rate, nper, pmt, fv, type) => {
    const r = num(rate);
    const n = num(nper);
    const payment = num(pmt);
    const future = num(fv ?? 0);
    const due = num(type ?? 0);
    if (r === 0) return -(future + payment * n);
    const factor = growth(r, n);
    return -(future + (payment * (1 + r * due) * (factor - 1)) / r) / factor;
  },

  /** nper(rate, pmt, pv, fv?, type?) — how many periods to pay a loan off. */
  nper: (rate, pmt, pv, fv, type) => {
    const r = num(rate);
    const payment = num(pmt);
    const present = num(pv);
    const future = num(fv ?? 0);
    const due = num(type ?? 0);
    if (payment === 0) return null;
    if (r === 0) return -(present + future) / payment;
    const adjusted = payment * (1 + r * due);
    const numerator = adjusted - future * r;
    const denominator = present * r + adjusted;
    // Both are normally NEGATIVE for a loan (payments leave the account); only
    // their ratio has to be positive for the logarithm to exist.
    if (denominator === 0 || numerator / denominator <= 0) return null;
    return Math.log(numerator / denominator) / Math.log(1 + r);
  },

  /**
   * rate(nper, pmt, pv, fv?, type?, guess?) — the periodic interest rate,
   * solved by Newton's method. Null when it does not converge.
   */
  rate: (nper, pmt, pv, fv, type, guess) => {
    const n = num(nper);
    const payment = num(pmt);
    const present = num(pv);
    const future = num(fv ?? 0);
    const due = num(type ?? 0);
    let r = guess === undefined ? 0.1 : num(guess);
    for (let i = 0; i < MAX_ITERATIONS; i++) {
      const value = futureValue(r, n, payment, present, due) - future;
      if (Math.abs(value) < TOLERANCE) return r;
      // Numerical derivative: the closed form is long and error-prone, and a
      // central difference converges just as well over this many iterations.
      const step = 1e-7;
      const slope =
        (futureValue(r + step, n, payment, present, due) -
          futureValue(r - step, n, payment, present, due)) /
        (2 * step);
      if (!Number.isFinite(slope) || slope === 0) return null;
      const next = r - value / slope;
      if (!Number.isFinite(next)) return null;
      if (Math.abs(next - r) < TOLERANCE) return next;
      r = next;
    }
    return null;
  },

  /** ipmt(rate, per, nper, pv, fv?, type?) — the interest part of payment `per`. */
  ipmt: (rate, per, nper, pv, fv, type) => {
    const r = num(rate);
    const period = num(per);
    const n = num(nper);
    const present = num(pv);
    const future = num(fv ?? 0);
    const due = num(type ?? 0);
    if (period < 1 || period > n) return null;
    const payment = FINANCE_FUNCTIONS.pmt!(r, n, present, future, due) as number | null;
    if (payment === null) return null;
    // Balance remaining before this period's payment. `futureValue` already
    // carries the outflow sign, so the interest is balance × rate directly —
    // negating here would report interest as income.
    if (due === 1 && period === 1) return 0; // paid upfront: no interest accrued yet
    const balance = futureValue(r, period - 1, payment, present, due);
    return due === 1 ? (balance * r) / (1 + r) : balance * r;
  },

  /** ppmt(rate, per, nper, pv, fv?, type?) — the principal part of payment `per`. */
  ppmt: (rate, per, nper, pv, fv, type) => {
    const payment = FINANCE_FUNCTIONS.pmt!(
      num(rate),
      num(nper),
      num(pv),
      num(fv ?? 0),
      num(type ?? 0),
    ) as number | null;
    const interest = FINANCE_FUNCTIONS.ipmt!(
      num(rate),
      num(per),
      num(nper),
      num(pv),
      num(fv ?? 0),
      num(type ?? 0),
    ) as number | null;
    return payment === null || interest === null ? null : payment - interest;
  },

  /**
   * npv(rate, ...cashflows) — net present value. Excel discounts the FIRST
   * cashflow by one period (it is end-of-period-1, not today); we match that,
   * so an initial outlay belongs outside: `-cost + npv(rate, ...)`.
   */
  npv: (rate, ...cashflows) => {
    const r = num(rate);
    return numbers(cashflows).reduce(
      (total, flow, index) => total + flow / growth(r, index + 1),
      0,
    );
  },

  /**
   * irr(cashflows, guess?) — the rate at which npv is zero. Solved by
   * bisection over a bracketed range, which cannot diverge the way Newton can
   * on the sign-flipping series these cashflows usually are.
   */
  irr: (cashflows, guess) => {
    const flows = numbers([cashflows]);
    if (flows.length < 2) return null;
    // Needs at least one sign change, or no rate exists.
    const positive = flows.some((flow) => flow > 0);
    const negative = flows.some((flow) => flow < 0);
    if (!positive || !negative) return null;
    const npvAt = (r: number) =>
      flows.reduce((total, flow, index) => total + flow / growth(r, index), 0);
    let low = -0.9999;
    let high = guess === undefined ? 10 : Math.max(1, num(guess) * 10);
    let valueLow = npvAt(low);
    let valueHigh = npvAt(high);
    if (valueLow * valueHigh > 0) return null;
    for (let i = 0; i < MAX_ITERATIONS; i++) {
      const mid = (low + high) / 2;
      const value = npvAt(mid);
      if (Math.abs(value) < TOLERANCE || high - low < TOLERANCE) return mid;
      if (value * valueLow < 0) {
        high = mid;
        valueHigh = value;
      } else {
        low = mid;
        valueLow = value;
      }
    }
    return (low + high) / 2;
  },

  /**
   * xnpv(rate, cashflows, dates) — net present value of irregularly-timed
   * cashflows, discounted on a 365-day year from the first date.
   */
  xnpv: (rate, cashflows, dates) => {
    const flows = numbers([cashflows]);
    const times = arr(dates).map((value) => date(value).getTime());
    if (flows.length === 0 || times.length < flows.length) return null;
    const start = times[0]!;
    const r = num(rate);
    return flows.reduce((total, flow, index) => {
      const days = (times[index]! - start) / 86_400_000;
      return total + flow / growth(r, days / 365);
    }, 0);
  },

  /** sln(cost, salvage, life) — straight-line depreciation per period. */
  sln: (cost, salvage, life) => (num(life) === 0 ? null : (num(cost) - num(salvage)) / num(life)),

  /** syd(cost, salvage, life, per) — sum-of-years'-digits depreciation. */
  syd: (cost, salvage, life, per) => {
    const n = num(life);
    const period = num(per);
    if (n <= 0 || period < 1 || period > n) return null;
    return ((num(cost) - num(salvage)) * (n - period + 1) * 2) / (n * (n + 1));
  },

  /**
   * ddb(cost, salvage, life, period, factor?) — double-declining-balance
   * depreciation, never depreciating below the salvage value.
   */
  ddb: (cost, salvage, life, period, factor) => {
    const total = num(cost);
    const floorValue = num(salvage);
    const n = num(life);
    const target = num(period);
    const rate = (factor === undefined ? 2 : num(factor)) / n;
    if (n <= 0 || target < 1 || target > n) return null;
    let book = total;
    let depreciation = 0;
    for (let i = 1; i <= target; i++) {
      depreciation = Math.min(book * rate, Math.max(0, book - floorValue));
      book -= depreciation;
    }
    return depreciation;
  },
};
