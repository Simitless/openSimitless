import { sql, type SQL } from "drizzle-orm";
import type { EntryFilter } from "@simitless/core";
import {
  isValidZone,
  type PluginRegistry,
  resolveRelativeDay,
  wallToInstant,
} from "@simitless/plugin-sdk";
import { booleanExpr, keyLiteral, numericExpr, presentExpr, spanPartExpr } from "./valueExpr";
import { storageKeyOf } from "./storageEncoding";
import type { FieldRow } from "./validate";

/**
 * What every filter operator **means**, written once for the two readers of it.
 *
 * A filter is read twice in this system. The database reads it as SQL, to
 * answer a view. And — since valFilt — the write path reads it in memory, to
 * decide whether a record about to be stored satisfies a constraint. The two
 * have to agree, and the roadmap's design note is explicit about why the
 * tempting shape is the dangerous one:
 *
 * > An in-memory evaluator that quietly disagrees produces records which pass
 * > validation but do not appear in the filter that was written to describe
 * > them — a mismatch nobody sees until somebody asks why a report is missing
 * > a row.
 *
 * So neither reader owns the meaning. Each operator is one entry with two
 * spellings side by side — `sql` and `test` — and a change to one that is not
 * mirrored in the other is a change you can see in a three-line diff instead of
 * a change nobody sees at all. `filterDifferential.test.ts` then holds them to it,
 * against a real Postgres, over generated values.
 *
 * This is the same discipline `valueExpr.ts` applies to query-vs-index and
 * `storageEncoding.ts` to reader-vs-writer: one definition, two consumers,
 * because the failure mode of a second implementation here is silence.
 *
 * ## Where the two cannot be made identical
 *
 * Four divergences are real, understood, and left in place because closing them
 * would cost more than they cost. They are listed here rather than discovered
 * later, and `filterDifferential.test.ts` steers its generated values around them
 * *deliberately and visibly*:
 *
 * 1. **Text ordering is the database's collation; JS is code units.** `gt` on
 *    text asks Postgres, which under `en_US.utf8` on glibc sorts
 *    case-insensitively at the first level and ignores punctuation, and under
 *    `C` (and musl, which is what the alpine image effectively gives) sorts by
 *    byte. Adding `COLLATE "C"` would make them agree and would stop every text
 *    expression index from serving the query that needs it, which is a worse
 *    trade than the ambiguity. Ranges over *instants* are unaffected: the
 *    stored form is fixed-width ASCII digits and separators, which every
 *    collation orders the same way, and that is the case constraints actually
 *    use.
 * 2. **`ILIKE` folds case with the database's ctype; `toLowerCase` uses
 *    Unicode's default.** ASCII agrees; Turkish dotted/dotless I does not.
 * 3. **`numeric` is arbitrary precision; a JS number is a float64.** Values
 *    beyond 2^53 or with more than ~17 significant digits can compare equal on
 *    one side and not the other.
 * 4. **jsonb normalises what it stores.** Object keys are reordered and
 *    numbers re-rendered, so the *text of a non-scalar* — which only `eq` and
 *    `contains` would ever look at, and which means nothing to compare anyway —
 *    is not `JSON.stringify`'s text.
 */

/**
 * SQL's three-valued logic, which the evaluator has to reproduce rather than
 * approximate.
 *
 * `NULL` is not `false`. `WHERE x > 1` drops a row whose `x` is NULL, and so
 * does `WHERE NOT (x > 1)` — a plain boolean evaluator gets the second one
 * backwards, and that is not hypothetical: `neq` on an event span compiles to
 * `NOT (overlap)`, so an empty span cell is dropped by the query and would have
 * been *accepted* by a two-valued evaluator. Unknown collapses to "no match"
 * once, at the top, exactly where `WHERE` collapses it.
 */
export type Truth = boolean | null;

export function truthAnd(values: Truth[]): Truth {
  if (values.includes(false)) return false;
  return values.includes(null) ? null : true;
}

