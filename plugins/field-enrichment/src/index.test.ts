import { describe, expect, it } from "vitest";
import plugin, { enrichmentHash, enrichmentInput, pendingEnrichment } from "./index";

const field = plugin.fieldTypes![0]!;

describe("enrichment input formula", () => {
  const config = { input: { formula: 'concat({{f-street}}, ", ", {{f-city}})' } };

  it("evaluates the input over the row", () => {
    expect(enrichmentInput(config, { "f-street": "1 rue de la Paix", "f-city": "Paris" })).toBe(
      "1 rue de la Paix, Paris",
    );
  });

  it("returns null when unconfigured, blank or erroring — never fetches junk", () => {
    expect(enrichmentInput({}, {})).toBeNull();
    expect(enrichmentInput({ input: { formula: "" } }, {})).toBeNull();
    expect(enrichmentInput({ input: { formula: '""' } }, {})).toBeNull();
    expect(enrichmentInput({ input: { formula: "nope(1)" } }, {})).toBeNull();
  });

  it("accepts the tree spelling, same as a calculation field", () => {
    const tree = {
      v: 1,
      root: { kind: "field", field: "f-q" },
    };
    expect(enrichmentInput({ input: { tree } }, { "f-q": "hello" })).toBe("hello");
  });
});

describe("change detection", () => {
  it("hashes input AND source config, so editing either refetches", () => {
    const base = { urlTemplate: "https://api.example.com/?q={input}" };
    const a = enrichmentHash(base, "paris");
    expect(enrichmentHash(base, "paris")).toBe(a); // stable
    expect(enrichmentHash(base, "lyon")).not.toBe(a); // input changed
    expect(enrichmentHash({ ...base, resultPath: "x" }, "paris")).not.toBe(a);
    expect(
      enrichmentHash({ urlTemplate: "https://other.example.com/?q={input}" }, "paris"),
    ).not.toBe(a);
  });

  it("reports what a fetch would use, or null when not fetchable", () => {
    const config = {
      urlTemplate: "https://api.example.com/?q={input}",
      input: { formula: "{{f-q}}" },
    };
    const pending = pendingEnrichment(config, { "f-q": "paris" });
    expect(pending?.input).toBe("paris");
    expect(pending?.hash).toBe(enrichmentHash(config, "paris"));
    expect(pendingEnrichment(config, {}), "no input value").toBeNull();
    expect(pendingEnrichment({ input: { formula: "{{f-q}}" } }, { "f-q": "x" }), "no url").toBeNull();
  });
});

describe("the stored value is machine-shaped", () => {
  it("accepts the platform's own shape and absence", () => {
    expect(field.validate(undefined, {})).toEqual({ ok: true });
    expect(field.validate(null, {})).toEqual({ ok: true });
    expect(
      field.validate(
        { value: { lat: 1 }, input: "paris", hash: "abc", source: "api.example.com", fetchedAt: "2026-01-01T00:00:00Z" },
        {},
      ),
    ).toEqual({ ok: true });
  });

  it("rejects hand-crafted values so provenance cannot be forged via validate", () => {
    expect(field.validate("just a string", {}).ok).toBe(false);
    expect(field.validate({ value: 1 }, {}).ok).toBe(false);
    expect(field.validate(42, {}).ok).toBe(false);
  });

  it("renders text for exports, surfacing stored errors", () => {
    expect(
      field.toText!({ value: "48.85,2.35", input: "paris", hash: "h", source: "s", fetchedAt: "t" }, {}),
    ).toBe("48.85,2.35");
    expect(
      field.toText!({ value: { lat: 1 }, input: "p", hash: "h", source: "s", fetchedAt: "t" }, {}),
    ).toBe('{"lat":1}');
    expect(
      field.toText!(
        { value: null, input: "p", hash: "h", source: "s", fetchedAt: "t", error: "HTTP 500" },
        {},
      ),
    ).toBe("error: HTTP 500");
    expect(field.toText!(null, {})).toBe("");
  });
});
