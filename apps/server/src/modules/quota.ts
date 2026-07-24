import { and, count, eq } from "drizzle-orm";
import { controlSchema, dataSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import type { DataDb } from "../db/routing";
import { emailProfileOf, sendTemplated } from "./emailTemplates";

/** One quota alert per workspace per day (legacy quotasExceed* emails). */
const alertedAt = new Map<string, number>();
const ALERT_INTERVAL_MS = 24 * 3600 * 1000;

function alertOwners(workspaceId: string): void {
  const last = alertedAt.get(workspaceId) ?? 0;
  if (Date.now() - last < ALERT_INTERVAL_MS) return;
  alertedAt.set(workspaceId, Date.now());
  void (async () => {
    const { workspaces, workspaceMembers } = controlSchema;
    const [workspace] = await controlDb
      .select({ name: workspaces.name })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1);
    const owners = await controlDb
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(
        and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.role, "owner")),
      );
    for (const owner of owners) {
      const profile = await emailProfileOf(owner.userId);
      if (profile)
        await sendTemplated("quotaExceeded", profile, {
          workspaceName: workspace?.name ?? "workspace",
          quota: String(env.MAX_ENTRIES_PER_WORKSPACE),
        });
    }
  })().catch((error) => console.error("[quota] alert failed:", error));
}

/**
 * Per-workspace entry quota (MAX_ENTRIES_PER_WORKSPACE, 0 = unlimited).
 * Returns an error string when adding `adding` entries would exceed it;
 * owners get an email alert (throttled to one per day).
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
    alertOwners(workspaceId);
    return `workspace entry quota reached (${total}/${env.MAX_ENTRIES_PER_WORKSPACE})`;
  }
  return null;
}
