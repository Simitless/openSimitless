import { afterEach, describe, expect, it } from "vitest";
import {
  entitlementsFor,
  invalidateEntitlementsCache,
  parsePlanLimits,
  resolveLimit,
  setEntitlementsProvider,
} from "./entitlements";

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
