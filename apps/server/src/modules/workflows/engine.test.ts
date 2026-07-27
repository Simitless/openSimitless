import { newId } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { workflowActionSchema } from "@simitless/core";
import { resolveTemplate, resolveTemplateString } from "./engine";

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
