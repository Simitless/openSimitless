import { describe, expect, it } from "vitest";
import { reapable } from "./reaper";

/**
 * The reaper deletes workspaces, so the tests worth having are the ones that
 * pin what it must *never* take. A false positive here destroys someone's
 * data; a false negative just leaves a demo lying around one more day.
 */
const NOW = new Date("2026-07-27T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

describe("what the reaper reclaims", () => {
  const guestDemo = { guestOnly: true, memberCount: 1, lastActiveAt: daysAgo(45) };

  it("reclaims a guest-only workspace idle past the window", () => {
    expect(reapable(guestDemo, NOW, 30)).toBe(true);
  });

  it("leaves it alone inside the window", () => {
    expect(reapable({ ...guestDemo, lastActiveAt: daysAgo(29) }, NOW, 30)).toBe(false);
    // Exactly at the boundary counts as due — no off-by-one grace.
    expect(reapable({ ...guestDemo, lastActiveAt: daysAgo(30) }, NOW, 30)).toBe(true);
  });
});

describe("what it must never touch", () => {
  it("never touches a workspace with a signed-up member, however idle", () => {
    // Someone made an account. Ten years of silence does not make it ours.
    expect(
      reapable({ guestOnly: false, memberCount: 1, lastActiveAt: daysAgo(3650) }, NOW, 30),
    ).toBe(false);
  });

  it("never touches a shared workspace, even among guests", () => {
    // More than one person turned up: that is a collaboration, not a demo.
    expect(reapable({ guestOnly: true, memberCount: 2, lastActiveAt: daysAgo(365) }, NOW, 30)).toBe(
      false,
    );
  });

  it("does nothing at all when the sweep is disabled", () => {
    for (const idleDays of [0, -1]) {
      expect(
        reapable({ guestOnly: true, memberCount: 1, lastActiveAt: daysAgo(999) }, NOW, idleDays),
      ).toBe(false);
    }
  });

  it("never treats a future timestamp as idle", () => {
    // Clock skew between instances must not make a live demo look abandoned.
    expect(reapable({ guestOnly: true, memberCount: 1, lastActiveAt: daysAgo(-5) }, NOW, 30)).toBe(
      false,
    );
  });
});
