import { dataSchema } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { registry } from "../../plugins";
import { resolveScopeZone } from "../requestZone";
import { ownRowsOnly, scrubEntryData, typeAccessDenied } from "./acl";
import { displayValueOf } from "./display";
import { fromStorage } from "./storageEncoding";
import { loadReferencedEntries } from "./typeScope";
import type { FieldRow } from "./validate";

const { types } = dataSchema;

export async function fieldsOfType(
  db: DataDb,
  workspaceId: string,
  typeId: string,
): Promise<FieldRow[]> {
  return db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)));
}

/** The object type's own config (for type-level ACL, display colour, …). */
export async function typeConfigOf(
  db: DataDb,
  workspaceId: string,
  typeId: string,
): Promise<Record<string, unknown>> {
  const [row] = await db
    .select({ config: types.config, storageKey: types.storageKey })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
    .limit(1);
  return (row?.config ?? {}) as Record<string, unknown>;
}

/**
 * Labels for the records a page references, grouped by the table they live in.
 *
 * The grouping comes from the relation fields themselves (`config.targetTypeId`)
 * rather than from the rows, which is what makes this one query per referenced
 * table instead of a fan-out — and what guarantees each row is decoded with its
 * own type's fields.
 */
export async function labelEntries(
  db: DataDb,
  workspaceId: string,
  idsByType: Map<string, string[]>,
  role: string | undefined,
  userId: string,
  /** Target types whose labels the referring field wants parent-qualified (B30). */
  fullPathTypes?: Set<string>,
): Promise<Record<string, string>> {
  if (idsByType.size === 0) return {};
  const rows = await loadReferencedEntries(db, workspaceId, idsByType);
  const fieldsByType = new Map<string, FieldRow[]>();
  const configByType = new Map<string, unknown>();
  const labels: Record<string, string> = {};
  const labelRows = async (batch: typeof rows) => {
    for (const row of batch) {
      let fields = fieldsByType.get(row.typeId);
      if (!fields) {
        fields = await fieldsOfType(db, workspaceId, row.typeId);
        fieldsByType.set(row.typeId, fields);
      }
      // The referenced record is subject to the same read controls as a direct
      // read: skip its label entirely if the role can't see the type or (under
      // row-level security) the row, and scrub field-ACL-hidden values before
      // deriving the display label. Otherwise a relation field leaks the labels
      // of admin-only types or other users' rows.
      let config = configByType.get(row.typeId);
      if (config === undefined) {
        config = await typeConfigOf(db, workspaceId, row.typeId);
        configByType.set(row.typeId, config);
      }
      if (typeAccessDenied(config, role, "read")) continue;
      if (ownRowsOnly(config, role, "read") && row.createdBy !== userId) continue;
      const visible = scrubEntryData(fields, fromStorage(fields, row.data), role);
      labels[row.id] = displayValueOf(
        fields,
        visible,
        registry,
        row.id,
        await resolveScopeZone(workspaceId),
        config as Record<string, unknown>,
      );
    }
  };
  await labelRows(rows);

  // B30 full-path labels (legacy showfullLink): rows of a sub-table the
  // referring field marked `fullPath` get their parent record's label in
  // front — "Order 1042 | Line 3". One hop, through the enclosing table
  // (`types.parentId`), with the parents' labels computed by the same
  // ACL-checked path as everything else.
  if (fullPathTypes && fullPathTypes.size > 0) {
    const parentIdsByType = new Map<string, string[]>();
    const enclosingOf = new Map<string, string>();
    for (const [typeId] of idsByType) {
      if (!fullPathTypes.has(typeId)) continue;
      const [node] = await db
        .select({ parentId: types.parentId })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .limit(1);
      if (node?.parentId) enclosingOf.set(typeId, node.parentId);
    }
    for (const row of rows) {
      const enclosing = enclosingOf.get(row.typeId);
      if (!enclosing || !row.parentId) continue;
      const group = parentIdsByType.get(enclosing) ?? [];
      if (!group.includes(row.parentId)) group.push(row.parentId);
      parentIdsByType.set(enclosing, group);
    }
    if (parentIdsByType.size > 0) {
      const parentRows = await loadReferencedEntries(db, workspaceId, parentIdsByType);
      await labelRows(parentRows);
      const parentLabels = new Map(parentRows.map((parent) => [parent.id, labels[parent.id]]));
      for (const row of rows) {
        if (!enclosingOf.has(row.typeId) || !row.parentId) continue;
        const own = labels[row.id];
        const parent = parentLabels.get(row.parentId);
        if (own !== undefined && parent !== undefined) labels[row.id] = `${parent} | ${own}`;
      }
    }
  }
  return labels;
}
