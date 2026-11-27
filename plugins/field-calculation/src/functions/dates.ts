import { arr, date, instant, num, str, type FormulaMap, type Value } from "../values";

/**
 * Date construction, boundaries, business-day maths and localised names.
 *
 * **Everything here is read with UTC getters**, on a wall clock in the
 * formula's zone: `date()` (../values.ts) turns a stored moment into that
 * zone's wall clock first, so in Vancouver a record at 02:30Z on the 5th is
 * the 4th here (#397). `date()` parses a bare `"2026-07-07"` as UTC
 * midnight, so reading it back with a local-time getter returns the *previous*
 * day on any server west of Greenwich — `day("2026-07-07")` would be 6 in
 * New York. Stored computed values would then differ between a UTC host and a
 * self-hoster's, which also breaks recomputation reproducibility. Using UTC
 * consistently on both ends is what makes a date field mean the same thing
 * everywhere; the existing date functions in `evaluator.ts` were moved onto the
 * same footing.
 *
 * Dates are returned as ISO strings (`YYYY-MM-DD`, or `YYYY-MM-DDTHH:MM` when
 * the input carried a time), matching the existing `dateadd`/`startofmonth`.
 */

const DAY_MS = 86_400_000;

/** `YYYY-MM-DD` in UTC. */
export const isoDate = (value: Date): string => value.toISOString().slice(0, 10);

/** `YYYY-MM-DDTHH:MM` in UTC. */
export const isoDateTime = (value: Date): string => value.toISOString().slice(0, 16);

/** Preserve the input's precision: a date in, a date out; a datetime, a datetime. */
const like = (original: Value, result: Date): string =>
  str(original).length > 10 ? isoDateTime(result) : isoDate(result);

/** UTC midnight of the given instant. */
const atMidnight = (value: Date): Date =>
  new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));

/** True when a value parses as a real date (not the epoch fallback). */
const parses = (value: Value): boolean => {
  if (value === null || value === undefined || value === "") return false;
  const parsed = new Date(
    typeof value === "string" || typeof value === "number" ? value : Number.NaN,
  );
  return !Number.isNaN(parsed.getTime());
};

/** ISO 8601 week number: weeks start Monday, week 1 holds the first Thursday. */
export function isoWeek(value: Date): number {
  const target = atMidnight(value);
  // Shift to the Thursday of this ISO week, then count weeks from Jan 4th's.
  const dayOfWeek = (target.getUTCDay() + 6) % 7; // Monday = 0
  target.setUTCDate(target.getUTCDate() - dayOfWeek + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const firstDayOfWeek = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayOfWeek + 3);
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * DAY_MS));
}

/** The set of holiday dates as `YYYY-MM-DD` keys, from a value or a list. */
const holidaySet = (value: Value): Set<string> =>
  new Set(
    arr(value)
      .filter(parses)
      .map((holiday) => isoDate(date(holiday))),
  );

const isWorkday = (day: Date, holidays: Set<string>): boolean =>
  day.getUTCDay() !== 0 && day.getUTCDay() !== 6 && !holidays.has(isoDate(day));

/** A safety bound: business-day maths must not spin on a nonsense range. */
const MAX_DAY_STEPS = 200 * 365;

