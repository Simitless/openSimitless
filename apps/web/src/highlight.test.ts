import { describe, expect, it } from "vitest";
import { buildHighlightRegexp } from "./highlight";

describe("buildHighlightRegexp (B20 search-hit highlighting)", () => {
  it("matches any query token, case-insensitively", () => {
    const regexp = buildHighlightRegexp("chair wood")!;
    expect("Wooden Chair".match(regexp)).toEqual(["Wood", "Chair"]);
  });

  it("escapes regex specials and handles empty queries", () => {
    expect(buildHighlightRegexp("  ")).toBeNull();
    const regexp = buildHighlightRegexp("a+b (x)")!;
    expect("a+b and (x)".match(regexp)).toEqual(["a+b", "(x)"]);
  });
});
