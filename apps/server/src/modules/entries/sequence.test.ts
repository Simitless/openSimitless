import { describe, expect, it } from "vitest";
import { formatSequential, sequenceTargets } from "./sequence";

const field = (id: string, kind: string, config: unknown) => ({
  id,
  kind,
  name: id,
  config,
});

describe("sequenceTargets", () => {
  it("picks only sequential identifier fields that arrived empty", () => {
    const fields = [
      field("f1", "identicode", { sequence: true }),
      field("f2", "identicode", {}), // random mode — generateDefault filled it
      field("f3", "identitext", { sequence: true }),
      field("f4", "text", { sequence: true }), // wrong kind, key means nothing
    ];
    const targets = sequenceTargets(fields, { f1: null, f2: "K3J-9F2A", f3: "" });
    expect(targets.map((target) => target.id)).toEqual(["f1", "f3"]);
  });

  it("a caller-supplied value wins over allocation", () => {
    const fields = [field("f1", "identicode", { sequence: true })];
    expect(sequenceTargets(fields, { f1: "INV-999" })).toEqual([]);
  });

  it("an unreadable config allocates nothing", () => {
    const fields = [field("f1", "identicode", null)];
    expect(sequenceTargets(fields, {})).toEqual([]);
  });
});

describe("formatSequential", () => {
  it("prefixes and zero-pads", () => {
    expect(formatSequential({ prefix: "INV-", pad: 4 }, 7)).toBe("INV-0007");
    expect(formatSequential({}, 7)).toBe("7");
    expect(formatSequential({ prefix: "M" }, 12)).toBe("M12");
  });

  it("a number wider than the pad is not truncated", () => {
    // Legacy numIncr *broke* at this point (0099 could not become 100 without
    // widening); declarative padding just grows past it.
    expect(formatSequential({ pad: 2 }, 100)).toBe("100");
  });

  it("clamps a hostile pad", () => {
    expect(formatSequential({ pad: 9999 }, 1)).toBe("0".repeat(29) + "1");
    expect(formatSequential({ pad: -5 }, 1)).toBe("1");
    expect(formatSequential({ pad: Number.NaN }, 1)).toBe("1");
  });
});
