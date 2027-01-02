import { describe, expect, it } from "vitest";
import { registry } from "./plugins";

const validate = (kind: string, value: unknown, config: Record<string, unknown> = {}) => {
  const plugin = registry.getFieldType(kind);
  if (!plugin) throw new Error(`kind ${kind} not registered`);
  return plugin.validate(value, config);
};

describe("field-type registry", () => {
  it("registers all 56 built-in kinds", () => {
    expect(
      registry
        .listFieldTypes()
        .map((f) => f.kind)
        .sort(),
    ).toEqual(
      [
        "audio",
        "barcode",
        "button",
        "buttonselect",
        "calculation",
        "carouselselect",
        "categoriestags",
        "checkbox",
        "indexselect",
        "multinamedselect",
        "multiselect",
        "namedlink",
        "namedselect",
        "objectselect",
        "objectsuggest",
        "startend",
        "userselect",
        "userstags",
        "valuesuggest",
        "webcontent",
        "checkicon",
        "color",
        "cumulvote",
        "date",
        "datetime",
        "dropdownselect",
        "duration",
        "email",
        "enrichment",
        "file",
        "geoshape",
        "identicode",
        "identitext",
        "image",
        "latlng",
        "latlngmap",
        "video",
        "money",
        "number",
        "order",
        "postal",
        "rating",
        "richtext",
        "slider",
        "tags",
        "tel",
        "parcel",
        "plan",
        "lines",
        "password",
        "text",
        "textblock",
        "time",
        "timezone",
        "toggle",
        "url",
        "valueselect",
        "voting",
      ].sort(),
    );
  });
});

