import { describe, expect, it } from "vitest";
import {
  bindToken,
  type DomainLinkRequest,
  domainLinkMail,
  domainLinkRequest,
  domainLinkUrl,
  landingPath,
  scopeOfAuthRequest,
  scopeOfToken,
} from "./domainLink";

/**
 * B133. A sign-in link sent to a customer's own domain is a link its tenant
 * can collect. What makes that safe is not where the link points but what
 * its token is worth, which has to be the same wherever it is presented.
 */

const WS = "ws_01m7bhnnnmer79r6m8pt8crgv7";
const scope = { workspaceId: WS, domain: "crm.acme.com" };
const SECRET = "abcdefghijklmnopqrstuvwxyzABCDEF";

describe("a token that says what it is for", () => {
  it("carries its workspace and domain, and gives them back", () => {
    const token = bindToken(scope, SECRET);
    expect(scopeOfToken(token)).toEqual(scope);
    // The secret is still all of it: the binding adds, and takes nothing away.
    expect(token.endsWith(`.${SECRET}`)).toBe(true);
  });

  it("is one string: nothing about it can be passed separately, or left out", () => {
    const token = bindToken(scope, SECRET);
    // Whoever presents it presents the scope. There is no second parameter
    // to forget, and a URL needs no escaping to carry it.
    expect(token).toMatch(/^[A-Za-z0-9._-]+$/);
    expect(encodeURIComponent(token)).toBe(token);
  });

  it("cannot be re-pointed without becoming another token", () => {
    const token = bindToken(scope, SECRET);
    const elsewhere = bindToken({ ...scope, workspaceId: `${WS.slice(0, -1)}8` }, SECRET);
    // Same secret, different scope: a different string, which the library
    // looks up exactly and does not find.
    expect(elsewhere).not.toBe(token);
    // And the scope part cannot simply be cut off: what is left is the
    // secret alone, which was never stored as a token.
    expect(scopeOfToken(SECRET)).toBeNull();
  });

  it("reads a domain with dots, a port's worth of punctuation, or another script", () => {
    for (const domain of ["apps.acme.co.uk", "127.0.0.1", "portail.société.example"]) {
      expect(scopeOfToken(bindToken({ workspaceId: WS, domain }, SECRET))).toEqual({
        workspaceId: WS,
        domain,
      });
    }
  });
});

describe("a token that says nothing", () => {
  it("is an ordinary one, scoped by where it is presented", () => {
    for (const ordinary of [SECRET, "", null, undefined]) {
      expect(scopeOfToken(ordinary)).toBeNull();
    }
  });

  it("is anything that is not exactly the shape that was written", () => {
    const [mark, workspace, domain, secret] = bindToken(scope, SECRET).split(".");
    for (const odd of [
      `${mark}.${workspace}.${domain}`, // no secret
      `${mark}.${workspace}.${domain}.`, // an empty one
      `${mark}.${workspace}.${domain}.${secret}.more`,
      `sd2.${workspace}.${domain}.${secret}`, // a version this code does not write
      `${mark}.not-a-workspace.${domain}.${secret}`,
      `${mark}.${workspace}..${secret}`, // no domain
      // Two spellings of one token must not name two domains.
      `${mark}.${workspace}.${domain}=.${secret}`,
    ]) {
      expect(scopeOfToken(odd), odd).toBeNull();
    }
  });
});

describe("the scope a request to the auth routes carries in itself", () => {
  const token = bindToken(scope, SECRET);
  const query = (params: Record<string, string>) => new URLSearchParams(params);

  it("is the token's, when a link is being verified", () => {
    expect(scopeOfAuthRequest("/magic-link/verify", query({ token }))).toEqual(scope);
  });

  it("is none for an ordinary link, which is scoped by its host", () => {
    expect(scopeOfAuthRequest("/magic-link/verify", query({ token: SECRET }))).toBeNull();
    expect(scopeOfAuthRequest("/magic-link/verify", query({}))).toBeNull();
  });

  it("is none on any other route, whatever it is handed", () => {
    // A bound token in the query of a password sign-in confines nothing and
    // un-confines nothing: only the route that spends the token reads it.
    for (const path of ["/sign-in/email", "/get-session", "/change-password", "/magic-link"]) {
      expect(scopeOfAuthRequest(path, query({ token })), path).toBeNull();
    }
  });
});

