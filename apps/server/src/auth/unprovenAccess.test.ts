import { describe, expect, it } from "vitest";
import { provesUnprovenAccount } from "./unprovenAccess";

/**
 * P-S5 pre-account hijack — which Better Auth endpoint's user update means
 * "the address was just proved for the first time", and so has to discard the
 * platform-side enrolments (API tokens, passkeys, TOTP) Better Auth does not
 * know about.
 */
describe("which user updates claim an unproven account", () => {
  it("counts the magic-link verify, whose only user write is that claim", () => {
    expect(provesUnprovenAccount("/magic-link/verify")).toBe(true);
  });

  it("does not count the sign-up verification link", () => {
    // Clicked by the person who just signed up: discarding their own
    // enrolments would punish every normal account for the rare squat.
    expect(provesUnprovenAccount("/verify-email")).toBe(false);
    expect(provesUnprovenAccount("/update-user")).toBe(false);
    expect(provesUnprovenAccount(undefined)).toBe(false);
  });
});
