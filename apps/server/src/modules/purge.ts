import { and, eq, inArray } from "drizzle-orm";
import { controlSchema, dataSchema } from "@simitless/core";
import { controlDb } from "../db/control";
import { dataDbForWorkspace, type DataDb } from "../db/routing";

/**
 * Destructive cleanup helpers (M18/M24): deleting an application or a whole
 * workspace removes every data-plane row that belongs to it, in dependency
 * order. Control-plane rows cascade from the workspace row.
 */

/** Delete one application and all of its data. */
export async function purgeApp(db: DataDb, workspaceId: string, appId: string): Promise<void> {
  const {
    applications,
    configHistory,
    connectors,
    dashboards,
    docTemplates,
    entries,
    entriesHistory,
    entryVotes,
    perspectives,
    types,
    webhooksLog,
    wizardRuns,
    wizards,
    workflows,
  } = dataSchema;

  const typeRows = await db
    .select({ id: types.id })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
  const typeIds = typeRows.map((row) => row.id);

  if (typeIds.length > 0) {
    // Votes are keyed by field (a type id); history by the entry's type.
    await db
      .delete(entryVotes)
      .where(and(eq(entryVotes.workspaceId, workspaceId), inArray(entryVotes.fieldId, typeIds)));
    await db
      .delete(entriesHistory)
      .where(
        and(eq(entriesHistory.workspaceId, workspaceId), inArray(entriesHistory.typeId, typeIds)),
      );
  }
  await db
    .delete(webhooksLog)
    .where(and(eq(webhooksLog.workspaceId, workspaceId), eq(webhooksLog.appId, appId)));
  await db
    .delete(entries)
    .where(and(eq(entries.workspaceId, workspaceId), eq(entries.appId, appId)));

  const goneShares = await db
    .delete(perspectives)
    .where(and(eq(perspectives.workspaceId, workspaceId), eq(perspectives.appId, appId)))
    .returning({ id: perspectives.id });
  if (goneShares.length > 0) {
    await controlDb
      .delete(controlSchema.perspectiveShares)
      .where(
        inArray(
          controlSchema.perspectiveShares.perspectiveId,
          goneShares.map((row) => row.id),
        ),
      );
  }
  await db
    .delete(dashboards)
    .where(and(eq(dashboards.workspaceId, workspaceId), eq(dashboards.appId, appId)));
  // Connector config can embed API keys in its source URL, doc templates hold
  // user content, and a config-history row holds a whole app definition
  // (field ACLs included) — none may survive the app they belong to.
  await db
    .delete(connectors)
    .where(and(eq(connectors.workspaceId, workspaceId), eq(connectors.appId, appId)));
  await db
    .delete(docTemplates)
    .where(and(eq(docTemplates.workspaceId, workspaceId), eq(docTemplates.appId, appId)));
  await db
    .delete(configHistory)
    .where(and(eq(configHistory.workspaceId, workspaceId), eq(configHistory.appId, appId)));
  await db
    .delete(workflows)
    .where(and(eq(workflows.workspaceId, workspaceId), eq(workflows.appId, appId)));
  await db
    .delete(wizardRuns)
    .where(and(eq(wizardRuns.workspaceId, workspaceId), eq(wizardRuns.appId, appId)));
  await db
    .delete(wizards)
    .where(and(eq(wizards.workspaceId, workspaceId), eq(wizards.appId, appId)));
  await db.delete(types).where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
  await db
    .delete(applications)
    .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)));
}

/** Delete a workspace: all data-plane rows, then the control row (cascades). */
export async function purgeWorkspace(workspaceId: string): Promise<void> {
  const { db } = await dataDbForWorkspace(workspaceId);
  const {
    applications,
    configHistory,
    connectors,
    credentials,
    dashboards,
    docTemplates,
    entries,
    entriesHistory,
    entryVotes,
    perspectives,
    types,
    webhooksLog,
    wizardRuns,
    wizards,
    workflows,
  } = dataSchema;
  await db.delete(entryVotes).where(eq(entryVotes.workspaceId, workspaceId));
  // API keys go first — "delete my workspace" must never leave secrets behind.
  await db.delete(credentials).where(eq(credentials.workspaceId, workspaceId));
  await db.delete(entriesHistory).where(eq(entriesHistory.workspaceId, workspaceId));
  await db.delete(webhooksLog).where(eq(webhooksLog.workspaceId, workspaceId));
  await db.delete(entries).where(eq(entries.workspaceId, workspaceId));
  await db.delete(perspectives).where(eq(perspectives.workspaceId, workspaceId));
  await db.delete(dashboards).where(eq(dashboards.workspaceId, workspaceId));
  await db.delete(connectors).where(eq(connectors.workspaceId, workspaceId));
  await db.delete(docTemplates).where(eq(docTemplates.workspaceId, workspaceId));
  await db.delete(configHistory).where(eq(configHistory.workspaceId, workspaceId));
  await db.delete(workflows).where(eq(workflows.workspaceId, workspaceId));
  await db.delete(wizardRuns).where(eq(wizardRuns.workspaceId, workspaceId));
  await db.delete(wizards).where(eq(wizards.workspaceId, workspaceId));
  await db.delete(types).where(eq(types.workspaceId, workspaceId));
  await db.delete(applications).where(eq(applications.workspaceId, workspaceId));
  await controlDb
    .delete(controlSchema.workspaces)
    .where(eq(controlSchema.workspaces.id, workspaceId));
}
