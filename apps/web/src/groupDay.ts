import { instantToWall, parseStoredInstant } from "@simitless/plugin-sdk";

/**
 * The calendar day a value falls on when a table is grouped by it, as
 * `YYYY-MM-DD` read in `zone`; null for a kind that is not a date, or a value
 * that cannot be read as one, which then groups the ordinary way (#399).
 *
 * The table used to group by the raw stored value. For a date & time that is
 * an instant, distinct per millisecond and in UTC, so every row was its own
 * group, headed by a string on a different day from the cell under it. A day
 * is what anybody grouping by a date means, and whose day it is follows the
 * same rule as the cell: the field's pin, else the zone the table is read in.
 *
 * - `datetime`: the day of the instant, in `zone`;
 * - `startend`: the day the period starts, in `zone`;
 * - `date`: itself; it has no zone to read.
 *
 * The key sorts chronologically as text, which is what makes the groups come
 * out in date order.
 */
export function dayGroupOf(kind: string, raw: unknown, zone: string): string | null {
  if (kind === "date")
    return typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
  const moment =
    kind === "datetime"
      ? raw
      : kind === "startend" && raw !== null && typeof raw === "object"
        ? (raw as { start?: unknown }).start
        : undefined;
  if (typeof moment !== "string") return null;
  const instant = parseStoredInstant(moment, zone);
  return instant ? instantToWall(instant, zone).slice(0, 10) : null;
}
