import { describe, expect, it } from "vitest";
import { platformRedirectTarget, webSocketOriginAllowed } from "./domainOrigins";

const OWN = ["https://app.example.com", "https://api.example.com"];
const WEB = "https://app.example.com";

describe("P-S9 — auth redirects land on the platform", () => {
  it("moves a tenant's domain onto the web app, keeping the path", () => {
    // The attack: request a stranger's password reset with redirectTo on a
    // domain the tenant verified, and receive the token on click.
    expect(platformRedirectTarget("https://evil.example/steal?x=1#y", OWN, WEB)).toBe(
      "https://app.example.com/steal?x=1#y",
    );
    // A custom-domain portal keeps working: the SPA serves the same routes.
    expect(platformRedirectTarget("https://shop.acme.com/reset-password", OWN, WEB)).toBe(
      "https://app.example.com/reset-password",
    );
  });

  it("leaves the platform's own targets and relative paths alone", () => {
    expect(platformRedirectTarget("https://api.example.com/x", OWN, WEB)).toBeUndefined();
    expect(platformRedirectTarget("/portal/ws_1/app_1", OWN, WEB)).toBeUndefined();
    expect(platformRedirectTarget(undefined, OWN, WEB)).toBeUndefined();
  });

  it("leaves what it cannot place to Better Auth's own refusal", () => {
    // Not rewritten into something that would then pass the check.
    expect(platformRedirectTarget("javascript:alert(1)", OWN, WEB)).toBeUndefined();
    expect(platformRedirectTarget("not a url", OWN, WEB)).toBeUndefined();
  });

  it("treats the http twin of the platform as somebody else", () => {
    expect(platformRedirectTarget("http://app.example.com/x", OWN, WEB)).toBe(
      "https://app.example.com/x",
    );
  });
});

describe("L6 — which pages may open a socket", () => {
  const allowed = ["http://localhost:5173", "https://shop.acme.com"];

  it("refuses a foreign browser origin", () => {
    expect(webSocketOriginAllowed("https://evil.example", allowed)).toBe(false);
    expect(webSocketOriginAllowed("null", allowed)).toBe(false);
  });

  it("allows the platform and verified domains", () => {
    expect(webSocketOriginAllowed("http://localhost:5173", allowed)).toBe(true);
    expect(webSocketOriginAllowed("https://shop.acme.com", allowed)).toBe(true);
  });

  it("allows a client that is not a browser", () => {
    // No Origin means no ambient session could have been attached for it.
    expect(webSocketOriginAllowed(undefined, allowed)).toBe(true);
  });
});
