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

/** Per-workspace override (workspaces.settings.quotaEntries), briefly cached. */
const overrideCache = new Map<string, { value: number | null; at: number }>();
const OVERRIDE_TTL_MS = 30_000;

export function invalidateQuotaCache(workspaceId?: string): void {
  if (workspaceId) overrideCache.delete(workspaceId);
  else overrideCache.clear();
}

async function quotaFor(workspaceId: string): Promise<number> {
  let cached = overrideCache.get(workspaceId);
  if (!cached || Date.now() - cached.at > OVERRIDE_TTL_MS) {
    const [workspace] = await controlDb
      .select({ settings: controlSchema.workspaces.settings })
      .from(controlSchema.workspaces)
      .where(eq(controlSchema.workspaces.id, workspaceId))
      .limit(1);
    const raw = (workspace?.settings as { quotaEntries?: unknown } | null)?.quotaEntries;
    cached = { value: typeof raw === "number" && raw >= 0 ? raw : null, at: Date.now() };
    overrideCache.set(workspaceId, cached);
  }
  return cached.value ?? env.MAX_ENTRIES_PER_WORKSPACE;
}

/** Per-workspace app-count override (workspaces.settings.quotaApps). */
async function appQuotaFor(workspaceId: string): Promise<number> {
  const [workspace] = await controlDb
    .select({ settings: controlSchema.workspaces.settings })
    .from(controlSchema.workspaces)
    .where(eq(controlSchema.workspaces.id, workspaceId))
    .limit(1);
  const raw = (workspace?.settings as { quotaApps?: unknown } | null)?.quotaApps;
  return typeof raw === "number" && raw >= 0 ? raw : env.MAX_APPS_PER_WORKSPACE;
}

/** Current app count and the quota in force (0 = unlimited) for a workspace. */
export async function appUsage(
  db: DataDb,
  workspaceId: string,
): Promise<{ total: number; quota: number }> {
  const quota = await appQuotaFor(workspaceId);
  const [row] = await db
    .select({ total: count() })
    .from(dataSchema.applications)
    .where(eq(dataSchema.applications.workspaceId, workspaceId));
  return { total: row?.total ?? 0, quota };
}

/**
 * Per-workspace application quota, guarding against a workspace being flooded
 * with apps (template instantiation makes that a one-click action). Same shape
 * as the entry quota: admin override wins, else MAX_APPS_PER_WORKSPACE, 0 =
 * unlimited. Returns an error string when creating one more would exceed it.
 */
export async function appQuotaError(db: DataDb, workspaceId: string): Promise<string | null> {
  const { total, quota } = await appUsage(db, workspaceId);
  if (quota <= 0) return null;
  if (total + 1 > quota) {
    return `workspace app quota reached (${total}/${quota}) — delete an app or ask an admin to raise the limit`;
  }
  return null;
}

/**
 * Per-workspace entry quota: the admin-set override wins, otherwise the
 * MAX_ENTRIES_PER_WORKSPACE default (0 = unlimited). Returns an error
 * string when adding `adding` entries would exceed it; owners get an email
 * alert (throttled to one per day).
 */
export async function entryQuotaError(
  db: DataDb,
  workspaceId: string,
  adding: number,
): Promise<string | null> {
  const quota = await quotaFor(workspaceId);
  if (quota <= 0) return null;
  const [row] = await db
    .select({ total: count() })
    .from(dataSchema.entries)
    .where(eq(dataSchema.entries.workspaceId, workspaceId));
  const total = row?.total ?? 0;
  if (total + adding > quota) {
    alertOwners(workspaceId);
    return `workspace entry quota reached (${total}/${quota})`;
  }
  return null;
}
