import { controlSchema, dataSchema } from "@simitless/core";
import { and, eq, inArray } from "drizzle-orm";
import { controlDb } from "../db/control";
import type { DataDb } from "../db/routing";
import { registry } from "../plugins";
import {
  automationAuthors,
  connectorAuthors,
  historyAuthor,
  isPersonAuthor,
} from "./historyAuthor";

/** The names of accounts, by id; an account with no name is its address. */
export async function labelUsers(userIds: string[]): Promise<Record<string, string>> {
  if (userIds.length === 0) return {};
  const rows = await controlDb
    .select({
      id: controlSchema.users.id,
      name: controlSchema.users.name,
      email: controlSchema.users.email,
    })
    .from(controlSchema.users)
    .where(inArray(controlSchema.users.id, userIds));
  return Object.fromEntries(rows.map((row) => [row.id, row.name || row.email]));
}

/**
 * Who each of these ids is, whether a person, an automation or a connector:
 * looked up together, for a page of rows that say who did something.
 */
export async function authorNames(
  db: DataDb,
  workspaceId: string,
  authors: (string | null)[],
): Promise<(author: string | null) => ReturnType<typeof historyAuthor>> {
  const automationIds = automationAuthors(authors);
  const connectorIds = connectorAuthors(authors);
  const [users, automations, connectors] = await Promise.all([
    labelUsers([...new Set(authors.filter(isPersonAuthor))]),
    // B153 — an automation's rows carry its workflow id, named here from
    // the same workspace's workflows.
    automationIds.length === 0
      ? Promise.resolve({} as Record<string, string>)
      : db
          .select({ id: dataSchema.workflows.id, name: dataSchema.workflows.name })
          .from(dataSchema.workflows)
          .where(
            and(
              eq(dataSchema.workflows.workspaceId, workspaceId),
              inArray(dataSchema.workflows.id, automationIds),
            ),
          )
          .then((found) => Object.fromEntries(found.map((row) => [row.id, row.name]))),
    // B154 — a connector has no name of its own; its source's label is
    // what the connector list shows, so it is what its rows say.
    connectorIds.length === 0
      ? Promise.resolve({} as Record<string, string>)
      : db
          .select({ id: dataSchema.connectors.id, kind: dataSchema.connectors.kind })
          .from(dataSchema.connectors)
          .where(
            and(
              eq(dataSchema.connectors.workspaceId, workspaceId),
              inArray(dataSchema.connectors.id, connectorIds),
            ),
          )
          .then((found) =>
            Object.fromEntries(
              found.map((row) => [row.id, registry.getConnector(row.kind)?.label ?? row.kind]),
            ),
          ),
  ]);
  return (author) => historyAuthor(author, users, automations, connectors);
}
