import { describe, expect, it } from "vitest";
import { VERIFY_LINK_TTL_MS, verifyLinkExpiry, verifyLinkUsable } from "./secondaryEmails";

describe("L5 — a secondary-address verification link expires", () => {
  const issued = new Date("2026-09-26T12:00:00Z");

  it("is good for a day from when it was minted", () => {
    const expires = verifyLinkExpiry(issued);
    expect(expires.getTime() - issued.getTime()).toBe(VERIFY_LINK_TTL_MS);
    expect(verifyLinkUsable(expires, new Date(issued.getTime() + 60_000))).toBe(true);
    expect(verifyLinkUsable(expires, new Date(expires.getTime()))).toBe(false);
    expect(verifyLinkUsable(expires, new Date(expires.getTime() + 1))).toBe(false);
  });

  it("treats a link with no recorded expiry as dead", () => {
    // Links used to be good forever; the migration dates the pending ones.
    expect(verifyLinkUsable(null, issued)).toBe(false);
    expect(verifyLinkUsable(undefined, issued)).toBe(false);
  });
});
