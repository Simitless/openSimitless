import { describe, expect, it } from "vitest";
import { previewHtml } from "./preview";

const ID = "typ_01j0000000000000000000000a";
const embed = (kind: string) => `<div data-embed="${kind}" data-embed-id="${ID}"></div>`;

describe("previewHtml", () => {
  it("names each embed, so a page of them does not preview as blank", () => {
    expect(previewHtml(`<p>Q3</p>${embed("table")}`)).toBe("<p>Q3</p><em>▦ table</em>");
    expect(previewHtml(embed("perspective"))).toBe("<em>◫ view</em>");
    expect(previewHtml(embed("dashboard"))).toBe("<em>📊 dashboard</em>");
  });

  it("leaves ordinary prose exactly as it was", () => {
    const html = "<p>Nothing <strong>embedded</strong> here.</p>";
    expect(previewHtml(html)).toBe(html);
  });

  it("emits nothing for a kind it does not know, rather than echoing it", () => {
    // The substitution must never put part of its input back into HTML it
    // hands to dangerouslySetInnerHTML — even though the sanitiser makes an
    // unknown kind unreachable, this is the property that keeps that true if
    // the two files ever drift.
    expect(previewHtml(embed("record"))).toBe("");
    expect(previewHtml(embed("page"))).toBe("");
  });
});
