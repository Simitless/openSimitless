import type { FieldConfig, FieldValue, PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";

/**
 * The pure half of a record's timeline (B168); `routes/timeline.ts` reads.
 */

export const TIMELINE_KINDS = ["change", "comment", "email", "related"] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];

/**
 * Where a page of the timeline ended.
 *
 * A time and an id, because several events share a time: a bulk edit, an
 * import. With the time alone the rest of them would be on neither page.
 */
export interface TimelineCursor {
  at: string;
  id: string;
}

export function parseCursor(raw: string | undefined): TimelineCursor | null {
  const split = raw?.indexOf("|") ?? -1;
  if (!raw || split === -1) return null;
  const at = new Date(raw.slice(0, split));
  const id = raw.slice(split + 1);
  return Number.isNaN(at.getTime()) || !/^[\w-]{1,80}$/.test(id)
    ? null
    : { at: at.toISOString(), id };
}

/** Newest first; the id decides between two at the same time. */
export function mergePage<Item extends TimelineCursor>(
  sources: Item[][],
  limit: number,
): { items: Item[]; next: string | null } {
  const all = sources
    .flat()
    .sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1));
  const items = all.slice(0, limit);
  const last = items.at(-1);
  return { items, next: last && all.length > limit ? `${last.at}|${last.id}` : null };
}

/**
 * Kinds nobody edits: computed, counted or placed by the server. They move with
 * no history row of their own, so their difference would be pinned on whoever
 * edited the record next.
 */
const NOT_EDITED = new Set(["calculation", "enrichment", "voting", "cumulvote", "order"]);

/**
 * Kinds whose change is named without its values: an id, a secret, or something
 * a line cannot hold.
 */
const NAMED_ONLY = new Set([
  "objectselect",
  "multiselect",
  "objectsuggest",
  "userselect",
  "userstags",
  "namedlink",
  "password",
  "richtext",
  "webcontent",
  "latlng",
  "latlngmap",
  "geoshape",
  "plan",
]);

const MAX_TEXT = 120;

export interface TimelineChange {
  field: string;
  from?: string;
  to?: string;
}

/** What an edit changed, for a reader who may see `fields`. */
export function changesBetween(
  fields: FieldRow[],
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  registry: PluginRegistry,
  zone: string,
): TimelineChange[] {
  const isEmpty = (value: unknown) =>
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0);
  const textOf = (field: FieldRow, value: unknown) => {
    if (isEmpty(value)) return "";
    const text =
      registry
        .getFieldType(field.kind)
        ?.toText?.(value as FieldValue, (field.config ?? {}) as FieldConfig, { zone }) ??
      (typeof value === "object" ? "…" : String(value));
    return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
  };
  const changes: TimelineChange[] = [];
  for (const field of fields) {
    if (NOT_EDITED.has(field.kind)) continue;
    const [from, to] = [before[field.id], after[field.id]];
    if (isEmpty(from) && isEmpty(to)) continue;
    if (JSON.stringify(from) === JSON.stringify(to)) continue;
    changes.push(
      NAMED_ONLY.has(field.kind)
        ? { field: field.name }
        : { field: field.name, from: textOf(field, from), to: textOf(field, to) },
    );
  }
  return changes;
}

const DATED_BY = new Set(["date", "datetime", "startend"]);

/**
 * What puts a table's records in other records' timelines (`timelineDate` in
 * the table's config): one of its date fields, the day it was added, or
 * nothing. A call logged on Friday about Tuesday belongs on Tuesday, and a year
 * of them imported in one morning do not belong on that morning.
 */
export function datedBy(config: unknown, fields: FieldRow[]): FieldRow | "added" | "never" {
  const chosen = ((config ?? {}) as { timelineDate?: unknown }).timelineDate;
  if (chosen === "never") return "never";
  // A field deleted or converted since is not a reason to drop the records.
  return fields.find((field) => field.id === chosen && DATED_BY.has(field.kind)) ?? "added";
}
