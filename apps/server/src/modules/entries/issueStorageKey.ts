import { and, eq, sql } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import type { DataDb } from "../../db/routing";
import { nextStorageKey } from "./storageKeys";

const { types } = dataSchema;

/**
 * Issue the next storage key for a field being added to `parentId`.
 *
 * The counter is a **high-water mark kept on the parent table's config**, not
 * a count of its current fields: deleting a field must never free its key for
 * the next one, because values orphaned in existing rows would then be read as
 * the new field's. The increment happens inside the UPDATE so two concurrent
 * field creations cannot read the same value, and the unique index on
 * `(workspace_id, parent_id, storage_key)` is the backstop if they somehow do.
 */
export async function issueStorageKey(
  db: DataDb,
  workspaceId: string,
  parentId: string,
): Promise<string> {
  const [row] = await db
    .update(types)
    .set({
      config: sql`jsonb_set(
        coalesce(${types.config}, '{}'::jsonb),
        '{keyHighWater}',
        to_jsonb(coalesce((${types.config}->>'keyHighWater')::int, 0) + 1)
      )`,
    })
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, parentId)))
    .returning({ config: types.config });

  const highWater = Number(
    (row?.config as { keyHighWater?: number } | undefined)?.keyHighWater ?? 1,
  );
  // nextStorageKey is 0-based on the previous mark; the UPDATE already
  // incremented, so step back one to name the key this call just claimed.
  return nextStorageKey(highWater - 1);
}