export function truthOr(values: Truth[]): Truth {
  if (values.includes(true)) return true;
  return values.includes(null) ? null : false;
}

export function truthNot(value: Truth): Truth {
  return value === null ? null : !value;
}

/** Kinds whose stored value is a UTC instant, so a day is a range and not a prefix. */
export const INSTANT_KINDS = new Set(["datetime"]);

/** A bare calendar day, as a filter operand: "2026-08-04". */
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The guard in {@link numericExpr}, as a JS regex.
 *
 * The same source text, deliberately: what Postgres will accept for a cast is
 * what the evaluator must accept for a comparison, or a constraint and the
 * filter written to describe it disagree about which values are numbers.
 */
const NUMERIC_RE = /^-?[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?$/;

/** An instant range, half-open at the end: `[start, end)`. */
export interface InstantRange {
  start: string;
  end: string;
}

/**
 * B35 P2 — what a *day* means when the column holds an instant.
 *
 * "Entries on 2026-08-04" is a question about a calendar, and a calendar
 * belongs to somebody. The stored value is a moment; the day someone means is
 * a pair of moments, and which pair depends on where they are. In Sydney the
 * 4th runs from 2026-08-03T14:00Z; in Los Angeles it runs from
 * 2026-08-04T07:00Z. Comparing the operand as text answers neither question —
 * it answers UTC's.
 *
 * The bounds come back as the same fixed-width strings the column stores, so
 * the comparison stays a text range and the expression index still serves it.
 * That is the whole reason `datetime` is stored fixed-width in the first
 * place: a range scan over text is a range scan over time.
 */
export function dayBounds(day: string, zone: string): InstantRange | null {
  const start = wallToInstant(`${day}T00:00`, zone);
  // The exclusive end is the *next* day's midnight, not 23:59 — a value at
  // 23:59:30 is still that day, and an inclusive end would drop it.
  const [year, month, date] = day.split("-").map(Number);
  const nextDay = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (date ?? 1) + 1));
  const end = wallToInstant(`${nextDay.toISOString().slice(0, 10)}T00:00`, zone);
  if (!start || !end) return null;
  return { start: start.toISOString(), end: end.toISOString() };
}

/** A wall clock with no zone: `2026-08-04T14:00`, `2026-08-04 14:00:30.250`. */
const NAIVE_TIME_RE = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(?:\.(\d{1,3})\d*)?$/;
/** A time that names its own zone: a trailing `Z`, `+02:00` or `-0700`. */
const ZONED_TIME_RE =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i;

/**
 * #404 — a typed time as an operand, as the stored instant it means.
 *
 * Everything except a bare day used to reach the comparison as it was typed,
 * and the comparison is over the stored `…Z` text. So `gt 2026-08-05T00:00`
 * from Vancouver, meaning after midnight on their 5th (07:00Z), matched a
 * record at 02:30Z, because the text "02:30" sorts after "00:00"; and an
 * operand with an offset was compared character by character with a column
 * that has none. A time without a zone is the asker's, read the way B110's
 * second rule reads one typed into a field; a time with a zone is the moment
 * it names. Either comes back fixed-width, so the comparison stays a text
 * range and the expression index still serves it, as for {@link dayBounds}.
 *
 * Anything else is `null` and is left as typed. `new Date(text)` is not the
 * fallback, deliberately: it reads a written-out date in the *server's* zone,
 * and an answer that moves with the host's `TZ` is the fault #396 removed from
 * formulas.
 */
export function typedInstant(raw: unknown, zone: string): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (ZONED_TIME_RE.test(text)) {
    const instant = new Date(text.replace(" ", "T"));
    return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
  }
  const naive = NAIVE_TIME_RE.exec(text);
  if (!naive) return null;
  const instant = wallToInstant(`${naive[1]}T${naive[2]}`, zone);
  if (!instant) return null;
  const ms = naive[3] ? Number(naive[3].padEnd(3, "0")) : 0;
  return new Date(instant.getTime() + ms).toISOString();
}

