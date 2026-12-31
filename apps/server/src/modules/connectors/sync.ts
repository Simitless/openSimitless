import { dataSchema } from "@simitless/core";
import type { FieldConfig, PluginRegistry } from "@simitless/plugin-sdk";
import { eq, sql } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { bus } from "../../realtime";
import { writeRulesOf } from "../entries/constraints";
import { entryTableFor } from "../entries/entryTable";
import { type RecomputeEvent, scheduleRecompute } from "../entries/recompute";
import { storageKeyOf } from "../entries/storageEncoding";
import type { FieldRow } from "../entries/validate";
import { resolveConnectorSecrets } from "./secrets";
import { createRow, type RowScope, updateRow } from "./writeRow";

const { connectors } = dataSchema;

const MAX_ROWS = 2000;
const MAX_ERRORS = 20;

interface SyncPlanRow {
  /** An existing entry to update, or null to insert a new one. */
  existingId: string | null;
  /** What the source says, by field id. `null` where it says "blank". */
  values: Record<string, unknown>;
}

/**
 * Map fetched rows onto field ids by case-insensitive name and decide insert
 * vs. update per row. Pure — no fetch, no database — which is what makes it
 * the part a unit test can exercise directly: `syncConnector` below is the
 * thin wrapper that actually calls the plugin and touches Postgres.
 *
 * A match field only ever produces an update when `existingByMatchValue`
 * already names that value — building that map (one query, before this runs)
 * is `syncConnector`'s job, not this function's, because "what already
 * exists" is a database fact this function must not need to ask for itself.
 *
 * ## A column missing from one row is a blank
 *
 * Only what the source sends is written, so "not sent" has to be told from
 * "sent empty". Several services leave a blank value out of the record
 * altogether. So a column that any row of the fetch has is one the source
 * has, and a row without it is blank there. A column no row has is not the
 * source's, and what is in it here is left alone.
 */
function planSyncRows(
  rows: Record<string, unknown>[],
  fields: FieldRow[],
  registry: PluginRegistry,
  matchFieldId: string | null,
  existingByMatchValue: Map<string, string>,
  zone: string,
): SyncPlanRow[] {
  const byName = new Map(fields.map((field) => [field.name.toLowerCase(), field.id]));
  const matchField = fields.find((field) => field.id === matchFieldId);
  const mappedRows = rows.slice(0, MAX_ROWS).map((row) => {
    const mapped: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      const fieldId = byName.get(key.toLowerCase());
      if (fieldId !== undefined) mapped[fieldId] = value ?? null;
    }
    return mapped;
  });
  const sent = new Set(mappedRows.flatMap((mapped) => Object.keys(mapped)));
  const plan: SyncPlanRow[] = [];
  for (const mapped of mappedRows) {
    if (Object.keys(mapped).length === 0) continue; // nothing in this row matched a field
    const match = matchField ? matchValueOf(matchField, mapped[matchField.id], registry, zone) : "";
    const existingId = match ? (existingByMatchValue.get(match) ?? null) : null;
    // A new record gets no nulls: a blank is where a default may still go.
    // And a blank match value never empties the one the record was found by.
    const values = existingId
      ? { ...Object.fromEntries([...sent].map((fieldId) => [fieldId, null])), ...mapped }
      : Object.fromEntries(Object.entries(mapped).filter(([, value]) => value !== null));
    plan.push({ existingId, values });
  }
  return plan;
}

/**
 * What two match values are compared by: the value as its field stores it (a
 * text field may trim or change case), and an address without regard to case,
 * or `Ada@Example.com` is added again beside `ada@example.com`. Only an
 * address: a service's own ids may differ by case alone.
 */
export function matchValueOf(
  field: FieldRow,
  value: unknown,
  registry: PluginRegistry,
  zone: string,
): string {
  if (value === null || value === undefined) return "";
  const plugin = registry.getFieldType(field.kind);
  try {
    const normal = plugin?.normalize
      ? plugin.normalize(value, (field.config ?? {}) as FieldConfig, { zone })
      : value;
    return comparable(field, normal ?? "");
  } catch {
    return comparable(field, value);
  }
}

function comparable(field: FieldRow, value: unknown): string {
  const text = String(value).trim();
  return field.kind === "email" ? text.toLowerCase() : text;
}

export interface SyncResult {
  fetched: number;
  inserted: number;
  updated: number;
  failed: number;
  errors: string[];
  truncated: boolean;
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

  const rules = await writeRulesOf(db, connector.workspaceId, connector.typeId);
  const table = entryTableFor(connector.typeId);
  const existingByMatchValue = new Map<string, string>();
  if (matchField) {
    const existing = await db
      .select({
        id: table.id,
        value: sql<string | null>`${table.data}->>${storageKeyOf(matchField)}`,
      })
      .from(table)
      .where(eq(table.workspaceId, connector.workspaceId));
    for (const row of existing) {
      const value = matchValueOf(matchField, row.value, registry, rules.zone);
      if (value) existingByMatchValue.set(value, row.id);
    }
  }

  const plan = planSyncRows(
    rows,
    fields,
    registry,
    matchField ? matchFieldId : null,
    existingByMatchValue,
    rules.zone,
  );

  const scope: RowScope = {
    db,
    registry,
    fields,
    rules,
    workspaceId: connector.workspaceId,
    appId: connector.appId,
    typeId: connector.typeId,
    by: connector.id,
  };
  let inserted = 0;
  let updated = 0;
  let failed = 0;
  const errors: string[] = [];
  const written: RecomputeEvent[] = [];
  for (const item of plan) {
    const result = item.existingId
      ? await updateRow(scope, item.existingId, item.values)
      : await createRow(scope, item.values);
    if (!result.ok) {
      failed++;
      if (errors.length < MAX_ERRORS) errors.push(result.error);
      continue;
    }
    if (result.changed) written.push(result.event);
    if (item.existingId) updated++;
    else inserted++;
  }
  await db
    .update(connectors)
    .set({ lastSyncAt: new Date() })
    .where(eq(connectors.id, connector.id));
  if (written.length > 0) {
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
    failed,
    errors,
    truncated: rows.length > MAX_ROWS,
  };
}

/** Exported for unit tests only — the DB-free part of `syncConnector`. */
export const _internal = { planSyncRows };
