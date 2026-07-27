import { describe, expect, it } from "vitest";
import { effectiveContentLang } from "./contentLang";

describe("effectiveContentLang (M58 P2)", () => {
  const langs = ["fr", "de"];

  it("no declared languages → always default", () => {
    expect(effectiveContentLang("fr", "fr", "fr", [])).toBeNull();
    expect(effectiveContentLang(null, null, "en", undefined)).toBeNull();
  });

  it("explicit choice wins, empty string means app default", () => {
    expect(effectiveContentLang(null, "de", "fr", langs)).toBe("de");
    expect(effectiveContentLang("fr", "", "fr", langs)).toBeNull();
  });

  it("URL ?lang= applies when no in-page choice was made", () => {
    expect(effectiveContentLang("fr", null, "en", langs)).toBe("fr");
    expect(effectiveContentLang("xx", null, "en", langs)).toBeNull();
  });

  it("falls back to the UI language only when declared", () => {
    expect(effectiveContentLang(null, null, "de", langs)).toBe("de");
    expect(effectiveContentLang(null, null, "sv", langs)).toBeNull();
  });
});
