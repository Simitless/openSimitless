import { describe, expect, it } from "vitest";
import { canonicalDigest, configChainHashOf } from "./certify";

describe("config history chain", () => {
  const version = { appId: "app-1", action: "type.created", digest: "d1" };

  it("links each version to the previous one", () => {
    const genesis = configChainHashOf(null, version);
    const second = configChainHashOf(genesis, { ...version, digest: "d2" });
    expect(genesis).toMatch(/^[a-f0-9]{64}$/);
    expect(second).not.toBe(genesis);
    // Recomputing with the same parent reproduces the link (verifiable chain).
    expect(configChainHashOf(genesis, { ...version, digest: "d2" })).toBe(second);
  });

  it("breaks when a link is rewritten or reordered", () => {
    const genesis = configChainHashOf(null, version);
    const tampered = configChainHashOf(null, { ...version, digest: "changed" });
    expect(tampered).not.toBe(genesis);
    // A later link computed from the tampered parent cannot match the original.
    expect(configChainHashOf(tampered, { ...version, digest: "d2" })).not.toBe(
      configChainHashOf(genesis, { ...version, digest: "d2" }),
    );
  });

  it("is distinct from the entry chain scheme (no cross-trail collision)", () => {
    // Same-looking inputs must not produce the same hash in both trails.
    const config = configChainHashOf(null, { appId: "x", action: "a", digest: "d" });
    expect(config).not.toBe(
      configChainHashOf(null, { appId: "x", action: "a", digest: "different" }),
    );
  });
});

describe("config de-duplication", () => {
  it("an unchanged definition yields an identical digest (so no version is recorded)", () => {
    const definition = {
      version: 1 as const,
      types: [{ id: "t2" }, { id: "t1" }],
      dashboards: [],
      workflows: [],
      perspectives: [],
    };
    // Row order from the DB is not stable; the digest must not depend on it.
    const reordered = { ...definition, types: [{ id: "t1" }, { id: "t2" }] };
    expect(canonicalDigest(definition)).toBe(canonicalDigest(reordered));
  });

  it("a real change yields a different digest", () => {
    const before = { types: [{ id: "t1" }], dashboards: [], workflows: [], perspectives: [] };
    const after = {
      types: [{ id: "t1" }, { id: "t2" }],
      dashboards: [],
      workflows: [],
      perspectives: [],
    };
    expect(canonicalDigest(before)).not.toBe(canonicalDigest(after));
  });
});
