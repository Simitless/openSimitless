import { dataSchema, type StoredData } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DataConnection } from "../../db/routing";
import { bus } from "../../realtime";
import { needsComputeContext, resolveComputeContext } from "./computeContext";
import { RELATION_KINDS, targetTypeIdOf } from "./display";
import { entryTableFor } from "./entryTable";
import { issuingOfTable, keepIssued } from "./issued";
import { prepareEntryData } from "./prepare";
import { atVersion, CHANGED_MEANWHILE, redoWhileChanged, rowVersion } from "./versionedWrite";
import { fromStorage, storageKeyOf, toStorage } from "./storageEncoding";
import { keyLiteral } from "./valueExpr";
import { resolveScopeZone } from "../requestZone";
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
 *
 * ## Every write path calls this (B163)
 *
 * It was called by the API's create and update, and by nothing else. A
 * payment that came in by webhook, was imported, was made by a workflow or a
 * customer, or was *deleted*, left its invoice's balance as it had been, until
 * somebody happened to save the invoice. A new path that writes records calls
 * it too, beside its `bus.publish`.
 *
 * A path that writes many records passes them together, after the last one is
 * written: a record that thousands of them point at is then worked out once.
 */
export function scheduleRecompute(
  connection: Pick<DataConnection, "db">,
  registry: PluginRegistry,
  events: RecomputeEvent | RecomputeEvent[],
): void {
  const roots = Array.isArray(events) ? events : [events];
  if (roots.length === 0) return;
  void recomputeTransitive(connection, registry, roots).catch((error) =>
    console.error("[recompute] failed:", error),
  );
}

export interface RecomputeEvent {
  workspaceId: string;
  appId: string;
  typeId: string;
  entryId: string;
  /**
   * The record as it was stored before an update or a delete. What it pointed
   * at *then* has lost a backlink: a payment moved from one invoice to another
   * changes both, and a deleted one can no longer be asked what it paid.
   */
  before?: StoredData;
}

/** Does any formula in this app read another record at all? */
async function readsOtherRecords(
  db: DataConnection["db"],
  { workspaceId, appId }: RecomputeEvent,
): Promise<boolean> {
  const calculations = (await db
    .select({ id: types.id, kind: types.kind, name: types.name, config: types.config })
    .from(types)
    .where(
      and(
        eq(types.workspaceId, workspaceId),
        eq(types.appId, appId),
        eq(types.kind, "calculation"),
      ),
    )) as FieldRow[];
  return needsComputeContext(calculations);
}

async function recomputeTransitive(
  connection: Pick<DataConnection, "db">,
  registry: PluginRegistry,
  roots: RecomputeEvent[],
): Promise<void> {
  // An import of ten thousand rows into an app with nothing to work out
  // should cost one query here, not thirty thousand.
  if (!(await readsOtherRecords(connection.db, roots[0]!))) return;
  // The written records are not in the set. They were once, on the grounds
  // that a save had just worked them out — but it did so before the records
  // they read had heard of them: a quote's distance from the best quote was
  // measured against the best one *without* it, and stayed that way (B163).
  // A root is reached again only when something it reads has changed, and
  // then once, like any other record.
  const seen = new Set<string>();
  let frontier = roots;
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
  connection: Pick<DataConnection, "db">,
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

  // (c) entries this one references, or did before this write — their formulas
  // may use backlinks(...).
  const writtenTable = entryTableFor(event.typeId);
  const [written] = await db
    .select({ data: writtenTable.data })
    .from(writtenTable)
    .where(and(eq(writtenTable.workspaceId, workspaceId), eq(writtenTable.id, event.entryId)))
    .limit(1);
  const versions = [written?.data, event.before].filter((data) => data !== undefined);
  if (versions.length > 0 && candidates.length < MAX_RECOMPUTE_ROWS) {
    const ownFields = await fieldsOf(event.typeId);
    const readings = versions.map((data) => fromStorage(ownFields, data));
    // Grouped by the target table each relation field declares, so a
    // referenced id is only ever looked for where it can actually be.
    const referencedByType = new Map<string, Set<string>>();
    for (const field of ownFields) {
      const targetTypeId = targetTypeIdOf(field);
      if (!targetTypeId) continue;
      for (const id of readings.flatMap((data) => data[field.id])) {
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
    const issuing = await issuingOfTable(db, workspaceId, candidate.typeId);

    // The candidate is read again here, when its turn comes, and written
    // only at the version read (versionedWrite.ts). This runs in the
    // background after somebody's save, over every record that can see the
    // one they changed — and it writes each of those records whole. Working
    // from the batch read above, it took back any edit made to one of them
    // between that read and its turn: rename a customer while twenty orders
    // are open, and the orders being typed into lost what was typed.
    const candidateTable = entryTableFor(candidate.typeId);
    const outcome = await redoWhileChanged(async () => {
      const [row] = await db
        .select({
          parentId: candidateTable.parentId,
          data: candidateTable.data,
          version: rowVersion(candidateTable),
        })
        .from(candidateTable)
        .where(
          and(eq(candidateTable.workspaceId, workspaceId), eq(candidateTable.id, candidate.id)),
        )
        .limit(1);
      if (!row) return "gone";
      const currentData = fromStorage(fields, row.data);
      const computeContext = await resolveComputeContext(
        db,
        workspaceId,
        candidate.typeId,
        fields,
        currentData,
        row.parentId,
        { entryId: candidate.id, appId },
      );
      const worked = prepareEntryData(fields, currentData, registry, {
        isCreate: false,
        // Stored values, recomputed with nobody watching.
        zone: await resolveScopeZone(workspaceId),
        workspaceZone: await resolveScopeZone(workspaceId),
        computeContext,
      });
      const recomputed = keepIssued(issuing, currentData, worked);
      if (JSON.stringify(recomputed) === JSON.stringify(currentData)) return "unchanged";
      const landed = await db
        .update(candidateTable)
        .set({ data: toStorage(fields, recomputed), updatedAt: new Date() })
        .where(
          and(
            eq(candidateTable.workspaceId, workspaceId),
            eq(candidateTable.id, candidate.id),
            atVersion(candidateTable, row.version),
          ),
        )
        .returning({ id: candidateTable.id });
      return landed.length > 0 ? "written" : CHANGED_MEANWHILE;
    });
    if (outcome === CHANGED_MEANWHILE) {
      // Ten writes to one record while this was trying to recalculate it.
      // Each of those computed the record's own fields as it saved, but
      // from what *it* read — so this is said rather than swallowed.
      console.warn(
        `[recompute] gave up on ${candidate.id}: it kept changing while being recalculated`,
      );
      continue;
    }
    if (outcome !== "written") continue;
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
