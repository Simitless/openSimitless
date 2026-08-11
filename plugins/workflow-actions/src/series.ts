/**
 * The pure half of the generateSeries action (B43): dates and amounts for a
 * schedule of records — instalments under a loan, depreciation lines, a run
 * of recurring invoices.
 *
 * Two places a naive implementation quietly produces wrong money, both kept
 * out of reach here:
 *
 * - **Dates never touch `Date`.** A month step is calendar arithmetic on
 *   `YYYY-MM-DD` parts, clamped to the target month's length — Jan 31 steps
 *   to Feb 28 (29 in a leap year), and stays anchored to the 31st where the
 *   month has one, which is what "monthly on the 31st" means on paper.
 *   `Date` would answer Mar 2/3 for the same question, time-zone depending.
 * - **Division is largest-remainder over scaled integers.** 100.00 over 3 is
 *   33.34 + 33.33 + 33.33 — the extra cents go to the FIRST lines, one each,
 *   and the lines sum back to the total exactly. Splitting through floats
 *   and rounding per line loses or invents a cent, which is the difference
 *   between a schedule an accountant posts and one they retype.
 */

export type SeriesStep = "day" | "week" | "month" | "year";

export const SERIES_STEPS: readonly SeriesStep[] = ["day", "week", "month", "year"];

/** The most lines one action may generate — a ten-year monthly schedule. */
export const MAX_SERIES = 120;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

const daysInMonth = (year: number, month: number): number =>
  // Day 0 of the next month IS the last day of this one — pure arithmetic,
  // but written out so no Date object is involved.
  [
    31,
    (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ][month - 1] ?? 30;

const pad = (value: number): string => String(value).padStart(2, "0");

/**
 * The dates of an n-line series from `start`, stepping by `step`. The DAY of
 * the start anchors month/year steps: a series started on the 31st lands on
 * each month's 31st where it exists and the month's last day where it
 * doesn't, rather than drifting to the 1st of the month after.
 */
export function seriesDates(start: string, step: SeriesStep, count: number): string[] | null {
  const match = DATE_RE.exec(start.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;

  const dates: string[] = [];
  for (let index = 0; index < count; index++) {
    if (step === "month" || step === "year") {
      const months = step === "month" ? index : index * 12;
      const total = month - 1 + months;
      const y = year + Math.floor(total / 12);
      const m = (total % 12) + 1;
      dates.push(`${y}-${pad(m)}-${pad(Math.min(day, daysInMonth(y, m)))}`);
    } else {
      const stride = step === "week" ? 7 : 1;
      // Day steps walk forward date-by-date; count is capped at 120 and a
      // week stride walks 7 per line, so this stays a few thousand rounds.
      let [y, m, d] = [year, month, day];
      for (let walked = 0; walked < index * stride; walked++) {
        d += 1;
        if (d > daysInMonth(y, m)) {
          d = 1;
          m += 1;
          if (m > 12) {
            m = 1;
            y += 1;
          }
        }
      }
      dates.push(`${y}-${pad(m)}-${pad(d)}`);
    }
  }
  return dates;
}

/**
 * Split a decimal total into n parts that sum back exactly. Scale is the
 * total's own (a total of "100" splits to whole units; "100.00" to cents);
 * the remainder is distributed one smallest unit at a time to the first
 * lines (largest-remainder method).
 */
export function splitExactly(total: string, count: number): string[] | null {
  const trimmed = total.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed) || count < 1) return null;
  const negative = trimmed.startsWith("-");
  const [whole = "0", frac = ""] = (negative ? trimmed.slice(1) : trimmed).split(".");
  const scale = frac.length;
  const scaled = BigInt(whole + frac);
  const n = BigInt(count);
  const base = scaled / n;
  const remainder = Number(scaled % n);

  const render = (units: bigint): string => {
    const signed = negative && units !== 0n ? "-" : "";
    if (scale === 0) return `${signed}${units}`;
    const text = units.toString().padStart(scale + 1, "0");
    return `${signed}${text.slice(0, -scale)}.${text.slice(-scale)}`;
  };

  return Array.from({ length: count }, (_, index) => render(index < remainder ? base + 1n : base));
}
