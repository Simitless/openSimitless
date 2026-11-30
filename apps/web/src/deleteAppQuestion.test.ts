import { describe, expect, it } from "vitest";
import { deleteAppQuestion } from "./deleteAppQuestion";

describe("what is asked before an app is deleted", () => {
  it("with no custom domain, what it always asked", () => {
    expect(deleteAppQuestion("CRM", [])).toBe(
      'Really delete "CRM" and ALL of its data? This cannot be undone.',
    );
  });

  it("names the one domain that will stop working", () => {
    const question = deleteAppQuestion("CRM", ["crm.acme.com"]);
    expect(question).toContain("crm.acme.com");
    expect(question).toContain("will stop working");
    expect(question).toMatch(/^Really delete "CRM"/);
    expect(question).toMatch(/This cannot be undone\.$/);
  });

  it("names every one of several, one to a line", () => {
    const question = deleteAppQuestion("CRM", ["crm.acme.com", "help.acme.com", "acme.example"]);
    expect(question).toContain("\ncrm.acme.com\nhelp.acme.com\nacme.example\n");
    expect(question).toMatch(/This cannot be undone\.$/);
  });

  it("does not read as 'there are none' when the list could not be read", () => {
    const question = deleteAppQuestion("CRM", undefined);
    expect(question).toContain("Any custom domain that opens it");
    expect(question).not.toBe(deleteAppQuestion("CRM", []));
  });
});
