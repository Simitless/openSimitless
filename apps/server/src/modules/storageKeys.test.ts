import { describe, expect, it } from "vitest";
import {
  buildStorageKey,
  fileUrlsIn,
  standardiseFileName,
  storageKeyOf,
  storageKeyPartsOf,
} from "./storageKeys";

/**
 * This is the one function in the orphan sweep that can destroy data, so it
 * is pinned hard: every case that must parse, and — more importantly — every
 * case that must NOT. Refusing to parse costs an orphaned file; guessing
 * wrong deletes somebody else's.
 */
describe("storageKeyPartsOf", () => {
  it("reads the local driver's URL", () => {
    expect(storageKeyPartsOf("/files/ws_1/app_1/typ_1/abc.png")).toEqual({
      workspaceId: "ws_1",
      scope: ["app_1", "typ_1"],
      fileName: "abc.png",
    });
  });

  it("reads the S3 driver's presign-redirect URL", () => {
    expect(storageKeyPartsOf("/api/workspaces/ws_1/files/app_1/typ_1/abc.png")).toEqual({
      workspaceId: "ws_1",
      scope: ["app_1", "typ_1"],
      fileName: "abc.png",
    });
  });

  it("reads the shallower shapes: an app's asset, and a workspace's", () => {
    expect(storageKeyPartsOf("/files/ws_1/app_1/icon.png")?.scope).toEqual(["app_1"]);
    expect(storageKeyPartsOf("/files/ws_1/icon.png")?.scope).toEqual([]);
  });

  it("still reads the flat shape written before files were foldered", () => {
    // These URLs are in live records. Nothing writes the shape any more, but
    // it must keep resolving — and keep being deletable.
    expect(storageKeyOf("/files/ws_1/9f2a-scan.pdf")).toBe("ws_1/9f2a-scan.pdf");
  });

  it("refuses a key deeper than the shape we write", () => {
    expect(storageKeyPartsOf("/files/ws_1/app_1/typ_1/sub/abc.png")).toBeNull();
  });

  it("decodes a percent-encoded file name", () => {
    // The S3 route encodes the name on the way out.
    expect(storageKeyPartsOf("/api/workspaces/ws_1/files/a%2Db.png")?.fileName).toBe("a-b.png");
  });

  it("builds the key both drivers store under", () => {
    expect(storageKeyOf("/files/ws_1/app_1/typ_1/abc.png")).toBe("ws_1/app_1/typ_1/abc.png");
    expect(storageKeyOf("/api/workspaces/ws_1/files/app_1/typ_1/abc.png")).toBe(
      "ws_1/app_1/typ_1/abc.png",
    );
  });

  it("refuses a traversal segment, before and after decoding", () => {
    // `%2e%2e` passes any pattern written against the raw string and IS `..`
    // by the time it reaches a filesystem, so the check runs after decoding.
    for (const url of [
      "/files/ws_1/../secrets",
      "/files/../etc/passwd",
      "/files/ws_1/%2e%2e",
      "/files/ws_1/app_1/%2e%2e/abc.png",
      "/api/workspaces/ws_1/files/%2e%2e%2fother",
      "/api/workspaces/%2e%2e/files/a.png",
    ]) {
      expect(storageKeyPartsOf(url), `${url} must not parse`).toBeNull();
    }
  });

  it("refuses an encoded separator rather than inventing a folder", () => {
    // Decoding happens per segment, so `%2f` is a character in a name — and
    // no name we write contains one.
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

describe("standardiseFileName", () => {
  it("keeps the name readable and adds a suffix that makes it unique", () => {
    expect(standardiseFileName("Invoice Scan.PDF", "3f9a2b1c")).toBe("invoice-scan-3f9a2b1c.pdf");
  });

  it("folds accents rather than dropping them", () => {
    // `r-sum-final` would be worse than useless in a bucket listing, which is
    // the entire reason the original name is kept at all.
    expect(standardiseFileName("Résumé final.pdf", "aaaaaaaa")).toBe("resume-final-aaaaaaaa.pdf");
  });

  it("collapses everything a file system or a URL would rather not carry", () => {
    expect(standardiseFileName("Facture n°3 (final) — v2.pdf", "bbbbbbbb")).toBe(
      "facture-n-3-final-v2-bbbbbbbb.pdf",
    );
  });

  it("falls back to a name when nothing survives folding", () => {
    expect(standardiseFileName("报告.pdf", "cccccccc")).toBe("file-cccccccc.pdf");
    expect(standardiseFileName("", "dddddddd")).toBe("file-dddddddd");
  });

  it("treats a leading dot as a dotfile, not an extension", () => {
    expect(standardiseFileName(".gitignore", "eeeeeeee")).toBe("gitignore-eeeeeeee");
  });

  it("keeps a name a path segment can hold", () => {
    const long = `${"a".repeat(400)}.pdf`;
    expect(standardiseFileName(long, "ffffffff")).toBe(`${"a".repeat(80)}-ffffffff.pdf`);
  });

  it("is a segment the parser accepts, for any input", () => {
    // The loop that closes the circle: whatever a user names a file, the key
    // built from it must be one `storageKeyPartsOf` will read back — or the
    // object could never be deleted.
    for (const name of ["a b.png", "../../etc/passwd", "%2e%2e.png", "n°3.pdf", "☃.jpg", ""]) {
      const key = buildStorageKey({ workspaceId: "ws_1", appId: "app_1" }, name);
      expect(storageKeyOf(`/files/${key}`), `${name} → ${key}`).toBe(key);
    }
  });

  it("mints a different key for the same name twice", () => {
    const scope = { workspaceId: "ws_1", appId: "app_1", typeId: "typ_1" };
    expect(buildStorageKey(scope, "scan.pdf")).not.toBe(buildStorageKey(scope, "scan.pdf"));
  });
});

describe("buildStorageKey", () => {
  it("goes as deep as the caller can say where the file belongs", () => {
    expect(
      buildStorageKey(
        { workspaceId: "ws_1", appId: "app_1", typeId: "typ_1" },
        "a.png",
        "1234abcd",
      ),
    ).toBe("ws_1/app_1/typ_1/a-1234abcd.png");
    expect(buildStorageKey({ workspaceId: "ws_1", appId: "app_1" }, "a.png", "1234abcd")).toBe(
      "ws_1/app_1/a-1234abcd.png",
    );
    expect(buildStorageKey({ workspaceId: "ws_1" }, "a.png", "1234abcd")).toBe(
      "ws_1/a-1234abcd.png",
    );
  });

  it("drops a table with no app rather than writing a path nobody can purge", () => {
    expect(buildStorageKey({ workspaceId: "ws_1", typeId: "typ_1" }, "a.png", "1234abcd")).toBe(
      "ws_1/a-1234abcd.png",
    );
  });

  it("refuses to let an id from a request become a path", () => {
    // These arrive as route params. A `/` or a `..` here is the whole attack.
    expect(buildStorageKey({ workspaceId: "ws_1", appId: "../.." }, "a.png", "1234abcd")).toBe(
      "ws_1/a-1234abcd.png",
    );
    expect(
      buildStorageKey({ workspaceId: "ws_1", appId: "app_1", typeId: "a/b" }, "a.png", "1234abcd"),
    ).toBe("ws_1/app_1/a-1234abcd.png");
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
