import type { StoredData } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import { and, eq } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { recordUnattendedHistory } from "../audit";
import { stableStringify } from "../certify";
import { aggregateRuleErrors } from "../entries/childAggregates";
import type { WriteRules } from "../entries/constraints";
import { entryTableFor } from "../entries/entryTable";
import { periodLockErrors } from "../entries/periodLock";
import { prepareEntryData } from "../entries/prepare";
import type { RecomputeEvent } from "../entries/recompute";
import { applySequences } from "../entries/sequence";
import { fromStorage, toStorage } from "../entries/storageEncoding";
import { uniqueConstraintErrors } from "../entries/unique";
import { type FieldRow, validateEntryData } from "../entries/validate";
import {
  atVersion,
  CHANGED_MEANWHILE,
  redoWhileChanged,
  rowVersion,
} from "../entries/versionedWrite";
import { entryQuotaError } from "../quota";

/**
 * How a connector writes one record, whichever way it decided to.
 *
 * What arrives is a **patch**: the values the source sent. It is laid over
 * the record as it stands. A sync used to write the source's values as the
 * whole record, so a customer list synced every hour from elsewhere emptied,
 * every hour, whatever people here had typed in the columns the source does
 * not have.
 */

export interface RowScope {
  db: DataDb;
  registry: PluginRegistry;
  fields: FieldRow[];
  rules: WriteRules;
  workspaceId: string;
  appId: string;
  typeId: string;
  /** The connector's id: the author of what it writes, in the history. */
  by: string;
}

export type RowResult =
  | { ok: true; entryId: string; changed: boolean; data: StoredData; event: RecomputeEvent }
  /** `gone`: there is no such record any more. */
  | { ok: false; error: string; gone?: boolean };

/**
 * Whether a resent record changed anything. Compared as stored, in key
 * order, the way the history chain reads a row: a source that sends the
 * same values in another order has not changed the record.
 */
export function sameStoredData(a: StoredData, b: StoredData): boolean {
  return stableStringify(a) === stableStringify(b);
}

/**
 * The record a patch makes, or why it cannot. A key set to `null` empties the
 * field; a key that is not there leaves it as it was. Pure, so that this half
 * is tested where there is no database.
 */
export function patchedRecord(
  scope: Pick<RowScope, "fields" | "registry" | "rules">,
  stored: Record<string, unknown> | null,
  patch: Record<string, unknown>,
): { data: Record<string, unknown> } | { error: string } {
  const data = prepareEntryData(scope.fields, { ...stored, ...patch }, scope.registry, {
    isCreate: !stored,
    // The rules already carry the workspace's zone; a sync has no reader.
    zone: scope.rules.zone,
    workspaceZone: scope.rules.zone,
  });
  const errors = validateEntryData(scope.fields, data, scope.registry, scope.rules);
  return errors.length > 0 ? { error: errors.map((error) => error.message).join("; ") } : { data };
}

/** The rules that need the database: what is unique, what must add up, what is closed. */
async function ruleError(
  scope: RowScope,
  entryId: string | null,
  parentId: string | null,
  data: Record<string, unknown>,
  storedData?: Record<string, unknown>,
): Promise<string | null> {
  const { db, workspaceId, typeId, fields, registry } = scope;
  const write = { typeId, entryId, parentId, data };
  const errors = [
    ...(await uniqueConstraintErrors(db, workspaceId, typeId, fields, data, entryId ?? undefined)),
    ...(await aggregateRuleErrors(db, workspaceId, write, registry)),
    ...(await periodLockErrors(db, workspaceId, { ...write, storedData })),
  ];
  return errors.length > 0 ? errors.map((error) => error.message).join("; ") : null;
}

/** Lay `patch` over a record. Redone from the read when somebody else wrote it meanwhile. */
export async function updateRow(
  scope: RowScope,
  entryId: string,
  patch: Record<string, unknown>,
  /** False when the record is no longer what the patch was decided on. */
  still?: (stored: Record<string, unknown>) => boolean,
): Promise<RowResult> {
  const { db, workspaceId, appId, typeId, fields } = scope;
  const table = entryTableFor(typeId);
  const mine = and(eq(table.workspaceId, workspaceId), eq(table.id, entryId));
  const result = await redoWhileChanged<RowResult>(async () => {
    const [row] = await db
      .select({ data: table.data, parentId: table.parentId, version: rowVersion(table) })
      .from(table)
      .where(mine)
      .limit(1);
    if (!row) return { ok: false, error: "the record is no longer here", gone: true };
    const event = { workspaceId, appId, typeId, entryId, before: row.data };
    const stored = fromStorage(fields, row.data);
    if (still && !still(stored))
      return { ok: false, error: "the record was changed during the sync; the next one takes it" };
    const patched = patchedRecord(scope, stored, patch);
    if ("error" in patched) return { ok: false, error: patched.error };
    const next = toStorage(fields, patched.data);
    // A source resends every record on every run. One that says nothing new is
    // not written: no history row, no recalculation, and "last changed" stays
    // the day it changed.
    if (sameStoredData(row.data, next))
      return { ok: true, entryId, changed: false, data: next, event };
    const refused = await ruleError(scope, entryId, row.parentId, patched.data, stored);
    if (refused) return { ok: false, error: refused };
    const landed = await db
      .update(table)
      .set({ data: next, updatedAt: new Date() })
      .where(and(mine, atVersion(table, row.version)))
      .returning({ id: table.id });
    if (landed.length === 0) return CHANGED_MEANWHILE;
    // B154 — the record as it was before, so that restoring the row undoes
    // the sync.
    recordUnattendedHistory(db, {
      workspaceId,
      entryId,
      typeId,
      action: "updated",
      data: row.data,
      by: scope.by,
    });
    return { ok: true, entryId, changed: true, data: next, event };
  });
  return result === CHANGED_MEANWHILE
    ? { ok: false, error: "the record kept changing while it was being saved" }
    : result;
}

/**
 * Make a record. `alongside` is written in the same transaction, for a caller
 * that must never have the record without its own note of it.
 */
export async function createRow(
  scope: RowScope,
  values: Record<string, unknown>,
  alongside?: (
    tx: Parameters<Parameters<DataDb["transaction"]>[0]>[0],
    entryId: string,
    data: StoredData,
  ) => Promise<void>,
): Promise<RowResult> {
  const { db, workspaceId, appId, typeId, fields } = scope;
  const patched = patchedRecord(scope, null, values);
  if ("error" in patched) return { ok: false, error: patched.error };
  // A sync is a create path, so the entry quota binds — and it is the create
  // path least likely to notice: a source that grew overnight arrives as
  // thousands of rows with nobody watching. Checked per row rather than for
  // the batch, so a sync that crosses the line lands what fits and reports the
  // rest, which is what every other bounded write here does.
  const refused =
    (await ruleError(scope, null, null, patched.data)) ??
    (await entryQuotaError(db, workspaceId, 1));
  if (refused) return { ok: false, error: refused };
  await applySequences(workspaceId, fields, patched.data);
  const table = entryTableFor(typeId);
  const data = toStorage(fields, patched.data);
  const entryId = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(table)
      .values({ workspaceId, appId, data, createdBy: null })
      .returning({ id: table.id });
    if (!created) throw new Error("the record was not saved");
    await alongside?.(tx, created.id, data);
    return created.id;
  });
  recordUnattendedHistory(db, {
    workspaceId,
    entryId,
    typeId,
    action: "created",
    data,
    by: scope.by,
  });
  return {
    ok: true,
    entryId,
    changed: true,
    data,
    event: { workspaceId, appId, typeId, entryId },
  };
}
