import { describe, expect, it } from "vitest";
import { stepUpFresh, stepUpMethods } from "./stepUp";

const NOW = new Date("2026-08-21T12:00:00Z");
const minutesAgo = (n: number) => new Date(NOW.getTime() - n * 60_000);

describe("stepUpFresh", () => {
  it("accepts a proof inside the window and refuses one past it", () => {
    expect(stepUpFresh(minutesAgo(14), NOW, 15)).toBe(true);
    expect(stepUpFresh(minutesAgo(16), NOW, 15)).toBe(false);
  });

  it("treats the boundary as still fresh", () => {
    expect(stepUpFresh(minutesAgo(15), NOW, 15)).toBe(true);
  });

  it("refuses an account that has never proved anything", () => {
    expect(stepUpFresh(null, NOW, 15)).toBe(false);
    expect(stepUpFresh(undefined, NOW, 15)).toBe(false);
  });

  it("is a no-op when the deployment turns it off, for everybody", () => {
    // Off has to mean off. An operator who sets 0 and then cannot export
    // would have been locked out by the switch that was supposed to relax
    // the rule.
    expect(stepUpFresh(null, NOW, 0)).toBe(true);
    expect(stepUpFresh(minutesAgo(600), NOW, -1)).toBe(true);
  });

  it("counts a stamp from a slightly fast clock as fresh, not as instantly stale", () => {
    expect(stepUpFresh(new Date(NOW.getTime() + 2_000), NOW, 15)).toBe(true);
  });

  it("refuses an unusable date rather than doing arithmetic on NaN", () => {
    expect(stepUpFresh(new Date("nonsense"), NOW, 15)).toBe(false);
  });
});

describe("stepUpMethods", () => {
  it("offers the second factor before the password", () => {
    expect(stepUpMethods({ twoFactorEnabled: true, hasPassword: true })).toEqual([
      "totp",
      "password",
    ]);
  });

  it("offers the password alone to an account with no second factor", () => {
    expect(stepUpMethods({ twoFactorEnabled: false, hasPassword: true })).toEqual(["password"]);
    expect(stepUpMethods({ hasPassword: true })).toEqual(["password"]);
  });

  it("offers the code alone to an account with a factor and no password", () => {
    expect(stepUpMethods({ twoFactorEnabled: true, hasPassword: false })).toEqual(["totp"]);
  });

  it("offers nothing to an account with nothing to prove — a guest", () => {
    expect(stepUpMethods({ twoFactorEnabled: null, hasPassword: false })).toEqual([]);
  });

  it("offers the identity provider to an account that only ever arrives that way (B61)", () => {
    // This used to be the empty case, and the gap was stated as one. A round
    // trip with `prompt=login` is a real proof, so it is a real method.
    expect(stepUpMethods({ hasPassword: false, ssoLinked: true })).toEqual(["sso"]);
  });

  it("puts the round trip last, behind anything typeable where you stand", () => {
    expect(stepUpMethods({ twoFactorEnabled: true, hasPassword: true, ssoLinked: true })).toEqual([
      "totp",
      "password",
      "sso",
    ]);
  });
});
