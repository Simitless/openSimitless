import { describe, expect, it } from "vitest";
import { embedSrc, splitPageBody } from "./publishedPage";

const embed = (kind: string, id: string) =>
  `<div data-embed="${kind}" data-embed-id="${id}"></div>`;

describe("splitPageBody", () => {
  it("returns the whole body as prose when there are no embeds", () => {
    expect(splitPageBody("<p>Hello</p>")).toEqual([{ kind: "html", html: "<p>Hello</p>" }]);
  });

  it("is empty for an empty body", () => {
    expect(splitPageBody("")).toEqual([]);
  });

  it("splits prose around an embed, in document order", () => {
    const body = `<p>Before</p>${embed("perspective", "psp_1")}<p>After</p>`;
    expect(splitPageBody(body)).toEqual([
      { kind: "html", html: "<p>Before</p>" },
      { kind: "embed", embed: "perspective", id: "psp_1" },
      { kind: "html", html: "<p>After</p>" },
    ]);
  });

  it("handles an embed at either end without emitting empty prose", () => {
    expect(splitPageBody(embed("perspective", "psp_1"))).toEqual([
      { kind: "embed", embed: "perspective", id: "psp_1" },
    ]);
    expect(splitPageBody(`${embed("perspective", "a")}${embed("perspective", "b")}`)).toEqual([
      { kind: "embed", embed: "perspective", id: "a" },
      { kind: "embed", embed: "perspective", id: "b" },
    ]);
  });

  it("leaves a div that is not an embed as prose", () => {
    // Bodies travel — exported, re-imported, edited by anyone who can write
    // the field. An unrecognised div is the empty div it is, never an embed.
    const body = `<div class="note"></div>${embed("secrets", "typ_1")}`;
    expect(splitPageBody(body)).toEqual([{ kind: "html", html: body }]);
  });

  it("leaves an embed div with no id as prose", () => {
    const body = '<div data-embed="perspective" data-embed-id=""></div>';
    expect(splitPageBody(body)).toEqual([{ kind: "html", html: body }]);
  });

  it("tolerates the attribute order and quoting a sanitiser may produce", () => {
    const body = `<div data-embed='table' class="x" data-embed-id='typ_9'></div>`;
    expect(splitPageBody(body)).toEqual([{ kind: "embed", embed: "table", id: "typ_9" }]);
  });

  it("does not swallow prose between two embeds", () => {
    const body = `${embed("perspective", "a")}<p>mid</p>${embed("perspective", "b")}`;
    expect(splitPageBody(body).map((segment) => segment.kind)).toEqual(["embed", "html", "embed"]);
  });
});

describe("embedSrc", () => {
  it("points at the perspective's own public share, in embed mode", () => {
    expect(
      embedSrc({ "perspective:psp_1": "tok_abc" }, { embed: "perspective", id: "psp_1" }),
    ).toBe("/p/tok_abc?embed=1");
  });

  it("draws nothing when the workspace never published that embed", () => {
    // The server only hands over tokens for things published in their own
    // right. No token is the whole mechanism: the embed renders as nothing.
    expect(embedSrc({}, { embed: "perspective", id: "psp_1" })).toBeNull();
    expect(embedSrc(undefined, { embed: "perspective", id: "psp_1" })).toBeNull();
    expect(
      embedSrc({ "perspective:other": "tok" }, { embed: "perspective", id: "psp_1" }),
    ).toBeNull();
  });

  it("escapes the token rather than pasting it into a URL", () => {
    expect(embedSrc({ "table:t": "a/b?c" }, { embed: "table", id: "t" })).toBe(
      "/p/a%2Fb%3Fc?embed=1",
    );
  });
});
