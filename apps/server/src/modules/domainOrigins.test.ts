import { describe, expect, it } from "vitest";
import {
  appsDomainOriginPatterns,
  isAppsDomainOrigin,
  originsForDomain,
  platformRedirectTarget,
  originTrusted,
  sameHost,
  webSocketOriginAllowed,
} from "./domainOrigins";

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
  const platform = ["http://localhost:5173"];
  const tenant = ["https://shop.acme.com"];

  it("refuses a foreign browser origin", () => {
    expect(webSocketOriginAllowed("https://evil.example", "localhost:5173", tenant, platform)).toBe(
      false,
    );
    expect(webSocketOriginAllowed("null", "localhost:5173", tenant, platform)).toBe(false);
  });

  it("allows the platform anywhere, and a verified domain on its own host", () => {
    expect(
      webSocketOriginAllowed("http://localhost:5173", "localhost:5173", tenant, platform),
    ).toBe(true);
    expect(webSocketOriginAllowed("https://shop.acme.com", "shop.acme.com", tenant, platform)).toBe(
      true,
    );
  });

  it("B158 — refuses a verified domain's page on any other host", () => {
    for (const host of ["localhost:5173", "crm.other.com", "evil.example"]) {
      expect(webSocketOriginAllowed("https://shop.acme.com", host, tenant, platform), host).toBe(
        false,
      );
    }
  });

  it("allows a client that is not a browser", () => {
    // No Origin means no ambient session could have been attached for it.
    expect(webSocketOriginAllowed(undefined, "localhost:5173", tenant, platform)).toBe(true);
  });
});

describe("B140 — a custom domain is an origin on the port the deployment is on", () => {
  const PRODUCTION = true;
  const DEVELOPMENT = false;

  it("on the standard port, is what it always was", () => {
    // Nothing is added where nothing was missing.
    expect(originsForDomain("crm.acme.com", PRODUCTION, "https://app.example.com")).toEqual([
      "https://crm.acme.com",
    ]);
    expect(originsForDomain("crm.acme.com", PRODUCTION, "https://app.example.com:443/")).toEqual([
      "https://crm.acme.com",
    ]);
    expect(originsForDomain("crm.acme.com", DEVELOPMENT, "https://app.example.com")).toEqual([
      "https://crm.acme.com",
      "http://crm.acme.com",
    ]);
  });

  it("on a self-host that is not on 443, is the name at that port", () => {
    expect(originsForDomain("crm.acme.com", PRODUCTION, "https://app.example.com:8443")).toEqual([
      "https://crm.acme.com",
      "https://crm.acme.com:8443",
    ]);
  });

  it("in development, is the name as the dev server serves it", () => {
    expect(originsForDomain("127.0.0.1", DEVELOPMENT, "http://localhost:5173")).toEqual([
      "https://127.0.0.1",
      "http://127.0.0.1",
      "http://127.0.0.1:5173",
    ]);
  });

  it("is one port, the platform's, and no other", () => {
    const origins = originsForDomain("crm.acme.com", PRODUCTION, "https://app.example.com:8443");
    // Another port is another program, and need not be the domain owner's.
    expect(origins).not.toContain("https://crm.acme.com:9000");
    expect(origins).not.toContain("https://crm.acme.com:443");
    expect(origins.every((origin) => new URL(origin).hostname === "crm.acme.com")).toBe(true);
  });

  it("is never http in production, whatever the platform's own address says", () => {
    // A deployment configured with an http address is a mistake to be found,
    // not a reason to trust a customer's domain in the clear.
    expect(originsForDomain("crm.acme.com", PRODUCTION, "http://app.example.com:8080")).toEqual([
      "https://crm.acme.com",
    ]);
    expect(originsForDomain("crm.acme.com", PRODUCTION, "http://app.example.com")).toEqual([
      "https://crm.acme.com",
    ]);
  });

  it("says nothing about a port when the platform's address is not one", () => {
    expect(originsForDomain("crm.acme.com", PRODUCTION, "not a url")).toEqual([
      "https://crm.acme.com",
    ]);
    expect(originsForDomain("crm.acme.com", DEVELOPMENT, "")).toEqual([
      "https://crm.acme.com",
      "http://crm.acme.com",
    ]);
  });

  it("never lists the same origin twice", () => {
    for (const platform of ["https://app.example.com", "http://localhost", "http://localhost:80"]) {
      for (const production of [PRODUCTION, DEVELOPMENT]) {
        const origins = originsForDomain("crm.acme.com", production, platform);
        expect(new Set(origins).size, `${platform} ${production}`).toBe(origins.length);
      }
    }
  });

  it("is exactly what a socket from that page is matched against", () => {
    const allowed = originsForDomain("crm.acme.com", PRODUCTION, "https://app.example.com:8443");
    const at = (origin: string) =>
      webSocketOriginAllowed(origin, new URL(origin).host, allowed, []);
    expect(at("https://crm.acme.com:8443")).toBe(true);
    expect(at("https://crm.acme.com:9000")).toBe(false);
    expect(at("https://evil.example:8443")).toBe(false);
  });
});

