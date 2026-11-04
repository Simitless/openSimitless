import { describe, expect, it } from "vitest";
import { adminStanding, adminVerifyDecision, parseAdminEmails } from "./platformAdmin";

/**
 * P-S5 — the admin list trusted a typed-in address. These hold the two halves
 * of the fix: listed-and-proved, and the operator's proof refusing to adopt an
 * account somebody else registered first.
 */
describe("who is a platform admin", () => {
  const admins = parseAdminEmails(" Ops@Example.com , ,second@example.com");

  it("parses the list the one way every reader should", () => {
    expect([...admins]).toEqual(["ops@example.com", "second@example.com"]);
  });

  it("requires the listed address to be verified", () => {
    // The hole: first to sign up with a listed address was the admin.
    expect(adminStanding({ email: "ops@example.com", emailVerified: false }, admins)).toBe(
      "unverified",
    );
    expect(adminStanding({ email: "OPS@example.com", emailVerified: true }, admins)).toBe("admin");
  });

  it("does not let verification stand in for being listed", () => {
    expect(adminStanding({ email: "someone@example.com", emailVerified: true }, admins)).toBe(
      "notListed",
    );
    expect(adminStanding(null, admins)).toBe("notListed");
  });
});

describe("the operator's admin:verify", () => {
  const base = {
    email: "ops@example.com",
    listed: true,
    exists: true,
    emailVerified: false,
    hasPassword: true,
    passwordMatches: true,
  };

  it("verifies the operator's own account", () => {
    expect(adminVerifyDecision(base)).toEqual({ ok: true, alreadyVerified: false });
  });

  it("refuses an account whose password the operator does not know", () => {
    // Somebody registered the address first; verifying their account would
    // hand them the role with the operator's signature on it.
    const decision = adminVerifyDecision({ ...base, passwordMatches: false });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.reason).toMatch(/somebody else registered/);
  });

  it("only proves listed addresses", () => {
    expect(adminVerifyDecision({ ...base, listed: false }).ok).toBe(false);
  });

  it("says what to do when there is nothing to verify yet", () => {
    const missing = adminVerifyDecision({ ...base, exists: false });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.reason).toMatch(/sign up/);
    expect(adminVerifyDecision({ ...base, hasPassword: false, passwordMatches: false }).ok).toBe(
      false,
    );
  });

  it("leaves an already-verified account alone", () => {
    expect(adminVerifyDecision({ ...base, emailVerified: true, passwordMatches: false })).toEqual({
      ok: true,
      alreadyVerified: true,
    });
  });
});
