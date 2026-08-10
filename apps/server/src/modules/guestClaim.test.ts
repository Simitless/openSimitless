import { describe, expect, it } from "vitest";
import { CLAIM_TTL_HOURS, claimRefusal, claimRefusalMessage } from "./guestClaim";

/**
 * Every answer this function gives is a door, so all of them are tested rather
 * than the happy one. The interesting cases are the refusals: a claim that has
 * been used, one that has run out, and one whose guest signed up in the
 * meantime — the last being the race this feature has and an invitation does
 * not, since an invitation's target cannot stop being itself.
 */

const NOW = new Date("2026-08-10T12:00:00.000Z");
const hours = (count: number) => new Date(NOW.getTime() + count * 60 * 60 * 1000);

describe("claimRefusal", () => {
  it("lets a live, unredeemed claim on a guest through", () => {
    expect(claimRefusal({ expiresAt: hours(1), redeemedAt: null, guest: true }, NOW)).toBeNull();
  });

  it("refuses a token nobody minted", () => {
    expect(claimRefusal(null, NOW)).toBe("unknown");
  });

  it("refuses a second use — the whole point of one-time", () => {
    expect(claimRefusal({ expiresAt: hours(1), redeemedAt: hours(-1), guest: true }, NOW)).toBe(
      "redeemed",
    );
  });

  it("refuses on the second it expires, not after", () => {
    expect(claimRefusal({ expiresAt: NOW, redeemedAt: null, guest: true }, NOW)).toBe("expired");
    expect(
      claimRefusal({ expiresAt: new Date(NOW.getTime() + 1), redeemedAt: null, guest: true }, NOW),
    ).toBeNull();
  });

  it("refuses once the account stopped being a guest", () => {
    // The race this has and an invitation does not: the guest may claim their
    // own account in a browser while the link sits unopened, and by then the
    // work is already somebody's.
    expect(claimRefusal({ expiresAt: hours(1), redeemedAt: null, guest: false }, NOW)).toBe(
      "not-a-guest",
    );
  });

  it("reports the state of the offer before the state of the account", () => {
    // Both wrong: "used" is the one with a next step ("ask for another"),
    // where "not a guest" is a sentence about somebody else's account.
    expect(claimRefusal({ expiresAt: hours(-1), redeemedAt: hours(-2), guest: false }, NOW)).toBe(
      "redeemed",
    );
  });
});

describe("claimRefusalMessage", () => {
  it.each(["unknown", "expired", "redeemed", "not-a-guest"] as const)(
    "says something a person can act on for %s",
    (refusal) => {
      const message = claimRefusalMessage(refusal);
      expect(message.length).toBeGreaterThan(10);
      // No jargon from this module's own vocabulary — the reader never saw it.
      expect(message).not.toContain("anonymous");
      expect(message).not.toContain("claim_");
    },
  );
});

describe("the window", () => {
  it("is a day — long enough to act, short enough to forget safely", () => {
    expect(CLAIM_TTL_HOURS).toBe(24);
  });
});