/** The comparisons a typed time takes part in; the rest compare as before. */
const TIME_OPS = new Set(["eq", "neq", "gt", "gte", "lt", "lte", "between"]);

/**
 * B161 — the kinds a relative day (`today`, `today-7`) can be asked of.
 *
 * `calculation` is among them because a due date is as often worked out as
 * typed in, and a formula's type is frequently unknowable (`if(paid, "", …)`
 * returns text or a date). The cost is that `eq "today"` on a calculation
 * means the day and not the word; `contains` still finds the word. `time` is
 * not: a time of day has no today.
 */
const DAY_KINDS = new Set(["date", "datetime", "startend", "calculation"]);

/**
 * The operand with its relative days made calendar days, on the asker's
 * calendar — so that everything below, both readers included, only ever sees
 * a day as it would have been typed.
 */
export function resolveOperandDays(value: unknown, zone: string, now = new Date()): unknown {
  if (Array.isArray(value)) return value.map((part) => resolveRelativeDay(part, now, zone) ?? part);
  return resolveRelativeDay(value, now, zone) ?? value;
}

/**
 * A word where a date belongs (`now`, `todya`, `Aug 4`). The comparison is
 * over text, and every letter sorts after every digit, so `lt now` answered
 * with the whole table: a working-looking filter with the wrong rows in it.
 * An empty or half-typed date is left alone, since it is merely unfinished.
 */
const isWord = (value: unknown): boolean =>
  Array.isArray(value) ? value.some(isWord) : typeof value === "string" && /^\s*\p{L}/u.test(value);

/**
 * The instant range a span filter is asking about, whatever shape the operand
 * arrived in — a bare day, a stored instant, or two of either.
 *
 * Returns `null` for the operators that need no range (empty/notEmpty, which
 * the generic switch handles), and `"unsupported"` when a comparison operator
 * was given something that is not a date at all. That distinction matters: a
 * span compared against `"urgent"` used to build `data->>key > 'urgent'` and
 * quietly return whatever JSON text sorted above it, which looks like a
 * working filter returning odd rows rather than like the mistake it is.
 */
export function spanQueryRange(
  op: string,
  value: unknown,
  zone: string,
): InstantRange | null | "unsupported" {
  if (op === "empty" || op === "notEmpty" || op === "contains") return null;
  /** A day widens to its own bounds; an instant is a moment, so it is its own. */
  const asRange = (raw: unknown): InstantRange | null => {
    if (typeof raw !== "string" || raw === "") return null;
    if (DAY_RE.test(raw)) return dayBounds(raw, zone);
    const instant = typedInstant(raw, zone);
    return instant ? { start: instant, end: instant } : null;
  };
  if (op === "between") {
    if (!Array.isArray(value) || value.length !== 2) return "unsupported";
    const from = asRange(value[0]);
    const to = asRange(value[1]);
    return from && to ? { start: from.start, end: to.end } : "unsupported";
  }
  return asRange(value) ?? "unsupported";
}

/**
 * The zone a filter on this field is asked in: the field's pin if it has one —
 * a pinned column means that zone for everybody, including in a query — else
 * whatever the request resolved to.
 */
export function zoneForField(field: FieldRow, requestZone: string): string {
  const pinned = (field.config as { zone?: unknown } | null)?.zone;
  return typeof pinned === "string" && isValidZone(pinned) ? pinned : requestZone;
}

/* ------------------------------------------------------------------ *
 * The operand, in each reader's terms.
 * ------------------------------------------------------------------ */

/** A field's value as SQL expressions over the JSONB `data` column. */
interface SqlValue {
  /** `data->>'k'` — the text equality, ranges and ILIKE compare. */
  text: SQL;
  /** The guarded numeric reading; NULL when the text is not a number. */
  numeric: SQL;
  /** The guarded boolean reading; NULL when the stored JSON is not a boolean. */
  boolean: SQL;
  /** `data ? 'k'` — whether the record carries the key at all. */
  present: SQL;
}

