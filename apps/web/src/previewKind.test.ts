import { describe, expect, it } from "vitest";
import { previewKindOf } from "./previewKind";
import { fitWithin } from "./imageTools";

describe("previewKindOf (B13 file preview)", () => {
  it("prefers the mime type, falls back to the extension", () => {
    expect(previewKindOf({ name: "x", mime: "image/png" })).toBe("image");
    expect(previewKindOf({ name: "report.pdf" })).toBe("pdf");
    expect(previewKindOf({ name: "song.mp3" })).toBe("audio");
    expect(previewKindOf({ name: "clip.webm" })).toBe("video");
    expect(previewKindOf({ name: "photo.JPG" })).toBe("image");
  });

  it("routes office documents to the embed viewer", () => {
    for (const name of ["a.docx", "b.xlsx", "c.pptx", "d.odt"]) {
      expect(previewKindOf({ name })).toBe("office");
    }
  });

  it("everything else gets the download card", () => {
    expect(previewKindOf({ name: "archive.zip" })).toBe("other");
    expect(previewKindOf({ name: "noextension" })).toBe("other");
  });
});

describe("fitWithin (legacy fileTools resize math)", () => {
  it("keeps small images untouched and scales large ones proportionally", () => {
    expect(fitWithin(800, 600, 2500, 1600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(5000, 3200, 2500, 1600)).toEqual({ width: 2500, height: 1600 });
    // Landscape bound by width, portrait by height.
    expect(fitWithin(5000, 1000, 2500, 1600)).toEqual({ width: 2500, height: 500 });
    expect(fitWithin(1000, 3200, 2500, 1600)).toEqual({ width: 500, height: 1600 });
  });

  it("never collapses to zero", () => {
    expect(fitWithin(10000, 1, 320, 320).height).toBeGreaterThanOrEqual(1);
  });
});
