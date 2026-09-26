import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  htmlPage,
  PLATFORM_PAGE_CSP,
  safeUrl,
  scriptJson,
  TENANT_DOCUMENT_CSP,
} from "./html";

describe("the HTML the server writes itself", () => {
  it("escapes the five characters that change what markup means", () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;",
    );
  });

  it("leaves ordinary text alone", () => {
    expect(escapeHtml("Facture n° 14 — Ötzi")).toBe("Facture n° 14 — Ötzi");
  });

  it("closes the script element a bare JSON.stringify would leave open", () => {
    const hostile = "</script><img src=x onerror=alert(1)>";
    expect(JSON.stringify({ name: hostile })).toContain("</script>");
    expect(scriptJson({ name: hostile })).not.toContain("</script>");
    expect(scriptJson({ name: hostile })).not.toContain("<");
  });

  it("stays the same JSON a parser reads back", () => {
    const value = { name: "<b>bold</b>", nested: { url: "https://x/?a=1&b=<2>" } };
    expect(JSON.parse(scriptJson(value))).toEqual(value);
  });

  it("escapes the comment opener too, which also reshapes a script element", () => {
    expect(scriptJson({ name: "<!--" })).not.toContain("<!--");
  });
});

describe("a page the server writes", () => {
  const headersOf = (csp: string) => {
    const set: Record<string, string> = {};
    htmlPage({ header: (name, value) => (set[name.toLowerCase()] = value) }, csp);
    return set;
  };

  it("says what it is, forbids sniffing, and carries its policy", () => {
    const headers = headersOf(PLATFORM_PAGE_CSP);
    expect(headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toBe(PLATFORM_PAGE_CSP);
  });

  it("runs no script in a tenant's document, whatever its markup says", () => {
    const directives = TENANT_DOCUMENT_CSP.split("; ");
    const sandbox = directives.find((directive) => directive.startsWith("sandbox"));
    // `allow-scripts` is the one flag that must never appear: with it,
    // `allow-same-origin` would hand the document the platform's origin.
    expect(sandbox).toBeDefined();
    expect(sandbox).not.toContain("allow-scripts");
    expect(directives).toContain("default-src 'none'");
    expect(TENANT_DOCUMENT_CSP).not.toMatch(/script-src/);
  });

  it("gives the platform's own pages no script at all", () => {
    expect(PLATFORM_PAGE_CSP).toContain("default-src 'none'");
    expect(PLATFORM_PAGE_CSP).not.toMatch(/script-src/);
  });
});

describe("a URL the server links to", () => {
  it("passes http(s) and same-origin paths", () => {
    for (const url of [
      "https://example.com",
      "http://example.com/x",
      "/files/ws/a.pdf",
      "/api/workspaces/w/files/k",
    ])
      expect(safeUrl(url)).toBe(url);
  });

  it("refuses every scheme that runs or smuggles, however it is spelt", () => {
    for (const url of [
      "javascript:alert(1)",
      "  JavaScript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,<script>1</script>",
      "vbscript:x",
      "mailto:a@example.com",
      "not a url",
    ])
      expect(safeUrl(url), JSON.stringify(url)).toBeNull();
  });

  it("refuses a path that a browser reads as another host", () => {
    for (const url of ["//evil.example/x", "/\\evil.example/x", "/\t/evil.example"])
      expect(safeUrl(url), JSON.stringify(url)).toBeNull();
  });
});
