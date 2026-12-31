import { dataSchema, type StoredData } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import { and, eq, sql } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { bus } from "../../realtime";
import { recordUnattendedHistory } from "../audit";
import { stableStringify } from "../certify";
import { entryTableFor } from "../entries/entryTable";
import { aggregateRuleErrors } from "../entries/childAggregates";
import { periodLockErrors } from "../entries/periodLock";
import { type WriteRules, writeRulesOf } from "../entries/constraints";
import { prepareEntryData } from "../entries/prepare";
import { entryQuotaError } from "../quota";
import { type RecomputeEvent, scheduleRecompute } from "../entries/recompute";
import { applySequences } from "../entries/sequence";
import { storageKeyOf, toStorage } from "../entries/storageEncoding";
import { type FieldRow, validateEntryData } from "../entries/validate";
import { resolveConnectorSecrets } from "./secrets";

const { connectors } = dataSchema;

const MAX_ROWS = 2000;

interface SyncPlanRow {
  /** An existing entry to update, or null to insert a new one. */
  existingId: string | null;
  data: Record<string, unknown>;
}

interface SyncPlanError {
  row: number;
  message: string;
}

/**
 * Map fetched rows onto field ids by case-insensitive name, decide insert vs.
 * update per row, and validate. Pure — no fetch, no database — which is what
 * makes it the part a unit test can exercise directly: `syncConnector` below
 * is the thin wrapper that actually calls the plugin and touches Postgres.
 *
 * A match field only ever produces an update when `existingByMatchValue`
 * already names that value — building that map (one query, before this runs)
 * is `syncConnector`'s job, not this function's, because "what already
 * exists" is a database fact this function must not need to ask for itself.
 */
function planSyncRows(
  rows: Record<string, unknown>[],
  fields: FieldRow[],
  registry: PluginRegistry,
  matchFieldId: string | null,
  existingByMatchValue: Map<string, string>,
  rules: WriteRules,
): { plan: SyncPlanRow[]; errors: SyncPlanError[] } {
  const byName = new Map(fields.map((field) => [field.name.toLowerCase(), field.id]));
  const plan: SyncPlanRow[] = [];
  const errors: SyncPlanError[] = [];
  rows.slice(0, MAX_ROWS).forEach((row, index) => {
    const mapped: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      const fieldId = byName.get(key.toLowerCase());
      if (fieldId !== undefined) mapped[fieldId] = value;
    }
    if (Object.keys(mapped).length === 0) return; // nothing in this row matched a field
    const existingId =
      matchFieldId && mapped[matchFieldId] !== undefined
        ? (existingByMatchValue.get(String(mapped[matchFieldId])) ?? null)
        : null;
    const data = prepareEntryData(fields, mapped, registry, {
      isCreate: !existingId,
      // The rules already carry the workspace's zone; a sync has no reader.
      zone: rules.zone,
      workspaceZone: rules.zone,
    });
    const validation = validateEntryData(fields, data, registry, rules);
    if (validation.length > 0) {
      if (errors.length < 20)
        errors.push({ row: index, message: validation.map((error) => error.message).join("; ") });
      return;
    }
    plan.push({ existingId, data });
  });
  return { plan, errors };
}

export interface SyncResult {
  fetched: number;
  inserted: number;
  updated: number;
  failed: number;
  errors: string[];
  truncated: boolean;
}

/**
 * Whether a resent record changed anything. Compared as stored, in key
 * order, the way the history chain reads a row: a source that sends the
 * same values in another order has not changed the record.
 */
export function sameStoredData(a: StoredData, b: StoredData): boolean {
  return stableStringify(a) === stableStringify(b);
}

export interface SyncableConnector {
  id: string;
  workspaceId: string;
  appId: string;
  typeId: string;
  kind: string;
  config: Record<string, unknown>;
}

/**
 * Fetch, map, and write. `matchFieldId` (in `config`) turns a delivery whose
 * value already exists into an update instead of a new row — the same
 * upsert-by-key shape M45's inbound webhooks use, since both are "a source
 * resends the same record" problems. Only a field actually present in
 * `fields` (this table's own) is honoured — the route validates that on
 * create/update so a stray id here should not happen, but a plugin config is
 * still workspace data, not something this function should trust blindly.
 */
