import { describe, expect, it } from "vitest";
import { sameStored } from "./sameStored";

describe("sameStored", () => {
  it("sees through the ways one document can be spelled", () => {
    expect(sameStored("<p>agenda<br></p>", "<p>agenda<br /></p>")).toBe(true);
    expect(sameStored('<a href="https://x.test">x</a>', "<a href='https://x.test'>x</a>")).toBe(
      true,
    );
    expect(sameStored("<p>caf&eacute;</p>", "<p>café</p>")).toBe(true);
    expect(sameStored(" <p>agenda</p>\n", "<p>agenda</p>")).toBe(true);
  });

  it("sees a document that is behind", () => {
    expect(sameStored("<p>agenda</p>", "<p>agenda — typed and gone</p>")).toBe(false);
    expect(sameStored("<p>agenda</p>", "<p><strong>agenda</strong></p>")).toBe(false);
  });

  it("treats every way of being empty as empty", () => {
    expect(sameStored(undefined, null)).toBe(true);
    expect(sameStored("", null)).toBe(true);
    expect(sameStored(null, "<p>something</p>")).toBe(false);
  });

  it("compares anything that is not markup as data", () => {
    expect(sameStored(3, 3)).toBe(true);
    expect(sameStored(["a", "b"], ["a", "b"])).toBe(true);
    expect(sameStored(["a", "b"], ["b", "a"])).toBe(false);
    expect(sameStored("plain", "plain ")).toBe(true);
  });
});
