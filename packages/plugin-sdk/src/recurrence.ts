import { instantToWall, isValidZone, parseStoredInstant, wallToInstant } from "./zone.js";

/** A {start, end} value with an optional recurrence rule (startend fields). */
export interface DateSpanLike {
  start?: string;
  end?: string;
  recurrence?: { freq: string; interval?: number; until?: string; zone?: string };
}

const FREQS = new Set(["daily", "weekly", "monthly", "yearly"]);

/**
 * #394 — the zone a recurring event repeats in: the field's pin, else the
 * zone its rule was written in, else the workspace's, else UTC.
 *
 * B35 made recurrence step the wall clock rather than the instant, so that
 * "every day at 09:00" stays at 09:00 through a change of clocks. But it
 * stepped the wall clock of whoever was *looking*: the views passed the
 * reader's zone. A daily 09:00 in Los Angeles was 09:00 in Los Angeles the
 * day after the clocks went back for a reader there, and 08:00 for a reader
 * in Kolkata, and an `until` ended on a different occurrence in Tokyo. The
 * event had as many schedules as it had readers.
 *
 * The zone belongs to the event. A pin says it for the whole column, and
 * wins as it does everywhere else. Otherwise the rule carries the zone it was
 * written in (the field plugin stamps it on the way in, B110's second rule).
 * A rule from before that has none, and the workspace's zone is the best
 * guess left: never the reader's, which is the fault.
 */
export function recurrenceZone(
  value: unknown,
  pinnedZone: unknown,
  workspaceZone: string | null | undefined,
): string {
  if (typeof pinnedZone === "string" && isValidZone(pinnedZone)) return pinnedZone;
  const ruleZone = (value as DateSpanLike | null)?.recurrence?.zone;
  if (typeof ruleZone === "string" && isValidZone(ruleZone)) return ruleZone;
  return workspaceZone && isValidZone(workspaceZone) ? workspaceZone : "UTC";
}

const daysInMonth = (year: number, monthIndex: number): number =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

/**
 * The wall clock of the `n`th occurrence of a rule, from its first.
 *
 * #395 — computed from the start and the step count, never from the
 * previous occurrence. Stepping from the previous one with `setUTCMonth` let
 * a month roll over: 31 January plus a month is "31 February", which `Date`
 * reads as 3 March, and every occurrence after it was on the 3rd. A month
 * with no such day takes its last instead, and the next month that has the
 * day goes back to it, because the clamp is applied to the start's day each
 * time rather than carried forward. 29 February yearly is 28 February in the
 * years between. This is how `generateSeries` reads a month (B43), and how a
 * calendar is read on paper.
 *
 * The arithmetic runs on a UTC `Date` used purely as a calendar: UTC has no
 * change of clocks, so the fields that come out are the wall fields that went
 * in.
 */
export function occurrenceWall(
  startWall: string,
  freq: string,
  interval: number,
  n: number,
): string {
  const [datePart = "", timePart = ""] = startWall.split("T");
  const [year = 1970, month = 1, day = 1] = datePart.split("-").map(Number);
  const [hour = 0, minute = 0] = timePart.split(":").map(Number);
  const steps = n * interval;
  let calendar: Date;
  if (freq === "daily" || freq === "weekly") {
    const days = freq === "daily" ? steps : 7 * steps;
    calendar = new Date(Date.UTC(year, month - 1, day + days, hour, minute));
  } else {
    const months = freq === "monthly" ? steps : 12 * steps;
    const target = new Date(Date.UTC(year, month - 1 + months, 1));
    const targetYear = target.getUTCFullYear();
    const targetMonth = target.getUTCMonth();
    const clamped = Math.min(day, daysInMonth(targetYear, targetMonth));
    calendar = new Date(Date.UTC(targetYear, targetMonth, clamped, hour, minute));
  }
  return instantToWall(calendar, "UTC");
}

/**
 * The first step worth computing for a range: a little before the first
 * occurrence that could overlap it.
 *
 * The loop below gives up after a thousand steps, and it used to count them
 * from the event's first occurrence, so a daily event begun three years ago
 * had run out of steps long before this month and drew nothing. Now that an
 * occurrence is worked out from its step number, the loop can start near the
 * range. The estimate errs early (a change of clocks moves a step by an hour,
 * a month is 28 to 31 days), and starting early costs a few steps that fall
 * before the range and are skipped.
 */
function firstStep(
  start: Date,
  rangeStart: Date,
  duration: number,
  freq: string,
  interval: number,
): number {
  const earliest = rangeStart.getTime() - duration;
  if (earliest <= start.getTime()) return 0;
  if (freq === "daily" || freq === "weekly") {
    const stepMs = (freq === "daily" ? 1 : 7) * interval * 86_400_000;
    return Math.max(0, Math.floor((earliest - start.getTime()) / stepMs) - 1);
  }
  const reach = new Date(earliest);
  const months =
    (reach.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (reach.getUTCMonth() - start.getUTCMonth());
  const stepMonths = (freq === "monthly" ? 1 : 12) * interval;
  return Math.max(0, Math.floor(months / stepMonths) - 1);
}

/**
 * Expand a (possibly recurring) date span into occurrences overlapping
 * [rangeStart, rangeEnd]. Shared by time-based views (calendar, agenda,
 * gantt) so recurrence semantics stay consistent. Capped at `max`.
 *
 * B35: the stepping walks the **wall clock** in `zone`, not the instant.
 * "Every Monday at 09:00" is a promise about a clock: add 168 hours and the
 * meeting slides to 08:00 or 10:00 the week the clocks change. `zone` is the
 * event's, from {@link recurrenceZone}, and not the reader's (#394): the
 * occurrences are moments, and a reader's zone changes only how each is
 * shown.
 *
 * Pure and zone-explicit, so it is exported from both entry points: the
 * views expand in the browser, and the field plugin's own reader runs on the
 * server too.
 */
export function expandSpanOccurrences(
  value: unknown,
  rangeStart: Date,
  rangeEnd: Date,
  max = 100,
  zone = "UTC",
): { start: Date; end: Date }[] {
  const span = (value ?? null) as DateSpanLike | null;
  if (!span || typeof span !== "object" || typeof span.start !== "string") return [];
  const start = parseStoredInstant(span.start, zone);
  const end = parseStoredInstant(
    typeof span.end === "string" && span.end !== "" ? span.end : span.start,
    zone,
  );
  if (!start || !end) return [];
  const duration = end.getTime() - start.getTime();
  const rule = span.recurrence;
  if (!rule || !FREQS.has(rule.freq)) {
    return start <= rangeEnd && end >= rangeStart ? [{ start, end }] : [];
  }
  const interval = Math.max(1, Math.floor(rule.interval ?? 1));
  // An "until" is a date off a calendar, so it ends with that day in `zone`.
  const until = rule.until ? wallToInstant(`${rule.until.slice(0, 10)}T23:59`, zone) : null;
  const occurrences: { start: Date; end: Date }[] = [];
  const startWall = instantToWall(start, zone);
  const first = firstStep(start, rangeStart, duration, rule.freq, interval);
  for (let n = first; n < first + 1000 && occurrences.length < max; n++) {
    const cursor = wallToInstant(occurrenceWall(startWall, rule.freq, interval, n), zone);
    if (!cursor || cursor > rangeEnd) break;
    if (until && cursor > until) break;
    const occurrenceEnd = new Date(cursor.getTime() + duration);
    if (occurrenceEnd >= rangeStart) occurrences.push({ start: cursor, end: occurrenceEnd });
  }
  return occurrences;
}
