import { entityOf } from "@simitless/core";

/**
 * B153, B154 — who a history row says made the change.
 *
 * `changed_by` held an account until other writers kept history too. It now
 * holds, besides an account:
 *
 * - a workflow's id, for an automation's change (B153);
 * - a connector's id, for a sync's (B154);
 * - a fixed tag from `HISTORY_SOURCES`, for a writer with no row of its own:
 *   an inbound webhook and a public form live in their table's config.
 *
 * Ids are typed (docs/IDS.md), so the prefix is what tells an account from a
 * workflow from a connector, and nothing had to be migrated. The tags cannot
 * be mistaken for an id: `entityOf` reads a typed id or nothing, and a tag
 * is not one. No author at all is "system", as before.
 */
export type HistoryAuthorKind =
  | "person"
  | "automation"
  | "connector"
  | "webhook"
  | "form"
  | "system";

/** The authors that are a kind of source rather than a row. */
export const HISTORY_SOURCES = {
  inboundWebhook: "source:inbound-webhook",
  createLink: "source:create-link",
} as const;

export function historyAuthor(
  changedBy: string | null,
  people: Record<string, string>,
  automations: Record<string, string>,
  connectors: Record<string, string> = {},
): { kind: HistoryAuthorKind; label: string } {
  if (!changedBy) return { kind: "system", label: "system" };
  if (changedBy === HISTORY_SOURCES.inboundWebhook) return { kind: "webhook", label: "" };
  if (changedBy === HISTORY_SOURCES.createLink) return { kind: "form", label: "" };
  const entity = entityOf(changedBy);
  // An automation or a connector deleted since keeps its rows, and has no
  // name left to give them: the label is empty and the page says so in its
  // language.
  if (entity === "workflow") return { kind: "automation", label: automations[changedBy] ?? "" };
  if (entity === "connector") return { kind: "connector", label: connectors[changedBy] ?? "" };
  return { kind: "person", label: people[changedBy] ?? "?" };
}

/** The ids of one entity among a page of history rows, to look their names up. */
function authorsOf(changedBy: (string | null)[], entity: "workflow" | "connector"): string[] {
  return [...new Set(changedBy.filter((id): id is string => !!id && entityOf(id) === entity))];
}

export const automationAuthors = (changedBy: (string | null)[]) => authorsOf(changedBy, "workflow");
export const connectorAuthors = (changedBy: (string | null)[]) => authorsOf(changedBy, "connector");

/** Whether a row's author is somebody's account, to look their name up. */
export const isPersonAuthor = (changedBy: string | null): changedBy is string =>
  !!changedBy && historyAuthor(changedBy, {}, {}).kind === "person";
