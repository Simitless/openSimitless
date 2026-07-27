import { items, num, numbers, str, type FormulaMap, type Value } from "../values";

/**
 * Trigonometry, integer maths and descriptive statistics.
 *
 * The statistics group is the one that matters most on this platform: with
 * `backlinks("f-order","f-total")` returning a list of values, `median(...)` /
 * `stdev(...)` over a relation is the natural way to summarise related records.
 * Every one of them therefore accepts both loose arguments (`median(1,2,3)`)
 * and a single array (`median(backlinks(…))`) — see `numbers()`, which also
 * drops blanks rather than reading them as 0, so one empty cell in a relation
 * does not drag an average down.
 *
 * Angles are in radians (Excel convention); `degrees`/`radians` convert.
 */

/** Sorted copy — the basis of median, percentile and quartile. */
const sorted = (values: number[]): number[] => [...values].sort((a, b) => a - b);

/** Linear-interpolation percentile (Excel PERCENTILE.INC), fraction in [0,1]. */
function percentileOf(values: number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const list = sorted(values);
  const clamped = Math.min(1, Math.max(0, fraction));
  const position = clamped * (list.length - 1);
  const low = Math.floor(position);
  const high = Math.ceil(position);
  if (low === high) return list[low]!;
  return list[low]! + (list[high]! - list[low]!) * (position - low);
}

/** Sum of squared deviations from the mean — shared by variance and stdev. */
function sumSquaredDeviations(values: number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return values.reduce((total, value) => total + (value - mean) ** 2, 0);
}

/** Sample (n-1) or population (n) variance; null when there is too little data. */
function varianceOf(values: number[], population: boolean): number | null {
  const divisor = population ? values.length : values.length - 1;
  if (divisor <= 0) return null;
  return sumSquaredDeviations(values) / divisor;
}