describe("B156 — a workspace's host on the apps domain is a trusted origin", () => {
  const apps = "apps.example.net";
  const platform = "https://simitless.example";

  it("is trusted exactly as it is served", () => {
    expect(isAppsDomainOrigin("https://acme.apps.example.net", apps, true, platform)).toBe(true);
    // In clear text, on another port, or with a path: not an origin it is served on.
    expect(isAppsDomainOrigin("http://acme.apps.example.net", apps, true, platform)).toBe(false);
    expect(isAppsDomainOrigin("https://acme.apps.example.net:8443", apps, true, platform)).toBe(
      false,
    );
    expect(isAppsDomainOrigin("https://acme.apps.example.net/x", apps, true, platform)).toBe(false);
  });

  it("is not the apps domain itself, a name kept for the operator, or a lookalike", () => {
    expect(isAppsDomainOrigin("https://apps.example.net", apps, true, platform)).toBe(false);
    expect(isAppsDomainOrigin("https://www.apps.example.net", apps, true, platform)).toBe(false);
    expect(
      isAppsDomainOrigin("https://acme.apps.example.net.evil.test", apps, true, platform),
    ).toBe(false);
    expect(isAppsDomainOrigin("not an origin", apps, true, platform)).toBe(false);
  });

  it("is nothing where the deployment has no apps domain", () => {
    expect(isAppsDomainOrigin("https://acme.apps.example.net", "", true, platform)).toBe(false);
    expect(appsDomainOriginPatterns("", true, platform)).toEqual([]);
  });

  it("is a pattern for the one consumer that takes patterns", () => {
    expect(appsDomainOriginPatterns(apps, true, platform)).toEqual(["https://*.apps.example.net"]);
  });
});

describe("B158 — a tenant's origin is trusted on its own host only", () => {
  const platform = ["https://simitless.example"];
  const tenant = ["https://shop.acme.com", "https://crm.other.com"];
  const apps = (origin: string) => /^https:\/\/[a-z0-9-]+\.apps\.example\.net$/.test(origin);
  const trusted = (origin: string, host: string) =>
    originTrusted(origin, host, platform, tenant, apps);

  it("trusts the platform's own origin on every host", () => {
    for (const host of ["simitless.example", "shop.acme.com", "acme.apps.example.net"]) {
      expect(trusted("https://simitless.example", host), host).toBe(true);
    }
  });

  it("trusts a verified domain's page on that domain", () => {
    expect(trusted("https://shop.acme.com", "shop.acme.com")).toBe(true);
  });

  it("does not trust it on the platform, nor on another tenant's domain", () => {
    expect(trusted("https://shop.acme.com", "simitless.example")).toBe(false);
    expect(trusted("https://shop.acme.com", "crm.other.com")).toBe(false);
  });

  it("holds the same for two workspaces on the apps domain", () => {
    expect(trusted("https://acme.apps.example.net", "acme.apps.example.net")).toBe(true);
    expect(trusted("https://acme.apps.example.net", "other.apps.example.net")).toBe(false);
    expect(trusted("https://acme.apps.example.net", "simitless.example")).toBe(false);
  });

  it("does not trust a tenant origin with no host to compare to", () => {
    expect(originTrusted("https://shop.acme.com", undefined, platform, tenant, apps)).toBe(false);
  });

  it("still trusts nothing that was never trusted, even on its own host", () => {
    expect(trusted("https://evil.example", "evil.example")).toBe(false);
  });
});

describe("B158 — sameHost", () => {
  it("matches an origin to the Host header that names it", () => {
    expect(sameHost("https://shop.acme.com", "shop.acme.com")).toBe(true);
    expect(sameHost("http://127.0.0.1:5173", "127.0.0.1:5173")).toBe(true);
    expect(sameHost("https://shop.acme.com", "SHOP.acme.com")).toBe(true);
  });

  it("drops the scheme's default port, and only that one", () => {
    expect(sameHost("https://shop.acme.com", "shop.acme.com:443")).toBe(true);
    expect(sameHost("http://shop.acme.com", "shop.acme.com:80")).toBe(true);
    expect(sameHost("https://shop.acme.com", "shop.acme.com:80")).toBe(false);
    expect(sameHost("https://shop.acme.com:8443", "shop.acme.com")).toBe(false);
  });

  it("is never fooled by a suffix, a prefix or something that is not an origin", () => {
    expect(sameHost("https://shop.acme.com", "evil-shop.acme.com")).toBe(false);
    expect(sameHost("https://shop.acme.com", "shop.acme.com.evil.example")).toBe(false);
    expect(sameHost("https://shop.acme.com/path", "shop.acme.com")).toBe(false);
    expect(sameHost("null", "null")).toBe(false);
    expect(sameHost("https://shop.acme.com", undefined)).toBe(false);
  });
});