/** The same field's value, in memory, in the same four readings. */
export interface JsValue {
  text: string | null;
  numeric: number | null;
  boolean: boolean | null;
  present: boolean;
}

function sqlValue(key: string): SqlValue {
  return {
    text: sql`data->>${keyLiteral(key)}`,
    numeric: numericExpr(key),
    boolean: booleanExpr(key),
    present: presentExpr(key),
  };
}

/**
 * What `data->>key` yields for a value held in memory.
 *
 * `null` means SQL NULL — the key is absent, or holds JSON null — and every
 * comparison against it is unknown rather than false, which is the whole reason
 * {@link Truth} exists.
 */
export function textOf(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  // Divergence 4: jsonb reorders object keys and re-renders numbers, so this is
  // not byte-identical to what the column would return. Only `eq` and
  // `contains` can see it, and comparing the text of an object is meaningless
  // under either spelling.
  return JSON.stringify(value) ?? null;
}

/** A record's value for one field, read the four ways the operators need. */
export function jsValue(raw: unknown): JsValue {
  const text = textOf(raw);
  return {
    text,
    numeric: text !== null && NUMERIC_RE.test(text) ? Number(text) : null,
    boolean: typeof raw === "boolean" ? raw : null,
    present: raw !== undefined,
  };
}

/* ------------------------------------------------------------------ *
 * Comparison primitives, paired.
 * ------------------------------------------------------------------ */

type Ordering = "gt" | "gte" | "lt" | "lte";

const SQL_ORDERING: Record<Ordering, string> = { gt: ">", gte: ">=", lt: "<", lte: "<=" };

function compares<T extends string | number>(op: Ordering, left: T, right: T): boolean {
  switch (op) {
    case "gt":
      return left > right;
    case "gte":
      return left >= right;
    case "lt":
      return left < right;
    case "lte":
      return left <= right;
  }
}

/** `left <op> right`, unknown when the stored side is NULL — as SQL has it. */
function orderTest<T extends string | number>(op: Ordering, left: T | null, right: T): Truth {
  return left === null ? null : compares(op, left, right);
}

function equalTest<T>(left: T | null, right: T): Truth {
  return left === null ? null : left === right;
}

/**
 * `contains`, as a LIKE pattern — with the operand's own wildcards escaped.
 *
 * Without this, `%` and `_` typed into a filter box are wildcards rather than
 * characters: searching a text column for "50%" matches "50" followed by
 * anything, and for "a_b" matches "axb". Nothing announced that; the filter
 * simply returned more than it was asked for. Backslash is LIKE's default
 * escape character, and the pattern rides as a bound parameter, so escaping the
 * three characters is the whole fix — but the `ESCAPE` clause is spelled out
 * anyway so the intent survives a reader who does not know the default.
 */
export function likePattern(value: unknown): string {
  const escaped = String(value ?? "").replace(/[\\%_]/g, (char) => `\\${char}`);
  return `%${escaped}%`;
}

const ESCAPE_CLAUSE = sql.raw("ESCAPE '\\'");

/* ------------------------------------------------------------------ *
 * The operator table: one entry, two spellings.
 * ------------------------------------------------------------------ */

interface SqlContext {
  value: SqlValue;
  operand: unknown;
  isNumber: boolean;
}

interface JsContext {
  value: JsValue;
  operand: unknown;
  isNumber: boolean;
}

interface OperatorSpec {
  /**
   * Refuse a malformed operand once, for both readers, so a constraint and a
   * view cannot disagree about whether a filter is even well formed.
   */
  check?: (operand: unknown) => string | undefined;
  sql: (context: SqlContext) => SQL;
  test: (context: JsContext) => Truth;
}

