import { describe, expect, it } from "vitest";
import { failingDays, shouldExpire } from "./domains";
import { originsForDomain, staticOrigins } from "./domainOrigins";

/**
 * M49 P2. The property under test is not "we re-check domains" but the reason
 * to: a hostname verified once must not stay trusted after its owner stops
 * pointing it here. Let a registration lapse, and whoever picks the name up
 * next inherits a live app — plus, because the public resolver doubles as the
 * on-demand-TLS `ask` endpoint, a valid certificate for it.
 */

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 6, 27, 12, 0, 0);

describe("how long a domain has been failing", () => {
  it("is zero for a healthy domain", () => {
    expect(failingDays(null, NOW)).toBe(0);
  });

  it("counts whole days since the first failure, not since the last check", () => {
    expect(failingDays(new Date(NOW - 3 * DAY), NOW)).toBe(3);
    // Most of a day is not yet a day — expiry should never round up.
    expect(failingDays(new Date(NOW - (DAY - 1000)), NOW)).toBe(0);
  });
});

describe("when a failing domain loses its verified state", () => {
  it("keeps a healthy domain verified", () => {
    expect(shouldExpire(null, NOW, 7)).toBe(false);
  });

  it("holds through a transient outage inside the grace window", () => {
    // A DNS blip must not take a paying customer's domain off the air.
    expect(shouldExpire(new Date(NOW - 1 * DAY), NOW, 7)).toBe(false);
    expect(shouldExpire(new Date(NOW - 6 * DAY), NOW, 7)).toBe(false);
  });

  it("expires once the grace window is reached", () => {
    expect(shouldExpire(new Date(NOW - 7 * DAY), NOW, 7)).toBe(true);
    expect(shouldExpire(new Date(NOW - 30 * DAY), NOW, 7)).toBe(true);
  });

  it("never expires when the grace period is disabled", () => {
    // Explicit operator opt-out: record the failure, never pull the domain.
    expect(shouldExpire(new Date(NOW - 365 * DAY), NOW, 0)).toBe(false);
  });
});

describe("which origins may carry a session", () => {
  it("offers both schemes for a custom domain in development only", () => {
    // http exists for local development. A browser behind a TLS-terminating
    // proxy still says `https://` in its Origin, so production never needed
    // the plaintext twin — and trusting it meant trusting a cleartext page.
    //
    // On a platform at the standard port, so that this is about the scheme
    // and nothing else: a platform on a port adds the domain at that port
    // (B140, `domainOrigins.test.ts`).
    const platform = "https://app.example.com";
    expect(originsForDomain("shop.acme.com", false, platform)).toEqual([
      "https://shop.acme.com",
      "http://shop.acme.com",
    ]);
    expect(originsForDomain("shop.acme.com", true, platform)).toEqual(["https://shop.acme.com"]);
  });

  it("keeps the platform's own configured origins", () => {
    expect(staticOrigins().length).toBeGreaterThan(0);
  });

  it("scopes an origin to one exact host", () => {
    // The allow-list is exact strings, never a suffix or wildcard match:
    // trusting `acme.com` must not imply trusting `evil-acme.com` or a
    // subdomain nobody verified.
    const allowed = originsForDomain("shop.acme.com");
    expect(allowed).not.toContain("https://evil-shop.acme.com");
    expect(allowed).not.toContain("https://acme.com");
    expect(allowed.some((origin) => origin.includes("*"))).toBe(false);
  });
});
