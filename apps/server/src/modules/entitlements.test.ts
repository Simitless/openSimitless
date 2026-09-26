import { controlSchema } from "@simitless/core";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { controlDb } from "../db/control";
import { aiRefusal } from "./aiUsage";
import {
  entitlementsFor,
  featureAllowed,
  invalidateEntitlementsCache,
  parsePlanLimits,
  resolveLimit,
  resolveUserLimit,
  setEntitlementsProvider,
} from "./entitlements";
import { invalidateLimitCaches, workspaceCapError } from "./quota";

afterEach(() => {
  setEntitlementsProvider(null);
  invalidateEntitlementsCache();
});

describe("parsePlanLimits", () => {
  it("reads a plan → limits map", () => {
    const plans = parsePlanLimits('{"team":{"limits":{"entries":50000,"apps":20}}}');
    expect(plans.team?.limits).toEqual({ entries: 50000, apps: 20 });
  });

  it("lower-cases and trims plan names, because settings.plan is free text", () => {
    // Whoever writes `settings.plan` is the commercial build, and the two
    // sides must not disagree about capitalisation.
    expect(parsePlanLimits('{" Team ":{"limits":{"apps":3}}}').team?.limits?.apps).toBe(3);
  });

  it("keeps zero, which means unlimited rather than missing", () => {
    expect(parsePlanLimits('{"pro":{"limits":{"entries":0}}}').pro?.limits?.entries).toBe(0);
  });

  it("grants nothing at all when the JSON is malformed", () => {
    // The failure has to go this way round: a parse error that accidentally
    // granted something is the one that must be impossible.
    expect(parsePlanLimits("{not json")).toEqual({});
    expect(parsePlanLimits("[]")).toEqual({});
    expect(parsePlanLimits('"team"')).toEqual({});
  });

  it("drops values that are not usable numbers rather than coercing them", () => {
    const plans = parsePlanLimits('{"t":{"limits":{"entries":"lots","apps":-5,"storageMb":12.7}}}');
    expect(plans.t?.limits).toEqual({ storageMb: 12 });
  });

  it("reads features, ignoring anything that is not a string", () => {
    const plans = parsePlanLimits('{"t":{"features":["sso",7,"whiteLabel"]}}');
    expect(plans.t?.features).toEqual(["sso", "whiteLabel"]);
  });
});

describe("resolveLimit", () => {
  it("prefers the operator's override over the plan", () => {
    // Support raised somebody's ceiling for a reason; a plan change must not
    // quietly undo it.
    expect(resolveLimit(999, 100, 10)).toBe(999);
  });

  it("prefers the plan over the deployment default", () => {
    expect(resolveLimit(undefined, 100, 10)).toBe(100);
  });

  it("falls back to the deployment default when nothing else has an opinion", () => {
    expect(resolveLimit(undefined, undefined, 10)).toBe(10);
  });

  it("treats a zero at any level as a real answer, not a missing one", () => {
    expect(resolveLimit(0, 100, 10)).toBe(0);
    expect(resolveLimit(undefined, 0, 10)).toBe(0);
  });
});

describe("the commercial provider", () => {
  it("is consulted before the configured plans", async () => {
    setEntitlementsProvider(async () => ({ limits: { entries: 7 } }));
    expect((await entitlementsFor("wsp_anything")).limits?.entries).toBe(7);
  });

  it("failing does not throw, and does not grant", async () => {
    // A billing lookup that falls over must not take the platform with it —
    // and must not fail open either. The answer is the one an un-billed
    // deployment gets.
    setEntitlementsProvider(async () => {
      throw new Error("billing service is down");
    });
    await expect(entitlementsFor("wsp_anything")).resolves.toEqual({});
  });

  it("returning null falls through to the configured plans", async () => {
    setEntitlementsProvider(async () => null);
    await expect(entitlementsFor("wsp_anything")).resolves.toEqual({});
  });
});

