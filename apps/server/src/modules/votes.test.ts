import { describe, expect, it } from "vitest";
import { movedTally, voterKey } from "./votes";

const SECRET = "a-secret-only-the-server-holds";
const WORKSPACE = "ws_01m7bhnnnmer79r6m8pt8crgv7";
const FIELD = "typ_01m7bhnnnmer79r6m8pt8crgv8";
const ADA = "usr_01m7bhnnnmer79r6m8pt8crgv9";
const GRACE = "usr_01m7bhnnnmer79r6m8pt8crgva";

describe("voterKey", () => {
  it("is the same for the same person on the same field, every time", () => {
    expect(voterKey(SECRET, WORKSPACE, FIELD, ADA)).toBe(voterKey(SECRET, WORKSPACE, FIELD, ADA));
  });

  it("does not say who it is", () => {
    const key = voterKey(SECRET, WORKSPACE, FIELD, ADA);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain(ADA);
    expect(key).not.toContain(ADA.slice(4));
  });

  it("is a different key for another person, another field and another workspace", () => {
    const key = voterKey(SECRET, WORKSPACE, FIELD, ADA);
    expect(voterKey(SECRET, WORKSPACE, FIELD, GRACE)).not.toBe(key);
    // Not the same key across fields: one person's votes on two questions
    // cannot be put side by side by somebody reading the table.
    expect(voterKey(SECRET, WORKSPACE, `${FIELD}x`, ADA)).not.toBe(key);
    expect(voterKey(SECRET, `${WORKSPACE}x`, FIELD, ADA)).not.toBe(key);
  });

  it("cannot be worked out without the server's secret", () => {
    // What makes it more than a hash: with a few dozen accounts, a plain hash
    // of each user id is a lookup table anybody can build.
    expect(voterKey("another-secret", WORKSPACE, FIELD, ADA)).not.toBe(
      voterKey(SECRET, WORKSPACE, FIELD, ADA),
    );
  });

  it("does not confuse a field and a user whose ids run together", () => {
    expect(voterKey(SECRET, WORKSPACE, "typ_a", "busr_c")).not.toBe(
      voterKey(SECRET, WORKSPACE, "typ_ab", "usr_c"),
    );
  });
});

describe("movedTally", () => {
  it("moves the tally by the difference between the old vote and the new", () => {
    expect(movedTally(0, 0, 1)).toBe(1);
    expect(movedTally(5, 1, -1)).toBe(3);
    expect(movedTally(5, -1, 0)).toBe(6);
    expect(movedTally(5, 1, 1)).toBe(5);
  });

  it("starts from whatever the record holds, not from the votes on file", () => {
    // An imported tally, or one an editor typed: forty votes nobody here cast.
    expect(movedTally(40, 0, 1)).toBe(41);
    expect(movedTally(-3, 0, -1)).toBe(-4);
  });

  it("starts from nothing when the record holds no number", () => {
    for (const empty of [undefined, null, "", "many", 1.5, Number.NaN]) {
      expect(movedTally(empty, 0, 1), String(empty)).toBe(1);
    }
  });
});
