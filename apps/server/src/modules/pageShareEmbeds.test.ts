import { describe, expect, it } from "vitest";
import { findEmbeds, publicEmbedTokens } from "./pageShareEmbeds";

const embed = (kind: string, id: string) =>
  `<div data-embed="${kind}" data-embed-id="${id}"></div>`;

describe("findEmbeds", () => {
  it("reads the embeds out of a body", () => {
    const body = `<p>Intro</p>${embed("perspective", "psp_1")}<p>Then</p>${embed("table", "typ_2")}`;
    expect(findEmbeds(body)).toEqual([
      { kind: "perspective", id: "psp_1" },
      { kind: "table", id: "typ_2" },
    ]);
  });

  it("ignores a kind that is not an embed kind", () => {
    // Bodies travel — exported, re-imported, translated, edited by anyone who
    // can write the field — so an unknown kind is untrusted input, not a bug.
    expect(findEmbeds(embed("secrets", "typ_1"))).toEqual([]);
  });

  it("finds nothing in a body with no embeds", () => {
    expect(findEmbeds("<p>Just prose.</p>")).toEqual([]);
  });
});

describe("publicEmbedTokens", () => {
  it("publishes an embedded perspective only when that perspective is itself shared", () => {
    const body = embed("perspective", "psp_shared") + embed("perspective", "psp_private");
    const tokens = publicEmbedTokens(body, new Map([["psp_shared", "tok_abc"]]));
    expect(tokens).toEqual({ "perspective:psp_shared": "tok_abc" });
    // The unshared one is absent rather than present-and-empty: the client
    // renders only what is in the map, so absence is what makes it inert.
    expect(tokens["perspective:psp_private"]).toBeUndefined();
  });

  it("never publishes a table embed, even when the workspace shares other things", () => {
    // A whole table has no filter standing between it and a stranger, which is
    // exactly why perspective shares exist. Publishing a page must not become a
    // second, weaker way to expose one.
    const tokens = publicEmbedTokens(
      embed("table", "typ_customers"),
      new Map([["psp_shared", "tok_abc"]]),
    );
    expect(tokens).toEqual({});
  });

  it("never publishes a dashboard embed", () => {
    const tokens = publicEmbedTokens(embed("dashboard", "dsh_1"), new Map([["dsh_1", "tok_abc"]]));
    expect(tokens).toEqual({});
  });

  it("does not honour a token belonging to a different perspective", () => {
    // The map is keyed by perspective id on purpose: a body naming one
    // perspective must not be served another's grant.
    const tokens = publicEmbedTokens(
      embed("perspective", "psp_wanted"),
      new Map([["psp_other", "tok_other"]]),
    );
    expect(tokens).toEqual({});
  });

  it("grants nothing when the workspace has published nothing", () => {
    const body = embed("perspective", "psp_1") + embed("table", "typ_1");
    expect(publicEmbedTokens(body, new Map())).toEqual({});
  });

  it("never publishes a record embed, the kind M60 P3 added", () => {
    // Added to the closed set for the *authenticated* renderer, where it
    // resolves against the reader's own permissions. Publicly it is inert for
    // the same reason a table is: a single record has no filter standing
    // between it and a stranger. The allowlist here is perspective-only, so
    // this held the moment the kind existed — pinned so it keeps holding.
    const tokens = publicEmbedTokens(
      '<div data-embed="record" data-embed-id="ent_1" data-embed-type="typ_1"></div>',
      new Map([["ent_1", "tok_abc"]]),
    );
    expect(tokens).toEqual({});
  });
});
