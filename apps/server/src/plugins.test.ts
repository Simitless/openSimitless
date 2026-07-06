import { describe, expect, it } from "vitest";
import { registry } from "./plugins";

const validate = (kind: string, value: unknown, config: Record<string, unknown> = {}) => {
  const plugin = registry.getFieldType(kind);
  if (!plugin) throw new Error(`kind ${kind} not registered`);
  return plugin.validate(value, config);
};

describe("field-type registry", () => {
  it("registers all 17 built-in kinds", () => {
    expect(registry.listFieldTypes().map((f) => f.kind).sort()).toEqual(
      [
        "checkbox",
        "color",
        "date",
        "datetime",
        "dropdownselect",
        "duration",
        "email",
        "money",
        "number",
        "rating",
        "tags",
        "text",
        "textblock",
        "time",
        "toggle",
        "url",
        "valueselect",
      ].sort(),
    );
  });
});

describe("validators", () => {
  it.each([
    ["email", "a@b.co", {}, true],
    ["email", "not-an-email", {}, false],
    ["url", "https://simitless.com", {}, true],
    ["url", "ftp://x", {}, false],
    ["checkbox", true, {}, true],
    ["checkbox", "yes", {}, false],
    ["date", "2026-07-07", {}, true],
    ["date", "2026-13-40", {}, false],
    ["datetime", "2026-07-07T14:30", {}, true],
    ["time", "23:59", {}, true],
    ["time", "24:99", {}, false],
    ["duration", 3600, {}, true],
    ["duration", -1, {}, false],
    ["dropdownselect", "A", { options: ["A", "B"] }, true],
    ["dropdownselect", "C", { options: ["A", "B"] }, false],
    ["tags", ["a", "b"], {}, true],
    ["tags", ["a", ""], {}, false],
    ["rating", 3, { max: 5 }, true],
    ["rating", 6, { max: 5 }, false],
    ["money", 12.5, {}, true],
    ["money", "12", {}, false],
    ["color", "#a1b2c3", {}, true],
    ["color", "red", {}, false],
  ])("%s(%j) valid=%j", (kind, value, config, expected) => {
    expect(validate(kind as string, value, config as Record<string, unknown>).ok).toBe(expected);
  });

  it("deserializes imported values", () => {
    const duration = registry.getFieldType("duration")!;
    expect(duration.deserialize?.("01:30", {})).toBe(5400);
    const tags = registry.getFieldType("tags")!;
    expect(tags.deserialize?.("a, b; c", {})).toEqual(["a", "b", "c"]);
    const checkbox = registry.getFieldType("checkbox")!;
    expect(checkbox.deserialize?.("oui", {})).toBe(true);
    const color = registry.getFieldType("color")!;
    expect(color.deserialize?.("A1B2C3", {})).toBe("#a1b2c3");
  });
});
