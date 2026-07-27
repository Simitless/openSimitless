import { describe, expect, it } from "vitest";
import { normalizePreviewDetail } from "./FilePreview";

describe("preview detail normalisation (B13 P2)", () => {
  it("bare single file → one-item session", () => {
    expect(normalizePreviewDetail({ url: "/a.png", name: "a" })).toEqual({
      files: [{ url: "/a.png", name: "a" }],
      index: 0,
    });
  });

  it("gallery + index navigates the set, index clamped", () => {
    const gallery = [
      { url: "/1.png", name: "1" },
      { url: "/2.png", name: "2" },
    ];
    expect(normalizePreviewDetail({ ...gallery[1], gallery, index: 1 })).toEqual({
      files: gallery,
      index: 1,
    });
    expect(normalizePreviewDetail({ ...gallery[0], gallery, index: 99 })?.index).toBe(1);
  });

  it("garbage in the gallery is filtered; empty gallery falls back to single", () => {
    const normalized = normalizePreviewDetail({
      url: "/a.png",
      name: "a",
      gallery: [{ nope: true }, { url: "/b.png", name: "b" }],
      index: 0,
    });
    expect(normalized?.files).toEqual([{ url: "/b.png", name: "b" }]);
    expect(normalizePreviewDetail({ url: "/a.png", name: "a", gallery: [] })).toEqual({
      files: [{ url: "/a.png", name: "a" }],
      index: 0,
    });
  });

  it("rejects details without a url", () => {
    expect(normalizePreviewDetail(null)).toBeNull();
    expect(normalizePreviewDetail({ name: "x" })).toBeNull();
  });
});
