import { arr, bool, num, numbers, str, type FormulaMap, type Value } from "../values";

/**
 * Rollups over related records — the highest-leverage group on this platform,
 * because relations are core to it.
 *
 * `backlinks("f-relation","f-amount")` and `refs(…)` return a **list of
 * values**, not a list of records, so these functions are built around value
 * lists first:
 *
 *     sumif(backlinks("f-orders","f-total"), ">", 100)
 *     countif(refs("f-lines","f-status"), "paid")
 *
 * The `*by` functions (`pluck`, `sortby`, `maxby`, `minby`) additionally handle
 * lists of objects, so they keep working unchanged if a future `records()`
 * accessor lands; given scalars they simply ignore the key argument rather than
 * returning nothing.
 */

type Predicate = (value: Value) => boolean;

/** Comparison operators accepted by the `*if` and `filterby` functions. */
const COMPARATORS: Record<string, (a: Value, b: Value) => boolean> = {
  "=": (a, b) => str(a) === str(b),
  "==": (a, b) => str(a) === str(b),
  "!=": (a, b) => str(a) !== str(b),
  "<>": (a, b) => str(a) !== str(b),
  ">": (a, b) => num(a) > num(b),
  ">=": (a, b) => num(a) >= num(b),
  "<": (a, b) => num(a) < num(b),
  "<=": (a, b) => num(a) <= num(b),
  contains: (a, b) => str(a).toLowerCase().includes(str(b).toLowerCase()),
  notcontains: (a, b) => !str(a).toLowerCase().includes(str(b).toLowerCase()),
  startswith: (a, b) => str(a).toLowerCase().startsWith(str(b).toLowerCase()),
  endswith: (a, b) => str(a).toLowerCase().endsWith(str(b).toLowerCase()),
};

const isBlank = (value: Value) => value === null || value === undefined || value === "";

/**
 * Build a predicate from either an explicit pair — `(">", 100)` — or a single
 * spreadsheet-style criteria string — `(">100")`, `("paid")`. Both spellings
 * exist because the first is unambiguous and the second is what someone
 * arriving from Excel will type.
 */
function predicateFrom(first: Value, second: Value | undefined): Predicate {
  if (second !== undefined) {
    const compare = COMPARATORS[str(first).toLowerCase()];
    if (compare) return (value) => compare(value, second);
    // An unknown operator must not silently match everything.
    throw new Error(`unknown comparison operator "${str(first)}"`);
  }
  const criteria = str(first).trim();
  if (criteria.toLowerCase() === "empty") return isBlank;
  if (criteria.toLowerCase() === "notempty") return (value) => !isBlank(value);
  const match = /^(<=|>=|<>|!=|<|>|=)\s*(.*)$/.exec(criteria);
  if (match) {
    const compare = COMPARATORS[match[1]!]!;
    return (value) => compare(value, match[2]!);
  }
  return (value) => str(value) === criteria;
}

/** Read `key` from an object item; scalars are returned as-is. */
const field = (item: Value, key: Value): Value => {
  if (item && typeof item === "object" && !Array.isArray(item) && key !== undefined) {
    return (item as Record<string, Value>)[str(key)] ?? null;
  }
  return item;
};

/** Comparable ordering that keeps numbers numeric and falls back to text. */
const compareValues = (a: Value, b: Value): number => {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const [x, y] = [Number(a), Number(b)];
  if (Number.isFinite(x) && Number.isFinite(y) && x !== y) return x - y;
  return str(a).localeCompare(str(b));
};

/** Guard against a formula asking for a million-element array. */
const MAX_GENERATED = 10_000;

