import { describe, expect, it } from "vitest";
import { escapeHtml, scriptJson } from "./html";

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
