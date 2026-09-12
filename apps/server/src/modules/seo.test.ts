import { describe, expect, it } from "vitest";
import { metaPage, SITE_LOCALES, sitemapXml } from "./seo";

describe("seo builders (B25)", () => {
  // The title is an app's, a view's or a table's name — chosen by a maker,
  // rendered to whoever opens a public link. It reaches this page four times,
  // and the JSON-LD block is the one where escaping the angle bracket is not
  // enough on its own: `JSON.stringify` used to hand `</script>` straight
  // through, ending the element and turning the rest into markup.
  it("a hostile name cannot leave the element it was put in", () => {
    const html = metaPage({
      origin: "https://x.test",
      path: "/p/tok",
      title: "</script><img src=x onerror=alert(1)>",
      description: "</script><svg onload=alert(2)>",
    });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<svg");
    // One script element, opened and closed where this file put it.
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });

  it("canonical always points at an explicit-locale variant", () => {
    const localeLess = metaPage({
      origin: "https://x.test",
      path: "/open/ws/app",
      title: "Inventory",
    });
    expect(localeLess).toContain('<link rel="canonical" href="https://x.test/en/open/ws/app">');
    const french = metaPage({
      origin: "https://x.test",
      path: "/open/ws/app",
      locale: "fr",
      title: "Inventaire",
    });
    expect(french).toContain('<link rel="canonical" href="https://x.test/fr/open/ws/app">');
    expect(french).toContain('<html lang="fr">');
  });

  it("emits hreflang for every locale plus x-default (locale-less)", () => {
    const html = metaPage({ origin: "https://x.test", path: "/welcome", title: "Simitless" });
    for (const lang of SITE_LOCALES)
      expect(html).toContain(`hreflang="${lang}" href="https://x.test/${lang}/welcome"`);
    expect(html).toContain('hreflang="x-default" href="https://x.test/welcome"');
  });

  it("restricts to content languages when provided, escapes title into og tags", () => {
    const html = metaPage({
      origin: "https://x.test",
      path: "/open/w/a",
      title: `A "quoted" <app>`,
      locales: ["fr", "de"],
    });
    expect(html).toContain('<link rel="canonical" href="https://x.test/fr/open/w/a">');
    expect(html).not.toContain('hreflang="en"');
    expect(html).toContain('<meta property="og:title" content="A &quot;quoted&quot; &lt;app&gt;">');
  });

  it("sitemap lists one url per language with alternates", () => {
    const xml = sitemapXml("https://x.test", [
      { loc: "https://x.test/open/w/a", locales: ["en", "fr"], lastmod: new Date("2026-07-01") },
    ]);
    expect(xml).toContain("<loc>https://x.test/en/open/w/a</loc>");
    expect(xml).toContain("<loc>https://x.test/fr/open/w/a</loc>");
    expect(xml).toContain('hreflang="x-default" href="https://x.test/open/w/a"');
    expect(xml).toContain("<lastmod>2026-07-01T00:00:00.000Z</lastmod>");
  });
});