export const DATE_FUNCTIONS: FormulaMap = {
  // ---- construction ----
  /** date(year, month, day) — month is 1-based; out-of-range values roll over. */
  date: (year, month, day) => isoDate(new Date(Date.UTC(num(year), num(month) - 1, num(day)))),
  /** datetime(y, m, d, h?, min?) — a full timestamp from parts. */
  datetime: (year, month, day, hour, minute) =>
    isoDateTime(
      new Date(Date.UTC(num(year), num(month) - 1, num(day), num(hour ?? 0), num(minute ?? 0))),
    ),
  /** time(h, m, s?) — a clock time as `HH:MM:SS`, independent of any date. */
  time: (hour, minute, second) => {
    const total =
      (((num(hour) * 3600 + num(minute) * 60 + num(second ?? 0)) % 86_400) + 86_400) % 86_400;
    const pad = (value: number) => String(Math.floor(value)).padStart(2, "0");
    return `${pad(total / 3600)}:${pad((total % 3600) / 60)}:${pad(total % 60)}`;
  },
  /** datevalue(text) — a parsed date, or null when the text is not one. */
  datevalue: (value) => (parses(value) ? isoDate(date(value)) : null),

  // ---- boundaries ----
  startofday: (value) => isoDateTime(atMidnight(date(value))),
  endofday: (value) => {
    const day = atMidnight(date(value));
    day.setUTCDate(day.getUTCDate() + 1);
    return isoDateTime(new Date(day.getTime() - 60_000));
  },
  /**
   * startofweek(value, weekStartsOn?) — 1 (Monday, the ISO default) or 0
   * (Sunday, the US convention).
   */
  startofweek: (value, weekStartsOn) => {
    const start = num(weekStartsOn ?? 1) === 0 ? 0 : 1;
    const day = atMidnight(date(value));
    const offset = (day.getUTCDay() - start + 7) % 7;
    day.setUTCDate(day.getUTCDate() - offset);
    return isoDate(day);
  },
  endofweek: (value, weekStartsOn) => {
    const start = num(weekStartsOn ?? 1) === 0 ? 0 : 1;
    const day = atMidnight(date(value));
    const offset = (day.getUTCDay() - start + 7) % 7;
    day.setUTCDate(day.getUTCDate() - offset + 6);
    return isoDate(day);
  },
  startofquarter: (value) => {
    const day = date(value);
    return isoDate(
      new Date(Date.UTC(day.getUTCFullYear(), Math.floor(day.getUTCMonth() / 3) * 3, 1)),
    );
  },
  endofquarter: (value) => {
    const day = date(value);
    return isoDate(
      new Date(Date.UTC(day.getUTCFullYear(), Math.floor(day.getUTCMonth() / 3) * 3 + 3, 0)),
    );
  },
  startofyear: (value) => isoDate(new Date(Date.UTC(date(value).getUTCFullYear(), 0, 1))),
  endofyear: (value) => isoDate(new Date(Date.UTC(date(value).getUTCFullYear(), 11, 31))),
  /** edate(start, months) — the same day-of-month n months away (Excel EDATE). */
  edate: (value, months) => {
    const day = date(value);
    const shifted = new Date(
      Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + num(months), day.getUTCDate()),
    );
    // Roll-over guard: 31 Jan + 1 month must be 28/29 Feb, not 2/3 March.
    if (shifted.getUTCDate() !== day.getUTCDate()) shifted.setUTCDate(0);
    return like(value, shifted);
  },
  /** eomonth(start, months) — last day of the month n months away. */
  eomonth: (value, months) => {
    const day = date(value);
    return isoDate(
      new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + num(months) + 1, 0)),
    );
  },

  // ---- business days ----
  /**
   * workdays(from, to, holidays?) — business days between two dates,
   * INCLUSIVE of both ends (Excel NETWORKDAYS). Negative when `to` precedes
   * `from`. `holidays` accepts one date or a list.
   */
  workdays: (from, to, holidays) => {
    const start = atMidnight(date(from));
    const end = atMidnight(date(to));
    const backwards = end < start;
    const [first, last] = backwards ? [end, start] : [start, end];
    const span = Math.round((last.getTime() - first.getTime()) / DAY_MS);
    if (span > MAX_DAY_STEPS) return null;
    const excluded = holidaySet(holidays);
    let count = 0;
    const cursor = new Date(first);
    for (let step = 0; step <= span; step++) {
      if (isWorkday(cursor, excluded)) count++;
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return backwards ? -count : count;
  },
  /**
   * workday(from, n, holidays?) — the date n business days after (or, for a
   * negative n, before) `from`, skipping weekends and holidays (Excel WORKDAY).
   */
  workday: (from, count, holidays) => {
    const steps = Math.trunc(num(count));
    if (Math.abs(steps) > MAX_DAY_STEPS) return null;
    const excluded = holidaySet(holidays);
    const cursor = atMidnight(date(from));
    const direction = steps >= 0 ? 1 : -1;
    let remaining = Math.abs(steps);
    let guard = 0;
    while (remaining > 0 && guard++ < MAX_DAY_STEPS) {
      cursor.setUTCDate(cursor.getUTCDate() + direction);
      if (isWorkday(cursor, excluded)) remaining--;
    }
    return isoDate(cursor);
  },
  isworkday: (value, holidays) => isWorkday(atMidnight(date(value)), holidaySet(holidays)),

  // ---- naming and inspection ----
  /** dayname(value, locale?) — "Monday", "lundi"… Defaults to English. */
  dayname: (value, locale) => {
    try {
      return new Intl.DateTimeFormat(str(locale || "en"), {
        weekday: "long",
        timeZone: "UTC",
      }).format(date(value));
    } catch {
      return "";
    }
  },
  monthname: (value, locale) => {
    try {
      return new Intl.DateTimeFormat(str(locale || "en"), {
        month: "long",
        timeZone: "UTC",
      }).format(date(value));
    } catch {
      return "";
    }
  },
  /** isoweeknumber(value) — ISO 8601 week (Mon-start, week 1 holds a Thursday). */
  isoweeknumber: (value) => isoWeek(date(value)),
  dayofyear: (value) => {
    const day = atMidnight(date(value));
    const jan1 = Date.UTC(day.getUTCFullYear(), 0, 1);
    return Math.round((day.getTime() - jan1) / DAY_MS) + 1;
  },
  isleapyear: (value) => {
    // Accept either a year number or a date.
    const raw = num(value);
    const year =
      raw > 1000 && raw < 10_000 && !str(value).includes("-")
        ? Math.trunc(raw)
        : date(value).getUTCFullYear();
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  },
  isdate: (value) => parses(value),
  // Moments against moments: `Date.now()` is one, so the value must be too.
  isfuture: (value, reference) =>
    instant(value).getTime() >
    (reference === undefined ? Date.now() : instant(reference).getTime()),
  ispast: (value, reference) =>
    instant(value).getTime() <
    (reference === undefined ? Date.now() : instant(reference).getTime()),
};
