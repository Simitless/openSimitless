import { describe, expect, it } from "vitest";
import { invitationEmail } from "./email";

describe("invitationEmail (M7)", () => {
  it("builds subject, text and html with the accept link", () => {
    const mail = invitationEmail({
      to: "jane@example.com",
      workspaceName: "Acme",
      inviterName: "Alice",
      acceptUrl: "https://app.example/invite/tok-1",
    });
    expect(mail.to).toBe("jane@example.com");
    expect(mail.subject).toContain("Alice");
    expect(mail.subject).toContain("Acme");
    expect(mail.text).toContain("https://app.example/invite/tok-1");
    expect(mail.html).toContain('href="https://app.example/invite/tok-1"');
  });
});
