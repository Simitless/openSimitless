import { describe, expect, it } from "vitest";
import { EMAIL_TEMPLATES, unsubscribeSignature } from "./emailTemplates";

describe("email template registry (M23)", () => {
  it("every template renders EN and FR with a subject and body", () => {
    const params = {
      inviterName: "Alice",
      workspaceName: "Acme",
      acceptUrl: "https://x/invite",
      name: "Jane",
      url: "https://x/reset",
      title: "New comment",
      link: "/w/1",
      quota: "1000",
      subject: "Hello",
      body: "<p>News</p>",
    };
    for (const [name, template] of Object.entries(EMAIL_TEMPLATES)) {
      for (const locale of ["en", "fr"] as const) {
        const rendered = template.render[locale](params);
        expect(rendered.subject, `${name}/${locale}`).not.toBe("");
        expect(rendered.body, `${name}/${locale}`).not.toBe("");
      }
    }
  });

  it("localizes: FR invitation differs from EN", () => {
    const params = { inviterName: "Alice", workspaceName: "Acme", acceptUrl: "https://x" };
    const en = EMAIL_TEMPLATES.invitation!.render.en(params);
    const fr = EMAIL_TEMPLATES.invitation!.render.fr(params);
    expect(fr.subject).not.toBe(en.subject);
    expect(fr.body).toContain("Accepter l'invitation");
  });

  it("escapes params inside bodies", () => {
    const rendered = EMAIL_TEMPLATES.invitation!.render.en({
      inviterName: "<script>x</script>",
      workspaceName: "Acme",
      acceptUrl: "https://x",
    });
    expect(rendered.body).not.toContain("<script>");
    expect(rendered.body).toContain("&lt;script&gt;");
  });

  it("unsubscribe signatures are stable per user+category and tamper-evident", () => {
    const sig = unsubscribeSignature("user-1", "notifications");
    expect(sig).toBe(unsubscribeSignature("user-1", "notifications"));
    expect(sig).not.toBe(unsubscribeSignature("user-1", "product"));
    expect(sig).not.toBe(unsubscribeSignature("user-2", "notifications"));
    expect(sig).toHaveLength(32);
  });
});
