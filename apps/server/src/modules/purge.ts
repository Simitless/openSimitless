import { controlSchema, dataSchema, isEntryHoldingKind } from "@simitless/core";
import { and, eq, inArray } from "drizzle-orm";
import { controlDb } from "../db/control";
import { dropWorkspaceSchema } from "../db/provision";
import type { DataConnection, DataDb } from "../db/routing";
import { forgetSchemaEvents } from "./ai/schemaTelemetry";
import { invalidateOriginCache } from "./domainOrigins";
import { entryTableFor, forgetEntryTable } from "./entries/entryTable";
import { listingOfAppWhere } from "./marketplaceListing";
import { markOrphanPrefix, markOrphans } from "./orphanObjects";
import { fileUrlsIn } from "./storageKeys";

/**
 * Field kinds whose values hold uploaded objects.
 *
 * The same list `convertKind.ts` excludes for being "not plain data"; kept
 * here as its own constant rather than imported from there, because these two
 * uses would drift for different reasons — that one is about what can be
 * converted, this one about what leaves files behind.
 */
const FILE_KINDS = new Set(["file", "image", "audio", "video"]);

import { dropTypeTable } from "./entries/typeTables";

/**
 * Destructive cleanup helpers (M18/M24): deleting an application or a whole
 * workspace removes every data-plane row that belongs to it, in dependency
 * order. Control-plane rows cascade from the workspace row.
 */

/**
 * Delete one application and all of its data.
 *
 * Records are no longer rows to delete: each of the app's tables IS a table, so
 * they are dropped rather than swept. That is why this takes the connection and
 * not just the `db` — DDL needs the raw client and the schema name.
 *
 * Dropped one statement at a time, deliberately. DESIGN-STORAGE.md §3B measured
 * `DROP` over thousands of relations in one transaction exceeding
 * `max_locks_per_transaction`, and §7 turned that into a rule: create and drop
 * tables in batches, never thousands at once.
 */
