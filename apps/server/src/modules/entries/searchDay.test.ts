import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { matchesFilterTree } from "./evaluateFilter";
import { daySearchFilters, searchedDay, shownOnDay } from "./searchDay";
import type { FieldRow } from "./validate";

const field = (kind: string, id: string): FieldRow => ({ id, kind, name: id, config: {} });
const WHEN = field("datetime", "f-when");
const SPAN = field("startend", "f-span");
const NOTE = field("text", "f-note");
const DAY = field("date", "f-day");

describe("a day typed into search (#402)", () => {
  it("is a day only when the whole search is one", () => {
    expect(searchedDay("2026-08-04")).toBe("2026-08-04");
    expect(searchedDay("  2026-08-04 ")).toBe("2026-08-04");
    expect(searchedDay("standup 2026-08-04")).toBeNull();
    expect(searchedDay("2026-08-04T10:00")).toBeNull();
    expect(searchedDay("")).toBeNull();
    expect(searchedDay(undefined)).toBeNull();
  });

  it("asks it of every readable field that holds a moment, and of nothing else", () => {
    expect(daySearchFilters([NOTE, WHEN, DAY, SPAN], "2026-08-04")).toEqual([
      { fieldId: "f-when", op: "eq", value: "2026-08-04" },
      { fieldId: "f-span", op: "eq", value: "2026-08-04" },
    ]);
    // A field the caller left out (hidden from the asker) is not asked.
    expect(daySearchFilters([NOTE, DAY], "2026-08-04")).toEqual([]);
  });

  it("finds what shows that day in the asker's zone, by the filter planner's rule", () => {
    // 19:30 on 4 August in Vancouver: the 5th in UTC.
    const record = { "f-when": "2026-08-05T02:30:00.000Z" };
    const [filter] = daySearchFilters([WHEN], "2026-08-04");
    const matches = (zone: string) =>
      matchesFilterTree([WHEN], { match: "all", conditions: [filter!] }, record, registry, zone)
        .matches;
    expect(matches("America/Vancouver")).toBe(true);
    expect(matches("UTC")).toBe(false);
  });
});

describe("a record shown on a day, in memory (#474)", () => {
  const record = { "f-when": "2026-08-05T02:30:00.000Z", "f-note": "hello" };

  it("is the day a readable moment falls on, in the asker's zone", () => {
    expect(shownOnDay([NOTE, WHEN], record, "2026-08-04", registry, "America/Vancouver")).toBe(
      true,
    );
    expect(shownOnDay([NOTE, WHEN], record, "2026-08-04", registry, "UTC")).toBe(false);
    expect(shownOnDay([NOTE, WHEN], record, "2026-08-05", registry, "UTC")).toBe(true);
  });

  it("cannot be vouched for by a value the asker was not given", () => {
    // The caller scrubs what the role cannot read; a field with no value matches nothing.
    const { "f-when": _hidden, ...scrubbed } = record;
    expect(shownOnDay([NOTE, WHEN], scrubbed, "2026-08-04", registry, "America/Vancouver")).toBe(
      false,
    );
    expect(shownOnDay([NOTE], record, "2026-08-04", registry, "America/Vancouver")).toBe(false);
  });
});
