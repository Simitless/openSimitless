import { describe, expect, it } from "vitest";
import { consumeLocalePrefix, hreflangEntries } from "./seo";

describe("locale URL prefix (B25)", () => {
  it("consumes a known locale ahead of a public prefix", () => {
    expect(consumeLocalePrefix("/fr/p/abc123")).toEqual({ locale: "fr", path: "/p/abc123" });
    expect(consumeLocalePrefix("/gd/open/ws-1/app-2")).toEqual({
      locale: "gd",
      path: "/open/ws-1/app-2",
    });
    expect(consumeLocalePrefix("/sv/welcome")).toEqual({ locale: "sv", path: "/welcome" });
  });

  it("leaves locale-less and private paths untouched", () => {
    expect(consumeLocalePrefix("/p/abc123")).toEqual({ locale: null, path: "/p/abc123" });
    expect(consumeLocalePrefix("/w/my-workspace/app")).toEqual({
      locale: null,
      path: "/w/my-workspace/app",
    });
    // A locale prefix is only honoured on public surfaces.
    expect(consumeLocalePrefix("/fr/w/my-workspace")).toEqual({
      locale: null,
      path: "/fr/w/my-workspace",
    });
    // Unknown "locale" is just a path segment.
    expect(consumeLocalePrefix("/xx/welcome")).toEqual({ locale: null, path: "/xx/welcome" });
    expect(consumeLocalePrefix("/welcome")).toEqual({ locale: null, path: "/welcome" });
  });

  it("hreflang lists every locale plus locale-less x-default", () => {
    const entries = hreflangEntries("https://x.test", "/p/tok");
    expect(entries.some((e) => e.lang === "fr" && e.href === "https://x.test/fr/p/tok")).toBe(true);
    expect(entries.at(-1)).toEqual({ lang: "x-default", href: "https://x.test/p/tok" });
    expect(entries.length).toBe(13);
  });
});
