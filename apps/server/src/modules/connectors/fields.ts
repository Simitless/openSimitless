import { dataSchema } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import type { FieldRow } from "../entries/validate";

const { types } = dataSchema;

/** A table's own fields — shared by the connector route and the scheduler. */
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