describe("validators", () => {
  it.each([
    ["email", "a@b.co", {}, true],
    ["email", "not-an-email", {}, false],
    ["tel", "+33 6 12 34 56 78", {}, true],
    ["tel", "not a phone", {}, false],
    ["parcel", "1Z999AA10123456784", {}, true],
    ["password", "hunter2", {}, true],
    ["url", "https://simitless.com", {}, true],
    ["url", "ftp://x", {}, false],
    ["checkbox", true, {}, true],
    ["checkbox", "yes", {}, false],
    ["date", "2026-07-07", {}, true],
    ["date", "2026-13-40", {}, false],
    // B35: a datetime is a UTC instant. The naive wall clock still *parses*
    // (old rows must keep reading) but no longer passes a write — `normalize`
    // is what turns one into the other, and it runs before this.
    ["datetime", "2026-07-07T14:30:00.000Z", {}, true],
    ["datetime", "2026-07-07T14:30", {}, false],
    ["datetime", "not a date", {}, false],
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
    ["slider", 50, { min: 0, max: 100 }, true],
    ["slider", 150, { min: 0, max: 100 }, false],
    ["postal", "75011", {}, true],
    ["postal", "x", {}, false],
    ["timezone", "Europe/Paris", {}, true],
    ["timezone", "Mars/Olympus", {}, false],
    ["voting", 1, {}, true],
    // The tally, not one person's vote: two people voting up is a 2 (B105).
    ["voting", 2, {}, true],
    ["voting", 1.5, {}, false],
    ["voting", "up", {}, false],
    ["cumulvote", -7, {}, true],
    ["latlng", { lat: 48.85, lng: 2.35 }, {}, true],
    ["latlng", { lat: 120, lng: 0 }, {}, false],
    ["richtext", "<p>ok</p>", {}, true],
    ["identicode", "INV-ABC123", {}, true],
    ["identicode", "", {}, false],
    ["startend", { start: "2026-07-01T09:00:00.000Z", end: "2026-07-01T10:00:00.000Z" }, {}, true],
    ["startend", { start: "2026-07-01T10:00:00.000Z", end: "2026-07-01T09:00:00.000Z" }, {}, false],
    ["startend", { start: "2026-07-01T09:00", end: "2026-07-01T10:00" }, {}, false],
    ["namedselect", "a", { options: ["a | Label A", "b | Label B"] }, true],
    ["namedselect", "c", { options: ["a | Label A"] }, false],
    ["multinamedselect", ["a", "b"], { options: ["a | A", "b | B"] }, true],
    ["indexselect", 1, { options: ["x", "y"] }, true],
    ["indexselect", 2, { options: ["x", "y"] }, false],
    ["valuesuggest", "anything", {}, true],
    ["webcontent", "https://example.com", {}, true],
    ["webcontent", "javascript:alert(1)", {}, false],
    ["namedlink", { url: "https://a.co", name: "A" }, {}, true],
    ["namedlink", { url: "ftp://a.co", name: "A" }, {}, false],
  ])("%s(%j) valid=%j", (kind, value, config, expected) => {
    expect(validate(kind as string, value, config as Record<string, unknown>).ok).toBe(expected);
  });

  it("normalizes on write (sanitize, clamp)", () => {
    const richtext = registry.getFieldType("richtext")!;
    expect(richtext.normalize?.("<p>hi</p><script>alert(1)</script>", {}, { zone: "UTC" })).toBe(
      "<p>hi</p>",
    );
    const slider = registry.getFieldType("slider")!;
    expect(slider.normalize?.(500, { min: 0, max: 100 }, { zone: "UTC" })).toBe(100);
    const postal = registry.getFieldType("postal")!;
    expect(postal.normalize?.(" 75011 ", {}, { zone: "UTC" })).toBe("75011");
  });

  it("generates defaults for identifiers", () => {
    const identicode = registry.getFieldType("identicode")!;
    const generated = identicode.generateDefault?.({ prefix: "INV-" });
    expect(String(generated)).toMatch(/^INV-[A-Z0-9]+-[A-Z0-9]{4}$/);
    expect(identicode.validate(generated, {}).ok).toBe(true);
  });

  it("a sequential identifier generates nothing — the host allocates it (B30)", () => {
    const identicode = registry.getFieldType("identicode")!;
    expect(identicode.generateDefault?.({ prefix: "INV-", sequence: true })).toBeNull();
    // The allocated value passes the same validation as a typed-in one.
    expect(identicode.validate("INV-0007", { sequence: true }).ok).toBe(true);
  });

  it("boolean labels flow through toText (B30, legacy valTrue/valFalse)", () => {
    const checkbox = registry.getFieldType("checkbox")!;
    expect(
      checkbox.toText?.(true, { trueLabel: "Paid", falseLabel: "Outstanding" }, { zone: "UTC" }),
    ).toBe("Paid");
    expect(
      checkbox.toText?.(false, { trueLabel: "Paid", falseLabel: "Outstanding" }, { zone: "UTC" }),
    ).toBe("Outstanding");
    expect(checkbox.toText?.(true, {}, { zone: "UTC" })).toBe("yes");
  });

  it("tags maxTagLength bounds each tag (B30, legacy maxchar)", () => {
    const tags = registry.getFieldType("tags")!;
    expect(tags.validate(["short"], { maxTagLength: 10 }).ok).toBe(true);
    expect(tags.validate(["much-too-long-for-this"], { maxTagLength: 10 }).ok).toBe(false);
    expect(tags.validate(["unbounded-length-tag-is-fine"], {}).ok).toBe(true);
  });

  it("deserializes imported values", () => {
    const duration = registry.getFieldType("duration")!;
    expect(duration.deserialize?.("01:30", {}, { zone: "UTC" })).toBe(5400);
    const tags = registry.getFieldType("tags")!;
    expect(tags.deserialize?.("a, b; c", {}, { zone: "UTC" })).toEqual(["a", "b", "c"]);
    const checkbox = registry.getFieldType("checkbox")!;
    expect(checkbox.deserialize?.("oui", {}, { zone: "UTC" })).toBe(true);
    const color = registry.getFieldType("color")!;
    expect(color.deserialize?.("A1B2C3", {}, { zone: "UTC" })).toBe("#a1b2c3");
  });
});
