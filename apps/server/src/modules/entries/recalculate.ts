import type { PluginRegistry } from "@simitless/plugin-sdk";
import { and, eq } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { resolveScopeZone } from "../requestZone";
import { needsComputeContext, resolveComputeContext } from "./computeContext";
import { entryTableFor } from "./entryTable";
import { issuingOfTable, keepIssued } from "./issued";
import { prepareEntryData } from "./prepare";
import { fromStorage, toStorage } from "./storageEncoding";
import type { FieldRow } from "./validate";
import { atVersion, CHANGED_MEANWHILE, redoWhileChanged, rowVersion } from "./versionedWrite";

/**
 * Work out one record's computed fields again and store them if they moved.
 *
 * The record is read when its turn comes, not with the rest of its table up
 * front: recalculating a table takes long enough for people to edit it
 * meanwhile, and a record rewritten from a read that old takes their edits
 * back (versionedWrite.ts). Read late, written only at the version read, and
 * done again if that has moved.
 */
export async function recalculateRecord(
  db: DataDb,
  registry: PluginRegistry,
  target: {
    workspaceId: string;
    appId: string;
    typeId: string;
    entryId: string;
    fields: FieldRow[];
    /**
     * B179 — work an issued record out like any other: for one written just now
     * with a number already in it, whose amounts nobody has seen yet.
     */
    evenIssued?: boolean;
  },
): Promise<"gone" | "unchanged" | "written" | typeof CHANGED_MEANWHILE> {
  const { workspaceId, appId, typeId, entryId, fields } = target;
  const table = entryTableFor(typeId);
  const issuing = target.evenIssued ? null : await issuingOfTable(db, workspaceId, typeId);
  return redoWhileChanged(async () => {
    const [row] = await db
      .select({ parentId: table.parentId, data: table.data, version: rowVersion(table) })
      .from(table)
      .where(and(eq(table.workspaceId, workspaceId), eq(table.id, entryId)))
      .limit(1);
    if (!row) return "gone";
    const currentData = fromStorage(fields, row.data);
    const computeContext = needsComputeContext(fields)
      ? await resolveComputeContext(db, workspaceId, typeId, fields, currentData, row.parentId, {
          entryId,
          appId,
        })
      : undefined;
    const zone = await resolveScopeZone(workspaceId);
    const worked = prepareEntryData(fields, currentData, registry, {
      isCreate: false,
      zone,
      workspaceZone: zone,
      computeContext,
      // The one explicit-recalculation path: manual-mode fields compute
      // here and only here. Init-mode fields still don't — an explicit
      // recalculation must not destroy their hand corrections.
      phase: "recalculate",
    });
    const recomputed = keepIssued(issuing, currentData, worked);
    if (JSON.stringify(recomputed) === JSON.stringify(currentData)) return "unchanged";
    const written = await db
      .update(table)
      .set({ data: toStorage(fields, recomputed), updatedAt: new Date() })
      .where(
        and(
          eq(table.workspaceId, workspaceId),
          eq(table.id, entryId),
          atVersion(table, row.version),
        ),
      )
      .returning({ id: table.id });
    return written.length > 0 ? "written" : CHANGED_MEANWHILE;
  });
}
