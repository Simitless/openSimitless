import { parseStoredInstant } from "@simitless/plugin-sdk";
import { dayBounds, zoneForField } from "./filterOps";
import type { FieldRow } from "./validate";

/** How a deadline is read, and what is still open (B171). */

/**
 * The moment a deadline passes. A day ends when it is over where the reader
 * is: "due the 4th" is not late on the morning of the 4th.
 */
export function closesAt(field: FieldRow, value: unknown, zone: string): string | null {
  if (typeof value !== "string" || value === "") return null;
  if (field.kind === "date")
    return /^\d{4}-\d{2}-\d{2}/.test(value)
      ? (dayBounds(value.slice(0, 10), zone)?.end ?? null)
      : null;
  return parseStoredInstant(value, zoneForField(field, zone))?.toISOString() ?? null;
}

/**
 * What is open, nearest deadline first and the ones without any last; or, with
 * `all`, everything as it was given.
 */
export function openFirst<T extends { closesAt: string | null }>(
  items: T[],
  now: Date,
  all: boolean,
): T[] {
  if (all) return items;
  const at = now.toISOString();
  return items
    .filter((item) => item.closesAt === null || item.closesAt > at)
    .sort((a, b) =>
      a.closesAt === b.closesAt
        ? 0
        : a.closesAt === null
          ? 1
          : b.closesAt === null
            ? -1
            : a.closesAt < b.closesAt
              ? -1
              : 1,
    );
}