export const ROLLUP_FUNCTIONS: FormulaMap = {
  /** pluck(list, key) — one property from each object; scalars pass through. */
  pluck: (list, key) => arr(list).map((item) => field(item, key)),

  /** sumif(list, ">", 100) or sumif(list, ">100") — sum of the matching values. */
  sumif: (list, first, second) => {
    const keep = predicateFrom(first, second);
    return numbers([arr(list).filter(keep)]).reduce((total, value) => total + value, 0);
  },
  countif: (list, first, second) => arr(list).filter(predicateFrom(first, second)).length,
  /** averageif(list, …) — null rather than 0 when nothing matches. */
  averageif: (list, first, second) => {
    const matched = numbers([arr(list).filter(predicateFrom(first, second))]);
    return matched.length === 0
      ? null
      : matched.reduce((total, value) => total + value, 0) / matched.length;
  },
  maxif: (list, first, second) => {
    const matched = numbers([arr(list).filter(predicateFrom(first, second))]);
    return matched.length === 0 ? null : Math.max(...matched);
  },
  minif: (list, first, second) => {
    const matched = numbers([arr(list).filter(predicateFrom(first, second))]);
    return matched.length === 0 ? null : Math.min(...matched);
  },
  /** filterby(list, ">", 100) — the matching values themselves. */
  filterby: (list, first, second) => arr(list).filter(predicateFrom(first, second)),

  /** sortby(list, key?, "desc"?) — stable sort, numeric where both sides are. */
  sortby: (list, key, direction) => {
    const descending = str(direction).toLowerCase().startsWith("desc");
    const sorted = [...arr(list)].sort((a, b) => compareValues(field(a, key), field(b, key)));
    return descending ? sorted.reverse() : sorted;
  },
  /** maxby(list, key) — the ITEM with the largest key, not the key itself. */
  maxby: (list, key) => {
    const list_ = arr(list);
    if (list_.length === 0) return null;
    return list_.reduce((best, item) =>
      compareValues(field(item, key), field(best, key)) > 0 ? item : best,
    );
  },
  minby: (list, key) => {
    const list_ = arr(list);
    if (list_.length === 0) return null;
    return list_.reduce((best, item) =>
      compareValues(field(item, key), field(best, key)) < 0 ? item : best,
    );
  },

  /** groupcount(list) — how many times each distinct value occurs. */
  groupcount: (list) => {
    const counts: Record<string, number> = {};
    for (const item of arr(list)) {
      const key = str(item);
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  },

  /** any(list) / any(list, op, value) — true when at least one matches. */
  any: (list, first, second) =>
    first === undefined
      ? arr(list).some(bool)
      : arr(list).some(predicateFrom(first, second)),
  /** every(list) / every(list, op, value) — true when all match; true if empty. */
  every: (list, first, second) =>
    first === undefined
      ? arr(list).every(bool)
      : arr(list).every(predicateFrom(first, second)),
  none: (list, first, second) =>
    first === undefined
      ? !arr(list).some(bool)
      : !arr(list).some(predicateFrom(first, second)),

  /** sequence(count, start?, step?) — [start, start+step, …]. */
  sequence: (count, start, step) => {
    const total = Math.max(0, Math.min(MAX_GENERATED, Math.trunc(num(count))));
    const from = start === undefined ? 1 : num(start);
    const by = step === undefined ? 1 : num(step);
    return Array.from({ length: total }, (_, index) => from + index * by);
  },
  /** rangearray(from, to, step?) — inclusive of `from`, up to `to`. */
  rangearray: (from, to, step) => {
    const start = num(from);
    const end = num(to);
    const by = step === undefined ? (end >= start ? 1 : -1) : num(step);
    if (by === 0) return [];
    const length = Math.floor((end - start) / by) + 1;
    if (length <= 0) return [];
    return Array.from({ length: Math.min(MAX_GENERATED, length) }, (_, i) => start + i * by);
  },

  take: (list, count) => arr(list).slice(0, Math.max(0, num(count))),
  drop: (list, count) => arr(list).slice(Math.max(0, num(count))),
  /** sumproduct(a, b) — element-wise product summed; extra elements ignored. */
  sumproduct: (a, b) => {
    const left = numbers([a]);
    const right = numbers([b]);
    const length = Math.min(left.length, right.length);
    let total = 0;
    for (let i = 0; i < length; i++) total += left[i]! * right[i]!;
    return total;
  },
  /**
   * lookup(needle, keys, values) — the value positionally matching the first
   * key equal to `needle` (VLOOKUP over two parallel relation rollups).
   */
  lookup: (needle, keys, values) => {
    const index = arr(keys).map(str).indexOf(str(needle));
    return index === -1 ? null : (arr(values)[index] ?? null);
  },
  /** cumulative(list) — running totals, for charting a relation over time. */
  cumulative: (list) => {
    let running = 0;
    return numbers([list]).map((value) => (running += value));
  },
  /** rank(value, list, "asc"?) — 1-based position of a value in a list. */
  rank: (value, list, direction) => {
    const ascending = str(direction).toLowerCase().startsWith("asc");
    const sorted = numbers([list]).sort((a, b) => (ascending ? a - b : b - a));
    const index = sorted.indexOf(num(value));
    return index === -1 ? null : index + 1;
  },
};
