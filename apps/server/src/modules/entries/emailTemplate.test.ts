import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { fillTemplate } from "./emailTemplate";
import type { FieldRow } from "./validate";

const fields: FieldRow[] = [
  { id: "f-name", kind: "text", name: "Name", config: {} },
  { id: "f-price", kind: "number", name: "Price", config: {} },
  { id: "f-span", kind: "startend", name: "Meeting", config: {} },
  {
    id: "f-span-paris",
    kind: "startend",
    name: "Meeting (Paris)",
    config: { zone: "Europe/Paris" },
  },
];
const data = {
  "f-name": "Jane",
  "f-price": 12.5,
  "f-span": { start: "2026-08-01T09:00:00.000Z", end: "2026-08-01T10:00:00.000Z" },
  "f-span-paris": { start: "2026-08-01T09:00:00.000Z", end: "2026-08-01T10:00:00.000Z" },
};

describe("fillTemplate (M16/M22 record emails)", () => {
  it("replaces placeholders with plugin toText values", () => {
    expect(fillTemplate("Dear {{f-name}}, total {{f-price}}.", fields, data, registry, "UTC")).toBe(
      "Dear Jane, total 12.5.",
    );
    // B35: an email has no viewer to ask, so an unpinned field renders in UTC —
    // and says so. The offset is part of the text because a bare wall clock in
    // an email is the ambiguity this milestone exists to remove.
    expect(fillTemplate("At: {{ f-span }}", fields, data, registry, "UTC")).toBe(
      "At: 2026-08-01 09:00 Z → 2026-08-01 10:00 Z",
    );
  });

  it("renders a pinned field in its own zone, not the server's", () => {
    // Same instant, same server, different column: the pin is what decides.
    expect(fillTemplate("At: {{ f-span-paris }}", fields, data, registry, "UTC")).toBe(
      "At: 2026-08-01 11:00 +02:00 → 2026-08-01 12:00 +02:00",
    );
  });

  it("renders unknown ids and empty values as blank", () => {
    expect(
      fillTemplate("[{{nope}}] [{{f-name}}]", fields, { "f-name": null }, registry, "UTC"),
    ).toBe("[] []");
  });

  it("leaves text without placeholders untouched", () => {
    expect(fillTemplate("plain text", fields, data, registry, "UTC")).toBe("plain text");
  });
});
