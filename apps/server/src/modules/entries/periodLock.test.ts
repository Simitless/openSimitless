import { periodLockOf } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { dayOf, periodRefusal } from "./periodLock";

/**
 * The pure halves of period locking: which day a record belongs to (in whose
 * zone), and the wording of a refusal — the sentence that explains why March
 * cannot be edited in April.
 */

const lock = { fieldId: "typ_01k00000000000000000000001", until: "2026-03-31" };

describe("periodLockOf", () => {
  it("reads a well-formed lock and drops junk without throwing", () => {
    expect(periodLockOf({ periodLock: lock })).toEqual(lock);
    expect(periodLockOf({ periodLock: { fieldId: "nope", until: "March" } })).toBeNull();
    expect(periodLockOf({ periodLock: "x" })).toBeNull();
    expect(periodLockOf({})).toBeNull();
    expect(periodLockOf(null)).toBeNull();
  });
});

describe("dayOf", () => {
  const dateField = { id: "f1", kind: "date", name: "On", config: {} };
  const datetimeField = { id: "f2", kind: "datetime", name: "At", config: {} };

  it("reads a date field's day directly", () => {
    expect(dayOf(dateField, "2026-03-12", "UTC")).toBe("2026-03-12");
  });

  it("reads a datetime's day IN THE ZONE — the month ends on the maker's clock", () => {
    // 23:30 UTC on March 31 is already April 1st in Paris.
    expect(dayOf(datetimeField, "2026-03-31T23:30:00.000Z", "UTC")).toBe("2026-03-31");
    expect(dayOf(datetimeField, "2026-03-31T23:30:00.000Z", "Europe/Paris")).toBe("2026-04-01");
  });

  it("reads a pinned date & time in its own zone, not the workspace's (#401)", () => {
    // A column pinned to Tokyo means Tokyo for everybody: its cell, a filter
    // on it (zoneForField) and a dashboard all read it there. 16:00Z on the
    // 31st is 01:00 on 1 April in Tokyo and 09:00 on the 31st in Vancouver.
    const pinned = { id: "f4", kind: "datetime", name: "Posted", config: { zone: "Asia/Tokyo" } };
    expect(dayOf(pinned, "2026-03-31T16:00:00.000Z", "America/Vancouver")).toBe("2026-04-01");
    expect(dayOf(pinned, "2026-03-31T14:00:00.000Z", "America/Vancouver")).toBe("2026-03-31");
    // A pin that is not a zone is ignored, as zoneForField ignores it.
    const badPin = { ...pinned, config: { zone: "Mars/Olympus_Mons" } };
    expect(dayOf(badPin, "2026-03-31T16:00:00.000Z", "America/Vancouver")).toBe("2026-03-31");
  });

  it("an unparseable or absent value belongs to no period", () => {
    expect(dayOf(dateField, "", "UTC")).toBeNull();
    expect(dayOf(dateField, undefined, "UTC")).toBeNull();
    expect(dayOf(datetimeField, "not a date at all", "UTC")).toBeNull();
    expect(dayOf(undefined, "2026-03-12", "UTC")).toBeNull();
    // A non-date field never yields a day, whatever its value looks like.
    expect(
      dayOf({ id: "f3", kind: "text", name: "T", config: {} }, "2026-03-12", "UTC"),
    ).toBeNull();
  });
});

describe("periodRefusal", () => {
  it("is silent for open-period days and undated records", () => {
    expect(periodRefusal(lock, "Journal", { storedDay: "2026-04-01" })).toBeNull();
    expect(periodRefusal(lock, "Journal", { incomingDay: "2026-04-01" })).toBeNull();
    expect(periodRefusal(lock, "Journal", { storedDay: null, incomingDay: null })).toBeNull();
    expect(periodRefusal(lock, "Journal", {})).toBeNull();
  });

  it("the closing day itself is closed — `until` is inclusive", () => {
    expect(periodRefusal(lock, "Journal", { storedDay: "2026-03-31" })).toContain(
      "closed through 2026-03-31",
    );
  });

  it("names the record's own day when it is frozen", () => {
    expect(periodRefusal(lock, "Journal", { storedDay: "2026-03-12" })).toBe(
      '"Journal" is closed through 2026-03-31 — this record is dated 2026-03-12',
    );
  });

  it("backdating reads as its own refusal, not as an edit to a frozen record", () => {
    expect(
      periodRefusal(lock, "Journal", { storedDay: "2026-04-02", incomingDay: "2026-03-30" }),
    ).toBe('"Journal" is closed through 2026-03-31 — cannot date a record into the closed period');
  });

  it("a line names the parent it settles with", () => {
    expect(periodRefusal(lock, "Journal", { childOfDay: "2026-03-12" })).toBe(
      '"Journal" is closed through 2026-03-31 — this row belongs to a record dated 2026-03-12',
    );
  });
});
