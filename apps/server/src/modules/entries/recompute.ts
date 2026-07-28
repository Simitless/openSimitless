import { dataSchema, type StoredData } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DataConnection } from "../../db/routing";
import { bus } from "../../realtime";
import { needsComputeContext, resolveComputeContext } from "./computeContext";
import { RELATION_KINDS } from "./display";
import { prepareEntryData } from "./prepare";
import { fromStorage, storageKeyOf, toStorage } from "./storageEncoding";
import type { FieldRow } from "./validate";

const { entries, types } = dataSchema;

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

  // (a) direct children — their formulas may use parent(...).
  candidates.push(
    ...(await db
      .select({
        id: entries.id,
        typeId: entries.typeId,
        parentId: entries.parentId,
        data: entries.data,
      })
      .from(entries)
      .where(and(eq(entries.workspaceId, workspaceId), eq(entries.parentId, event.entryId)))
      .limit(MAX_RECOMPUTE_ROWS)),
  );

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
    candidates.push(
      ...(await db
        .select({
          id: entries.id,
          typeId: entries.typeId,
          parentId: entries.parentId,
          data: entries.data,
        })
        .from(entries)
        .where(
          and(
            eq(entries.workspaceId, workspaceId),
            eq(entries.typeId, field.parentId),
            field.kind === "multiselect"
              ? sql`data->${storageKeyOf(field)} @> ${JSON.stringify([event.entryId])}::jsonb`
              : sql`data->>${storageKeyOf(field)} = ${event.entryId}`,
          ),
        )
        .limit(MAX_RECOMPUTE_ROWS - candidates.length)),
    );
  }

  // (c) entries this one references — their formulas may use backlinks(...).
  const [written] = await db
    .select({ data: entries.data })
    .from(entries)
    .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, event.entryId)))
    .limit(1);
  if (written && candidates.length < MAX_RECOMPUTE_ROWS) {
    const ownFields = await fieldsOf(event.typeId);
    const referencedIds = new Set<string>();
    for (const field of ownFields) {
      if (!RELATION_KINDS.has(field.kind)) continue;
      const value = fromStorage(ownFields, written.data)[field.id];
      for (const id of Array.isArray(value) ? value : [value]) {
        if (typeof id === "string") referencedIds.add(id);
      }
    }
    if (referencedIds.size > 0) {
      candidates.push(
        ...(await db
          .select({
            id: entries.id,
            typeId: entries.typeId,
            parentId: entries.parentId,
            data: entries.data,
          })
          .from(entries)
          .where(and(eq(entries.workspaceId, workspaceId), inArray(entries.id, [...referencedIds])))
          .limit(MAX_RECOMPUTE_ROWS - candidates.length)),
      );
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
      fields,
      currentData,
      candidate.parentId,
      { entryId: candidate.id, typeId: candidate.typeId, appId },
    );
    const recomputed = prepareEntryData(fields, currentData, registry, {
      isCreate: false,
      computeContext,
    });
    if (JSON.stringify(recomputed) === JSON.stringify(currentData)) continue;

    await db
      .update(entries)
      .set({ data: toStorage(fields, recomputed), updatedAt: new Date() })
      .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, candidate.id)));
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
