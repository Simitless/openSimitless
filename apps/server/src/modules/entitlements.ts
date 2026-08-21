import { controlSchema } from "@simitless/core";
import { eq } from "drizzle-orm";
import { env } from "../config";
import { controlDb } from "../db/control";

/**
 * What a workspace's plan allows.
 *
 * The platform already had this idea, and had it exactly once: the AI tier
 * asks whether `workspaces.settings.plan` is on the `AI_PAID_PLANS` list.
 * Everything else — entries, apps, storage — asked only for a per-workspace
 * override or the deployment-wide env default. So a plan could make AI
 * cheaper and could not make a workspace bigger, which is not the shape any
 * subscription has.
 *
 * This generalises the mechanism that already works rather than inventing a
 * second one beside it. `settings.plan` stays exactly what it is: a string
 * the commercial build writes and this repo does not interpret beyond looking
 * it up. Billing, invoices and the credit ledger stay in the commercial
 * repo — what belongs here is the *enforcement*, because the routes that must
 * refuse are here, and a layer that cannot see them cannot gate them.
 *
 * ## Resolution order, most specific first
 *
 * 1. **The per-workspace override** (`settings.quotaEntries` and friends) —
 *    an operator's manual grant. It wins over the plan deliberately: support
 *    raised somebody's ceiling for a reason, and a plan change must not undo
 *    that silently at three in the morning.
 * 2. **The plan's entitlement** — from `PLAN_LIMITS`, or from a provider the
 *    commercial build registers for anything dynamic (credits, overage, a
 *    trial that expires).
 * 3. **The env default** — what the open build has always used.
 *
 * A deployment that configures none of this behaves exactly as it did before:
 * no provider and no `PLAN_LIMITS` means step 2 is empty, and every limit
 * still comes from step 1 or step 3.
 *
 * ## A plan change takes up to thirty seconds
 *
 * Workspace settings are cached for the same TTL the entry-quota override
 * already used, because this is consulted before *every* record write and app
 * create, and a control-plane read on each of those is a cost with nothing to
 * show for it. The consequence is worth stating plainly: an upgrade is not
 * instant. Half a minute is the right trade for a limit being raised; if a
 * commercial build ever needs an immediate one, its provider is consulted
 * first and can answer from its own fresher state.
 */

const { workspaces } = controlSchema;

/** The limits a plan can raise. Named, not free-form: each one has a caller. */
export type LimitKey = "entries" | "apps" | "storageMb" | "aiSpendPerDay";

export interface PlanEntitlements {
  limits?: Partial<Record<LimitKey, number>>;
  /** Named capabilities of the plan itself (not user roles) — e.g. "sso". */
  features?: string[];
}

/**
 * Where a dynamic answer comes from. The commercial build registers one of
 * these through `CommercialServerContext.entitlements.setProvider`; the open
 * build has none and falls through to `PLAN_LIMITS`.
 */
export type EntitlementsProvider = (
  workspaceId: string,
  planId: string | null,
) => Promise<PlanEntitlements | null>;

let provider: EntitlementsProvider | null = null;

export function setEntitlementsProvider(next: EntitlementsProvider | null): void {
  provider = next;
}

/**
 * `PLAN_LIMITS` as a plan → entitlement map.
 *
 * Tolerant on purpose, and one-directionally so: a malformed value yields NO
 * plans, which means every workspace falls back to the env defaults. The
 * other direction — a parse error that accidentally granted something — is
 * the one that must not be possible, so nothing is inferred from a partial
 * parse.
 */
