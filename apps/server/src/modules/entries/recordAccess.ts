import { dataSchema } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { ownRowsOnly, typeAccessDenied } from "./acl";
import { entryTableFor } from "./entryTable";

const { types } = dataSchema;

/**
 * May this caller see this record? — asked by the things that hang off a record
 * rather than living in it.
 *
 * Comments and backlinks are both metadata *about* a record, and both take the
 * record's own read access as their whole permission model: its type's ACL and
 * its row-level rule, and nothing narrower or wider. Written once here because
 * two routes agreeing by coincidence is two routes that will eventually
 * disagree, and the disagreement would be a thread or a link list readable by
 * somebody who cannot open what it is about.
 *
 * Deliberately re-derived from the database rather than taken from the request:
 * the type id and the entry id both arrive from the client, and a route that
 * took somebody's word for which type a record belongs to would be a second
 * door into the same house.
 */
export async function readableEntry(
  db: DataDb,
  input: {
    workspaceId: string;
    appId: string;
    typeId: string;
    entryId: string;
    role: string | undefined;
    userId: string;
  },
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const [type] = await db
    .select({ config: types.config, appId: types.appId })
    .from(types)
    .where(and(eq(types.workspaceId, input.workspaceId), eq(types.id, input.typeId)))
    .limit(1);
  if (!type) return { ok: false, status: 404, error: "type not found" };
  // The type must belong to the app in the URL, or an app's access check is
  // bypassed by naming a type from another one.
  if (type.appId !== input.appId) return { ok: false, status: 404, error: "type not found" };
  if (typeAccessDenied(type.config, input.role, "read"))
    return { ok: false, status: 403, error: "you don't have permission to read this data type" };

  const table = entryTableFor(input.typeId);
  const [row] = await db
    .select({ id: table.id, createdBy: table.createdBy })
    .from(table)
    .where(and(eq(table.workspaceId, input.workspaceId), eq(table.id, input.entryId)))
    .limit(1);
  if (!row) return { ok: false, status: 404, error: "entry not found" };
  if (ownRowsOnly(type.config, input.role, "read") && row.createdBy !== input.userId)
    return { ok: false, status: 403, error: "you can only see records you created" };
  return { ok: true };
}