/** `between`'s operand, once it is known to be a pair. */
const pairOf = (operand: unknown): [unknown, unknown] => operand as [unknown, unknown];

/**
 * The generic operators — what a filter means when the field's kind adds
 * nothing (which is most kinds, and every kind for empty/notEmpty).
 */
export const GENERIC_OPS: Record<string, OperatorSpec> = {
  eq: {
    sql: ({ value, operand, isNumber }) =>
      typeof operand === "boolean"
        ? sql`${value.boolean} = ${operand}`
        : isNumber
          ? sql`${value.numeric} = ${operand}`
          : sql`${value.text} = ${String(operand ?? "")}`,
    test: ({ value, operand, isNumber }) =>
      typeof operand === "boolean"
        ? equalTest(value.boolean, operand)
        : isNumber
          ? equalTest(value.numeric, operand as number)
          : equalTest(value.text, String(operand ?? "")),
  },
  neq: {
    sql: ({ value, operand, isNumber }) =>
      isNumber
        ? sql`${value.numeric} <> ${operand}`
        : sql`${value.text} <> ${String(operand ?? "")}`,
    test: ({ value, operand, isNumber }) =>
      isNumber
        ? truthNot(equalTest(value.numeric, operand as number))
        : truthNot(equalTest(value.text, String(operand ?? ""))),
  },
  contains: {
    sql: ({ value, operand }) => sql`${value.text} ILIKE ${likePattern(operand)} ${ESCAPE_CLAUSE}`,
    test: ({ value, operand }) =>
      value.text === null
        ? null
        : value.text.toLowerCase().includes(String(operand ?? "").toLowerCase()),
  },
  ...orderingOps(),
  between: {
    check: (operand) =>
      Array.isArray(operand) && operand.length === 2 ? undefined : "expects [min, max]",
    sql: ({ value, operand }) => {
      const [low, high] = pairOf(operand);
      return typeof low === "number" && typeof high === "number"
        ? sql`${value.numeric} BETWEEN ${low} AND ${high}`
        : sql`${value.text} BETWEEN ${String(low)} AND ${String(high)}`;
    },
    test: ({ value, operand }) => {
      const [low, high] = pairOf(operand);
      return typeof low === "number" && typeof high === "number"
        ? truthAnd([orderTest("gte", value.numeric, low), orderTest("lte", value.numeric, high)])
        : truthAnd([
            orderTest("gte", value.text, String(low)),
            orderTest("lte", value.text, String(high)),
          ]);
    },
  },
  empty: {
    // A key that is present but holds JSON null answers *unknown* here, not
    // true: `NOT(true) OR (NULL = '')` is NULL. Faithful rather than tidy —
    // the write path deletes nulls before storing, so the case is unreachable
    // by design, and an evaluator that "fixed" it would be the one lying.
    sql: ({ value }) => sql`(NOT ${value.present} OR ${value.text} = '')`,
    test: ({ value }) => truthOr([!value.present, equalTest(value.text, "")]),
  },
  notEmpty: {
    sql: ({ value }) => sql`(${value.present} AND ${value.text} <> '')`,
    test: ({ value }) => truthAnd([value.present, truthNot(equalTest(value.text, ""))]),
  },
};

/** gt/gte/lt/lte: numeric when the operand is a number, text otherwise. */
function orderingOps(): Record<Ordering, OperatorSpec> {
  const build = (op: Ordering): OperatorSpec => ({
    sql: ({ value, operand, isNumber }) =>
      isNumber
        ? sql`${value.numeric} ${sql.raw(SQL_ORDERING[op])} ${operand}`
        : sql`${value.text} ${sql.raw(SQL_ORDERING[op])} ${String(operand ?? "")}`,
    test: ({ value, operand, isNumber }) =>
      isNumber
        ? orderTest(op, value.numeric, operand as number)
        : orderTest(op, value.text, String(operand ?? "")),
  });
  return { gt: build("gt"), gte: build("gte"), lt: build("lt"), lte: build("lte") };
}

