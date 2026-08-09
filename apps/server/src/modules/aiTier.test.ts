import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { env } from "../config";
import { type AiConfig, freeAiConfig, isPaidPlan, platformAiConfig, softLanding } from "./ai";
import type { AiRefusal } from "./aiUsage";

/**
 * Which provider a workspace gets, and what happens when it runs out.
 *
 * Two commercial rules live here, and both fail quietly rather than loudly if
 * they are wrong: a workspace served by the expensive model when it should
 * have had the cheap one costs money nobody notices until the invoice, and one
 * refused when it should have been degraded costs a customer nobody notices at
 * all.
 */

const original = {
  provider: env.AI_PROVIDER,
  model: env.AI_MODEL,
  freeProvider: env.AI_FREE_PROVIDER,
  freeModel: env.AI_FREE_MODEL,
  paidPlans: env.AI_PAID_PLANS,
};

beforeEach(() => {
  env.AI_PROVIDER = "openai-compatible";
  env.AI_MODEL = "big-model";
  env.AI_FREE_PROVIDER = "openai-compatible";
  env.AI_FREE_MODEL = "small-model";
  env.AI_PAID_PLANS = "team, business ,Enterprise";
});

afterEach(() => {
  env.AI_PROVIDER = original.provider;
  env.AI_MODEL = original.model;
  env.AI_FREE_PROVIDER = original.freeProvider;
  env.AI_FREE_MODEL = original.freeModel;
  env.AI_PAID_PLANS = original.paidPlans;
});

const budget: AiRefusal = { kind: "budget", message: "out of budget" };
const rate: AiRefusal = { kind: "rate", message: "too many requests" };

const platform = (): AiConfig & { source: "platform" } => ({
  ...(platformAiConfig() as AiConfig),
  source: "platform",
});

describe("which plans count as paying", () => {
  it("matches the configured names, trimmed and case-insensitively", () => {
    expect(isPaidPlan("team")).toBe(true);
    expect(isPaidPlan("  business  ")).toBe(true);
    expect(isPaidPlan("ENTERPRISE")).toBe(true);
  });

  it("treats anything else — including nothing at all — as free", () => {
    // The safe direction for a misconfiguration: an unrecognised plan lands on
    // the cheap model, never on the expensive one.
    expect(isPaidPlan("starter")).toBe(false);
    expect(isPaidPlan("")).toBe(false);
    expect(isPaidPlan(undefined)).toBe(false);
    expect(isPaidPlan(null)).toBe(false);
    expect(isPaidPlan(42)).toBe(false);
  });

  it("has no paid plans at all when none are configured", () => {
    env.AI_PAID_PLANS = "";
    expect(isPaidPlan("team")).toBe(false);
  });
});

describe("the free provider", () => {
  it("is absent unless a model is named", () => {
    // The switch for the whole mechanism: unset means one provider for
    // everybody, which is the behaviour that existed before tiering.
    env.AI_FREE_MODEL = "";
    expect(freeAiConfig()).toBeNull();
  });

  it("is absent unless a provider is named too", () => {
    env.AI_FREE_PROVIDER = "";
    expect(freeAiConfig()).toBeNull();
  });
});

describe("degrading instead of refusing", () => {
  it("falls back to the small model when the budget is spent", () => {
    // §3.1: a hard wall stops somebody mid-task and asks for a card for a
    // thing that is now un-finishable. Most leave.
    expect(softLanding(platform(), budget)).toMatchObject({
      model: "small-model",
      source: "platform-free",
    });
  });

  it("does NOT fall back on a rate limit", () => {
    // The limit bounds what a stolen session or a runaway script can do.
    // Serving those calls on a cheaper model honours its letter and defeats
    // all of its purpose.
    expect(softLanding(platform(), rate)).toBeNull();
  });

  it("does NOT reroute a workspace that is on its own key", () => {
    // Their key, their spend, their data — and nobody asked us to send it
    // somewhere else. A budget refusal is the right answer here.
    const own: AiConfig & { source: "workspace" } = {
      provider: "anthropic",
      model: "their-model",
      baseUrl: "",
      apiKey: "sk-theirs",
      source: "workspace",
    };
    expect(softLanding(own, budget)).toBeNull();
  });

  it("does NOT degrade a workspace already on the free model", () => {
    const free: AiConfig & { source: "platform-free" } = {
      ...(freeAiConfig() as AiConfig),
      source: "platform-free",
    };
    expect(softLanding(free, budget)).toBeNull();
  });

  it("does nothing when no free provider is configured", () => {
    env.AI_FREE_MODEL = "";
    expect(softLanding(platform(), budget)).toBeNull();
  });

  it("refuses to land on the very model that blew the budget", () => {
    // Identical AI_MODEL and AI_FREE_MODEL is a misconfiguration, and
    // honouring it would turn a spend ceiling into no ceiling at all: every
    // refusal would retry the same expensive model and succeed.
    env.AI_FREE_MODEL = "big-model";
    expect(softLanding(platform(), budget)).toBeNull();
  });

  it("has no opinion about a config that was never resolved", () => {
    // A plugin or a test that assembled a config by hand carries no source,
    // so there is nothing to say it is the platform's to reroute.
    const handmade: AiConfig = {
      provider: "openai-compatible",
      model: "big-model",
      baseUrl: "",
      apiKey: "",
    };
    expect(softLanding(handmade, budget)).toBeNull();
  });
});
