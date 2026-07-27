import { describe, expect, it } from "vitest";
import { sanitizeTemplateBody } from "./docTemplates";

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