/**
 * "Before that day", of text that holds a day. The empty string sorts before
 * every date, so a calculated due date with nothing in it (`""`, which is how
 * a formula says "none") was overdue in every such filter.
 */
const BEFORE_DAY_OPS: Record<string, OperatorSpec> = Object.fromEntries(
  (["lt", "lte"] as const).map((op) => [
    op,
    {
      sql: (context) => sql`(${context.value.text} <> '' AND ${GENERIC_OPS[op]!.sql(context)})`,
      test: (context) =>
        truthAnd([truthNot(equalTest(context.value.text, "")), GENERIC_OPS[op]!.test(context)]),
    } satisfies OperatorSpec,
  ]),
);

/**
 * A day named against an instant column, per operator.
 *
 * B35 P2 settled these and they are the ones an evaluator is most likely to get
 * subtly wrong: `eq` is a range, and `gt` counts from the day's *end* because
 * "after the 4th" means after the whole of it.
 */
const INSTANT_DAY_OPS: Record<
  string,
  {
    sql: (text: SQL, range: InstantRange) => SQL;
    test: (text: string | null, range: InstantRange) => Truth;
  }
> = {
  eq: {
    sql: (text, range) => sql`(${text} >= ${range.start} AND ${text} < ${range.end})`,
    test: (text, range) =>
      truthAnd([orderTest("gte", text, range.start), orderTest("lt", text, range.end)]),
  },
  // NULL propagates and the row drops out, which is what the plain `<>`
  // comparison in the generic table already does for an empty cell.
  neq: {
    sql: (text, range) => sql`(${text} < ${range.start} OR ${text} >= ${range.end})`,
    test: (text, range) =>
      truthOr([orderTest("lt", text, range.start), orderTest("gte", text, range.end)]),
  },
  gt: {
    sql: (text, range) => sql`${text} >= ${range.end}`,
    test: (text, range) => orderTest("gte", text, range.end),
  },
  gte: {
    sql: (text, range) => sql`${text} >= ${range.start}`,
    test: (text, range) => orderTest("gte", text, range.start),
  },
  lt: {
    sql: (text, range) => sql`${text} < ${range.start}`,
    test: (text, range) => orderTest("lt", text, range.start),
  },
  lte: {
    sql: (text, range) => sql`${text} < ${range.end}`,
    test: (text, range) => orderTest("lt", text, range.end),
  },
};

/**
 * An event span against an instant range — B35 P3, where the question is
 * **overlap** rather than comparison.
 *
 * "What is on next Tuesday" wants the three-day workshop that runs through it,
 * not only the things that begin that morning.
 */
const SPAN_OPS: Record<
  string,
  {
    sql: (start: SQL, end: SQL, range: InstantRange) => SQL;
    test: (start: string | null, end: string | null, range: InstantRange) => Truth;
  }
> = {
  eq: { sql: overlapSql, test: overlapTest },
  between: { sql: overlapSql, test: overlapTest },
  neq: {
    sql: (start, end, range) => sql`NOT ${overlapSql(start, end, range)}`,
    // `NOT NULL` is NULL, so a span with no stored value is dropped by `neq`
    // exactly as the query drops it. Two-valued logic would have accepted it.
    test: (start, end, range) => truthNot(overlapTest(start, end, range)),
  },
  // "after the 4th" is about the whole span having moved past it.
  gt: {
    sql: (start, _end, range) => sql`${start} >= ${range.end}`,
    test: (start, _end, range) => orderTest("gte", start, range.end),
  },
  gte: {
    sql: (start, _end, range) => sql`${start} >= ${range.start}`,
    test: (start, _end, range) => orderTest("gte", start, range.start),
  },
  // "before the 4th" likewise: the span has to have finished.
  lt: {
    sql: (_start, end, range) => sql`${end} < ${range.start}`,
    test: (_start, end, range) => orderTest("lt", end, range.start),
  },
  lte: {
    sql: (_start, end, range) => sql`${end} < ${range.end}`,
    test: (_start, end, range) => orderTest("lt", end, range.end),
  },
};