describe("featureAllowed — plan gates that are a no-op until somebody opts in", () => {
  const studio = { features: ["customDomain", "whiteLabel"] };

  it("allows everything when no plan and no provider says anything", () => {
    // COMMERCIAL.md §2bis: nothing in the AGPL platform is removed from
    // self-host. An unconfigured deployment must never hit a plan gate.
    expect(featureAllowed("customDomain", {}, false, {})).toBe(true);
  });

  it("does not start gating a feature just because a plan lists others", () => {
    // `.env.example` has always shown `features: ["sso"]`; a deployment that
    // copied it must not lose custom domains on upgrade.
    const plans = { team: { features: ["sso"] } };
    expect(featureAllowed("customDomain", plans.team, false, plans)).toBe(true);
    expect(featureAllowed("customDomain", {}, false, plans)).toBe(true);
  });

  it("gates a feature some plan names, for every plan that omits it — no plan included", () => {
    const plans = { studio, atelier: { features: [] } };
    expect(featureAllowed("customDomain", studio, false, plans)).toBe(true);
    expect(featureAllowed("customDomain", plans.atelier, false, plans)).toBe(false);
    expect(featureAllowed("customDomain", {}, false, plans)).toBe(false);
  });

  it("treats a provider's feature list as authoritative", () => {
    expect(featureAllowed("whiteLabel", { features: [] }, true, {})).toBe(false);
    expect(featureAllowed("whiteLabel", { features: ["whiteLabel"] }, true, {})).toBe(true);
  });

  it("lets a provider without a feature list defer to config", () => {
    expect(featureAllowed("whiteLabel", { limits: { apps: 3 } }, true, {})).toBe(true);
  });
});

describe("resolveUserLimit — a per-user cap from per-workspace plans", () => {
  it("uses the deployment default when no owned workspace's plan has an opinion", () => {
    expect(resolveUserLimit([], 1)).toBe(1);
    expect(resolveUserLimit([undefined, undefined], 1)).toBe(1);
  });

  it("takes the most generous plan the user holds", () => {
    expect(resolveUserLimit([1, 5, undefined], 1)).toBe(5);
  });

  it("counts zero as unlimited, the most generous answer of all", () => {
    expect(resolveUserLimit([1, 0], 1)).toBe(0);
  });

  it("lets a plan lower the default as well as raise it", () => {
    expect(resolveUserLimit([1], 3)).toBe(1);
  });
});

describe("workspaceCapError", () => {
  it("is off at zero, which is the default", () => {
    expect(workspaceCapError(40, 0)).toBeNull();
  });

  it("refuses the workspace that would exceed the cap, not the one that reaches it", () => {
    expect(workspaceCapError(0, 1)).toBeNull();
    expect(workspaceCapError(1, 1)).toMatch(/own 1 workspace, the most your plan allows \(1\)/);
  });
});

describe("with a real workspace row", () => {
  const { workspaces, aiUsage } = controlSchema;

  async function withWorkspace(
    settings: Record<string, unknown>,
    run: (workspaceId: string) => Promise<void>,
  ): Promise<void> {
    const slug = `ent-test-${crypto.randomUUID()}`;
    const [row] = await controlDb
      .insert(workspaces)
      .values({ name: "entitlements test", slug, settings })
      .returning({ id: workspaces.id });
    if (!row) throw new Error("insert returned no row");
    try {
      await run(row.id);
    } finally {
      await controlDb.delete(workspaces).where(eq(workspaces.id, row.id));
    }
  }

  it("enforces a plan's aiSpendPerDay, which used to be parsed and ignored", async () => {
    await withWorkspace({ plan: "free" }, async (workspaceId) => {
      await controlDb.insert(aiUsage).values({
        workspaceId,
        feature: "ask",
        model: "test",
        inputTokens: 10,
        outputTokens: 10,
        costMicrocents: 5_000,
      });
      // The env default is 0 (unlimited) in the test environment, so only
      // the plan can refuse this call.
      expect(await aiRefusal({ workspaceId, userId: null })).toBeNull();
      setEntitlementsProvider(async () => ({ limits: { aiSpendPerDay: 1_000 } }));
      expect((await aiRefusal({ workspaceId, userId: null }))?.kind).toBe("budget");
    });
  });

  it("forgets one workspace's plan when told to, instead of after thirty seconds", async () => {
    await withWorkspace({ plan: "free" }, async (workspaceId) => {
      const seen: (string | null)[] = [];
      setEntitlementsProvider(async (_id, plan) => {
        seen.push(plan);
        return null;
      });
      await entitlementsFor(workspaceId);
      await controlDb
        .update(workspaces)
        .set({ settings: { plan: "studio" } })
        .where(eq(workspaces.id, workspaceId));
      await entitlementsFor(workspaceId);
      // Cached: the change is not visible yet…
      expect(seen).toEqual(["free", "free"]);
      // …until the admin route's invalidation, which now covers the plan.
      invalidateLimitCaches(workspaceId);
      await entitlementsFor(workspaceId);
      expect(seen).toEqual(["free", "free", "studio"]);
    });
  });
});