export async function purgeApp(
  connection: DataConnection,
  workspaceId: string,
  appId: string,
): Promise<{ unpublished: { listingId: string; title: string } | null }> {
  const { db, sql, schema } = connection;
  const {
    applications,
    configHistory,
    connectorLinks,
    connectors,
    dashboards,
    docTemplates,
    entriesHistory,
    entryVotes,
    perspectives,
    types,
    entryComments,
    entryEmails,
    entryLinks,
    webhooksLog,
    wizardRuns,
    wizards,
    workflows,
  } = dataSchema;

  const typeRows = await db
    .select({ id: types.id, kind: types.kind, parentId: types.parentId })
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
  // Comments are keyed by app directly — they are metadata about records, so
  // they go with the app whether or not the record's type is still listed.
  await db
    .delete(entryComments)
    .where(and(eq(entryComments.workspaceId, workspaceId), eq(entryComments.appId, appId)));
  await db
    .delete(entryEmails)
    .where(and(eq(entryEmails.workspaceId, workspaceId), eq(entryEmails.appId, appId)));
  // Links are the same: metadata about records, keyed by app.
  await db
    .delete(entryLinks)
    .where(and(eq(entryLinks.workspaceId, workspaceId), eq(entryLinks.appId, appId)));
  await db
    .delete(webhooksLog)
    .where(and(eq(webhooksLog.workspaceId, workspaceId), eq(webhooksLog.appId, appId)));
  // The app's uploaded files, before the tables holding them are dropped.
  //
  // Files ARE foldered per app now, so `<ws>/<app>/` names them all and a
  // prefix mark would be one row instead of this scan. It is deliberately not
  // used: `orphanVerdict` deletes a prefix unconditionally, which is only safe
  // because the one thing that mints prefixes today is a workspace being
  // destroyed — nothing survives to reference them. An app is different. Its
  // workspace lives on, and a url copied into another app (an import, an API
  // client, a record duplicated across apps) would be deleted out from under a
  // record that still shows it.
  //
  // So this reads the rows and marks each key, which the sweep then re-checks
  // against the live set — and only from tables that actually hold a file
  // field, which is why an app with no uploads pays nothing for the check.
  const fileParents = new Set(
    typeRows.filter((row) => FILE_KINDS.has(row.kind) && row.parentId).map((row) => row.parentId),
  );
  for (const row of typeRows) {
    if (!isEntryHoldingKind(row.kind) || !fileParents.has(row.id)) continue;
    const table = entryTableFor(row.id);
    const held = await db
      .select({ data: table.data })
      .from(table)
      .where(eq(table.workspaceId, workspaceId));
    const urls = new Set<string>();
    for (const entry of held) fileUrlsIn(entry.data, urls);
    markOrphans(workspaceId, urls);
  }

  for (const row of typeRows) {
    if (!isEntryHoldingKind(row.kind)) continue;
    await dropTypeTable(sql, schema, row.id);
    forgetEntryTable(row.id);
  }

  const goneShares = await db
    .delete(perspectives)
    .where(and(eq(perspectives.workspaceId, workspaceId), eq(perspectives.appId, appId)))
    .returning({ id: perspectives.id });
  if (goneShares.length > 0) {
    await controlDb.delete(controlSchema.perspectiveShares).where(
      inArray(
        controlSchema.perspectiveShares.perspectiveId,
        goneShares.map((row) => row.id),
      ),
    );
  }
  // B123 — the custom domains that were this app's. They are control-plane
  // rows, but they do not "cascade from the workspace row" as the note above
  // says of the rest: the workspace is staying, and nothing ties a domain to
  // its app but an id in a column (the app is in another database, so there
  // is no foreign key to do it). Left behind, the name stayed verified — a
  // certificate renewed, a session allowed from it — for an app that was
  // gone, counted against the workspace's limit, and could be claimed by
  // nobody. The workspace's own domains have no app and are not touched.
  const goneDomains = await controlDb
    .delete(controlSchema.customDomains)
    .where(
      and(
        eq(controlSchema.customDomains.workspaceId, workspaceId),
        eq(controlSchema.customDomains.appId, appId),
      ),
    )
    .returning({ id: controlSchema.customDomains.id });
  // Not on the 60-second expiry: a name whose app has just been deleted is
  // no longer an origin that may carry a session.
  if (goneDomains.length > 0) invalidateOriginCache();
  // B147 — and the invitations to its portal, for the same reason: an id in
  // a column is all that ties them to the app. These are other people's
  // email addresses, kept for one purpose, and the purpose has just gone.
  await controlDb
    .delete(controlSchema.portalInvitations)
    .where(
      and(
        eq(controlSchema.portalInvitations.workspaceId, workspaceId),
        eq(controlSchema.portalInvitations.appId, appId),
      ),
    );
  await db
    .delete(dashboards)
    .where(and(eq(dashboards.workspaceId, workspaceId), eq(dashboards.appId, appId)));
  // Connector config can embed API keys in its source URL, doc templates hold
  // user content, and a config-history row holds a whole app definition
  // (field ACLs included) — none may survive the app they belong to.
  await db.delete(connectorLinks).where(
    inArray(
      connectorLinks.connectorId,
      db
        .select({ id: connectors.id })
        .from(connectors)
        .where(and(eq(connectors.workspaceId, workspaceId), eq(connectors.appId, appId))),
    ),
  );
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

  // B148 — what the control database held about this app and nothing else.
  //
  // Four more tables carry an `app_id` with no foreign key behind it, for
  // the reason the two above have none: the app is in another database. Until
  // this they were left where they were when the app went, and stayed until
  // the whole workspace did:
  //
  // - who had been let into its portal, and with what role, organisation and
  //   language (`app_grants`), and the organisations themselves
  //   (`portal_orgs`);
  // - the names, addresses and phone numbers its open page collected from
  //   visitors (`prospects`);
  // - the public tokens for its pages (`page_shares`), each an
  //   address for a page that no longer exists.
  //
  // The first three are other people's details, kept for one purpose, and
  // the purpose has gone. "Delete this app and ALL of its data" has to mean
  // those too.
  //
  // Last, after the app's own row, on purpose. Nothing here is in one
  // transaction with the data plane — two databases — so the order decides
  // what a purge that fails half-way leaves. This way round it leaves rows
  // about an app that is gone, which is what every deletion left before
  // this. The other way round it would leave a live app whose customers had
  // all lost their access.
  //
  // Grants before organisations: a grant points at its organisation, and
  // deleting the organisation first would rewrite every grant (ON DELETE SET
  // NULL) a moment before deleting it.
  //
  // `marketplace_installs` is deliberately not here; `purge.test.ts` holds
  // the reason, and fails when a new table with an `app_id` is added and
  // nobody has said which kind it is.
  const { appGrants, marketplaceListings, pageShares, portalOrgs, prospects } = controlSchema;
  await controlDb
    .delete(appGrants)
    .where(and(eq(appGrants.workspaceId, workspaceId), eq(appGrants.appId, appId)));
  await controlDb
    .delete(portalOrgs)
    .where(and(eq(portalOrgs.workspaceId, workspaceId), eq(portalOrgs.appId, appId)));
  await controlDb
    .delete(prospects)
    .where(and(eq(prospects.workspaceId, workspaceId), eq(prospects.appId, appId)));
  await controlDb
    .delete(pageShares)
    .where(and(eq(pageShares.workspaceId, workspaceId), eq(pageShares.appId, appId)));

  // B150 — and its listing in the marketplace, if it was published.
  //
  // B148 left this where it was, for a reason that still reads well: a
  // listing is a snapshot other workspaces install from, and taking it down
  // is a decision with a seller and buyers in it. But leaving it was a
  // decision too, and a worse one. The listing stayed up, installable, under
  // the name of a maker who believed the app was gone; and the only screen
  // that takes a listing down is the settings of the app it came from, so
  // nobody could. The owner decided (2026-12-04): the app's deletion takes
  // it down, and the question asked before deleting says so
  // (`deleteAppQuestion`).
  //
  // The row is deleted, which is exactly what unpublishing does
  // (`routes/marketplace.ts`), so this makes no situation that pressing
  // Unpublish first would not have made. Apps other workspaces installed
  // from it are their own copies and are not touched, nor is the row that
  // says where each came from. A commercial build keeps its price and its
  // purchases in tables of its own, keyed by the listing's id with no
  // foreign key, and they stay as records of what was sold.
  //
  // Returned, not logged here: the activity entry belongs to the request
  // that asked, and this module is called from one.
  const [listing] = await controlDb
    .delete(marketplaceListings)
    .where(listingOfAppWhere(workspaceId, appId))
    .returning({ listingId: marketplaceListings.id, title: marketplaceListings.title });
  return { unpublished: listing ?? null };
}