/** Half-open on both sides, so a span ending at midnight belongs to the day it ran in. */
function overlapSql(start: SQL, end: SQL, range: InstantRange): SQL {
  return sql`(${start} < ${range.end} AND ${end} >= ${range.start})`;
}

function overlapTest(start: string | null, end: string | null, range: InstantRange): Truth {
  return truthAnd([orderTest("lt", start, range.end), orderTest("gte", end, range.start)]);
}

/* ------------------------------------------------------------------ *
 * The two dispatchers, kept adjacent on purpose.
 * ------------------------------------------------------------------ */

/**
 * Everything both readers must decide before they diverge: which field, whether
 * its plugin declares the operator, whether the operand is well formed, and
 * which of the three modes (instant day, span, generic) this leaf is in.
 *
 * Resolving the mode ONCE is what makes the two dispatchers below thin. The
 * alternative — each reader deciding for itself whether a `datetime` operand
 * looked like a day — is precisely the kind of drift that returns records a
 * constraint swore it had rejected.
 */
type LeafPlan =
  | { error: string }
  | { mode: "instantDay"; op: string; key: string; range: InstantRange }
  | { mode: "span"; op: string; key: string; range: InstantRange }
  | { mode: "generic"; op: string; key: string; spec: OperatorSpec; value: unknown };

export function planLeaf(
  filter: EntryFilter,
  fieldsById: Map<string, FieldRow>,
  registry: PluginRegistry,
  requestZone: string,
): LeafPlan {
  const field = fieldsById.get(filter.fieldId);
  if (!field) return { error: `filter references unknown field ${filter.fieldId}` };

  const plugin = registry.getFieldType(field.kind);
  if (!plugin?.operators.includes(filter.op as never))
    return { error: `field "${field.name}" does not support operator "${filter.op}"` };

  // The JSONB key, not the field id: values are stored under the field's
  // short storage key. Every SQL path into `data` goes through storageKeyOf so
  // filters, sorts and expression indexes cannot drift apart — two of them
  // disagreeing does not error, it silently returns the wrong rows.
  const key = storageKeyOf(field);
  let value = filter.value;

  // B161 — first, so that every rule below about a day covers a relative one.
  if (DAY_KINDS.has(field.kind) && TIME_OPS.has(filter.op)) {
    value = resolveOperandDays(value, zoneForField(field, requestZone));
    if ((field.kind === "date" || field.kind === "datetime") && isWord(value))
      return {
        error: `"${field.name}" is a date — compare it with a day (2026-08-04) or a relative one (today, today-7, today+30)`,
      };
  }

  // B35 P2 — a day named against an instant column is a range, in the zone the
  // asker is in. Before this, `eq "2026-08-04"` compared a ten-character day
  // against a twenty-four-character instant and matched *nothing*.
  if (INSTANT_KINDS.has(field.kind)) {
    const zone = zoneForField(field, requestZone);
    const single = typeof value === "string" && DAY_RE.test(value) ? dayBounds(value, zone) : null;
    if (single && INSTANT_DAY_OPS[filter.op])
      return { mode: "instantDay", op: filter.op, key, range: single };
    if (filter.op === "between" && Array.isArray(value) && value.length === 2) {
      const [low, high] = value as [unknown, unknown];
      const from = typeof low === "string" && DAY_RE.test(low) ? dayBounds(low, zone) : null;
      const to = typeof high === "string" && DAY_RE.test(high) ? dayBounds(high, zone) : null;
      // Both ends inclusive of their whole day, which is what someone picking
      // two dates off a calendar means — the same shape as `eq` over the pair.
      if (from && to)
        return { mode: "instantDay", op: "eq", key, range: { start: from.start, end: to.end } };
    }
    // #404 — any other typed time becomes the instant it means, here, so the
    // SQL and the in-memory reader below both compare the same operand.
    if (TIME_OPS.has(filter.op)) {
      if (Array.isArray(value))
        value = value.map((part: unknown) => typedInstant(part, zone) ?? part);
      else value = typedInstant(value, zone) ?? value;
    }
  }

  if (field.kind === "startend") {
    const zone = zoneForField(field, requestZone);
    const range = spanQueryRange(filter.op, value, zone);
    if (range === "unsupported")
      return {
        error: `"${field.name}" is an event span — filter it by a date, or with empty/notEmpty`,
      };
    if (range && SPAN_OPS[filter.op]) return { mode: "span", op: filter.op, key, range };
  }

  const beforeDay =
    (field.kind === "date" || field.kind === "calculation") &&
    typeof value === "string" &&
    DAY_RE.test(value)
      ? BEFORE_DAY_OPS[filter.op]
      : undefined;
  const spec = beforeDay ?? GENERIC_OPS[filter.op];
  if (!spec) return { error: `unknown operator "${filter.op}"` };
  const complaint = spec.check?.(value);
  if (complaint) return { error: `"${filter.op}" on "${field.name}" ${complaint}` };
  return { mode: "generic", op: filter.op, key, spec, value };
}

