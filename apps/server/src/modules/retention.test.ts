import { describe, expect, it } from "vitest";
import { retentionCutoff } from "./retention";

describe("retention cutoff (B23)", () => {
  it("subtracts whole days", () => {
    const now = new Date("2026-07-26T04:22:00Z");
    expect(retentionCutoff(now, 180).toISOString()).toBe("2026-01-27T04:22:00.000Z");
    expect(retentionCutoff(now, 60).toISOString()).toBe("2026-05-27T04:22:00.000Z");
  });
});
