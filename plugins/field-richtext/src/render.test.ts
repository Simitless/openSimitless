import { describe, expect, it } from "vitest";
import { RICHTEXT_EMBED_ATTRS, RICHTEXT_TAGS } from "./allowlist";
import { RENDER_CONFIG, sanitizeForRender, URI_PATTERN } from "./render";

/**
 * The render-time pass.
 *
 * What runs here is the half that can be proven without a browser: the URL
 * rule, the allowlist wiring, and the fail-closed branch. DOMPurify itself is
 * not exercised under happy-dom on purpose — happy-dom's `element.attributes`
 * is not an instance of its own `NamedNodeMap`, so DOMPurify's anti-clobbering
 * check treats every element as hostile and the output is nonsense in both
 * directions (it strips `<p>` and keeps `<img onerror>`). A test there would
 * prove only happy-dom's gap. The same config was run in Chromium when this
 * landed; the public-page e2e specs render through it on every run.
 */

describe("the URL rule", () => {
  it("accepts our schemes and relative links", () => {
    for (const url of [
      "https://example.com",
      "http://example.com/a?b#c",
      "mailto:a@example.com",
      "/p/page/abc",
      "#section",
      "page.html",
      "?q=1",
    ])
      expect(URI_PATTERN.test(url), url).toBe(true);
  });

  it("refuses every other scheme, however it is spelt", () => {
    for (const url of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,<script>1</script>",
      "vbscript:msgbox",
      "file:///etc/passwd",
    ])
      expect(URI_PATTERN.test(url), url).toBe(false);
  });
});

describe("the allowlist", () => {
  it("is the server's, not a copy of it", () => {
    // The point of `allowlist.ts`: the render pass keeps exactly what the
    // write pass keeps, so a tag the server allows is not deleted at render.
    expect(RENDER_CONFIG.ALLOWED_TAGS).toBe(RICHTEXT_TAGS);
    for (const attr of RICHTEXT_EMBED_ATTRS) expect(RENDER_CONFIG.ALLOWED_ATTR).toContain(attr);
    expect(RENDER_CONFIG.ALLOW_DATA_ATTR).toBe(false);
  });
});

describe("with no DOM to sanitise in", () => {
  it("shows markup as text instead of passing it through", () => {
    // This file runs in Node, where DOMPurify reports itself unsupported and
    // its own `sanitize` would hand the input back untouched.
    const out = sanitizeForRender(`<img src=x onerror="window.pwned=1"><p>a & b</p>`);
    expect(out).not.toContain("<");
    expect(out).toBe('&lt;img src=x onerror="window.pwned=1"&gt;&lt;p&gt;a &amp; b&lt;/p&gt;');
  });
});
