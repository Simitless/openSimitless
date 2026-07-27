import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { fillTemplate } from "./emailTemplate";
import type { FieldRow } from "./validate";

const fields: FieldRow[] = [
  { id: "f-name", kind: "text", name: "Name", config: {} },
  { id: "f-price", kind: "number", name: "Price", config: {} },
  { id: "f-span", kind: "startend", name: "Meeting", config: {} },
];
const data = {
  "f-name": "Jane",
  "f-price": 12.5,
  "f-span": { start: "2026-08-01T09:00", end: "2026-08-01T10:00" },
};

describe("fillTemplate (M16/M22 record emails)", () => {
  it("replaces placeholders with plugin toText values", () => {
    expect(fillTemplate("Dear {{f-name}}, total {{f-price}}.", fields, data, registry)).toBe(
      "Dear Jane, total 12.5.",
    );
    expect(fillTemplate("At: {{ f-span }}", fields, data, registry)).toBe(
      "At: 2026-08-01T09:00 → 2026-08-01T10:00",
    );
  });

  it("renders unknown ids and empty values as blank", () => {
    expect(fillTemplate("[{{nope}}] [{{f-name}}]", fields, { "f-name": null }, registry)).toBe(
      "[] []",
    );
  });

  it("leaves text without placeholders untouched", () => {
    expect(fillTemplate("plain text", fields, data, registry)).toBe("plain text");
  });
});
