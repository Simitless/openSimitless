import { describe, expect, it } from "vitest";
import { closesAt, openFirst } from "./closing";
import type { FieldRow } from "./validate";

const field = (kind: string, config = {}) =>
  ({ id: "f", kind, name: "Closes", config }) as FieldRow;

describe("closesAt", () => {
  it("ends a day where the reader is", () => {
    expect(closesAt(field("date"), "2026-08-04", "Europe/Paris")).toBe("2026-08-04T22:00:00.000Z");
    expect(closesAt(field("date"), "2026-08-04", "America/Vancouver")).toBe(
      "2026-08-05T07:00:00.000Z",
    );
  });
  it("keeps a moment, and reads nothing as no deadline", () => {
    const at = "2026-08-04T09:30:00.000Z";
    expect(closesAt(field("datetime"), at, "Europe/Paris")).toBe(at);
    expect(closesAt(field("datetime"), null, "UTC")).toBeNull();
    expect(closesAt(field("date"), "soon", "UTC")).toBeNull();
  });
});

it("openFirst puts the nearest deadline first, no deadline last, and drops the closed", () => {
  const items = [
    "2026-08-05T00:00:00.000Z",
    null,
    "2026-08-03T00:00:00.000Z",
    "2026-08-04T12:00:00.000Z",
  ].map((closes) => ({ closesAt: closes }));
  const now = new Date("2026-08-04T00:00:00Z");
  expect(openFirst(items, now, false).map((item) => item.closesAt)).toEqual([
    "2026-08-04T12:00:00.000Z",
    "2026-08-05T00:00:00.000Z",
    null,
  ]);
  expect(openFirst(items, now, true)).toEqual(items);
});
