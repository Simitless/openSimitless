/**
 * Value coercion for the formula language.
 *
 * Formulas are authored by non-programmers against JSONB data, so every
 * function coerces rather than type-errors: `sum("3", 4)` is 7, not a crash.
 * These helpers are the single definition of what each coercion means; every
 * function module imports them so behaviour cannot drift between groups.
 */

import { isValidZone, wallToInstant, zoneOffsetMinutes } from "@simitless/plugin-sdk";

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
 * The zone a formula is evaluated in (#397): the workspace's, else UTC.
 *
 * The library keeps working in what it has always worked in, a wall clock
 * read with UTC getters (functions/dates.ts), and this decides whose wall
 * clock that is. A date & time with no zone (`2026-08-04T19:30`, which every
 * date function returns) is a wall clock in this zone; a moment that names
 * its zone (a stored `…Z` value, `+02:00`) is turned into this zone's wall
 * clock when it is read. So `day()` of a record stored at 02:30Z on the 5th
 * is 4 in Vancouver, the day its cell shows, and `today()` is Vancouver's.
 *
 * A module variable, set for the length of one evaluation, rather than an
 * argument to every function: the registry's functions, and any an addon
 * registers, take their arguments and nothing else, and evaluation is
 * synchronous, so nothing else can run while it is set. In UTC every
 * conversion here is the identity, which is what keeps a workspace with no
 * zone recomputing to exactly what it already stores.
 */
let evaluationZone = "UTC";

/**
 * #472 — stored instants that came from a field with a pinned zone, and the
 * pin each is read in.
 *
 * A pinned column means its zone for everybody ("opening time in Paris"),
 * and its cell shows it there; a formula reading it in the workspace's zone
 * said the 4th at 23:30 beside a cell saying the 5th at 08:30. The functions
 * see values, not fields, so the pin is attached to the *value*: a stored
 * instant is fixed-width to the millisecond, so a text that a pinned field
 * holds is, in practice, that field's.
 *
 * Only `date()` consults it, which is what the calendar readers use; elapsed
 * time (`instant()`) is the same moment whatever zone it is read in. A value
 * derived from a pinned one (`dateadd`, `startofday`) is a wall clock in the
 * library's form and no longer knows its pin. It keeps the pin's wall-clock
 * numbers, which is what `day()` and `hour()` of it read.
 */
let pinnedInstants: ReadonlyMap<string, string> = new Map();

/**
 * The instants a row's pinned fields hold, each with its pin. A text that an
 * unpinned field also holds is left out: it would be read two ways, and the
 * workspace's zone is the answer it had before.
 */
export function pinnedInstantsOf(
  data: Record<string, Value>,
  pins: Record<string, string> | undefined,
): Map<string, string> {
  const pinned = new Map<string, string>();
  if (!pins) return pinned;
  const zonesOf = new Map<string, Set<string>>();
  const unpinned = new Set<string>();
  for (const [fieldId, value] of Object.entries(data)) {
    if (typeof value !== "string") continue;
    const zone = pins[fieldId];
    if (zone && isValidZone(zone)) zonesOf.set(value, (zonesOf.get(value) ?? new Set()).add(zone));
    else unpinned.add(value);
  }
  for (const [value, zones] of zonesOf) {
    const [only] = zones;
    if (zones.size === 1 && only && !unpinned.has(value)) pinned.set(value, only);
  }
  return pinned;
}

/**
 * Run `evaluate` with `zone` as the formula's zone, an unknown zone being
 * UTC, and `pinned` as the instants read in their own (#472).
 */
export function withEvaluationZone<T>(
  zone: string | undefined,
  evaluate: () => T,
  pinned: ReadonlyMap<string, string> = new Map(),
): T {
  const previous = evaluationZone;
  const previousPinned = pinnedInstants;
  evaluationZone = zone && isValidZone(zone) ? zone : "UTC";
  pinnedInstants = pinned;
  try {
    return evaluate();
  } finally {
    evaluationZone = previous;
    pinnedInstants = previousPinned;
  }
}

/** A moment as the evaluation zone's wall clock, in the library's UTC-field form. */
const toWall = (moment: Date, zone = evaluationZone): Date =>
  zone === "UTC" ? moment : new Date(moment.getTime() + zoneOffsetMinutes(moment, zone) * 60_000);

/** A wall clock in the library's form back to the moment it is in the evaluation zone. */
const fromWall = (wall: Date): Date => {
  if (evaluationZone === "UTC") return wall;
  const moment = wallToInstant(wall.toISOString().slice(0, 19), evaluationZone);
  return moment ? new Date(moment.getTime() + wall.getUTCMilliseconds()) : wall;
};

/** The evaluation zone's wall clock now: what `now()` and `today()` read. */
export const nowWall = (): Date => toWall(new Date());

/**
 * A value as the library reads it: the Date, and whether it was a moment
 * (it named its zone, or was a number of milliseconds) or a wall clock.
 *
 * **A date or time written without a zone is a wall clock**, whatever form
 * it is in (#396), and is read with UTC getters, never the host's: `new
 * Date()` reads `2026-08-04T10:00` and `Aug 4, 2026` in the server process's
 * own zone, so every function chained on another's answer used to move with
 * `TZ`, and a computed value is stored and hashed.
 *
 * - ISO shape with no zone: read with a `Z` added.
 * - A date-only ISO form: `Date` already reads it at UTC midnight.
 * - Text naming its zone (`Z`, `+02:00`, `GMT`): a moment.
 * - Anything else (`Aug 4, 2026`, `4 August 2026 10:00`): `Date` reads its
 *   wall clock in the host's zone, so that wall clock is taken back out and
 *   read with UTC getters instead. The reading of the words is the engine's;
 *   only the zone it was put in is corrected.
 */
function readValue(value: Value): { at: Date; moment: boolean } {
  const epoch = { at: new Date(0), moment: false };
  if (typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? epoch : { at: parsed, moment: true };
  }
  if (typeof value !== "string") return epoch;
  const text = value.trim();
  const iso = NAIVE_ISO.exec(text);
  if (iso) {
    const parsed = new Date(`${iso[1]}T${iso[2]}Z`);
    return Number.isNaN(parsed.getTime()) ? epoch : { at: parsed, moment: false };
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return epoch;
  if (ISO_DATE_ONLY.test(text)) return { at: parsed, moment: false };
  if (NAMES_ZONE.test(text)) return { at: parsed, moment: true };
  const wall = Date.UTC(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
    parsed.getHours(),
    parsed.getMinutes(),
    parsed.getSeconds(),
    parsed.getMilliseconds(),
  );
  return { at: new Date(wall), moment: false };
}

/**
 * Anything → a Date holding a wall clock in the evaluation zone, to be read
 * with UTC getters. Unparseable values become the epoch (never Invalid Date).
 * What the calendar functions read: the day, the hour, the start of the week.
 */
export const date = (value: Value): Date => {
  const { at, moment } = readValue(value);
  if (!moment) return at;
  // A pinned field's instant is read in its pin (#472).
  const pin = typeof value === "string" ? pinnedInstants.get(value.trim()) : undefined;
  return toWall(at, pin ?? evaluationZone);
};

/**
 * Anything → the real moment it names, a wall clock being read in the
 * evaluation zone. What elapsed time is measured on (`timestamp`, `datediff`,
 * `isfuture`): six hours between two moments are six hours, whatever the
 * clocks did in between.
 */
export const instant = (value: Value): Date => {
  const { at, moment } = readValue(value);
  return moment ? at : fromWall(at);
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
