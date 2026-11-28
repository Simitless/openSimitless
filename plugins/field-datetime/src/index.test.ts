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
    // No pin: the zone the host hands over (UTC here; the writer's, since
    // #391), never the server's own, which is a deployment accident.
    expect(datetime.normalize?.("2026-08-04T12:00", {}, { zone: "UTC" })).toBe(
      "2026-08-04T12:00:00.000Z",
    );
    // Pinned: the wall clock is read as Paris summer time, two hours ahead.
    expect(datetime.normalize?.("2026-08-04T14:00", PARIS, { zone: "UTC" })).toBe(
      "2026-08-04T12:00:00.000Z",
    );
  });

  it("normalizes idempotently, as the hook contract requires", () => {
    const once = datetime.normalize?.("2026-08-04T14:00", PARIS, { zone: "UTC" });
    expect(datetime.normalize?.(once, PARIS, { zone: "UTC" })).toBe(once);
  });

  it("still reads a value written before the migration", () => {
    // The whole reason the schema stays tolerant: `toText` returns "" for a
    // value that fails it, so a stricter schema would blank old rows rather
    // than merely refuse the next write.
    expect(datetime.toText?.("2026-08-04T12:00", {}, { zone: "UTC" })).toBe("2026-08-04 12:00 Z");
  });

  it("renders with the offset in force, so the text is unambiguous", () => {
    expect(datetime.toText?.("2026-08-04T12:00:00.000Z", {}, { zone: "UTC" })).toBe(
      "2026-08-04 12:00 Z",
    );
    expect(datetime.toText?.("2026-08-04T12:00:00.000Z", PARIS, { zone: "UTC" })).toBe(
      "2026-08-04 14:00 +02:00",
    );
    // Winter: the same field, the same zone, a different offset.
    expect(datetime.toText?.("2026-01-04T12:00:00.000Z", PARIS, { zone: "UTC" })).toBe(
      "2026-01-04 13:00 +01:00",
    );
  });

  it("deserializes the forms an import can arrive in", () => {
    expect(datetime.deserialize?.("2026-08-04T12:00:00.000Z", {}, { zone: "UTC" })).toBe(
      "2026-08-04T12:00:00.000Z",
    );
    // A bare wall clock has no zone of its own, so it takes the field's.
    expect(datetime.deserialize?.("2026-08-04T14:00", PARIS, { zone: "UTC" })).toBe(
      "2026-08-04T12:00:00.000Z",
    );
    // One that carries an offset already names an instant — the pin must not
    // override what the data itself says.
    expect(
      datetime.deserialize?.("2026-08-04 14:00 +02:00", { zone: "Asia/Kolkata" }, { zone: "UTC" }),
    ).toBe("2026-08-04T12:00:00.000Z");
    expect(datetime.deserialize?.("", {}, { zone: "UTC" })).toBeNull();
    expect(datetime.deserialize?.("not a date", {}, { zone: "UTC" })).toBeNull();
  });

  it("round-trips its own rendering back to the same instant", () => {
    const stored = "2026-08-04T12:00:00.000Z";
    const exported = datetime.toText?.(stored, PARIS, { zone: "UTC" });
    expect(datetime.deserialize?.(exported, PARIS, { zone: "UTC" })).toBe(stored);
  });
});

describe("date — zone-less, and no longer a day early west of UTC", () => {
  it("keeps the day it was given", () => {
    expect(date.deserialize?.("2020-01-05", {}, { zone: "UTC" })).toBe("2020-01-05");
    expect(date.validate?.("2020-01-05", {})).toEqual({ ok: true });
  });

  it("does not shift a parsed date across midnight", () => {
    // `new Date("2020-01-05").toISOString().slice(0,10)` is the legacy
    // off-by-one: parsed as UTC midnight, then read back in a local zone.
    expect(date.deserialize?.("2020-01-05T00:00:00Z", {}, { zone: "UTC" })).toBe("2020-01-05");
  });

  it("has no zone config to get wrong", () => {
    expect(date.toText?.("2020-01-05", {}, { zone: "UTC" })).toBe("2020-01-05");
  });
});

