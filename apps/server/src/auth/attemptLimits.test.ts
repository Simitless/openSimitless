import { describe, expect, it } from "vitest";
import { authAttemptBuckets, stepUpAttemptBuckets } from "./attemptLimits";

const limits = { perIp: 300, perAccount: 30 };

describe("L1 — which buckets a credential guess spends", () => {
  it("counts a password sign-in per address AND per account", () => {
    const buckets = authAttemptBuckets(
      {
        path: "/api/auth/sign-in/email",
        ip: "203.0.113.9",
        body: { email: " Victim@Example.com ", password: "guess" },
        cookie: undefined,
      },
      limits,
    );
    expect(buckets).toHaveLength(2);
    expect(buckets[0]).toEqual({ key: "signin-ip:203.0.113.9", max: 300 });
    // Keyed by the normalised address, so case and spaces are not fresh
    // allowances — and hashed, so an address never becomes a Redis key.
    const again = authAttemptBuckets(
      {
        path: "/api/auth/sign-in/email",
        ip: "198.51.100.1",
        body: { email: "victim@example.com" },
        cookie: undefined,
      },
      limits,
    );
    expect(again[1]?.key).toBe(buckets[1]?.key);
    expect(buckets[1]?.key).not.toContain("victim");
  });

  it("keys a second factor by the pending sign-in it belongs to", () => {
    const one = authAttemptBuckets(
      {
        path: "/api/auth/two-factor/verify-totp",
        ip: "203.0.113.9",
        body: { code: "123456" },
        cookie: "simitless.device=x; __Secure-better-auth.two_factor=abc.def",
      },
      limits,
    );
    expect(one.map((bucket) => bucket.key.split(":")[0])).toEqual([
      "second-factor-ip",
      "second-factor-account",
    ]);
    const other = authAttemptBuckets(
      {
        path: "/api/auth/two-factor/verify-backup-code",
        ip: "203.0.113.10",
        body: {},
        cookie: "better-auth.two_factor=abc.def",
      },
      limits,
    );
    expect(other[1]?.key).toBe(one[1]?.key);
  });

  it("never counts the reads that fire on every page load", () => {
    for (const path of [
      "/api/auth/get-session",
      "/api/auth/sign-up/email",
      "/api/auth/list-sessions",
    ])
      expect(
        authAttemptBuckets({ path, ip: "203.0.113.9", body: {}, cookie: undefined }, limits),
      ).toEqual([]);
  });

  it("treats 0 as off, one bucket at a time", () => {
    const buckets = authAttemptBuckets(
      {
        path: "/api/auth/sign-in/email",
        ip: "203.0.113.9",
        body: { email: "a@b.c" },
        cookie: undefined,
      },
      { perIp: 0, perAccount: 5 },
    );
    expect(buckets.map((bucket) => bucket.key.split(":")[0])).toEqual(["signin-account"]);
  });

  it("limits step-up proofs per address and per user", () => {
    expect(stepUpAttemptBuckets({ ip: "203.0.113.9", userId: "user_1" }, limits)).toEqual([
      { key: "step-up-ip:203.0.113.9", max: 300 },
      { key: "step-up-account:user_1", max: 30 },
    ]);
  });
});
