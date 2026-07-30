import { dataSchema, type StoredData } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DataConnection } from "../../db/routing";
import { bus } from "../../realtime";
import { needsComputeContext, resolveComputeContext } from "./computeContext";
import { RELATION_KINDS, targetTypeIdOf } from "./display";
import { entryTableFor } from "./entryTable";
import { prepareEntryData } from "./prepare";
import { fromStorage, storageKeyOf, toStorage } from "./storageEncoding";
import { keyLiteral } from "./valueExpr";
import { childTableTypeIdsOf } from "./typeScope";
import type { FieldRow } from "./validate";

const { types } = dataSchema;

const MAX_RECOMPUTE_ROWS = 200;
/** Dependency chains propagate at most this many hops (cycle-safe via seen set). */
const MAX_HOPS = 3;

/**
 * Dependency recompute (legacy calcHistory): after an entry write,
 * re-evaluate computed fields on records whose formulas can read this
 * entry — records referencing it via relation fields, its direct children
 * (parent(...)), and referenced targets (backlinks(...)). Changed rows
 * cascade up to MAX_HOPS with a global seen-set, so chains settle
 * transitively but can never loop or explode.
 */
export function scheduleRecompute(
  connection: DataConnection,
  registry: PluginRegistry,
  event: { workspaceId: string; appId: string; typeId: string; entryId: string },
): void {
  void recomputeTransitive(connection, registry, event).catch((error) =>
    console.error("[recompute] failed:", error),
  );
}

interface RecomputeEvent {
  workspaceId: string;
  appId: string;
  typeId: string;
  entryId: string;
}

async function recomputeTransitive(
  connection: DataConnection,
  registry: PluginRegistry,
  root: RecomputeEvent,
): Promise<void> {
  const seen = new Set<string>([root.entryId]);
  let frontier: RecomputeEvent[] = [root];
  for (let hop = 0; hop < MAX_HOPS && frontier.length > 0; hop++) {
    const next: RecomputeEvent[] = [];
    for (const event of frontier) {
      const changed = await recompute(connection, registry, event, seen);
      next.push(...changed);
    }
    frontier = next;
  }
}

