import { describe, expect, it } from "vitest";
import { findEmbeds, publicEmbedTokens } from "./pageShareEmbeds";

const PSP_SHARED = "psp_01kym9wg83ewntrgwz5vhydrf1";
const PSP_PRIVATE = "psp_01kym9wg83ewntrgwz5vhydrf2";
const PSP_OTHER = "psp_01kym9wg83ewntrgwz5vhydrf3";
const TYP = "typ_01kym9wg83ewntrgwz5vhydrf4";
const TYP_2 = "typ_01kym9wg83ewntrgwz5vhydrf5";
const DSH = "dsh_01kym9wg83ewntrgwz5vhydrf6";
const REC = "rec_01kym9wg83ewntrgwz5vhydrf7";

const embed = (kind: string, id: string) =>
  `<div data-embed="${kind}" data-embed-id="${id}"></div>`;

describe("findEmbeds", () => {
  it("reads the embeds out of a body", () => {
    const body = `<p>Intro</p>${embed("perspective", PSP_SHARED)}<p>Then</p>${embed("table", TYP)}`;
    expect(findEmbeds(body)).toEqual([
      { kind: "perspective", id: PSP_SHARED },
      { kind: "table", id: TYP },
    ]);
  });

  it("ignores a kind that is not an embed kind", () => {
    // Bodies travel — exported, re-imported, translated, edited by anyone who
    // can write the field — so an unknown kind is untrusted input, not a bug.
    expect(findEmbeds(embed("secrets", TYP))).toEqual([]);
  });

  it("finds nothing in a body with no embeds", () => {
    expect(findEmbeds("<p>Just prose.</p>")).toEqual([]);
  });
});

describe("publicEmbedTokens", () => {
  it("publishes an embedded perspective only when that perspective is itself shared", () => {
    const body = embed("perspective", PSP_SHARED) + embed("perspective", PSP_PRIVATE);
    const tokens = publicEmbedTokens(body, new Map([[PSP_SHARED, "tok_abc"]]));
    expect(tokens).toEqual({ [`perspective:${PSP_SHARED}`]: "tok_abc" });
    // The unshared one is absent rather than present-and-empty: the client
    // renders only what is in the map, so absence is what makes it inert.
    expect(tokens[`perspective:${PSP_PRIVATE}`]).toBeUndefined();
  });

  it("never publishes a table embed, even when the workspace shares other things", () => {
    // A whole table has no filter standing between it and a stranger, which is
    // exactly why perspective shares exist. Publishing a page must not become a
    // second, weaker way to expose one.
    const tokens = publicEmbedTokens(embed("table", TYP_2), new Map([[PSP_SHARED, "tok_abc"]]));
    expect(tokens).toEqual({});
  });

  it("never publishes a dashboard embed", () => {
    const tokens = publicEmbedTokens(embed("dashboard", DSH), new Map([[DSH, "tok_abc"]]));
    expect(tokens).toEqual({});
  });

  it("does not honour a token belonging to a different perspective", () => {
    // The map is keyed by perspective id on purpose: a body naming one
    // perspective must not be served another's grant.
    const tokens = publicEmbedTokens(
      embed("perspective", PSP_SHARED),
      new Map([[PSP_OTHER, "tok_other"]]),
    );
    expect(tokens).toEqual({});
  });

  it("grants nothing when the workspace has published nothing", () => {
    const body = embed("perspective", PSP_SHARED) + embed("table", TYP);
    expect(publicEmbedTokens(body, new Map())).toEqual({});
  });

  it("never publishes a record embed, the kind M60 P3 added", () => {
    // Added to the closed set for the *authenticated* renderer, where it
    // resolves against the reader's own permissions. Publicly it is inert for
    // the same reason a table is: a single record has no filter standing
    // between it and a stranger. The allowlist here is perspective-only, so
    // this held the moment the kind existed — pinned so it keeps holding.
    const tokens = publicEmbedTokens(
      `<div data-embed="record" data-embed-id="${REC}" data-embed-type="${TYP}"></div>`,
      new Map([[REC, "tok_abc"]]),
    );
    expect(tokens).toEqual({});
  });
});