describe("startend — both halves are instants", () => {
  it("normalizes each half and holds writes to instants", () => {
    const normalized = startend.normalize?.(
      { start: "2026-08-01T11:00", end: "2026-08-01T12:00" },
      PARIS,
      { zone: "UTC" },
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
    expect(
      startend.deserialize?.("2026-08-01T11:00 / 2026-08-01T12:00", PARIS, { zone: "UTC" }),
    ).toEqual({
      start: "2026-08-01T09:00:00.000Z",
      end: "2026-08-01T10:00:00.000Z",
    });
  });
});

/**
 * B110's second rule (#391): a wall clock with no zone of its own is read in
 * the zone the host hands over (the request's, else the workspace's), unless
 * the field is pinned. Before, it was read in UTC, or, for the space form and
 * written-out text, in the server process's own zone. The package's `test`
 * script runs these again under America/Vancouver and Asia/Kolkata, which is
 * where the second half of that bug lived.
 */
describe("a typed wall clock is read in the writer's zone (#391)", () => {
  const VANCOUVER = { zone: "America/Vancouver" };
  const KOLKATA = { zone: "Asia/Kolkata" };
  /** 14:00 on 4 August in Vancouver (PDT, UTC-7). */
  const TWO_PM_VANCOUVER = "2026-08-04T21:00:00.000Z";

  it("normalizes an API write in the writer's zone, or the pin's", () => {
    expect(datetime.normalize?.("2026-08-04T14:00", {}, VANCOUVER)).toBe(TWO_PM_VANCOUVER);
    // A pinned column means its own zone, whoever writes to it.
    expect(datetime.normalize?.("2026-08-04T14:00", PARIS, VANCOUVER)).toBe(
      "2026-08-04T12:00:00.000Z",
    );
    // An instant is already a moment: left alone.
    expect(datetime.normalize?.(TWO_PM_VANCOUVER, {}, KOLKATA)).toBe(TWO_PM_VANCOUVER);
  });

  it("reads the T form and the space form as the same moment", () => {
    for (const cell of ["2026-08-04T14:00", "2026-08-04 14:00", "2026-08-04 14:00:00"]) {
      expect(datetime.deserialize?.(cell, {}, VANCOUVER), cell).toBe(TWO_PM_VANCOUVER);
      // The space form used to ignore a pin, and to follow the server's TZ.
      expect(datetime.deserialize?.(cell, PARIS, VANCOUVER), cell).toBe("2026-08-04T12:00:00.000Z");
    }
  });

  it("reads a written-out wall clock in the writer's zone, not the server's", () => {
    expect(datetime.deserialize?.("Aug 4, 2026 2:00 PM", {}, VANCOUVER)).toBe(TWO_PM_VANCOUVER);
    expect(datetime.deserialize?.("4 August 2026 14:00", {}, KOLKATA)).toBe(
      "2026-08-04T08:30:00.000Z",
    );
  });

  it("reads a 12-hour clock after an ISO date (#392)", () => {
    // What a day-first or month-first column becomes once its order is
    // applied to `1/3/26 2:00 PM`: the date part rewritten, the rest kept.
    expect(datetime.deserialize?.("2026-08-04 2:00 PM", {}, VANCOUVER)).toBe(TWO_PM_VANCOUVER);
    expect(datetime.deserialize?.("2026-08-04 12:15 am", {}, VANCOUVER)).toBe(
      "2026-08-04T07:15:00.000Z",
    );
    expect(datetime.deserialize?.("2026-08-04 12:00 PM", {}, { zone: "UTC" })).toBe(
      "2026-08-04T12:00:00.000Z",
    );
    expect(datetime.deserialize?.("2026-08-04 13:00 PM", {}, VANCOUVER)).toBeNull();
  });

  it("takes a bare date into a date & time as that day's midnight there", () => {
    expect(datetime.deserialize?.("2026-08-04", {}, VANCOUVER)).toBe("2026-08-04T07:00:00.000Z");
    expect(datetime.deserialize?.("2026-08-04", PARIS, VANCOUVER)).toBe("2026-08-03T22:00:00.000Z");
  });

  it("keeps a moment that names its own zone", () => {
    expect(datetime.deserialize?.("2026-08-04T14:00:00-07:00", {}, KOLKATA)).toBe(TWO_PM_VANCOUVER);
    expect(datetime.deserialize?.("2026-08-04 21:00 Z", {}, KOLKATA)).toBe(TWO_PM_VANCOUVER);
    expect(datetime.deserialize?.("Tue, 04 Aug 2026 21:00:00 GMT", {}, KOLKATA)).toBe(
      TWO_PM_VANCOUVER,
    );
  });

  it("reads a period's two halves the same way", () => {
    expect(startend.deserialize?.("2026-08-04 14:00,2026-08-04 15:00", {}, VANCOUVER)).toEqual({
      start: TWO_PM_VANCOUVER,
      end: "2026-08-04T22:00:00.000Z",
    });
  });

  it("keeps a written-out date on its day, whatever the server's zone", () => {
    // `new Date("8/4/2026")` is local midnight; read back in UTC it was the
    // 3rd on any server east of Greenwich.
    expect(date.deserialize?.("8/4/2026", {}, VANCOUVER)).toBe("2026-08-04");
    expect(date.deserialize?.("Aug 4, 2026", {}, KOLKATA)).toBe("2026-08-04");
    expect(date.deserialize?.("2026-08-04 00:00", {}, KOLKATA)).toBe("2026-08-04");
  });

  it("dates a moment by the writer's calendar", () => {
    // 23:30 on the 4th in Vancouver is the 5th in UTC and in Kolkata.
    expect(date.deserialize?.("2026-08-04T23:30:00-07:00", {}, VANCOUVER)).toBe("2026-08-04");
    expect(date.deserialize?.("2026-08-04T23:30:00-07:00", {}, KOLKATA)).toBe("2026-08-05");
  });
});

/**
 * #393 — an export imports back to the same values, and B110's first rule:
 * text the server writes is on the field's pin, else the workspace's clock.
 *
 * `toText` used to write to the minute in the pin or UTC, so a moment stamped
 * by a clock (an API write, a workflow's `{{now}}`) came back without its
 * seconds, and a period's text (`a → b (every 1 weekly)`) did not come back at
 * all. And a workspace in Vancouver got every export in Greenwich's time.
 */
describe("what toText writes, deserialize reads back (#393)", () => {
  const VANCOUVER = { zone: "America/Vancouver" };
  const UTC = { zone: "UTC" };
  const LA = "America/Los_Angeles";

  it("writes on the workspace's clock, with the offset that makes it exact", () => {
    expect(datetime.toText?.("2026-08-04T12:00:00.000Z", {}, VANCOUVER)).toBe(
      "2026-08-04 05:00 -07:00",
    );
    // A pinned column is its own zone for everybody, export included.
    expect(datetime.toText?.("2026-08-04T12:00:00.000Z", PARIS, VANCOUVER)).toBe(
      "2026-08-04 14:00 +02:00",
    );
  });

  it("keeps the seconds and milliseconds a value has, and only those", () => {
    expect(datetime.toText?.("2026-08-05T02:34:56.789Z", {}, UTC)).toBe(
      "2026-08-05 02:34:56.789 Z",
    );
    expect(datetime.toText?.("2026-08-05T02:34:56.000Z", {}, UTC)).toBe("2026-08-05 02:34:56 Z");
    expect(datetime.toText?.("2026-08-05T02:34:00.000Z", {}, UTC)).toBe("2026-08-05 02:34 Z");
  });

  it("reads back every instant it writes, in any zone, pinned or not", () => {
    const instants = [
      "2026-08-05T02:34:56.789Z",
      "2026-01-04T00:00:00.000Z",
      "2026-03-08T10:30:00.000Z", // just after the spring-forward gap in Los Angeles
      "2026-11-01T08:30:00.000Z", // 01:30 the first time, in Los Angeles
      "2026-11-01T09:30:00.000Z", // 01:30 the second time
      "2026-12-31T23:59:59.999Z",
    ];
    const zones = ["UTC", LA, "Asia/Kolkata", "Pacific/Chatham", "America/Vancouver"];
    for (const instant of instants)
      for (const writer of zones)
        for (const config of [{}, { zone: LA }]) {
          const text = datetime.toText?.(instant, config, { zone: writer });
          // Read back by somebody else, somewhere else: the offset decides.
          expect(datetime.deserialize?.(text, config, { zone: "Asia/Tokyo" }), text).toBe(instant);
        }
  });

  it("writes the two 01:30s of a fall-back night as two different texts", () => {
    const first = datetime.toText?.("2026-11-01T08:30:00.000Z", {}, { zone: LA });
    const second = datetime.toText?.("2026-11-01T09:30:00.000Z", {}, { zone: LA });
    expect([first, second]).toEqual(["2026-11-01 01:30 -07:00", "2026-11-01 01:30 -08:00"]);
  });

  it("reads back a period, with its rule", () => {
    const plain = { start: "2026-08-05T02:00:00.000Z", end: "2026-08-05T03:00:00.000Z" };
    const weekly = { ...plain, recurrence: { freq: "weekly" } };
    const monthly = {
      ...plain,
      recurrence: { freq: "monthly", interval: 2, until: "2026-12-31" },
    };
    for (const value of [plain, weekly, monthly]) {
      const text = startend.toText?.(value, {}, VANCOUVER);
      expect(startend.deserialize?.(text, {}, { zone: "Asia/Tokyo" }), text).toEqual(value);
    }
    expect(startend.toText?.(weekly, {}, VANCOUVER)).toBe(
      "2026-08-04 19:00 -07:00 → 2026-08-04 20:00 -07:00 (every 1 weekly)",
    );
  });

  it("leaves a date and a time as they are", () => {
    expect(date.deserialize?.(date.toText?.("2026-08-04", {}, VANCOUVER), {}, UTC)).toBe(
      "2026-08-04",
    );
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

/**
 * #394 — a rule records the zone it was written in, so that it repeats on one
 * clock for every reader, and keeps it through an export and back.
 */
describe("a recurring period keeps the zone it was written in", () => {
  const LA = "America/Los_Angeles";
  const span = {
    start: "2026-10-30T16:00:00.000Z",
    end: "2026-10-30T17:00:00.000Z",
    recurrence: { freq: "daily" },
  };

  it("stamps the writer's zone, or the pin, on a rule without one", () => {
    expect(startend.normalize?.(span, {}, { zone: LA })).toEqual({
      ...span,
      recurrence: { freq: "daily", zone: LA },
    });
    expect(startend.normalize?.(span, { zone: "Europe/Paris" }, { zone: LA })).toEqual({
      ...span,
      recurrence: { freq: "daily", zone: "Europe/Paris" },
    });
  });

  it("keeps a zone once written, whoever edits the event after", () => {
    const written = { ...span, recurrence: { freq: "daily", zone: LA } };
    expect(startend.normalize?.(written, {}, { zone: "Asia/Tokyo" })).toEqual(written);
    // Idempotent: a second pass changes nothing.
    const once = startend.normalize?.(span, {}, { zone: LA });
    expect(startend.normalize?.(once!, {}, { zone: "Asia/Tokyo" })).toEqual(once);
  });

  it("leaves no rule, and a rule it cannot read, alone", () => {
    const plain = { start: span.start, end: span.end };
    expect(startend.normalize?.(plain, {}, { zone: LA })).toEqual(plain);
    const odd = { ...span, recurrence: { freq: "hourly" } };
    expect(startend.normalize?.(odd, {}, { zone: LA })).toEqual(odd);
  });

  it("refuses a zone that is not one", () => {
    const bad = { ...span, recurrence: { freq: "daily", zone: "Mars/Olympus" } };
    expect(startend.validate?.(bad, {})).toEqual({
      ok: false,
      message: "recurrence.zone must be a time zone",
    });
  });

  it("writes the zone into its text and reads it back", () => {
    const written = { ...span, recurrence: { freq: "daily", zone: LA } };
    const text = startend.toText?.(written, {}, { zone: "UTC" });
    expect(text).toBe(
      "2026-10-30 16:00 Z → 2026-10-30 17:00 Z (every 1 daily in America/Los_Angeles)",
    );
    // An importer in Tokyo gets the Los Angeles event back, not a Tokyo one.
    expect(startend.deserialize?.(text, {}, { zone: "Asia/Tokyo" })).toEqual(written);
  });

  it("expands as the calendar does: 31 January monthly takes each month's last day", () => {
    const monthly = {
      start: "2026-01-31T17:00:00.000Z",
      end: "2026-01-31T18:00:00.000Z",
      recurrence: { freq: "monthly" as const },
    };
    const days = expandOccurrences(
      monthly,
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-04-30T23:59:00Z"),
    ).map((occurrence) => occurrence.start.toISOString().slice(0, 10));
    expect(days).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });
});
