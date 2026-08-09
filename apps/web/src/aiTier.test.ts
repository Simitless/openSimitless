import { describe, expect, it } from "vitest";
import { aiTierNote } from "./aiTier";

/**
 * When the platform mentions which model answered.
 *
 * Both ways of getting this wrong are quiet. A note under every answer trains
 * people to stop reading the line, so it is worthless on the day it matters.
 * No note at all makes a budget fallback — a materially different model —
 * indistinguishable from the product having got worse overnight, which is the
 * conclusion a user reaches on their own and does not tell you about.
 */
describe("whether to say which model answered", () => {
  it("says nothing on a paid tier or a workspace's own key", () => {
    expect(aiTierNote("platform", false)).toBeNull();
    expect(aiTierNote("workspace", false)).toBeNull();
    // An older client, or a response that predates the field.
    expect(aiTierNote(undefined, undefined)).toBeNull();
  });

  it("names the free model as a steady state, without alarm", () => {
    expect(aiTierNote("platform-free", false)).toBe("free");
  });

  it("reports the fallback ahead of the tier", () => {
    // `degraded` says *this call changed*, which is the sentence worth an
    // upgrade prompt. Reading the tier first would report the steady state of
    // a workspace that has just been knocked off it — the less useful fact, at
    // the more useful moment.
    expect(aiTierNote("platform", true)).toBe("degraded");
    expect(aiTierNote("platform-free", true)).toBe("degraded");
  });

  it("does not confuse a free-tier call with a fallback", () => {
    // Two different sentences: "you are on the free model" and "you have run
    // out for today, here is the free model instead". A workspace that has
    // always been on the free tier has not run out of anything.
    expect(aiTierNote("platform-free", false)).not.toBe("degraded");
  });
});
