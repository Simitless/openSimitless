import { describe, expect, it } from "vitest";
import { fileUrlsIn, storageKeyOf, storageKeyPartsOf } from "./storageKeys";

/**
 * This is the one function in the orphan sweep that can destroy data, so it
 * is pinned hard: every case that must parse, and — more importantly — every
 * case that must NOT. Refusing to parse costs an orphaned file; guessing
 * wrong deletes somebody else's.
 */
describe("storageKeyPartsOf", () => {
  it("reads the local driver's URL", () => {
    expect(storageKeyPartsOf("/files/ws_1/abc.png")).toEqual({
      workspaceId: "ws_1",
      fileName: "abc.png",
    });
  });

  it("reads the S3 driver's presign-redirect URL", () => {
    expect(storageKeyPartsOf("/api/workspaces/ws_1/files/abc.png")).toEqual({
      workspaceId: "ws_1",
      fileName: "abc.png",
    });
  });

  it("decodes a percent-encoded file name", () => {
    // The S3 route encodes the name on the way out.
    expect(storageKeyPartsOf("/api/workspaces/ws_1/files/a%2Db.png")?.fileName).toBe("a-b.png");
  });

  it("builds the key both drivers store under", () => {
    expect(storageKeyOf("/files/ws_1/abc.png")).toBe("ws_1/abc.png");
    expect(storageKeyOf("/api/workspaces/ws_1/files/abc.png")).toBe("ws_1/abc.png");
  });

  it("refuses a traversal segment, before and after decoding", () => {
    // `%2e%2e` passes any pattern written against the raw string and IS `..`
    // by the time it reaches a filesystem, so the check runs after decoding.
    for (const url of [
      "/files/ws_1/../secrets",
      "/files/../etc/passwd",
      "/files/ws_1/%2e%2e",
      "/api/workspaces/ws_1/files/%2e%2e%2fother",
      "/api/workspaces/%2e%2e/files/a.png",
    ]) {
      expect(storageKeyPartsOf(url), `${url} must not parse`).toBeNull();
    }
  });

  it("refuses a name that is not a single segment", () => {
    expect(storageKeyPartsOf("/files/ws_1/nested/abc.png")).toBeNull();
    expect(storageKeyPartsOf("/api/workspaces/ws_1/files/a%2Fb.png")).toBeNull();
  });

  it("refuses anything that is not one of the two shapes we write", () => {
    for (const url of [
      "https://example.com/files/ws_1/abc.png",
      "//evil.example/files/ws_1/abc.png",
      "/files/ws_1/abc.png?x=1",
      "/files/ws_1/abc.png#frag",
      "/files/ws_1",
      "/files//abc.png",
      "/api/workspaces/ws_1/entries/abc",
      "/uploads/ws_1/abc.png",
      "",
      "   ",
    ]) {
      expect(storageKeyPartsOf(url), `${url} must not parse`).toBeNull();
    }
  });

  it("refuses a non-string", () => {
    for (const value of [null, undefined, 7, {}, [], { url: "/files/ws_1/a.png" }]) {
      expect(storageKeyPartsOf(value)).toBeNull();
    }
  });

  it("refuses a malformed percent escape rather than throwing", () => {
    expect(storageKeyPartsOf("/files/ws_1/%E0%A4%A")).toBeNull();
  });
});

describe("fileUrlsIn", () => {
  const upload = (name: string) => ({
    url: `/files/ws_1/${name}`,
    name,
    size: 1,
    mime: "image/png",
  });

  it("finds a single file value", () => {
    expect([...fileUrlsIn(upload("a.png"))]).toEqual(["/files/ws_1/a.png"]);
  });

  it("finds every file in a multi-file value", () => {
    expect([...fileUrlsIn([upload("a.png"), upload("b.png")])]).toEqual([
      "/files/ws_1/a.png",
      "/files/ws_1/b.png",
    ]);
  });

  it("finds the thumbnail beside the file", () => {
    // B13 uploads a thumbnail alongside images; it is a second object, and
    // leaving it behind would leak one file per image deleted.
    const withThumb = { ...upload("a.png"), thumb: { url: "/files/ws_1/a-thumb.png" } };
    expect([...fileUrlsIn(withThumb)].sort()).toEqual([
      "/files/ws_1/a-thumb.png",
      "/files/ws_1/a.png",
    ]);
  });

  it("walks a whole record's data", () => {
    const data = { f1: "just text", f2: upload("a.png"), f3: [upload("b.png")], f4: 7 };
    expect([...fileUrlsIn(data)].sort()).toEqual(["/files/ws_1/a.png", "/files/ws_1/b.png"]);
  });

  it("ignores a URL that is not one of ours", () => {
    // A `url` field holding an external link must never be mistaken for an
    // upload — deleting is not a thing to do on a guess.
    expect([...fileUrlsIn({ url: "https://example.com/logo.png" })]).toEqual([]);
    expect([...fileUrlsIn({ url: "/files/../etc/passwd" })]).toEqual([]);
  });

  it("de-duplicates the same file referenced twice", () => {
    expect([...fileUrlsIn([upload("a.png"), upload("a.png")])]).toEqual(["/files/ws_1/a.png"]);
  });

  it("is empty for values that hold no files", () => {
    for (const value of [null, undefined, 7, "text", [], {}]) {
      expect([...fileUrlsIn(value)]).toEqual([]);
    }
  });
});
