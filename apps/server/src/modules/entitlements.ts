import { controlSchema } from "@simitless/core";
import {
  type EntitlementsProvider,
  LIMIT_KEYS,
  type LimitKey,
  type PlanEntitlements,
} from "@simitless/plugin-sdk/commercial";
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
 * instant everywhere. The process that makes the change forgets the workspace
 * at once (the admin route, and a commercial build through
 * `entitlements.invalidate`); every other instance learns within half a
 * minute, which is the right trade for a limit being raised. A commercial
 * build that needs better than that has its provider consulted first, and can
 * answer from its own fresher state.
 */

const { workspaces } = controlSchema;

/**
 * The shapes are the commercial contract's (`@simitless/plugin-sdk/commercial`),
 * so a provider the commercial repo writes is checked against the declaration
 * this file reads rather than against a copy of it. The commercial build
 * registers one through `CommercialServerContext.entitlements.setProvider`; the
 * open build has none and falls through to `PLAN_LIMITS`.
 */
export type { EntitlementsProvider, LimitKey, PlanEntitlements };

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
      for (const key of LIMIT_KEYS) {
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

/**
 * Forget what is cached. With a workspace, that workspace's plan only — what
 * an admin changing one plan needs, since without it the old plan kept being
 * enforced for the rest of the TTL even though the quota override beside it
 * had already been forgotten. Without one, everything, including the parsed
 * `PLAN_LIMITS` (tests, and a config change at runtime).
 *
 * Per process, like the cache itself: another instance behind the same load
 * balancer still learns of the change at the end of its TTL.
 */
export function invalidateEntitlementsCache(workspaceId?: string): void {
  if (workspaceId) {
    settingsCache.delete(workspaceId);
    return;
  }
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

/** The entitlements, and whether a provider (rather than config) answered. */
async function resolvedEntitlements(
  workspaceId: string,
): Promise<{ entitlements: PlanEntitlements; fromProvider: boolean }> {
  const { plan } = await settingsOf(workspaceId);
  if (provider) {
    try {
      const dynamic = await provider(workspaceId, plan);
      if (dynamic) return { entitlements: dynamic, fromProvider: true };
    } catch (error) {
      // A billing lookup that throws must not take the platform down with it,
      // and must not silently grant either: fall through to the configured
      // plan, which is the same answer an un-billed deployment gets.
      console.error("[entitlements] provider failed:", error);
    }
  }
  if (!plan) return { entitlements: {}, fromProvider: false };
  return { entitlements: configuredPlans()[plan] ?? {}, fromProvider: false };
}

/** What the plan grants this workspace — the provider first, then config. */
export async function entitlementsFor(workspaceId: string): Promise<PlanEntitlements> {
  return (await resolvedEntitlements(workspaceId)).entitlements;
}

/**
 * Whether the plan carries a named feature (`sso`, `whiteLabel`, …) — the
 * additive question, for something a plan *adds*. Gating an existing feature
 * asks `planAllowsFeature` instead, which is a no-op until somebody opts in.
 */
export async function hasPlanFeature(workspaceId: string, feature: string): Promise<boolean> {
  const entitlements = await entitlementsFor(workspaceId);
  return entitlements.features?.includes(feature) ?? false;
}

/**
 * The plan features the platform gates, and only these: white-label, which
 * the Studio tier sells, and custom domains, which no plan does any more
 * (B117: they are in every plan, bounded by the `customDomains` *limit*).
 * `customDomain` stays here because it is in the commercial contract, and a
 * build that names it is still obeyed (COMMERCIAL.md §2bis). SSO is on the same
 * tier list but is configured per *deployment* (`OIDC_*`, `SAML_*`), so there
 * is no per-workspace route at which a plan could refuse it.
 */
export type GatedPlanFeature = "customDomain" | "whiteLabel";

/**
 * Whether a plan lets a workspace use a gated feature — pure, so the rule that
 * matters most here can be pinned: **with nothing configured, everything is
 * allowed.** COMMERCIAL.md §2bis is not negotiable on it — nothing in the AGPL
 * platform is removed from self-host — so a gate only closes once somebody
 * has said the feature is sold:
 *
 * - a provider answering with a `features` list is authoritative, because a
 *   commercial build that returns one has, by returning it, said what each
 *   workspace may use;
 * - otherwise the feature is gated only if *some* plan in `PLAN_LIMITS` names
 *   it. A deployment whose table lists `features: ["sso"]` and nothing else —
 *   the shape `.env.example` has always shown — therefore keeps custom
 *   domains for everyone, rather than losing them on upgrade because a list
 *   that used to gate nothing suddenly gates everything it omits.
 *
 * Once a feature is gated by config, a workspace with no plan does not have
 * it: that is the free tier, and the free tier is what gating is for.
 */
export function featureAllowed(
  feature: string,
  entitlements: PlanEntitlements,
  fromProvider: boolean,
  plans: Record<string, PlanEntitlements>,
): boolean {
  if (fromProvider && entitlements.features) return entitlements.features.includes(feature);
  const gated = Object.values(plans).some((plan) => plan.features?.includes(feature));
  if (!gated) return true;
  return entitlements.features?.includes(feature) ?? false;
}

export async function planAllowsFeature(
  workspaceId: string,
  feature: GatedPlanFeature,
): Promise<boolean> {
  const { entitlements, fromProvider } = await resolvedEntitlements(workspaceId);
  return featureAllowed(feature, entitlements, fromProvider, configuredPlans());
}

/** What a route says when a plan withholds a feature. */
export const PLAN_FEATURE_REFUSALS: Record<GatedPlanFeature, string> = {
  customDomain: "custom domains are not included in this workspace's plan",
  whiteLabel: "removing the platform attribution is not included in this workspace's plan",
};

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

/**
 * How many workspaces a user may own, from what the plans of the workspaces
 * they already own say (`undefined` = that plan has no opinion).
 *
 * A per-user limit in a per-workspace plan system has no single plan to ask:
 * the workspace being created does not exist yet. So the answer is the most
 * generous opinion among the plans the user already holds — somebody paying
 * for a Studio workspace whose plan says "unlimited" is not held to the free
 * tier's one because they also own a free workspace — and the deployment
 * default when none of them has an opinion, which is every case in the open
 * build. The consequence worth knowing: a plan that allows more workspaces
 * allows its owner more *free* ones too. Pricing is per workspace, so each of
 * those is still one the commercial build can bill for; a build that wants
 * otherwise answers `maxWorkspacesPerUser` from its provider.
 */
export function resolveUserLimit(opinions: (number | undefined)[], fallback: number): number {
  const stated = opinions.filter((opinion): opinion is number => opinion !== undefined);
  if (stated.length === 0) return fallback;
  // 0 is unlimited, so it is the most generous answer rather than the least.
  if (stated.includes(0)) return 0;
  return Math.max(...stated);
}

/** `resolveUserLimit` over the plans of `workspaceIds`. */
export async function userLimitFor(
  workspaceIds: string[],
  key: LimitKey,
  fallback: number,
): Promise<number> {
  const opinions = await Promise.all(
    workspaceIds.map(async (workspaceId) => (await entitlementsFor(workspaceId)).limits?.[key]),
  );
  return resolveUserLimit(opinions, fallback);
}
