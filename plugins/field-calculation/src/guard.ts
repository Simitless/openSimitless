/**
 * Argument and result checking for the function library.
 *
 * Every registered function is wrapped once, at map construction, with a check
 * derived from its entry in `signatures.ts`. Three things happen there that
 * previously did not happen at all:
 *
 * 1. **Arity.** `replace("abcdef")` used to return `"abcdef"` unchanged — a
 *    call that did nothing, reported as a success — and `parent()` threw a
 *    `TypeError` about reading a property of undefined. Both now say what was
 *    actually wrong.
 * 2. **Argument types.** Only where a value cannot be coerced at all — see the
 *    note on leniency in `signatures.ts`. `round("abc")` returning 0 is a wrong
 *    answer that looks like a right one, and that is the class of bug this
 *    catches.
 * 3. **Results.** A function declared to return a number must return a finite
 *    one. `sqrt(-1)` produced `NaN`, `log(0)` produced `-Infinity`, and both
 *    were then serialised to `null` on the way into JSONB — an empty cell where
 *    a mistake had happened, with nothing anywhere saying so.
 *
 * Blank is always accepted, for every type. A half-filled row is the normal
 * state of data being entered, not a type error.
 */

import { type FormulaFn, type Value } from "./values";
import { argTypeAt, arityOf, type FormulaSignature, type FormulaType } from "./signatures";

/** Blank: nothing to check, for any declared type. */
function isBlank(value: Value): boolean {
  return value === null || value === undefined || value === "";
}

/** Can this be read as a number without inventing one? */
function readsAsNumber(value: Value): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "boolean") return true;
  if (typeof value !== "string") return false;
  // `num()` parses with Number(), so match that rather than a looser regex —
  // the check must accept exactly what the coercion downstream will accept.
  return Number.isFinite(Number(value.trim()));
}

/** Can this be read as a date? Mirrors `date()`, which accepts strings and epochs. */
function readsAsDate(value: Value): boolean {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "string") return false;
  return !Number.isNaN(new Date(value).getTime());
}

/** A plain object — not an array, not a Date. */
function isPlainObject(value: Value): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** How a rejected value should be described, kept short enough for a cell. */
function describe(value: Value): string {
  if (Array.isArray(value)) return "a list";
  if (value instanceof Date) return "a date";
  if (isPlainObject(value)) return "an object";
  if (typeof value === "string") return `text ${JSON.stringify(value.slice(0, 20))}`;
  return `${typeof value} ${String(value).slice(0, 20)}`;
}

/**
 * Whether a value satisfies a declared parameter type.
 *
 * `bool`, `list`, `text` and `any` accept practically everything on purpose:
 * truthiness is defined for every value, a scalar is a one-element list, and
 * almost everything has an unambiguous text spelling. `text` draws the one line
 * that matters — a plain object stringifies to `"[object Object]"`, which is
 * never what the author meant.
 */
function accepts(type: FormulaType, value: Value): boolean {
  if (isBlank(value)) return true;
  switch (type) {
    case "number":
      return readsAsNumber(value);
    case "numlist":
      return Array.isArray(value)
        ? true // element-level blanks and gaps are filtered by `numbers()`
        : readsAsNumber(value);
    case "date":
      return readsAsDate(value);
    case "object":
      return isPlainObject(value);
    case "text":
      return !isPlainObject(value);
    default:
      return true;
  }
}

/** What a declared parameter type is called in an error message. */
const TYPE_LABEL: Record<FormulaType, string> = {
  number: "a number",
  numlist: "a number or a list of numbers",
  text: "text",
  bool: "a value",
  date: "a date",
  list: "a list",
  object: "an object",
  any: "a value",
};

/** Does a result match what the function said it would return? */
function returnIsValid(type: FormulaType, value: Value): boolean {
  // Null is every function's way of saying "no answer": `mod(1, 0)`,
  // `factorial(-1)`, `distance()` on a non-point. Always allowed.
  if (value === null || value === undefined) return true;
  switch (type) {
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "text":
    case "date":
      return typeof value === "string";
    case "bool":
      return typeof value === "boolean";
    case "list":
      return Array.isArray(value);
    case "object":
      return isPlainObject(value);
    default:
      return true;
  }
}

/**
 * Wrap one function so it enforces its signature.
 *
 * The wrapper never coerces: coercion already lives in the function bodies,
 * where it is specific and correct (`num()` on this argument, `str()` on that
 * one). Duplicating it here would create a second place for the rules to live
 * and drift.
 */
export function guardFunction(name: string, fn: FormulaFn, signature: FormulaSignature): FormulaFn {
  const { min, max } = arityOf(signature);
  return (...args: Value[]): Value => {
    // Trailing blanks are how an author writes "leave this one out", and how a
    // reference to an empty cell arrives. Count real arguments from the left.
    const given = args.length;
    if (given < min) {
      throw new Error(
        `${name}() needs ${min === max ? "" : "at least "}${min} argument${min === 1 ? "" : "s"}, got ${given}`,
      );
    }
    if (given > max) {
      throw new Error(
        `${name}() takes at most ${max} argument${max === 1 ? "" : "s"}, got ${given}`,
      );
    }

    for (let index = 0; index < args.length; index++) {
      const type = argTypeAt(signature, index);
      if (!accepts(type, args[index])) {
        throw new Error(
          `${name}() argument ${index + 1} must be ${TYPE_LABEL[type]}, got ${describe(args[index])}`,
        );
      }
    }

    let result: Value;
    try {
      result = fn(...args);
    } catch (error) {
      // A body that throws has already said something useful; prefix it with
      // the function so a nested formula points at the right call.
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(message.startsWith(`${name}()`) ? message : `${name}(): ${message}`);
    }

    if (!returnIsValid(signature.returns, result)) {
      // The overwhelmingly common case, and the one worth naming precisely:
      // arithmetic that ran off the end of what a double can hold.
      if (signature.returns === "number" && typeof result === "number") {
        throw new Error(
          `${name}() produced ${Number.isNaN(result) ? "an undefined result" : "a number too large to store"}`,
        );
      }
      throw new Error(`${name}() was expected to return ${TYPE_LABEL[signature.returns]}`);
    }
    return result;
  };
}