describe("the link in the email", () => {
  const request: DomainLinkRequest = {
    scope,
    origin: "https://crm.acme.com",
    path: "/portal",
    appName: "Acme CRM",
  };
  const token = bindToken(scope, SECRET);

  it("is on the customer's own domain, and lands on the portal's address there", () => {
    const url = new URL(domainLinkUrl(request, token));
    expect(url.origin).toBe("https://crm.acme.com");
    expect(url.pathname).toBe("/api/auth/magic-link/verify");
    expect(url.searchParams.get("token")).toBe(token);
    // Relative: the landing is on whichever host the link was followed on.
    expect(url.searchParams.get("callbackURL")).toBe("/portal");
  });

  it("carries the app's name in the address on a workspace's domain", () => {
    const url = new URL(
      domainLinkUrl({ ...request, origin: "https://apps.acme.com", path: "/portal/crm" }, token),
    );
    expect(url.origin).toBe("https://apps.acme.com");
    expect(url.searchParams.get("callbackURL")).toBe("/portal/crm");
  });

  it("is in an email that says what it is a link to", () => {
    const url = domainLinkUrl(request, token);
    const mail = domainLinkMail(request, url);
    expect(mail.subject).toBe("Your sign-in link for Acme CRM");
    expect(mail.text).toContain("sign in to Acme CRM at crm.acme.com");
    expect(mail.text).toContain(url);
  });
});

describe("where a followed link lands", () => {
  const base = "https://apps.example.com";

  it("is the same path on the host it was followed on", () => {
    // What the library made of `/portal`: its own origin in front.
    expect(landingPath("https://apps.example.com/portal", base)).toBe("/portal");
    expect(landingPath("https://apps.example.com/portal/crm?error=EXPIRED_TOKEN", base)).toBe(
      "/portal/crm?error=EXPIRED_TOKEN",
    );
    expect(landingPath("/portal", base)).toBe("/portal");
  });

  it("is left alone when it goes anywhere but the library's own origin", () => {
    for (const elsewhere of [
      "https://evil.example/portal",
      "https://apps.example.com.evil.example/portal",
      "//evil.example/portal",
      "http://apps.example.com/portal", // another scheme is another origin
    ]) {
      expect(landingPath(elsewhere, base), elsewhere).toBeNull();
    }
  });

  it("is never more than a path, whatever was put in the link", () => {
    for (const location of [
      "https://apps.example.com/portal",
      "https://apps.example.com//evil.example",
      "https://apps.example.com/\\evil.example",
    ]) {
      const path = landingPath(location, base);
      expect(path?.startsWith("/"), location).toBe(true);
      // Resolved on the customer's domain, it stays on the customer's domain.
      expect(new URL(path ?? "", "https://crm.acme.com").host, location).toBe("crm.acme.com");
    }
  });

  it("is nothing when there is no redirect", () => {
    expect(landingPath(null, base)).toBeNull();
    expect(landingPath("", base)).toBeNull();
  });
});

describe("telling the plugin a link is for a domain", () => {
  it("holds for the length of the call, and for nothing after it", async () => {
    const request: DomainLinkRequest = {
      scope,
      origin: "https://x",
      path: "/portal",
      appName: "A",
    };
    expect(domainLinkRequest.getStore()).toBeUndefined();
    const seen = await domainLinkRequest.run(request, async () => {
      // Across an await, as the plugin's own work is.
      await new Promise((done) => setTimeout(done, 1));
      return domainLinkRequest.getStore();
    });
    expect(seen).toBe(request);
    expect(domainLinkRequest.getStore()).toBeUndefined();
  });

  it("does not leak from one request into another running beside it", async () => {
    const one: DomainLinkRequest = { scope, origin: "https://one", path: "/portal", appName: "1" };
    const seen = await Promise.all([
      domainLinkRequest.run(one, async () => {
        await new Promise((done) => setTimeout(done, 5));
        return domainLinkRequest.getStore()?.origin;
      }),
      // An ordinary request, in flight at the same moment.
      (async () => {
        await new Promise((done) => setTimeout(done, 2));
        return domainLinkRequest.getStore()?.origin;
      })(),
    ]);
    expect(seen).toEqual(["https://one", undefined]);
  });
});
