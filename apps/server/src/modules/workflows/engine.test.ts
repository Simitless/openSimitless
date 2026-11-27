import { newId } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { workflowActionSchema } from "@simitless/core";
import { registry } from "../../plugins";
import { fieldTextRenderer, resolveTemplate, resolveTemplateString } from "./engine";

describe("resolveTemplate", () => {
  const source = { "f-name": "Drill", "f-price": 129.9, "f-done": true };

  it("replaces exact placeholders preserving the value type", () => {
    expect(resolveTemplate({ target: "{{f-price}}" }, source)).toEqual({ target: 129.9 });
    expect(resolveTemplate({ target: "{{f-done}}" }, source)).toEqual({ target: true });
  });

  it("interpolates placeholders inside strings", () => {
    expect(resolveTemplate({ note: "Bought {{f-name}} for {{f-price}}" }, source)).toEqual({
      note: "Bought Drill for 129.9",
    });
  });

  it("drops exact placeholders with no source value and passes through literals", () => {
    expect(resolveTemplate({ a: "{{missing}}", b: 42, c: "plain" }, source)).toEqual({
      b: 42,
      c: "plain",
    });
  });
});

describe("AI workflow step (M38)", () => {
  it("resolveTemplateString substitutes placeholders and blanks missing ones", () => {
    const source = { f1: "broken hinge", f2: 3 };
    expect(resolveTemplateString("Classify: {{f1}} (qty {{f2}}, ref {{nope}})", source)).toBe(
      "Classify: broken hinge (qty 3, ref )",
    );
  });

  it("workflowActionSchema accepts the ai action with prompt + targetFieldId", () => {
    const action = workflowActionSchema.parse({
      kind: "ai",
      config: {
        prompt: "Summarize: {{f1}}",
        targetFieldId: newId("type"),
      },
    });
    expect(action.kind).toBe("ai");
  });
});

/**
 * #403 — a placeholder inside text is written as the field reads.
 *
 * It was `String(value)`: a date & time came out as its raw UTC instant and a
 * period as `[object Object]`, in an AI prompt or a note. And a series started
 * from `{{when}}` took the instant's first ten characters, so a record dated
 * 19:30 on 4 August in Vancouver started its schedule on the 5th.
 */
describe("placeholders written as the field reads (#403)", () => {
  const fields = [
    { id: "f-when", kind: "datetime", name: "When", config: {} },
    { id: "f-paris", kind: "datetime", name: "Paris", config: { zone: "Europe/Paris" } },
    { id: "f-span", kind: "startend", name: "Span", config: {} },
    { id: "f-count", kind: "number", name: "Count", config: {} },
    { id: "f-price", kind: "money", name: "Price", config: { currency: "EUR" } },
    { id: "f-tags", kind: "tags", name: "Tags", config: {} },
  ];
  const data = {
    "f-when": "2026-08-05T02:30:00.000Z",
    "f-paris": "2026-08-05T02:30:00.000Z",
    "f-span": { start: "2026-08-05T02:00:00.000Z", end: "2026-08-05T03:00:00.000Z" },
    "f-count": 3,
    "f-price": 1234.5,
    "f-tags": ["a", "b"],
    now: "2026-08-05T02:30:00.000Z",
  };
  const render = fieldTextRenderer(fields, registry, "America/Vancouver");

  it("writes a date & time and a period on the workspace's clock, or the pin's", () => {
    expect(resolveTemplateString("Starts {{f-when}}; Paris {{f-paris}}", data, render)).toBe(
      "Starts 2026-08-04 19:30 -07:00; Paris 2026-08-05 04:30 +02:00",
    );
    expect(resolveTemplateString("Booked {{f-span}}", data, render)).toBe(
      "Booked 2026-08-04 19:00 -07:00 → 2026-08-04 20:00 -07:00",
    );
  });

  it("leaves numbers, money and lists as they were, for the actions that read them", () => {
    // A series reads its count and total through these, and money's toText
    // would add the currency.
    expect(resolveTemplateString("{{f-count}} at {{f-price}}, {{f-tags}}", data, render)).toBe(
      "3 at 1234.5, a,b",
    );
    // `{{now}}` is not a field: the moment, as it was.
    expect(resolveTemplateString("{{now}}", data, render)).toBe("2026-08-05T02:30:00.000Z");
  });

  it("copies a whole-value placeholder unchanged, and renders one inside text", () => {
    expect(resolveTemplate({ copy: "{{f-span}}", note: "at {{f-when}}" }, data, render)).toEqual({
      copy: data["f-span"],
      note: "at 2026-08-04 19:30 -07:00",
    });
  });

  it("starts a series from a date & time on the workspace's day", () => {
    // generateSeries reads its first date as the start text's leading
    // YYYY-MM-DD: the raw instant's was the 5th, a day late in Vancouver.
    expect(resolveTemplateString("{{f-when}}", data, render).slice(0, 10)).toBe("2026-08-04");
  });

  it("still renders an object no field claims as JSON rather than [object Object]", () => {
    expect(resolveTemplateString("{{extra}}", { extra: { a: 1 } }, render)).toBe('{"a":1}');
  });
});
