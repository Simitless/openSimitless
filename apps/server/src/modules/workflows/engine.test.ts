import { describe, expect, it } from "vitest";
import { resolveTemplate } from "./engine";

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
