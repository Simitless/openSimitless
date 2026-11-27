import { describe, expect, it } from "vitest";
import { registry } from "../plugins";
import { sanitizeTemplateBody, valueHtml } from "./docTemplates";
import type { FieldRow } from "./entries/validate";

describe("document templates (M25)", () => {
  it("keeps layout markup and inline styles", () => {
    const body =
      '<h1 style="text-align:center">Invoice</h1><table><tr><td colspan="2">{{f-1}}</td></tr></table><img src="https://x/logo.png" width="80">';
    const clean = sanitizeTemplateBody(body);
    expect(clean).toContain('<h1 style="text-align:center">');
    expect(clean).toContain('colspan="2"');
    expect(clean).toContain("{{f-1}}");
    expect(clean).toContain('<img src="https://x/logo.png" width="80"');
  });

  it("strips scripts and event handlers", () => {
    const body =
      '<p onclick="alert(1)">hi</p><script>alert(1)</script><a href="javascript:x">l</a>';
    const clean = sanitizeTemplateBody(body);
    expect(clean).not.toContain("script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("<p>hi</p>");
  });
});

describe("field values in a document", () => {
  const field = (kind: string): FieldRow => ({ id: "f-1", kind, name: "F", config: {} });

  it("never links a javascript: URL, however it reached the store", () => {
    // The field plugins refuse these on write; the v1 importer once skipped
    // the plugins. A document is HTML the server writes, so it checks again.
    for (const url of ["javascript:alert(1)", " JaVa\tScRiPt:alert(1)", "data:text/html,x"]) {
      const html = valueHtml(field("url"), url, registry, "UTC");
      expect(html).not.toContain("<a");
      const file = valueHtml(field("file"), { url, name: "report.pdf" }, registry, "UTC");
      expect(file).toBe("report.pdf");
      expect(valueHtml(field("image"), { url, name: "x" }, registry, "UTC")).toBe("");
    }
  });

  it("still links what our storage and the web produce", () => {
    expect(valueHtml(field("url"), "https://example.com/a?b=1&c=2", registry, "UTC")).toBe(
      '<a href="https://example.com/a?b=1&amp;c=2">https://example.com/a?b=1&amp;c=2</a>',
    );
    expect(
      valueHtml(field("file"), { url: "/files/ws/a.pdf", name: "a.pdf" }, registry, "UTC"),
    ).toBe('<a href="/files/ws/a.pdf">a.pdf</a>');
  });

  it("sanitises rich text again at render", () => {
    expect(
      valueHtml(field("richtext"), "<p>a</p><img src=x onerror=alert(1)>", registry, "UTC"),
    ).toBe("<p>a</p>");
  });
});