/**
 * Translate ONE leaf filter into a SQL condition over the JSONB `data` column
 * (legacy filterTools.js rebuilt mongo selectors; here we build parameterized
 * SQL fragments).
 */
export function leafToSql(
  filter: EntryFilter,
  fieldsById: Map<string, FieldRow>,
  registry: PluginRegistry,
  requestZone: string,
): { condition?: SQL; error?: string } {
  const plan = planLeaf(filter, fieldsById, registry, requestZone);
  if ("error" in plan) return { error: plan.error };
  const value = sqlValue(plan.key);
  switch (plan.mode) {
    case "instantDay":
      return { condition: INSTANT_DAY_OPS[plan.op]!.sql(value.text, plan.range) };
    case "span":
      return {
        condition: SPAN_OPS[plan.op]!.sql(
          spanPartExpr(plan.key, "start"),
          spanPartExpr(plan.key, "end"),
          plan.range,
        ),
      };
    case "generic":
      return {
        condition: plan.spec.sql({
          value,
          operand: plan.value,
          isNumber: typeof plan.value === "number",
        }),
      };
  }
}

/**
 * Answer the SAME leaf in memory, against a record that may not exist yet.
 *
 * `data` is keyed by field id — the shape every write path holds after
 * `prepareEntryData`, and the shape a plugin sees — while the SQL half reaches
 * for the storage key. Both come from the same field row, so the two readings
 * are of one value; see `storageEncoding.ts` for why there are two key spaces
 * at all.
 */
export function leafTest(
  filter: EntryFilter,
  fieldsById: Map<string, FieldRow>,
  registry: PluginRegistry,
  requestZone: string,
  data: Record<string, unknown>,
): { truth?: Truth; error?: string } {
  const plan = planLeaf(filter, fieldsById, registry, requestZone);
  if ("error" in plan) return { error: plan.error };
  const raw = data[filter.fieldId];
  switch (plan.mode) {
    case "instantDay":
      return { truth: INSTANT_DAY_OPS[plan.op]!.test(textOf(raw), plan.range) };
    case "span": {
      const span = (raw ?? {}) as { start?: unknown; end?: unknown };
      const part = (side: "start" | "end"): string | null =>
        raw === null || raw === undefined || typeof raw !== "object"
          ? null
          : textOf(span[side] ?? null);
      return { truth: SPAN_OPS[plan.op]!.test(part("start"), part("end"), plan.range) };
    }
    case "generic":
      return {
        truth: plan.spec.test({
          value: jsValue(raw),
          operand: plan.value,
          isNumber: typeof plan.value === "number",
        }),
      };
  }
}
