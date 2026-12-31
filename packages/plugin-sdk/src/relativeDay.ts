import { calendarDate } from "./dynamicDefaults.js";

/**
 * B161 — a day a filter names by its distance from today: `today`,
 * `today-7`, `today+30`.
 *
 * A saved filter is read long after it was written, so "overdue" cannot be a
 * calendar date: it has to be worked out each time the question is asked. The
 * words are the ones a field's default already uses (`dynamicDefaults.ts`),
 * with a number of days added, so there is one vocabulary to learn.
 *
 * Plain text rather than an object, because an operand is typed by hand, sent
 * in a query string and written by an AI as often as it is picked from a
 * list. Days only: weeks and months would need to say whose week starts on a
 * Monday and what a month before 31 March is, and nothing has asked yet.
 */

/** Five digits is 270 years, and stays well inside what a Date can hold. */
const RELATIVE_DAY = /^today(?:\s*([+-])\s*(\d{1,5}))?$/;

/** How many days from today `value` names, or null when it is not relative. */
export function relativeDayOffset(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const text = value.trim().toLowerCase();
  if (text === "yesterday") return -1;
  if (text === "tomorrow") return 1;
  const match = RELATIVE_DAY.exec(text);
  if (!match) return null;
  // `|| 0` turns the -0 of "today-0" into the 0 every comparison expects.
  return match[2] ? Number(`${match[1]}${match[2]}`) || 0 : 0;
}

/** The operand for a day `offset` days from today: 0 is `today`. */
export function relativeDay(offset: number): string {
  if (offset === 0) return "today";
  return offset > 0 ? `today+${offset}` : `today${offset}`;
}

/** The calendar day `value` names at `now` in `zone`, or null if not relative. */
export function resolveRelativeDay(value: unknown, now: Date, zone: string): string | null {
  const offset = relativeDayOffset(value);
  return offset === null ? null : calendarDate(now, zone, offset);
}
