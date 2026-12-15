import { describe, expect, it } from "vitest";
import { SIGN_IN_HREF, sendsVisitorToLanding, type Visitor } from "./frontDoor";

const visitor = (over: Partial<Visitor> = {}): Visitor => ({
  pathname: "/",
  search: "",
  hasLanding: true,
  hostTarget: null,
  ...over,
});

describe("B152 — a signed-out visitor at /", () => {
  it("goes to the landing in a build that has one", () => {
    expect(sendsVisitorToLanding(visitor())).toBe(true);
  });

  it("meets the sign-in form in the open build, which has none", () => {
    expect(sendsVisitorToLanding(visitor({ hasLanding: false }))).toBe(false);
  });

  it("meets the form when the address asks for it", () => {
    expect(sendsVisitorToLanding(visitor({ search: "?signin=1" }))).toBe(false);
    expect(sendsVisitorToLanding(visitor({ search: "signup=1&plan=pro" }))).toBe(false);
    // Any other value is not a request for the form.
    expect(sendsVisitorToLanding(visitor({ search: "?signin=0" }))).toBe(true);
  });

  it("leaves a custom domain's front door to B109", () => {
    expect(sendsVisitorToLanding(visitor({ hostTarget: { workspaceId: "w1" } }))).toBe(false);
  });

  it("is about / alone", () => {
    for (const pathname of ["/w/acme", "/invite/abc", "/welcome", "/terms"])
      expect(sendsVisitorToLanding(visitor({ pathname })), pathname).toBe(false);
  });

  it("every Sign in link is an address that asks for the form", () => {
    const [path, search] = SIGN_IN_HREF.split("?");
    expect(sendsVisitorToLanding(visitor({ pathname: path, search }))).toBe(false);
  });
});
