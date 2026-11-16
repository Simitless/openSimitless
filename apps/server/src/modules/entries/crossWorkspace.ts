import { ENTRY_HOLDING_KINDS } from "@simitless/core";
import {
  forEachDataDatabase,
  readSchemasTolerantly,
  schemaForWorkspace,
  schemasHaving,
  unionTolerantly,
} from "../../db/routing";
import { tableNameForType } from "./typeTables";

/**
 * How many records each workspace holds — every workspace, in a handful of
 * statements.
 *
 * The platform admin's screens asked this by visiting each workspace in turn
 * (`forEachWorkspace`): a connection opened, two questions asked, the
 * connection closed, once per tenant. On five hundred workspaces that was 27
 * seconds for the workspace list and 29 for the stats tile, on a page that
 * asks for both at once — so the admin page took half a minute to finish
 * loading, and everything else on it queued behind them. Found the same way
 * the sitemap was (`readAcrossWorkspaces`), by a test that waited five
 * seconds for a different panel of that page.
 *
 * Records live in a table per type, so there is no one table to read across.
 * Two passes per data database instead: which record-holding types each
 * workspace has, then one `SELECT` per workspace summing a count per table,
 * unioned a batch at a time. A workspace whose tables cannot be counted —
 * one being made or deleted at that moment — is left out rather than failing
 * the count for everyone (`unionTolerantly`).
 *
 * Exact counts, so the cost still grows with the data: each table is counted.
 * It no longer grows with the number of *connections*, which is what made a
 * small deployment slow.
 */

/** Workspaces per statement. Each brings one subquery per table it has. */
const WORKSPACES_PER_STATEMENT = 25;

/**
 * One workspace's count as a `SELECT`: its id, and the sum of a count per
 * table. Both names are interpolated, so both go through the functions that
 * refuse anything but a TypeID.
 */
export function entryCountSelect(workspaceId: string, typeIds: readonly string[]): string {
  const schema = schemaForWorkspace(workspaceId);
  const counts = typeIds.map(
    (typeId) => `(SELECT count(*) FROM "${schema}"."${tableNameForType(typeId)}")`,
  );
  return `SELECT '${schema}'::text AS workspace_id, (${counts.join(" + ") || "0"})::bigint AS total`;
}

export async function countEntriesAcrossWorkspaces(): Promise<Map<string, number>> {
  const kinds = [...ENTRY_HOLDING_KINDS].map((kind) => `'${kind.replace(/'/g, "''")}'`).join(", ");
  const totals = new Map<string, number>();
  await forEachDataDatabase(async (run, workspaceIds) => {
    const tables = await readSchemasTolerantly(
      run,
      await schemasHaving(run, "types", workspaceIds),
      "types",
      (from) => `SELECT workspace_id, id FROM ${from} WHERE kind IN (${kinds})`,
    );
    const typesOf = new Map<string, string[]>();
    for (const row of tables) {
      const workspaceId = String(row.workspace_id);
      typesOf.set(workspaceId, [...(typesOf.get(workspaceId) ?? []), String(row.id)]);
    }
    const counted = await unionTolerantly(
      run,
      [...typesOf].map(([workspaceId, typeIds]) => entryCountSelect(workspaceId, typeIds)),
      WORKSPACES_PER_STATEMENT,
    );
    for (const row of counted) totals.set(String(row.workspace_id), Number(row.total));
  });
  return totals;
}
