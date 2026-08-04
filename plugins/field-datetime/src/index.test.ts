import type { FieldTypePlugin } from "@simitless/plugin-sdk";
import { describe, expect, it } from "vitest";
import plugin, { expandOccurrences } from "./index";

function kindOf(kind: string): FieldTypePlugin {
  const found = plugin.fieldTypes?.find((type) => type.kind === kind);
  if (!found) throw new Error(`no field type ${kind}`);
  return found;
}

const datetime = kindOf("datetime");
const date = kindOf("date");
const startend = kindOf("startend");

const PARIS = { zone: "Europe/Paris" };

describe("datetime — storage is a UTC instant (B35)", () => {
  it("accepts an instant and refuses a naive wall clock on write", () => {
    expect(datetime.validate?.("2026-08-04T12:00:00.000Z", {})).toEqual({ ok: true });
    const naive = datetime.validate?.("2026-08-04T14:00", {});
    expect(naive?.ok).toBe(false);
  });

  it("normalizes a naive wall clock into an instant, in the field's zone", () => {
    // No pin: UTC, because the server's own zone is a deployment accident.
    expect(datetime.normalize?.("2026-08-04T12:00", {})).toBe("2026-08-04T12:00:00.000Z");
    // Pinned: the wall clock is read as Paris summer time, two hours ahead.
    expect(datetime.normalize?.("2026-08-04T14:00", PARIS)).toBe("2026-08-04T12:00:00.000Z");
  });

  it("normalizes idempotently, as the hook contract requires", () => {
    const once = datetime.normalize?.("2026-08-04T14:00", PARIS);
    expect(datetime.normalize?.(once, PARIS)).toBe(once);
  });

  it("still reads a value written before the migration", () => {
    // The whole reason the schema stays tolerant: `toText` returns "" for a
    // value that fails it, so a stricter schema would blank old rows rather
    // than merely refuse the next write.
    expect(datetime.toText?.("2026-08-04T12:00", {})).toBe("2026-08-04 12:00 Z");
  });

  it("renders with the offset in force, so the text is unambiguous", () => {
    expect(datetime.toText?.("2026-08-04T12:00:00.000Z", {})).toBe("2026-08-04 12:00 Z");
    expect(datetime.toText?.("2026-08-04T12:00:00.000Z", PARIS)).toBe("2026-08-04 14:00 +02:00");
    // Winter: the same field, the same zone, a different offset.
    expect(datetime.toText?.("2026-01-04T12:00:00.000Z", PARIS)).toBe("2026-01-04 13:00 +01:00");
  });

  it("deserializes the forms an import can arrive in", () => {
    expect(datetime.deserialize?.("2026-08-04T12:00:00.000Z", {})).toBe("2026-08-04T12:00:00.000Z");
    // A bare wall clock has no zone of its own, so it takes the field's.
    expect(datetime.deserialize?.("2026-08-04T14:00", PARIS)).toBe("2026-08-04T12:00:00.000Z");
    // One that carries an offset already names an instant — the pin must not
    // override what the data itself says.
    expect(datetime.deserialize?.("2026-08-04 14:00 +02:00", { zone: "Asia/Kolkata" })).toBe(
      "2026-08-04T12:00:00.000Z",
    );
    expect(datetime.deserialize?.("", {})).toBeNull();
    expect(datetime.deserialize?.("not a date", {})).toBeNull();
  });

  it("round-trips its own rendering back to the same instant", () => {
    const stored = "2026-08-04T12:00:00.000Z";
    const exported = datetime.toText?.(stored, PARIS);
    expect(datetime.deserialize?.(exported, PARIS)).toBe(stored);
  });
});

describe("date — zone-less, and no longer a day early west of UTC", () => {
  it("keeps the day it was given", () => {
    expect(date.deserialize?.("2020-01-05", {})).toBe("2020-01-05");
    expect(date.validate?.("2020-01-05", {})).toEqual({ ok: true });
  });

  it("does not shift a parsed date across midnight", () => {
    // `new Date("2020-01-05").toISOString().slice(0,10)` is the legacy
    // off-by-one: parsed as UTC midnight, then read back in a local zone.
    expect(date.deserialize?.("2020-01-05T00:00:00Z", {})).toBe("2020-01-05");
  });

  it("has no zone config to get wrong", () => {
    expect(date.toText?.("2020-01-05", {})).toBe("2020-01-05");
  });
});

describe("startend — both halves are instants", () => {
  it("normalizes each half and holds writes to instants", () => {
    const normalized = startend.normalize?.(
      { start: "2026-08-01T11:00", end: "2026-08-01T12:00" },
      PARIS,
    );
    expect(normalized).toEqual({
      start: "2026-08-01T09:00:00.000Z",
      end: "2026-08-01T10:00:00.000Z",
    });
    expect(startend.validate?.(normalized, PARIS)).toEqual({ ok: true });
  });

  it("refuses a span that ends before it starts", () => {
    const backwards = startend.validate?.(
      { start: "2026-08-01T10:00:00.000Z", end: "2026-08-01T09:00:00.000Z" },
      {},
    );
    expect(backwards?.ok).toBe(false);
  });

  it("deserializes a CSV pair in the field's zone", () => {
    expect(startend.deserialize?.("2026-08-01T11:00 / 2026-08-01T12:00", PARIS)).toEqual({
      start: "2026-08-01T09:00:00.000Z",
      end: "2026-08-01T10:00:00.000Z",
    });
  });
});

describe("expandOccurrences — a recurrence is a promise about a clock", () => {
  const paris = "Europe/Paris";
  // 09:00 in Paris on 2026-03-27, which is still winter time (+01:00).
  const span = {
    start: "2026-03-27T08:00:00.000Z",
    end: "2026-03-27T09:00:00.000Z",
    recurrence: { freq: "daily" as const },
  };

  it("keeps the wall time across a spring-forward, shifting the instant", () => {
    const occurrences = expandOccurrences(
      span,
      new Date("2026-03-26T00:00:00Z"),
      new Date("2026-03-31T00:00:00Z"),
      10,
      paris,
    );
    // Paris springs forward at 01:00Z on the 29th. Every occurrence is still
    // 09:00 on a Paris clock; the instants after the change are an hour earlier
    // in UTC, which is exactly right and is what adding 24h would have got wrong.
    expect(occurrences.map((o) => o.start.toISOString())).toEqual([
      "2026-03-27T08:00:00.000Z",
      "2026-03-28T08:00:00.000Z",
      "2026-03-29T07:00:00.000Z",
      "2026-03-30T07:00:00.000Z",
    ]);
  });

  it("stops at the rule's until, read as the end of that day in the zone", () => {
    const occurrences = expandOccurrences(
      { ...span, recurrence: { freq: "daily", until: "2026-03-28" } },
      new Date("2026-03-26T00:00:00Z"),
      new Date("2026-03-31T00:00:00Z"),
      10,
      paris,
    );
    expect(occurrences).toHaveLength(2);
  });

  it("yields a non-recurring span once, when it overlaps", () => {
    const single = { start: "2026-03-27T08:00:00.000Z", end: "2026-03-27T09:00:00.000Z" };
    expect(
      expandOccurrences(single, new Date("2026-03-26T00:00:00Z"), new Date("2026-03-31T00:00:00Z")),
    ).toHaveLength(1);
    expect(
      expandOccurrences(single, new Date("2026-04-01T00:00:00Z"), new Date("2026-04-02T00:00:00Z")),
    ).toHaveLength(0);
  });
});
