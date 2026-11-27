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
  it("hashes inputs AND source config, so editing either refetches", () => {
    const base = { urlTemplate: "https://api.example.com/?q={input}" };
    const a = enrichmentHash(base, { input: "paris" });
    expect(enrichmentHash(base, { input: "paris" })).toBe(a); // stable
    expect(enrichmentHash(base, { input: "lyon" })).not.toBe(a); // input changed
    expect(enrichmentHash({ ...base, resultPath: "x" }, { input: "paris" })).not.toBe(a);
    expect(
      enrichmentHash({ urlTemplate: "https://other.example.com/?q={input}" }, { input: "paris" }),
    ).not.toBe(a);
    // Key order must not matter — the hash is a change detector, not a memcmp.
    expect(enrichmentHash(base, { a: "1", b: "2" })).toBe(enrichmentHash(base, { b: "2", a: "1" }));
  });

  it("reports what a fetch would use, or null when not fetchable", () => {
    const config = {
      urlTemplate: "https://api.example.com/?q={input}",
      input: { formula: "{{f-q}}" },
    };
    const pending = pendingEnrichment(config, { "f-q": "paris" });
    expect(pending?.inputs).toEqual({ input: "paris" });
    expect(pending?.url).toBe("https://api.example.com/?q=paris");
    expect(pending?.hash).toBe(enrichmentHash(config, { input: "paris" }));
    expect(pendingEnrichment(config, {}), "no input value").toBeNull();
    expect(
      pendingEnrichment({ input: { formula: "{{f-q}}" } }, { "f-q": "x" }),
      "no url",
    ).toBeNull();
  });
});

describe("named inputs (multi-placeholder templates)", () => {
  it("fills each placeholder with its own URL-encoded value", () => {
    // The case that made this feature necessary: a path-style API (VIES).
    // One composed {input} would encode the "/" between segments and 404.
    const config = {
      urlTemplate: "https://ec.europa.eu/vies/rest-api/ms/{country}/vat/{vat}",
      inputs: {
        country: { formula: "left({{f-tva}}, 2)" },
        vat: { formula: "mid({{f-tva}}, 3, 20)" },
      },
    };
    const pending = pendingEnrichment(config, { "f-tva": "FR40303265045" });
    expect(pending?.inputs).toEqual({ country: "FR", vat: "40303265045" });
    expect(pending?.url).toBe("https://ec.europa.eu/vies/rest-api/ms/FR/vat/40303265045");
  });

  it("URL-encodes each value independently, and leaves unknown placeholders alone", () => {
    const config = {
      urlTemplate: "https://api.example.com/{a}?b={b}&keep={unset}",
      inputs: { a: { formula: '"x/y"' }, b: { formula: '"c d"' } },
    };
    const pending = pendingEnrichment(config, {});
    expect(pending?.url).toBe("https://api.example.com/x%2Fy?b=c%20d&keep={unset}");
  });

  it("does not fetch while any input is blank — no partial URLs, ever", () => {
    const config = {
      urlTemplate: "https://api.example.com/?lat={lat}&lon={lon}",
      inputs: { lat: { formula: "{{f-lat}}" }, lon: { formula: "{{f-lon}}" } },
    };
    expect(pendingEnrichment(config, { "f-lat": "48.85" })).toBeNull();
    expect(pendingEnrichment(config, { "f-lat": "48.85", "f-lon": "2.35" })).not.toBeNull();
  });

  it("rejects placeholder names that could not appear in a template", () => {
    const config = {
      urlTemplate: "https://api.example.com/?q={input}",
      inputs: { "bad name!": { formula: '"x"' } },
    };
    expect(pendingEnrichment(config, {})).toBeNull();
  });
});

describe("the stored value is machine-shaped", () => {
  it("accepts the platform's own shape and absence", () => {
    expect(field.validate(undefined, {})).toEqual({ ok: true });
    expect(field.validate(null, {})).toEqual({ ok: true });
    expect(
      field.validate(
        {
          value: { lat: 1 },
          input: "paris",
          hash: "abc",
          source: "api.example.com",
          fetchedAt: "2026-01-01T00:00:00Z",
        },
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
    const UTC = { zone: "UTC" };
    expect(
      field.toText!(
        { value: "48.85,2.35", input: "paris", hash: "h", source: "s", fetchedAt: "t" },
        {},
        UTC,
      ),
    ).toBe("48.85,2.35");
    expect(
      field.toText!(
        { value: { lat: 1 }, input: "p", hash: "h", source: "s", fetchedAt: "t" },
        {},
        UTC,
      ),
    ).toBe('{"lat":1}');
    expect(
      field.toText!(
        { value: null, input: "p", hash: "h", source: "s", fetchedAt: "t", error: "HTTP 500" },
        {},
        UTC,
      ),
    ).toBe("error: HTTP 500");
    expect(field.toText!(null, {}, UTC)).toBe("");
  });
});
