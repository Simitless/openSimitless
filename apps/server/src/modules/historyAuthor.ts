import { entityOf } from "@simitless/core";

/**
 * B153 — who a history row says made the change.
 *
 * `changed_by` held an account until automations wrote history too; it now
 * holds a workflow's id for their changes. Ids are typed (docs/IDS.md), so
 * the prefix is what tells the two apart, and nothing had to be migrated.
 * No author at all is "system", as before: a write that no session and no
 * automation made.
 */
export type HistoryAuthorKind = "person" | "automation" | "system";

export function historyAuthor(
  changedBy: string | null,
  people: Record<string, string>,
  automations: Record<string, string>,
): { kind: HistoryAuthorKind; label: string } {
  if (!changedBy) return { kind: "system", label: "system" };
  if (entityOf(changedBy) === "workflow")
    // An automation deleted since keeps its rows, and has no name left to
    // give them: the label is empty and the page says so in its language.
    return { kind: "automation", label: automations[changedBy] ?? "" };
  return { kind: "person", label: people[changedBy] ?? "?" };
}

/** The workflow ids among a page of history rows, to look their names up. */
export function automationAuthors(changedBy: (string | null)[]): string[] {
  return [...new Set(changedBy.filter((id): id is string => !!id && entityOf(id) === "workflow"))];
}
