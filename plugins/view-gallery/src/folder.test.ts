import { describe, expect, it } from "vitest";
import { fileFields, fileGlyph, pickFileField } from "./folder";

const field = (id: string, kind: string, name = id) => ({ id, kind, name, config: {} });

describe("fileFields", () => {
  it("finds every kind @simitless/field-files registers", () => {
    const fields = [
      field("a", "text"),
      field("b", "image"),
      field("c", "file"),
      field("d", "audio"),
      field("e", "video"),
      field("f", "number"),
    ];
    expect(fileFields(fields).map((one) => one.id)).toEqual(["b", "c", "d", "e"]);
  });
});

describe("pickFileField", () => {
  const fields = [field("title", "text"), field("doc", "file"), field("pic", "image")];

  it("takes the configured field", () => {
    expect(pickFileField(fields, { fileFieldId: "pic" })?.id).toBe("pic");
  });

  it("falls back to the first file field so the view works unconfigured", () => {
    // Legacy used `type.auto.file` for exactly this reason: a folder view that
    // shows nothing until somebody configures it is not a folder view.
    expect(pickFileField(fields, {})?.id).toBe("doc");
  });

  it("falls back rather than showing nothing when the configured field is gone", () => {
    // A field can be deleted after the perspective was saved; the stale id must
    // not blank the whole wall.
    expect(pickFileField(fields, { fileFieldId: "deleted" })?.id).toBe("doc");
  });

  it("has nothing to pick on a table with no file field", () => {
    expect(pickFileField([field("title", "text")], {})).toBeUndefined();
  });
});

describe("fileGlyph", () => {
  it("recognises formats by extension", () => {
    expect(fileGlyph({ name: "report.pdf" })).toBe("📕");
    expect(fileGlyph({ name: "budget.xlsx" })).toBe("📗");
    expect(fileGlyph({ name: "deck.pptx" })).toBe("📙");
    expect(fileGlyph({ name: "backup.zip" })).toBe("🗜️");
  });

  it("is case-insensitive about the extension", () => {
    expect(fileGlyph({ name: "SCAN.PDF" })).toBe("📕");
  });

  it("prefers the extension over the MIME type", () => {
    // Browsers hand back `application/octet-stream` for precisely the formats
    // somebody most wants to recognise at a glance, so the name wins.
    expect(fileGlyph({ name: "report.pdf", mime: "application/octet-stream" })).toBe("📕");
  });

  it("falls back to the MIME type when the name says nothing", () => {
    expect(fileGlyph({ name: "download", mime: "audio/mpeg" })).toBe("🎵");
    expect(fileGlyph({ name: "download", mime: "video/mp4" })).toBe("🎬");
    expect(fileGlyph({ name: "download", mime: "text/plain" })).toBe("📄");
  });

  it("has a glyph for something it has never seen", () => {
    // Every tile needs *a* picture; an unknown format is still a file.
    expect(fileGlyph({ name: "thing.qqq" })).toBe("📎");
    expect(fileGlyph({ name: "noextension" })).toBe("📎");
  });
});