export const MATH_FUNCTIONS: FormulaMap = {
  // ---- trigonometry ----
  sin: (value) => Math.sin(num(value)),
  cos: (value) => Math.cos(num(value)),
  tan: (value) => Math.tan(num(value)),
  asin: (value) => Math.asin(num(value)),
  acos: (value) => Math.acos(num(value)),
  atan: (value) => Math.atan(num(value)),
  /** atan2(y, x) — note Excel's ATAN2 takes (x, y); we follow the maths order. */
  atan2: (y, x) => Math.atan2(num(y), num(x)),
  sinh: (value) => Math.sinh(num(value)),
  cosh: (value) => Math.cosh(num(value)),
  tanh: (value) => Math.tanh(num(value)),
  degrees: (value) => (num(value) * 180) / Math.PI,
  radians: (value) => (num(value) * Math.PI) / 180,
  pi: () => Math.PI,
  e: () => Math.E,

  // ---- integer / rounding ----
  /** int(x) — rounds DOWN, toward -∞ (Excel INT), unlike `trunc`. */
  int: (value) => Math.floor(num(value)),
  /** roundup(x, digits?) — away from zero, at a digit count (Excel ROUNDUP). */
  roundup: (value, digits) => {
    const factor = 10 ** num(digits ?? 0);
    const scaled = num(value) * factor;
    return (scaled < 0 ? -Math.ceil(-scaled) : Math.ceil(scaled)) / factor;
  },
  /** rounddown(x, digits?) — toward zero (Excel ROUNDDOWN). */
  rounddown: (value, digits) => {
    const factor = 10 ** num(digits ?? 0);
    const scaled = num(value) * factor;
    return (scaled < 0 ? -Math.floor(-scaled) : Math.floor(scaled)) / factor;
  },
  /** mround(x, step) — nearest multiple of step (Excel MROUND). */
  mround: (value, step) => (num(step) === 0 ? 0 : Math.round(num(value) / num(step)) * num(step)),
  /** quotient(a, b) — integer part of a division; null on divide-by-zero. */
  quotient: (a, b) => (num(b) === 0 ? null : Math.trunc(num(a) / num(b))),
  gcd: (...args) => {
    const values = numbers(args).map((value) => Math.abs(Math.trunc(value)));
    if (values.length === 0) return 0;
    return values.reduce((a, b) => {
      let [x, y] = [a, b];
      while (y > 0) [x, y] = [y, x % y];
      return x;
    });
  },
  lcm: (...args) => {
    const values = numbers(args).map((value) => Math.abs(Math.trunc(value)));
    if (values.length === 0) return 0;
    if (values.includes(0)) return 0;
    const gcd2 = (a: number, b: number) => {
      let [x, y] = [a, b];
      while (y > 0) [x, y] = [y, x % y];
      return x;
    };
    return values.reduce((a, b) => (a / gcd2(a, b)) * b);
  },
  /** factorial(n) — null for negatives or beyond 170, where doubles overflow. */
  factorial: (value) => {
    const n = Math.trunc(num(value));
    if (n < 0 || n > 170) return null;
    let total = 1;
    for (let i = 2; i <= n; i++) total *= i;
    return total;
  },
  /** combin(n, k) — binomial coefficient, computed without overflowing n!. */
  combin: (n, k) => {
    const total = Math.trunc(num(n));
    const choose = Math.trunc(num(k));
    if (choose < 0 || total < 0 || choose > total) return null;
    let result = 1;
    for (let i = 1; i <= Math.min(choose, total - choose); i++) {
      result = (result * (total - i + 1)) / i;
    }
    return Math.round(result);
  },
  permut: (n, k) => {
    const total = Math.trunc(num(n));
    const take = Math.trunc(num(k));
    if (take < 0 || total < 0 || take > total) return null;
    let result = 1;
    for (let i = 0; i < take; i++) result *= total - i;
    return result;
  },
  sumsq: (...args) => numbers(args).reduce((total, value) => total + value ** 2, 0),

  // ---- descriptive statistics ----
  median: (...args) => {
    const list = sorted(numbers(args));
    if (list.length === 0) return null;
    const middle = Math.floor(list.length / 2);
    return list.length % 2 === 1 ? list[middle]! : (list[middle - 1]! + list[middle]!) / 2;
  },
  /**
   * mode(...) — the most frequent value. Works on text as well as numbers
   * (the most common tag, status, assignee), which Excel's MODE cannot do.
   * Ties resolve to whichever value reached its count first.
   */
  mode: (...args) => {
    const list = items(args).filter(
      (value) => value !== null && value !== undefined && value !== "",
    );
    if (list.length === 0) return null;
    const counts = new Map<string, { value: Value; count: number }>();
    for (const value of list) {
      const key = str(value);
      const seen = counts.get(key);
      if (seen) seen.count++;
      else counts.set(key, { value, count: 1 });
    }
    let best: { value: Value; count: number } | null = null;
    for (const entry of counts.values()) if (!best || entry.count > best.count) best = entry;
    return best?.value ?? null;
  },
  /** stdev(...) — SAMPLE standard deviation (n-1), Excel's STDEV.S. */
  stdev: (...args) => {
    const result = varianceOf(numbers(args), false);
    return result === null ? null : Math.sqrt(result);
  },
  /** stdevp(...) — POPULATION standard deviation (n), Excel's STDEV.P. */
  stdevp: (...args) => {
    const result = varianceOf(numbers(args), true);
    return result === null ? null : Math.sqrt(result);
  },
  variance: (...args) => varianceOf(numbers(args), false),
  variancep: (...args) => varianceOf(numbers(args), true),
  /** percentile(values, fraction) — fraction in [0,1], e.g. 0.9 for p90. */
  percentile: (values, fraction) => percentileOf(numbers([values]), num(fraction)),
  /** quartile(values, q) — q of 0..4; 2 is the median. */
  quartile: (values, q) => percentileOf(numbers([values]), Math.min(4, Math.max(0, num(q))) / 4),
  product: (...args) => {
    const values = numbers(args);
    return values.length === 0 ? 0 : values.reduce((total, value) => total * value, 1);
  },
  /** counta(...) — non-blank values, of any type (Excel COUNTA). */
  counta: (...args) =>
    items(args).filter((value) => value !== null && value !== undefined && value !== "").length,
  countblank: (...args) =>
    items(args).filter((value) => value === null || value === undefined || value === "").length,
  countunique: (...args) => new Set(items(args).map(str)).size,
  /** geomean(...) — geometric mean; null unless every value is positive. */
  geomean: (...args) => {
    const values = numbers(args);
    if (values.length === 0 || values.some((value) => value <= 0)) return null;
    const logSum = values.reduce((total, value) => total + Math.log(value), 0);
    return Math.exp(logSum / values.length);
  },
  /** harmean(...) — harmonic mean, the right average for rates. */
  harmean: (...args) => {
    const values = numbers(args);
    if (values.length === 0 || values.some((value) => value <= 0)) return null;
    return values.length / values.reduce((total, value) => total + 1 / value, 0);
  },
};
