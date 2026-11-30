import type { EntryFilter } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import { matchesFilterTree } from "./evaluateFilter";
import { DAY_RE, INSTANT_KINDS } from "./filterOps";
import type { FieldRow } from "./validate";

/**
 * #402 — a day typed into a table's search finds the records that show it.
 *
 * Search matches the stored JSON's text (`jsonb_to_tsvector` over `data`),
 * and a date & time is stored as its UTC instant. A meeting at 19:30 on 4
 * August in Vancouver is `2026-08-05T02:30:00.000Z`, so searching for
 * `2026-08-04`, the day its cell shows, found nothing; `2026-08-05` found it.
 * B35 said the search index went through `toText`; it never did.
 *
 * A search that is exactly a day is also asked as a day filter, by the
 * planner's own rule (B35 P2: a day against an instant column is that day in
 * the asker's zone; against an event, overlap). The text match is kept, so a
 * date in a note or a `date` field is found as before. Indexing the shown day
 * instead was rejected: the index is a generated column and has no zone to
 * read it in, and a day is somebody's.
 *
 * Only a whole search that is a day. "standup 2026-08-04" stays a text
 * search: reading part of a query as a filter and the rest as words would be
 * a query language, which the search box is not.
 */
export function searchedDay(q: string | undefined): string | null {
  const text = (q ?? "").trim();
  return DAY_RE.test(text) ? text : null;
}

/**
 * The day filters a day search adds: one per readable field that holds a
 * moment. The caller passes only fields the asker may read, so a hidden
 * column can no more be found by its day than by its text.
 */
export function daySearchFilters(readable: FieldRow[], day: string): EntryFilter[] {
  return readable
    .filter((field) => INSTANT_KINDS.has(field.kind) || field.kind === "startend")
    .map((field) => ({ fieldId: field.id, op: "eq", value: day }));
}

/**
 * Does any of these fields hold a moment that falls on `day` in `zone`? The
 * in-memory form of the same rule, for a caller that has a record in hand:
 * the workspace-wide search keeps a hit only if the asker could have seen
 * why it matched (#474). The caller passes data with what the asker cannot
 * read already removed, so a hidden column has no value here to match.
 */
export function shownOnDay(
  fields: FieldRow[],
  data: Record<string, unknown>,
  day: string,
  registry: PluginRegistry,
  zone: string,
): boolean {
  const conditions = daySearchFilters(fields, day);
  if (conditions.length === 0) return false;
  return matchesFilterTree(fields, { match: "any", conditions }, data, registry, zone).matches;
}
