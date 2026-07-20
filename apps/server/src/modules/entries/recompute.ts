import { and, eq, inArray, sql } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import type { DataConnection } from "../../db/routing";
import { bus } from "../../realtime";
import { needsComputeContext, resolveComputeContext } from "./computeContext";
import { RELATION_KINDS } from "./display";
import { prepareEntryData } from "./prepare";
import type { FieldRow } from "./validate";

const { entries, types } = dataSchema;

const MAX_RECOMPUTE_ROWS = 200;

/**
 * Dependency recompute (legacy calcHistory): after an entry write,
 * re-evaluate computed fields on records whose formulas can read this
 * entry — records referencing it via relation fields, and its direct
 * children (which may use parent(...)). One hop only: recomputed writes
 * are stored directly and never cascade further, so chains cannot loop.
 */
export function scheduleRecompute(
  connection: DataConnection,
  registry: PluginRegistry,
  event: { workspaceId: string; appId: string; typeId: string; entryId: string },
): void {
  void recompute(connection, registry, event).catch((error) =>
    console.error("[recompute] failed:", error),
  );
}

async function recompute(
  connection: DataConnection,
  registry: PluginRegistry,
  event: { workspaceId: string; appId: string; typeId: string; entryId: string },
): Promise<void> {
  const { db } = connection;
  const { workspaceId, appId } = event;
  const fieldsByType = new Map<string, FieldRow[]>();
  const fieldsOf = async (typeId: string): Promise<FieldRow[]> => {
    let fields = fieldsByType.get(typeId);
    if (!fields) {
      fields = (await db
        .select({ id: types.id, kind: types.kind, name: types.name, config: types.config })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];
      fieldsByType.set(typeId, fields);
    }
    return fields;
  };

  // Candidate rows whose computed fields may depend on the written entry.
  const candidates: { id: string; typeId: string; parentId: string | null; data: unknown }[] = [];

  // (a) direct children — their formulas may use parent(...).
  candidates.push(
    ...(await db
      .select({ id: entries.id, typeId: entries.typeId, parentId: entries.parentId, data: entries.data })
      .from(entries)
      .where(and(eq(entries.workspaceId, workspaceId), eq(entries.parentId, event.entryId)))
      .limit(MAX_RECOMPUTE_ROWS)),
  );

  // (b) rows referencing it through relation fields targeting its table.
  const relationFields = await db
    .select({ id: types.id, kind: types.kind, parentId: types.parentId })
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
        .select({ id: entries.id, typeId: entries.typeId, parentId: entries.parentId, data: entries.data })
        .from(entries)
        .where(
          and(
            eq(entries.workspaceId, workspaceId),
            eq(entries.typeId, field.parentId),
            field.kind === "multiselect"
              ? sql`data->${field.id} @> ${JSON.stringify([event.entryId])}::jsonb`
              : sql`data->>${field.id} = ${event.entryId}`,
          ),
        )
        .limit(MAX_RECOMPUTE_ROWS - candidates.length)),
    );
  }

  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (seen.has(candidate.id)) continue;
    seen.add(candidate.id);

    const fields = await fieldsOf(candidate.typeId);
    if (!needsComputeContext(fields)) continue;

    const currentData = candidate.data as Record<string, unknown>;
    const computeContext = await resolveComputeContext(
      db,
      workspaceId,
      fields,
      currentData,
      candidate.parentId,
    );
    const recomputed = prepareEntryData(fields, currentData, registry, {
      isCreate: false,
      computeContext,
    });
    if (JSON.stringify(recomputed) === JSON.stringify(currentData)) continue;

    await db
      .update(entries)
      .set({ data: recomputed, updatedAt: new Date() })
      .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, candidate.id)));
    bus.publish({
      scope: "entries",
      action: "updated",
      workspaceId,
      appId,
      typeId: candidate.typeId,
      id: candidate.id,
    });
  }
}
