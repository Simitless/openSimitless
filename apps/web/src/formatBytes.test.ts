import { describe, expect, it } from "vitest";
import { formatBytes } from "./formatBytes";

describe("a size a person can read", () => {
  it("keeps small sizes in bytes, whole", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1)).toBe("1 B");
    expect(formatBytes(1023)).toBe("1023 B");
  });

  it("steps up a unit at a time", () => {
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.0 MB");
    expect(formatBytes(1024 * 1024 * 1024)).toBe("1.0 GB");
    expect(formatBytes(4.5 * 1024 ** 4)).toBe("4.5 TB");
  });

  it("does not stop at MB", () => {
    // The reason this was extracted: the two screens that showed sizes both
    // stopped there, and "40960.0 MB" is a number nobody converts in their
    // head — while a 40 GB asset is exactly what direct upload is for.
    expect(formatBytes(40 * 1024 ** 3)).toBe("40.0 GB");
  });

  it("uses binary units, matching the limits it sits next to", () => {
    // MAX_UPLOAD_MB and MAX_STORAGE_MB_PER_WORKSPACE are both checked in MiB.
    // A display in decimal MB would show 1000 MB beside a cap of 1024.
    expect(formatBytes(1_000_000)).toBe("976.6 KB");
  });

  it("does not produce nonsense from a missing or negative figure", () => {
    expect(formatBytes(Number.NaN)).toBe("0 B");
    expect(formatBytes(-5)).toBe("0 B");
  });
});
