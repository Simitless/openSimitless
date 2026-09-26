import { controlSchema } from "@simitless/core";
import { eq, sql } from "drizzle-orm";
import { controlDb } from "../db/control";
import { invalidateLimitCaches } from "./quota";

/**
 * Set (or clear) `workspaces.settings.plan` — the one string the platform
 * reads a plan from (entitlements, the AI tiering, the admin views).
 *
 * The commercial build's subscriptions decide the plan and used to have no
 * way to record it short of writing this table's JSON itself, which is the
 * coupling to Platform internals the host context exists to avoid. The
 * update is a single `jsonb_set` rather than read-modify-write, so it cannot
 * lose a concurrent change to another settings key (an operator's quota
 * override, a telemetry opt-in) made between the read and the write.
 */
export function normalisePlan(plan: string | null): string | null {
  if (plan === null) return null;
  const trimmed = plan.trim().toLowerCase();
  if (!trimmed || trimmed.length > 60) throw new Error(`invalid plan name "${plan}"`);
  return trimmed;
}

export async function setWorkspacePlan(workspaceId: string, plan: string | null): Promise<void> {
  const value = normalisePlan(plan);
  const { workspaces } = controlSchema;
  await controlDb
    .update(workspaces)
    .set({
      settings:
        value === null
          ? sql`${workspaces.settings} - 'plan'`
          : sql`jsonb_set(${workspaces.settings}, '{plan}', to_jsonb(${value}::text))`,
    })
    .where(eq(workspaces.id, workspaceId));
  invalidateLimitCaches(workspaceId);
}
