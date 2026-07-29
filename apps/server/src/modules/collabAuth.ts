import { and, eq } from "drizzle-orm";
import { dataSchema, roleAtLeast } from "@simitless/core";
import { controlDb } from "../db/control";
import { controlSchema } from "@simitless/core";
import { dataDbForWorkspace } from "../db/routing";
import { canWriteField, ownRowsOnly, typeAccessDenied } from "./entries/acl";
import { entryTableFor } from "./entries/entryTable";
import type { FieldRow } from "./entries/validate";

const { types, applications } = dataSchema;

/**
 * The Yjs doc name for a field's collab room, derived server-side from the
 * authorised ids. Because the server always derives (never trusts a client
 * room string), the identity only has to be deterministic and unique per
 * (workspace, entry, field) — the raw ids satisfy both, no hashing needed.
 */
export function collabRoom(workspaceId: string, entryId: string, fieldId: string): string {
  return `${workspaceId}:${entryId}:${fieldId}`;
}

/**
 * Authorise a rich-text collaboration join. Collaborative editing is a write,
 * so it requires the SAME controls as editing the field through the REST API:
 * workspace membership, per-app access (restrictedTo), field write-ACL, type
 * write-access and row-level ownership. Returns the server-derived room name
 * when allowed, or null when denied — the caller uses the returned room as the
 * doc identity so a client can never join a field it isn't cleared for, even by
 * lying about the URL.
 */
export async function authorizeCollabJoin(params: {
  userId: string;
  workspaceId: string;
  appId: string;
  /** The record's table. Sent by the client, which is editing that table. */
  typeId: string;
  entryId: string;
  fieldId: string;
}): Promise<string | null> {
  const { userId, workspaceId, appId, typeId, entryId, fieldId } = params;

  // Workspace membership + effective role.
  const [member] = await controlDb
    .select({ role: controlSchema.workspaceMembers.role })
    .from(controlSchema.workspaceMembers)
    .where(
      and(
        eq(controlSchema.workspaceMembers.workspaceId, workspaceId),
        eq(controlSchema.workspaceMembers.userId, userId),
      ),
    )
    .limit(1);
  if (!member) return null;
  const role = member.role;

  const { db } = await dataDbForWorkspace(workspaceId);

  // The entry must exist in this workspace + app + table; capture its owner.
  // Binding the record to the claimed table is part of the check rather than a
  // convenience: a client naming another table simply finds no record there.
  const table = entryTableFor(typeId);
  const [entry] = await db
    .select({ createdBy: table.createdBy })
    .from(table)
    .where(and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), eq(table.id, entryId)))
    .limit(1);
  if (!entry) return null;

  // Per-app access restriction (admins bypass, matching requireAppAccess).
  if (!roleAtLeast(role, "admin")) {
    const [application] = await db
      .select({ restrictedTo: applications.restrictedTo })
      .from(applications)
      .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
      .limit(1);
    const allowList = application?.restrictedTo;
    if (Array.isArray(allowList) && !allowList.includes(userId)) return null;
  }

  // The field must belong to the entry's type (binds fieldId to this record).
  const [field] = (await db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
      parentId: types.parentId,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, fieldId)))
    .limit(1)) as (FieldRow & { parentId: string | null })[];
  if (!field || field.parentId !== typeId) return null;

  // Type-level and row-level write controls, plus the field write-ACL.
  const [typeNode] = await db
    .select({ config: types.config, storageKey: types.storageKey })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
    .limit(1);
  if (typeAccessDenied(typeNode?.config, role, "write")) return null;
  if (ownRowsOnly(typeNode?.config, role, "write") && entry.createdBy !== userId) return null;
  if (!canWriteField(field, role)) return null;

  return collabRoom(workspaceId, entryId, fieldId);
}
