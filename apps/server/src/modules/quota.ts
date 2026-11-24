import { and, count, eq } from "drizzle-orm";
import { controlSchema, dataSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import type { DataDb } from "../db/routing";
import { emailProfileOf, sendTemplated } from "./emailTemplates";
import { invalidateEntitlementsCache, limitFor, userLimitFor } from "./entitlements";
import { countEntriesOfTypes, tableTypeIdsOfWorkspace } from "./entries/typeScope";
import { rateLimit } from "./rateLimit";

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

/**
 * Forget everything cached about a workspace's limits — the operator
 * override here AND the plan in `entitlements.ts`. The admin route used to
 * clear only the first, so a plan change reached the entry quota at once and
 * every other limit half a minute later: an upgrade that worked for records
 * and still refused the app the customer had just paid to create.
 */
export function invalidateLimitCaches(workspaceId?: string): void {
  invalidateQuotaCache(workspaceId);
  invalidateEntitlementsCache(workspaceId);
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
  // Override, then the plan, then the deployment default — see
  // `entitlements.ts` for why the operator's grant outranks the plan.
  return limitFor(workspaceId, "entries", cached.value ?? undefined, env.MAX_ENTRIES_PER_WORKSPACE);
}

/** Per-workspace app-count override (workspaces.settings.quotaApps). */
async function appQuotaFor(workspaceId: string): Promise<number> {
  const [workspace] = await controlDb
    .select({ settings: controlSchema.workspaces.settings })
    .from(controlSchema.workspaces)
    .where(eq(controlSchema.workspaces.id, workspaceId))
    .limit(1);
  const raw = (workspace?.settings as { quotaApps?: unknown } | null)?.quotaApps;
  const override = typeof raw === "number" && raw >= 0 ? raw : undefined;
  return limitFor(workspaceId, "apps", override, env.MAX_APPS_PER_WORKSPACE);
}

/**
 * B117 — how many custom domains this workspace may claim (0 = unlimited):
 * the operator's override (`workspaces.settings.quotaCustomDomains`), else
 * its plan, else `MAX_CUSTOM_DOMAINS_PER_WORKSPACE`.
 *
 * Read fresh each time, with no cache of its own: it is asked once per
 * claim, which is something a person does a handful of times in the life of
 * a workspace.
 */
export async function customDomainQuotaFor(workspaceId: string): Promise<number> {
  const [workspace] = await controlDb
    .select({ settings: controlSchema.workspaces.settings })
    .from(controlSchema.workspaces)
    .where(eq(controlSchema.workspaces.id, workspaceId))
    .limit(1);
  const raw = (workspace?.settings as { quotaCustomDomains?: unknown } | null)?.quotaCustomDomains;
  const override = typeof raw === "number" && raw >= 0 ? raw : undefined;
  return limitFor(workspaceId, "customDomains", override, env.MAX_CUSTOM_DOMAINS_PER_WORKSPACE);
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
 * App-creation guards, checked before any app (or template instantiation) is
 * created. Three layers, each answering a different threat:
 *
 *  1. per-user RATE limit — bounds a stolen session or runaway script, which is
 *     the case a total cap handles badly (a bot can burn a generous total in
 *     seconds, while a legitimate user hits it only after months);
 *  2. per-user TOTAL in the workspace — stops one account monopolising a shared
 *     workspace even inside the workspace allowance;
 *  3. per-workspace TOTAL — the shared-infrastructure guard.
 *
 * Returns an error string for the first limit exceeded, or null when allowed.
 */
export async function appQuotaError(
  db: DataDb,
  workspaceId: string,
  userId?: string,
): Promise<string | null> {
  if (userId && env.MAX_APPS_PER_USER_PER_HOUR > 0) {
    const { limited } = await rateLimit(
      `app-create:${userId}`,
      60 * 60 * 1000,
      env.MAX_APPS_PER_USER_PER_HOUR,
    );
    if (limited) {
      return `too many apps created in the last hour (limit ${env.MAX_APPS_PER_USER_PER_HOUR}) — try again later`;
    }
  }

  if (userId && env.MAX_APPS_PER_USER > 0) {
    const [row] = await db
      .select({ total: count() })
      .from(dataSchema.applications)
      .where(
        and(
          eq(dataSchema.applications.workspaceId, workspaceId),
          eq(dataSchema.applications.createdBy, userId),
        ),
      );
    const mine = row?.total ?? 0;
    if (mine + 1 > env.MAX_APPS_PER_USER) {
      return `you have reached your app limit in this workspace (${mine}/${env.MAX_APPS_PER_USER})`;
    }
  }

  const { total, quota } = await appUsage(db, workspaceId);
  if (quota > 0 && total + 1 > quota) {
    return `workspace app quota reached (${total}/${quota}) — delete an app or ask an admin to raise the limit`;
  }
  return null;
}

/**
 * Per-user workspace cap — what makes a "one free workspace" tier mean
 * anything. Every quota above is per workspace, so without this one they
 * multiply: a second workspace is a second allowance, obtainable in a click.
 *
 * Counts the workspaces the user OWNS, not the ones they belong to: being
 * invited into somebody else's workspace costs its owner, not the guest, and
 * an agency's client must not be locked out of making their own because the
 * agency added them to three. The address rate limit on creation stays the
 * guard against a mint-accounts-and-create loop, which a per-account cap
 * cannot see.
 */
export async function workspaceQuotaError(userId: string): Promise<string | null> {
  const owned = await controlDb
    .select({ workspaceId: controlSchema.workspaceMembers.workspaceId })
    .from(controlSchema.workspaceMembers)
    .where(
      and(
        eq(controlSchema.workspaceMembers.userId, userId),
        eq(controlSchema.workspaceMembers.role, "owner"),
      ),
    );
  const ids = owned.map((row) => row.workspaceId);
  const cap = await userLimitFor(ids, "maxWorkspacesPerUser", env.MAX_WORKSPACES_PER_USER);
  return workspaceCapError(ids.length, cap);
}

/** The refusal for owning `owned` workspaces under `cap` (0 = unlimited). */
export function workspaceCapError(owned: number, cap: number): string | null {
  if (cap <= 0 || owned < cap) return null;
  return `you already own ${owned} workspace${owned === 1 ? "" : "s"}, the most your plan allows (${cap}) — delete one or upgrade a workspace's plan`;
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
  // Summed across the workspace's tables — there is no shared one to count.
  // Deliberately still ONE round trip: this runs before every create, and a
  // query per table would make the guard cost more than the insert it guards.
  const total = await countEntriesOfTypes(
    db,
    workspaceId,
    await tableTypeIdsOfWorkspace(db, workspaceId),
  );
  if (total + adding > quota) {
    alertOwners(workspaceId);
    return `workspace entry quota reached (${total}/${quota})`;
  }
  return null;
}