/** One hop: recompute dependents of `event`, returning the rows that changed. */
async function recompute(
  connection: DataConnection,
  registry: PluginRegistry,
  event: RecomputeEvent,
  globalSeen: Set<string>,
): Promise<RecomputeEvent[]> {
  const { db } = connection;
  const { workspaceId, appId } = event;
  const fieldsByType = new Map<string, FieldRow[]>();
  const fieldsOf = async (typeId: string): Promise<FieldRow[]> => {
    let fields = fieldsByType.get(typeId);
    if (!fields) {
      fields = (await db
        .select({
          id: types.id,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];
      fieldsByType.set(typeId, fields);
    }
    return fields;
  };

  // Candidate rows whose computed fields may depend on the written entry.
  const candidates: { id: string; typeId: string; parentId: string | null; data: StoredData }[] =
    [];

  // (a) direct children — their formulas may use parent(...). A child record's
  // type is a sub-table of the written type, which `types` names directly, so
  // this visits exactly the nested tables and no others.
  for (const childTypeId of await childTableTypeIdsOf(db, workspaceId, event.typeId)) {
    if (candidates.length >= MAX_RECOMPUTE_ROWS) break;
    const childTable = entryTableFor(childTypeId);
    const children = await db
      .select({ id: childTable.id, parentId: childTable.parentId, data: childTable.data })
      .from(childTable)
      .where(and(eq(childTable.workspaceId, workspaceId), eq(childTable.parentId, event.entryId)))
      .limit(MAX_RECOMPUTE_ROWS - candidates.length);
    for (const child of children) candidates.push({ ...child, typeId: childTypeId });
  }

  // (b) rows referencing it through relation fields targeting its table.
  const relationFields = await db
    // storageKey is required: the predicate below reaches into `data`.
    .select({
      id: types.id,
      kind: types.kind,
      parentId: types.parentId,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(
      and(
        eq(types.workspaceId, workspaceId),
        eq(types.appId, appId),
        inArray(types.kind, [...RELATION_KINDS]),
        sql`config->>'targetTypeId' = ${event.typeId}`,
      ),
    );
  for (const field of relationFields) {
    if (!field.parentId || candidates.length >= MAX_RECOMPUTE_ROWS) break;
    // The referencing field names its own table, so this reads one table
    // rather than filtering a shared one by type.
    const sourceTable = entryTableFor(field.parentId);
    const rows = await db
      .select({ id: sourceTable.id, parentId: sourceTable.parentId, data: sourceTable.data })
      .from(sourceTable)
      .where(
        and(
          eq(sourceTable.workspaceId, workspaceId),
          field.kind === "multiselect"
            ? sql`data->${keyLiteral(storageKeyOf(field))} @> ${JSON.stringify([event.entryId])}::jsonb`
            : sql`data->>${keyLiteral(storageKeyOf(field))} = ${event.entryId}`,
        ),
      )
      .limit(MAX_RECOMPUTE_ROWS - candidates.length);
    for (const row of rows) candidates.push({ ...row, typeId: field.parentId });
  }

  // (c) entries this one references — their formulas may use backlinks(...).
  const writtenTable = entryTableFor(event.typeId);
  const [written] = await db
    .select({ data: writtenTable.data })
    .from(writtenTable)
    .where(and(eq(writtenTable.workspaceId, workspaceId), eq(writtenTable.id, event.entryId)))
    .limit(1);
  if (written && candidates.length < MAX_RECOMPUTE_ROWS) {
    const ownFields = await fieldsOf(event.typeId);
    const writtenData = fromStorage(ownFields, written.data);
    // Grouped by the target table each relation field declares, so a
    // referenced id is only ever looked for where it can actually be.
    const referencedByType = new Map<string, Set<string>>();
    for (const field of ownFields) {
      const targetTypeId = targetTypeIdOf(field);
      if (!targetTypeId) continue;
      const value = writtenData[field.id];
      for (const id of Array.isArray(value) ? value : [value]) {
        if (typeof id !== "string") continue;
        let group = referencedByType.get(targetTypeId);
        if (!group) {
          group = new Set();
          referencedByType.set(targetTypeId, group);
        }
        group.add(id);
      }
    }
    for (const [targetTypeId, ids] of referencedByType) {
      if (candidates.length >= MAX_RECOMPUTE_ROWS) break;
      const targetTable = entryTableFor(targetTypeId);
      const rows = await db
        .select({ id: targetTable.id, parentId: targetTable.parentId, data: targetTable.data })
        .from(targetTable)
        .where(and(eq(targetTable.workspaceId, workspaceId), inArray(targetTable.id, [...ids])))
        .limit(MAX_RECOMPUTE_ROWS - candidates.length);
      for (const row of rows) candidates.push({ ...row, typeId: targetTypeId });
    }
  }

  const changed: RecomputeEvent[] = [];
  for (const candidate of candidates) {
    if (globalSeen.has(candidate.id)) continue;
    globalSeen.add(candidate.id);

    const fields = await fieldsOf(candidate.typeId);
    if (!needsComputeContext(fields)) continue;

    const currentData = fromStorage(fields, candidate.data);
    const computeContext = await resolveComputeContext(
      db,
      workspaceId,
      candidate.typeId,
      fields,
      currentData,
      candidate.parentId,
      { entryId: candidate.id, appId },
    );
    const recomputed = prepareEntryData(fields, currentData, registry, {
      isCreate: false,
      computeContext,
    });
    if (JSON.stringify(recomputed) === JSON.stringify(currentData)) continue;

    const candidateTable = entryTableFor(candidate.typeId);
    await db
      .update(candidateTable)
      .set({ data: toStorage(fields, recomputed), updatedAt: new Date() })
      .where(and(eq(candidateTable.workspaceId, workspaceId), eq(candidateTable.id, candidate.id)));
    bus.publish({
      scope: "entries",
      action: "updated",
      workspaceId,
      appId,
      typeId: candidate.typeId,
      id: candidate.id,
    });
    changed.push({ workspaceId, appId, typeId: candidate.typeId, entryId: candidate.id });
  }
  return changed;
}
