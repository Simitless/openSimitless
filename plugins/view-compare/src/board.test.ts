import type { CompareAnswer, FieldLike, ViewTable } from "@simitless/plugin-sdk/client";
import { describe, expect, it } from "vitest";
import { boardOf, gapOf, rolesOf, timeLeft } from "./board";

const field = (id: string, kind: string, targetTypeId?: string): FieldLike => ({
  id,
  name: id,
  kind,
  config: targetTypeId ? { targetTypeId } : {},
});
const quotes = [
  field("request", "objectselect", "requests"),
  field("supplier", "objectselect", "suppliers"),
  field("state", "dropdownselect"),
  field("diesel", "number"),
];
const requests: ViewTable = {
  id: "requests",
  name: "Requests",
  fields: [
    field("usual", "objectselect", "suppliers"),
    field("closes", "datetime"),
    field("asked", "multiselect", "suppliers"),
    field("won", "objectselect", "quotes"),
  ],
};
const roles = rolesOf({}, quotes, [requests], "quotes");

it("rolesOf finds what each field is for, and takes none as none", () => {
  expect(roles.who?.id).toBe("supplier");
  expect(roles.deadline?.id).toBe("closes");
  expect(roles.expected?.id).toBe("asked");
  // Not "usual", which also names a supplier.
  expect(roles.choice?.id).toBe("won");
  expect(rolesOf({ expectedFieldId: "" }, quotes, [requests], "quotes").expected).toBeUndefined();
});

describe("boardOf", () => {
  const group: CompareAnswer["groups"][number] = {
    id: "r1",
    label: "R1",
    closesAt: null,
    chosen: "q2",
    expected: ["a", "b", "c", "d", "e"],
  };
  const answer = (id: string, supplier: string, state: string | null, diesel?: number) => ({
    id,
    group: "r1",
    data: { supplier, state, diesel },
  });
  const board = boardOf(
    group,
    [
      answer("q1", "a", "Asked", 120),
      answer("q2", "b", "Asked", 100),
      answer("q3", "c", "Refused"),
      answer("q4", "d", "Asked"),
      { id: "q5", group: "r1", data: { supplier: "e" }, hidden: true },
      { ...answer("q6", "f", null, 1), group: "r2" },
    ],
    roles,
    { doneValues: ["Refused"], highest: false },
    "quotes",
  );
  it("puts the best first, and a refusal after the prices", () => {
    expect(board.settled.map((line) => line.recordId)).toEqual(["q2", "q1", "q3"]);
    expect(board.best).toEqual({ diesel: 100 });
    expect(board.settled.map((line) => line.chosen)).toEqual([true, false, false]);
    expect(board.answered).toBe(2);
  });
  it("waits for those asked, and not for one the filter hides", () => {
    expect(board.waiting.map((line) => line.key)).toEqual(["q4"]);
    const silent = boardOf(group, [], roles, { doneValues: [], highest: false }, "quotes");
    expect(silent.waiting).toHaveLength(5);
  });
});

it("gapOf and timeLeft", () => {
  expect(gapOf(110, 100)).toBeCloseTo(10);
  expect(gapOf(100, 100)).toBeNull();
  const now = Date.parse("2026-08-04T09:00:00Z");
  expect(timeLeft("2026-08-04T09:04:59Z", now)).toBe("04:59");
  expect(timeLeft("2026-08-04T10:05:00Z", now)).toBe("1 h 05");
  expect(timeLeft("2026-08-06T13:00:00Z", now)).toBe("2 d 4 h");
  expect(timeLeft("2026-08-04T09:00:00Z", now)).toBeNull();
});