export function parsePlanLimits(raw: string): Record<string, PlanEntitlements> {
  if (!raw.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.error("[entitlements] PLAN_LIMITS is not valid JSON — no plan raises any limit");
    return {};
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    console.error("[entitlements] PLAN_LIMITS must be an object of plan → entitlement");
    return {};
  }
  const plans: Record<string, PlanEntitlements> = {};
  for (const [name, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof value !== "object" || value === null) continue;
    const { limits, features } = value as { limits?: unknown; features?: unknown };
    const clean: PlanEntitlements = {};
    if (typeof limits === "object" && limits !== null) {
      const numeric: Partial<Record<LimitKey, number>> = {};
      for (const key of ["entries", "apps", "storageMb", "aiSpendPerDay"] as LimitKey[]) {
        const candidate = (limits as Record<string, unknown>)[key];
        // 0 means unlimited throughout the platform's quota code, so it is a
        // meaningful value here and not a missing one.
        if (typeof candidate === "number" && Number.isFinite(candidate) && candidate >= 0) {
          numeric[key] = Math.trunc(candidate);
        }
      }
      if (Object.keys(numeric).length > 0) clean.limits = numeric;
    }
    if (Array.isArray(features)) {
      clean.features = features.filter((feature): feature is string => typeof feature === "string");
    }
    plans[name.trim().toLowerCase()] = clean;
  }
  return plans;
}

/**
 * The three-step resolution, as a pure function so the order can be asserted
 * without a database. `undefined` at a step means "this step has no opinion";
 * zero does not, because zero means unlimited.
 */
export function resolveLimit(
  override: number | undefined,
  plan: number | undefined,
  fallback: number,
): number {
  if (override !== undefined) return override;
  if (plan !== undefined) return plan;
  return fallback;
}

let planCache: Record<string, PlanEntitlements> | null = null;

function configuredPlans(): Record<string, PlanEntitlements> {
  if (planCache === null) planCache = parsePlanLimits(env.PLAN_LIMITS);
  return planCache;
}

/** Tests and `PLAN_LIMITS` changes at runtime; the parse is otherwise once. */
export function invalidateEntitlementsCache(): void {
  planCache = null;
  settingsCache.clear();
}

interface CachedSettings {
  plan: string | null;
  settings: Record<string, unknown>;
  at: number;
}

const settingsCache = new Map<string, CachedSettings>();
const SETTINGS_TTL_MS = 30_000;

async function settingsOf(workspaceId: string): Promise<CachedSettings> {
  const cached = settingsCache.get(workspaceId);
  if (cached && Date.now() - cached.at < SETTINGS_TTL_MS) return cached;
  const [row] = await controlDb
    .select({ settings: workspaces.settings })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const settings = (row?.settings ?? {}) as Record<string, unknown>;
  const plan = typeof settings.plan === "string" ? settings.plan.trim().toLowerCase() : null;
  const fresh = { plan, settings, at: Date.now() };
  settingsCache.set(workspaceId, fresh);
  return fresh;
}

/** What the plan grants this workspace — the provider first, then config. */
export async function entitlementsFor(workspaceId: string): Promise<PlanEntitlements> {
  const { plan } = await settingsOf(workspaceId);
  if (provider) {
    try {
      const dynamic = await provider(workspaceId, plan);
      if (dynamic) return dynamic;
    } catch (error) {
      // A billing lookup that throws must not take the platform down with it,
      // and must not silently grant either: fall through to the configured
      // plan, which is the same answer an un-billed deployment gets.
      console.error("[entitlements] provider failed:", error);
    }
  }
  if (!plan) return {};
  return configuredPlans()[plan] ?? {};
}

/** Whether the plan carries a named feature (`sso`, `whiteLabel`, …). */
export async function hasPlanFeature(workspaceId: string, feature: string): Promise<boolean> {
  const entitlements = await entitlementsFor(workspaceId);
  return entitlements.features?.includes(feature) ?? false;
}

/**
 * The limit in force: operator override, else plan, else the env default.
 * `override` is passed in rather than read here because each caller already
 * knows its own settings key and its own env default.
 */
export async function limitFor(
  workspaceId: string,
  key: LimitKey,
  override: number | undefined,
  fallback: number,
): Promise<number> {
  const entitlements = await entitlementsFor(workspaceId);
  return resolveLimit(override, entitlements.limits?.[key], fallback);
}
