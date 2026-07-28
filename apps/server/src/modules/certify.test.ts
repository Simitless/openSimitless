import { describe, expect, it } from "vitest";
import { type AppLock, lockBlocks } from "./appLock";
import { canonicalDigest, chainHashOf, stableStringify } from "./certify";
import { asStored } from "./entries/storageEncoding";

describe("stableStringify", () => {
  it("is invariant to object key order, recursively", () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: [3, { f: 4, e: 5 }] } })).toBe(
      stableStringify({ a: { c: [3, { e: 5, f: 4 }], d: 2 }, b: 1 }),
    );
  });

  it("preserves array order and drops undefined entries", () => {
    expect(stableStringify([2, 1])).toBe("[2,1]");
    expect(stableStringify({ a: undefined, b: 1 })).toBe('{"b":1}');
  });
});

describe("canonicalDigest", () => {
  const definition = {
    version: 1,
    name: "App",
    types: [
      { id: "b", kind: "text", name: "B" },
      { id: "a", kind: "object", name: "A" },
    ],
  };

  it("is invariant to row order (database ordering is not deterministic)", () => {
    const shuffled = { ...definition, types: [...definition.types].reverse() };
    expect(canonicalDigest(shuffled)).toBe(canonicalDigest(definition));
  });

  it("changes when any config detail changes", () => {
    const renamed = {
      ...definition,
      types: [definition.types[0]!, { ...definition.types[1]!, name: "A2" }],
    };
    expect(canonicalDigest(renamed)).not.toBe(canonicalDigest(definition));
  });
});

describe("chainHashOf", () => {
  const row = { entryId: "e1", action: "created", data: asStored({ f: 1 }) };

  it("links to the previous hash", () => {
    const first = chainHashOf(null, row);
    const second = chainHashOf(first, { ...row, action: "updated" });
    expect(second).not.toBe(first);
    expect(chainHashOf(first, { ...row, action: "updated" })).toBe(second);
  });

  it("any change to the row changes the link", () => {
    expect(chainHashOf(null, row)).not.toBe(
      chainHashOf(null, { ...row, data: asStored({ f: 2 }) }),
    );
  });
});

describe("lockBlocks", () => {
  const lock = (level: AppLock["level"]): AppLock => ({
    level,
    digest: "d",
    lockedBy: "u",
    lockedAt: "now",
    platformVersion: null,
    sha: null,
  });

  it("no lock blocks nothing", () => {
    expect(lockBlocks(null, "schema")).toBe(false);
    expect(lockBlocks(null, "data-delete")).toBe(false);
  });

  it("schema-lock freezes structure only", () => {
    expect(lockBlocks(lock("schema"), "schema")).toBe(true);
    expect(lockBlocks(lock("schema"), "config")).toBe(false);
    expect(lockBlocks(lock("schema"), "data-delete")).toBe(false);
  });

  it("full lock freezes structure, config and record deletion", () => {
    expect(lockBlocks(lock("full"), "schema")).toBe(true);
    expect(lockBlocks(lock("full"), "config")).toBe(true);
    expect(lockBlocks(lock("full"), "data-delete")).toBe(true);
  });
});
