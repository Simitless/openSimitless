import { count, eq } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import { env } from "../config";
import type { DataDb } from "../db/routing";

/**
 * Per-workspace entry quota (MAX_ENTRIES_PER_WORKSPACE, 0 = unlimited).
 * Returns an error string when adding `adding` entries would exceed it.
 */
export async function entryQuotaError(
  db: DataDb,
  workspaceId: string,
  adding: number,
): Promise<string | null> {
  if (env.MAX_ENTRIES_PER_WORKSPACE <= 0) return null;
  const [row] = await db
    .select({ total: count() })
    .from(dataSchema.entries)
    .where(eq(dataSchema.entries.workspaceId, workspaceId));
  const total = row?.total ?? 0;
  if (total + adding > env.MAX_ENTRIES_PER_WORKSPACE) {
    return `workspace entry quota reached (${total}/${env.MAX_ENTRIES_PER_WORKSPACE})`;
  }
  return null;
}
