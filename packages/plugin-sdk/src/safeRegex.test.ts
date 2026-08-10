import { describe, expect, it } from "vitest";
import { isRiskyRegex, safePatternTest } from "./safeRegex.js";

describe("safeRegex ReDoS guard", () => {
  it("flags classic catastrophic-backtracking shapes", () => {
    for (const p of [
      "(a+)+$",
      "(a*)*",
      "(a+)*",
      "(.*)*",
      "(.+)+",
      "(\\d+)+",
      "(a|a)+",
      "(ab|a)*",
    ]) {
      expect(isRiskyRegex(p), p).toBe(true);
    }
  });

  it("allows ordinary anchored patterns", () => {
    for (const p of ["^[a-z0-9-]+$", "^\\d{4}-\\d{2}-\\d{2}$", "^.{1,80}$", "^(cat|dog|bird)$"]) {
      expect(isRiskyRegex(p), p).toBe(false);
    }
  });

  it("does not run a risky pattern — returns satisfied instead of hanging", () => {
    // With a live RegExp this input would backtrack ~forever; the guard skips it.
    const evil = "(a+)+$";
    const value = "a".repeat(40) + "!";
    // Should return quickly and treat the constraint as satisfied.
    expect(safePatternTest(evil, value)).toBe(true);
  });

  it("still enforces safe patterns", () => {
    expect(safePatternTest("^[a-z]+$", "abc")).toBe(true);
    expect(safePatternTest("^[a-z]+$", "abc123")).toBe(false);
  });

  it("treats over-long patterns/values and invalid patterns as satisfied", () => {
    expect(safePatternTest("(", "x")).toBe(true); // invalid regex
    expect(safePatternTest("^a$", "a".repeat(20_000))).toBe(true); // value too long
  });
});
