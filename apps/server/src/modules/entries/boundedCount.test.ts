import { describe, expect, it } from "vitest";
import { COUNT_CAP } from "./boundedCount";

/**
 * The counting SQL itself needs a database, so it is covered by the e2e suite
 * (which asserts real totals on real lists). What is worth pinning here is the
 * contract the UI depends on: a capped total must be distinguishable from an
 * exact one, or "10,000" reads as a fact when it means "at least".
 */
describe("the bounded-count contract", () => {
  it("caps well above any page a person reaches", () => {
    // 10k rows at the 50-row default page size is page 200.
    expect(COUNT_CAP).toBeGreaterThanOrEqual(10_000);
  });

  it("is a round number, because it is shown to people as '10,000+'", () => {
    expect(COUNT_CAP % 1000).toBe(0);
  });
});
