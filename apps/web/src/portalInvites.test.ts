import { describe, expect, it } from "vitest";
import type { PortalInviteResult } from "./api";
import { translateIn } from "./i18n";
import { inviteSummary, leftToCorrect } from "./portalInvites";

const nothing: PortalInviteResult = {
  invited: [],
  already: [],
  hasAccess: [],
  invalid: [],
  mailed: true,
  address: "https://clients.acme.test/portal",
};
const en = (key: Parameters<typeof translateIn>[1], params?: Record<string, string>) =>
  translateIn("en", key, params);

describe("B147 — what a maker is told about the list they invited", () => {
  it("says how many, and that they are being written to", () => {
    expect(inviteSummary({ ...nothing, invited: ["a@example.test"] }, en)).toEqual([
      "Invited: 1. The portal's address is being emailed to each.",
    ]);
    expect(
      inviteSummary({ ...nothing, invited: ["a@example.test", "b@example.test"] }, en),
    ).toEqual(["Invited: 2. The portal's address is being emailed to each."]);
  });

  it("says so when nobody is being written to, because the maker has to do it", () => {
    // What to do about it is on screen beside the address, once; this says
    // only that it did not happen.
    expect(inviteSummary({ ...nothing, mailed: false, invited: ["a@example.test"] }, en)).toEqual([
      "Invited: 1. No email was sent.",
    ]);
  });

  it("names every address that was not simply invited", () => {
    expect(
      inviteSummary(
        {
          ...nothing,
          invited: ["new@example.test"],
          already: ["pending@example.test"],
          hasAccess: ["in@example.test", "also@example.test"],
          invalid: ["cass.example.test"],
        },
        en,
      ),
    ).toEqual([
      "Invited: 1. The portal's address is being emailed to each.",
      "Already invited: pending@example.test.",
      "Already has access: in@example.test, also@example.test.",
      "Not an email address: cass.example.test.",
    ]);
  });

  it("does not claim an invitation that was not made", () => {
    expect(inviteSummary({ ...nothing, already: ["pending@example.test"] }, en)).toEqual([
      "Already invited: pending@example.test.",
    ]);
    expect(inviteSummary(nothing, en)).toEqual([]);
  });

  it("says it in the reader's language", () => {
    expect(
      inviteSummary({ ...nothing, invited: ["a@example.test"] }, (key, params) =>
        translateIn("fr", key, params),
      ),
    ).toEqual(["Invités : 1. L’adresse du portail est envoyée par e-mail à chacun."]);
  });

  it("leaves what was not an address in the box, and nothing else", () => {
    expect(leftToCorrect({ invalid: ["cass.example.test", "x@"] })).toBe("cass.example.test\nx@");
    expect(leftToCorrect({ invalid: [] })).toBe("");
  });
});
