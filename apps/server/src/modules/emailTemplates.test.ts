import { describe, expect, it } from "vitest";
import {
  EMAIL_TEMPLATES,
  layout,
  unsubscribeSignature,
  unsubscribeSignatureMatches,
} from "./emailTemplates";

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

  // The test above proves the body. The email is not the body: the same
  // parameter reaches the recipient a second time through the subject, which
  // is plain text as a mail header and markup as soon as the layout makes it
  // a heading. An invitation goes to an address its sender chooses, so a
  // display name that carries a link is a phishing mail with real DKIM.
  it("escapes params in the assembled email, not only in the body", () => {
    const rendered = EMAIL_TEMPLATES.invitation!.render.en({
      inviterName: `<a href="https://evil.test">Verify your account</a>`,
      workspaceName: "Acme",
      acceptUrl: "https://x",
    });
    const html = layout("en", rendered, "https://x/unsubscribe");
    // The string survives — escaped text still reads as itself. What must not
    // survive is the anchor: the only links in this mail are the two the
    // platform put there.
    expect(html).not.toContain(`<a href="https://evil.test"`);
    expect([...html.matchAll(/<a /g)]).toHaveLength(2);
    expect(html).toContain("&lt;a href=");
  });

  it("unsubscribe signatures are stable per user+category and tamper-evident", () => {
    const sig = unsubscribeSignature("user-1", "notifications");
    expect(sig).toBe(unsubscribeSignature("user-1", "notifications"));
    expect(sig).not.toBe(unsubscribeSignature("user-1", "product"));
    expect(sig).not.toBe(unsubscribeSignature("user-2", "notifications"));
    expect(sig).toHaveLength(32);
  });

  it("checks an unsubscribe signature without leaking where it differs (L5)", () => {
    const sig = unsubscribeSignature("user-1", "notifications");
    expect(unsubscribeSignatureMatches("user-1", "notifications", sig)).toBe(true);
    expect(unsubscribeSignatureMatches("user-1", "product", sig)).toBe(false);
    expect(unsubscribeSignatureMatches("user-1", "notifications", `${sig.slice(0, 31)}x`)).toBe(
      false,
    );
    // A wrong length is a refusal, not the exception timingSafeEqual throws.
    expect(unsubscribeSignatureMatches("user-1", "notifications", "short")).toBe(false);
    expect(unsubscribeSignatureMatches("user-1", "notifications", "")).toBe(false);
  });

  it("tells the old primary address which address replaced it (P-S3)", () => {
    const rendered = EMAIL_TEMPLATES.primaryEmailChanged!.render.en({
      name: "Jane",
      newEmail: "<b>new@evil.test</b>",
      url: "https://x/account",
    });
    expect(EMAIL_TEMPLATES.primaryEmailChanged!.category).toBe("system");
    expect(rendered.body).toContain("&lt;b&gt;new@evil.test&lt;/b&gt;");
    expect(rendered.body).toContain('href="https://x/account"');
  });
});
