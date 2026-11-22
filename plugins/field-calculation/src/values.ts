/**
 * Value coercion for the formula language.
 *
 * Formulas are authored by non-programmers against JSONB data, so every
 * function coerces rather than type-errors: `sum("3", 4)` is 7, not a crash.
 * These helpers are the single definition of what each coercion means; every
 * function module imports them so behaviour cannot drift between groups.
 */

export type Value = unknown;

/** Anything → a finite number. Non-numeric and infinite values become 0. */
export const num = (value: Value): number => {
  const parsed = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Anything → a string. Arrays join with ", "; null/undefined are "". */
export const str = (value: Value): string =>
  value === undefined || value === null
    ? ""
    : Array.isArray(value)
      ? value.join(", ")
      : String(value);

/** Anything → a boolean. "" and 0 are false, as in a spreadsheet. */
export const bool = (value: Value): boolean => Boolean(value) && value !== "" && value !== 0;

/** Anything → an array. A scalar becomes a one-element array; null becomes []. */
export const arr = (value: Value): Value[] =>
  Array.isArray(value) ? value : value == null ? [] : [value];

/** A date & time in ISO shape with no zone: `2026-08-04T10:00`, or with a space. */
const NAIVE_ISO = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/;

/** ISO date-only forms, which the language already reads as UTC. */
const ISO_DATE_ONLY = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/;

/** Text that names its own zone: `Z`, an offset, or GMT/UTC. */
const NAMES_ZONE = /\d(?:Z|\s*[+-]\d{2}:?\d{2})\s*$|\b(?:GMT|UTC|Z)\b/i;

/**
 * Anything → a Date. Unparseable values become the epoch (never Invalid Date).
 *
 * **A date or time written without a zone is read as UTC**, whatever form it
 * is in (#396). The library works in UTC throughout (functions/dates.ts), and
 * `new Date()` does not: it reads `2026-08-04T10:00` and `Aug 4, 2026` in the
 * server process's own zone. The library's own date & times are written in
 * that first form, so every function chained on another's answer used to
 * move with `TZ`: `hour(datetime(2026, 8, 4, 10, 0))` was 17 on a server in
 * Vancouver. A computed value is stored and hashed, so the same build gave
 * different stored data on two machines.
 *
 * - ISO shape with no zone: read with a `Z` added.
 * - A date-only ISO form, or text naming its zone (`Z`, `+02:00`, `GMT`):
 *   `Date` already reads it right, and it is kept.
 * - Anything else (`Aug 4, 2026`, `4 August 2026 10:00`): `Date` reads its
 *   wall clock in the host's zone, so that wall clock is taken back out and
 *   read as UTC instead. The reading of the words is the engine's; only the
 *   zone it was put in is corrected.
 */
export const date = (value: Value): Date => {
  if (typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
  }
  if (typeof value !== "string") return new Date(0);
  const text = value.trim();
  const iso = NAIVE_ISO.exec(text);
  if (iso) {
    const parsed = new Date(`${iso[1]}T${iso[2]}Z`);
    return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return new Date(0);
  if (ISO_DATE_ONLY.test(text) || NAMES_ZONE.test(text)) return parsed;
  return new Date(
    Date.UTC(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate(),
      parsed.getHours(),
      parsed.getMinutes(),
      parsed.getSeconds(),
      parsed.getMilliseconds(),
    ),
  );
};

/**
 * Numbers found in a value, flattened one level and skipping blanks.
 *
 * Statistical and financial functions accept BOTH `median(1,2,3)` and
 * `median(backlinks("f-order","f-total"))` — a spreadsheet does the same, and
 * on this platform the array form is the common one because `backlinks()`
 * returns a list of values. Non-numeric entries are dropped rather than
 * coerced to 0, so one empty cell in a relation does not drag an average down.
 */
export const numbers = (values: Value[]): number[] =>
  values
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .filter((value) => value !== null && value !== undefined && value !== "")
    .map((value) => (typeof value === "number" ? value : Number(value)))
    .filter((value) => Number.isFinite(value));

/** Every value, flattened one level — the non-numeric counterpart of `numbers`. */
export const items = (values: Value[]): Value[] =>
  values.flatMap((value) => (Array.isArray(value) ? value : [value]));

/** A function in the formula library. */
export type FormulaFn = (...args: Value[]) => Value;

export type FormulaMap = Record<string, FormulaFn>;