/** Delete a workspace: all data-plane rows, then the control row (cascades). */
/**
 * Remove a workspace's data entirely.
 *
 * One `DROP SCHEMA … CASCADE` where this used to be fifteen filtered deletes
 * in dependency order. The point is not speed: a list of tables to clear has
 * to be kept in step with the schema by hand, and the day someone adds a table
 * and forgets this function is the day deleting a workspace starts leaving
 * rows behind. Dropping the schema cannot miss a table that exists.
 */
export async function purgeWorkspace(workspaceId: string): Promise<void> {
  // Before the schema goes: afterwards there is nothing left to say which
  // files were this workspace's. One prefix covers all of them.
  markOrphanPrefix(workspaceId);
  // Likewise before the workspace row goes: the corpus key is derived from
  // the id, so once the workspace is gone the rows it contributed can no
  // longer be found. A corpus of structure is not personal data, but a
  // deletion request that silently could not be honoured is worse than one
  // that was refused out loud.
  await forgetSchemaEvents(workspaceId);
  await dropWorkspaceSchema(workspaceId);
  await controlDb
    .delete(controlSchema.workspaces)
    .where(eq(controlSchema.workspaces.id, workspaceId));
}

/** Ids per statement: a long `IN` list is one parameter each, and Postgres takes 65,535. */
const HISTORY_PURGE_BATCH = 1000;

/**
 * Delete every history row of the given records and mark the files those rows
 * held for the orphan sweep (B155).
 *
 * For an erasure under GDPR art. 17: each update to a record left a snapshot
 * of it as it was before, so deleting the record alone leaves copies of what
 * the person asked to have removed, readable by any member who knows the
 * record's id.
 *
 * The rows are deleted, not blanked into tombstones. Deleting an app already
 * takes its rows out of the middle of the workspace's chain (`purgeApp`
 * above), so the chain is evidence by its head and count, which the audit
 * bundle reports, and not by recomputing every link. A tombstone would also
 * keep the record's id and the times it changed, which is still something
 * about the person. What the chain loses is said once, in the erasure's
 * activity entry, as a number of rows.
 */
export async function purgeEntryHistory(
  db: DataDb,
  workspaceId: string,
  entryIds: string[],
): Promise<number> {
  const { entriesHistory } = dataSchema;
  let removed = 0;
  for (let start = 0; start < entryIds.length; start += HISTORY_PURGE_BATCH) {
    const batch = entryIds.slice(start, start + HISTORY_PURGE_BATCH);
    const gone = await db
      .delete(entriesHistory)
      .where(
        and(eq(entriesHistory.workspaceId, workspaceId), inArray(entriesHistory.entryId, batch)),
      )
      .returning({ data: entriesHistory.data });
    removed += gone.length;
    // A snapshot can name a file the record no longer held: one replaced
    // since. Marked rather than deleted, so the sweep re-checks it against
    // every live reference after the grace period.
    for (const row of gone) markOrphans(workspaceId, fileUrlsIn(row.data));
  }
  return removed;
}
