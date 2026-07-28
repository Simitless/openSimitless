import { describe, expect, it } from "vitest";
import { nextStorageKey, storageKeyOrdinal } from "./storageKeys";

/**
 * Storage keys are bijective base-26. The property that matters is that the
 * sequence never repeats and never skips: a repeated key would make values
 * orphaned by a deleted field read as whichever field was issued that key
 * next.
 */
describe("storage key sequence", () => {
  it("starts at 'a' and rolls over past 'z' without repeating", () => {
    expect(nextStorageKey(0)).toBe("a");
    expect(nextStorageKey(25)).toBe("z");
    expect(nextStorageKey(26)).toBe("aa");
    expect(nextStorageKey(51)).toBe("az");
    expect(nextStorageKey(52)).toBe("ba");
  });

  it("round-trips through its ordinal", () => {
    for (const mark of [0, 1, 25, 26, 27, 100, 701, 702, 5000]) {
      expect(storageKeyOrdinal(nextStorageKey(mark))).toBe(mark + 1);
    }
  });

  it("issues 2000 distinct keys in a row", () => {
    // The high-water mark only ever increases, so a table that has churned
    // through 2000 fields keeps getting fresh keys.
    const seen = new Set<string>();
    for (let mark = 0; mark < 2000; mark++) seen.add(nextStorageKey(mark));
    expect(seen.size).toBe(2000);
  });

  it("stays short", () => {
    // The whole point is fewer bytes per row than a 28-character field id.
    expect(nextStorageKey(700).length).toBeLessThanOrEqual(3);
  });
});
