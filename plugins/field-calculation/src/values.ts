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

/** Anything → a Date. Unparseable values become the epoch (never Invalid Date). */
export const date = (value: Value): Date => {
  const parsed = new Date(
    typeof value === "string" || typeof value === "number" ? value : Number.NaN,
  );
  return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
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