export async function syncConnector(
  db: DataDb,
  registry: PluginRegistry,
  connector: SyncableConnector,
  fields: FieldRow[],
): Promise<SyncResult> {
  const plugin = registry.getConnector(connector.kind);
  if (!plugin) throw new Error(`unknown connector kind "${connector.kind}"`);
  const config = await resolveConnectorSecrets(db, connector.workspaceId, connector.config);
  const rows = await plugin.fetchRows(config);

  const matchFieldId =
    typeof connector.config.matchFieldId === "string" ? connector.config.matchFieldId : null;
  const matchField = matchFieldId ? fields.find((field) => field.id === matchFieldId) : undefined;

  const table = entryTableFor(connector.typeId);
  const existingByMatchValue = new Map<string, string>();
  // B154 — the stored values of each matched record, for its history row
  // and to tell a sync that changed it from one that only resent it.
  const storedById = new Map<string, StoredData>();
  if (matchField) {
    const existing = await db
      .select({
        id: table.id,
        value: sql<string | null>`${table.data}->>${storageKeyOf(matchField)}`,
        data: table.data,
      })
      .from(table)
      .where(eq(table.workspaceId, connector.workspaceId));
    for (const row of existing) {
      if (row.value === null) continue;
      existingByMatchValue.set(row.value, row.id);
      storedById.set(row.id, row.data);
    }
  }

  const { plan, errors } = planSyncRows(
    rows,
    fields,
    registry,
    matchField ? matchFieldId : null,
    existingByMatchValue,
    await writeRulesOf(db, connector.workspaceId, connector.typeId),
  );

  let inserted = 0;
  let updated = 0;
  const written: RecomputeEvent[] = [];
  const target = {
    workspaceId: connector.workspaceId,
    appId: connector.appId,
    typeId: connector.typeId,
  };
  for (const item of plan) {
    // Aggregate rules bind synced rows too — connector rows are top-level
    // (no parent below), so only the parent role can apply, but a sync must
    // not move a record into its guarded state with the group unbalanced.
    const aggregateErrors = await aggregateRuleErrors(
      db,
      connector.workspaceId,
      {
        typeId: connector.typeId,
        entryId: item.existingId ?? null,
        parentId: null,
        data: item.data,
      },
      registry,
    );
    if (aggregateErrors.length > 0) {
      if (errors.length < 20)
        errors.push({
          row: -1,
          message: aggregateErrors.map((error) => error.message).join("; "),
        });
      continue;
    }
    // Period locks: the incoming day only — the sync plan does not carry the
    // stored row, so an update to a frozen record is caught by the incoming
    // date when the source still sends it, and by the API paths otherwise.
    const periodErrors = await periodLockErrors(db, connector.workspaceId, {
      typeId: connector.typeId,
      entryId: item.existingId ?? null,
      parentId: null,
      data: item.data,
    });
    if (periodErrors.length > 0) {
      if (errors.length < 20)
        errors.push({
          row: -1,
          message: periodErrors.map((error) => error.message).join("; "),
        });
      continue;
    }
    if (item.existingId) {
      const next = toStorage(fields, item.data);
      await db
        .update(table)
        .set({ data: next, updatedAt: new Date() })
        .where(and(eq(table.workspaceId, connector.workspaceId), eq(table.id, item.existingId)));
      // B154 — as for anybody's edit: the record as it was before, so that
      // restoring the row undoes the sync. Only when the values moved: a
      // source resends every record on every run, and a row per unchanged
      // resend would bury the changes that matter under the ones that did
      // not happen.
      const before = storedById.get(item.existingId);
      if (before && !sameStoredData(before, next))
        recordUnattendedHistory(db, {
          workspaceId: connector.workspaceId,
          entryId: item.existingId,
          typeId: connector.typeId,
          action: "updated",
          data: before,
          by: connector.id,
        });
      if (!before || !sameStoredData(before, next))
        written.push({ ...target, entryId: item.existingId, before });
      updated++;
    } else {
      // A sync is a create path, so the entry quota binds — and it is the
      // create path least likely to notice: a source that grew overnight
      // arrives as thousands of rows with nobody watching. Checked per row
      // rather than for the batch so a sync that crosses the line lands what
      // fits and reports the rest, which is what every other bounded write
      // here does.
      const quotaError = await entryQuotaError(db, connector.workspaceId, 1);
      if (quotaError) {
        if (errors.length < 20) errors.push({ row: -1, message: quotaError });
        continue;
      }
      // Sequential identifiers allocate at apply time — the plan is built
      // synchronously and deliberately database-free.
      await applySequences(connector.workspaceId, fields, item.data);
      const [created] = await db
        .insert(table)
        .values({
          workspaceId: connector.workspaceId,
          appId: connector.appId,
          data: toStorage(fields, item.data),
          createdBy: null,
        })
        .returning({ id: table.id });
      if (created)
        recordUnattendedHistory(db, {
          workspaceId: connector.workspaceId,
          entryId: created.id,
          typeId: connector.typeId,
          action: "created",
          data: toStorage(fields, item.data),
          by: connector.id,
        });
      if (created) written.push({ ...target, entryId: created.id });
      inserted++;
    }
  }
  await db
    .update(connectors)
    .set({ lastSyncAt: new Date() })
    .where(eq(connectors.id, connector.id));
  if (inserted + updated > 0) {
    bus.publish({
      scope: "entries",
      action: "created",
      workspaceId: connector.workspaceId,
      appId: connector.appId,
      typeId: connector.typeId,
    });
    scheduleRecompute({ db }, registry, written);
  }
  return {
    fetched: rows.length,
    inserted,
    updated,
    failed: errors.length,
    errors: errors.slice(0, 20).map((error) => error.message),
    truncated: rows.length > MAX_ROWS,
  };
}

/** Exported for unit tests only — the DB-free part of `syncConnector`. */
export const _internal = { planSyncRows };
