import { describe, expect, it } from "vitest";
import { type ReadinessFacts, readinessChecks, readinessSummary } from "./readiness";

/**
 * What the readiness screen is allowed to say.
 *
 * The checks themselves are almost trivial — a number is zero or it is not.
 * What is worth pinning is the honesty rule: a question the server cannot
 * answer must never come back green, because a reassurance nobody earned is
 * worse than a blank.
 */

const LAUNCH_READY: ReadinessFacts = {
  emailTransportConfigured: true,
  adminEmails: "ops@example.com",
  maxEntriesPerWorkspace: 50_000,
  maxStorageMbPerWorkspace: 2_048,
  backupKeepDaily: 7,
  backupKeepWeekly: 4,
  termsUrl: "https://example.com/terms",
  privacyUrl: "https://example.com/privacy",
  signupRatePerHour: 50,
  workspaceRatePerHour: 30,
  publicRatePerMinute: 120,
};

const FRESH_BOX: ReadinessFacts = {
  emailTransportConfigured: false,
  adminEmails: "",
  maxEntriesPerWorkspace: 0,
  maxStorageMbPerWorkspace: 0,
  backupKeepDaily: 0,
  backupKeepWeekly: 0,
  termsUrl: "",
  privacyUrl: "",
  signupRatePerHour: 50,
  workspaceRatePerHour: 30,
  publicRatePerMinute: 120,
};

const byId = (facts: ReadinessFacts, id: string) =>
  readinessChecks(facts).find((check) => check.id === id);

describe("launch readiness", () => {
  it("passes a configured deployment on everything it can actually check", () => {
    const summary = readinessSummary(readinessChecks(LAUNCH_READY));
    expect(summary.notReady, "a fully configured box blocks on nothing").toBe(0);
    expect(summary.blocking).toEqual([]);
  });

  it("names every silent failure on a fresh box", () => {
    const summary = readinessSummary(readinessChecks(FRESH_BOX));
    // Every one of these is invisible when wrong: nothing errors, nothing
    // logs, and the operator finds out from somebody who never got their
    // invitation.
    expect(summary.blocking).toEqual([
      "email",
      "admins",
      "entryQuota",
      "storageQuota",
      "backups",
      "legal",
    ]);
  });

  it("never reports a rehearsed restore as ready, however well configured", () => {
    // The item that matters most on the day it matters, and the one the
    // server genuinely cannot know. Green here would launder a question
    // nobody answered into a reassurance.
    expect(byId(LAUNCH_READY, "restoreRehearsed")?.state).toBe("decide");
    expect(byId(FRESH_BOX, "restoreRehearsed")?.state).toBe("decide");
  });

  it("reports the rate limits rather than grading them", () => {
    // They are on by default, so "not ready" would be false; whether 50
    // sign-ups an hour suits a launch is a judgement about expected traffic,
    // which is not the server's to make.
    const check = byId(LAUNCH_READY, "rateLimits");
    expect(check?.state).toBe("decide");
    expect(check?.detail).toContain("50 sign-ups/hour/IP");
  });

  it("counts a backup rotation armed either daily or weekly", () => {
    const weeklyOnly = { ...FRESH_BOX, backupKeepWeekly: 4 };
    expect(byId(weeklyOnly, "backups")?.state).toBe("ready");
  });

  it("does not accept whitespace as a configured value", () => {
    // `ADMIN_EMAILS=" "` in a hand-edited .env is set-looking and empty.
    expect(byId({ ...LAUNCH_READY, adminEmails: "   " }, "admins")?.state).toBe("notReady");
  });

  it("says what is true, not only whether it passed", () => {
    // The detail is the part an operator acts on; a bare red dot sends them
    // back to the docs to work out which of six settings it meant.
    expect(byId(FRESH_BOX, "entryQuota")?.detail).toContain("MAX_ENTRIES_PER_WORKSPACE");
    expect(byId(LAUNCH_READY, "entryQuota")?.detail).toContain("50,000");
  });
});
