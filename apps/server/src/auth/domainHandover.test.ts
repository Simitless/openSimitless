import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { confinedMayCallAuth } from "./confinement";
import {
  ACCEPT_PATH,
  acceptUrl,
  BEGIN_PATH,
  CODE_TTL_MS,
  decodeRecord,
  endsWithHandover,
  isSignIn,
  domainOrigin,
  encodeRecord,
  fromPlatformItself,
  handoverPageUrl,
  hashOf,
  identifierOf,
  isKnown,
  landingOn,
  needsAsking,
  newCode,
  scopeOfCode,
  stateMatches,
  wantsProof,
} from "./domainHandover";
import { scopeOfAuthRequest } from "./domainLink";

const scope = { workspaceId: "ws_01abc", domain: "apps.acme.com" };

describe("a hand-over's code", () => {
  it("says which workspace and domain it is for, in its own text", () => {
    const code = newCode(scope, "s3cret");
    expect(scopeOfCode(code)).toEqual(scope);
  });

  it("is nothing when it is not exactly a code", () => {
    for (const not of ["", "s3cret", "sd1.ws_01abc.s3cret", `${newCode(scope, "x")}.more`]) {
      expect(scopeOfCode(not), not).toBeNull();
    }
  });

  it("is read by the mount on the accept route, and on no other", () => {
    const code = newCode(scope, "s3cret");
    const query = new URLSearchParams({ code });
    expect(scopeOfAuthRequest(ACCEPT_PATH, query)).toEqual(scope);
    // Begin is scoped by the host it arrives on, like any other request.
    expect(scopeOfAuthRequest(BEGIN_PATH, query)).toBeNull();
    expect(scopeOfAuthRequest("/sign-in/email", query)).toBeNull();
    // And a code is not a sign-in link's token, nor the other way round.
    expect(scopeOfAuthRequest("/magic-link/verify", query)).toBeNull();
    expect(scopeOfAuthRequest(ACCEPT_PATH, new URLSearchParams({ token: code }))).toBeNull();
  });

  it("is filed under its hash, never under itself", () => {
    const code = newCode(scope, "s3cret");
    const identifier = identifierOf(code);
    expect(identifier.startsWith("domain-handover:")).toBe(true);
    expect(identifier).not.toContain("s3cret");
    expect(identifier).not.toContain(code);
    expect(identifierOf(newCode(scope, "other"))).not.toBe(identifier);
  });

  it("has one redirect to cross, and a minute to do it in", () => {
    expect(CODE_TTL_MS).toBe(60_000);
  });
});

describe("the browser that began", () => {
  it("is the one whose secret hashes to what the code was made for", () => {
    expect(stateMatches("the-secret", hashOf("the-secret"))).toBe(true);
  });

  it("is not one with another secret, or with none", () => {
    const expected = hashOf("the-secret");
    expect(stateMatches("another", expected)).toBe(false);
    expect(stateMatches("", expected)).toBe(false);
    expect(stateMatches(null, expected)).toBe(false);
    expect(stateMatches(undefined, expected)).toBe(false);
  });

  it("is not one holding only what went through the platform's address", () => {
    // The hash is in the URL; presenting it back as the secret proves nothing.
    const expected = hashOf("the-secret");
    expect(stateMatches(expected, expected)).toBe(false);
  });

  it("matches nothing against a record with no hash", () => {
    expect(stateMatches("the-secret", "")).toBe(false);
  });
});

describe("where the person lands on the domain", () => {
  it("is the path they were on, with its query and fragment", () => {
    expect(landingOn("/t/customers?view=open#row-3")).toBe("/t/customers?view=open#row-3");
    expect(landingOn("/portal")).toBe("/portal");
  });

  it("is the front page when nothing, or nothing usable, was said", () => {
    for (const not of [
      undefined,
      null,
      "",
      "t/customers",
      "https://evil.example/x",
      "javascript:x",
    ]) {
      expect(landingOn(not), String(not)).toBe("/");
    }
  });

  it("is never another site, however the path is spelled", () => {
    // A browser reads each of these as a host. So does the parser here, and
    // what is not this domain is the front page.
    for (const elsewhere of ["//evil.example/x", "/\\evil.example/x", "/\\/evil.example"]) {
      const landing = landingOn(elsewhere);
      expect(landing, elsewhere).toBe("/");
    }
    // And whatever comes out begins with one slash and no more.
    for (const path of ["/a//b", "/%2F%2Fevil.example", "/./x", "/x/../y"]) {
      expect(landingOn(path), path).toMatch(/^\/(?![/\\])/);
    }
  });

  it("is not one of the server's own routes", () => {
    expect(landingOn("/api/auth/domain/begin?to=/")).toBe("/");
    expect(landingOn("/api/auth/sign-out")).toBe("/");
  });

  it("is stable: what it yields, it yields again", () => {
    for (const path of ["/", "/portal/crm", "/t/a?b=c", "//x/y", "/\\x"]) {
      const once = landingOn(path);
      expect(landingOn(once)).toBe(once);
    }
  });
});

describe("the two addresses the browser is sent to", () => {
  it("the domain is reached as the platform is: same scheme, same port", () => {
    expect(domainOrigin("apps.acme.com", "https://app.simitless.example")).toBe(
      "https://apps.acme.com",
    );
    expect(domainOrigin("127.0.0.1", "http://localhost:5173")).toBe("http://127.0.0.1:5173");
    expect(domainOrigin("apps.acme.com", "https://app.simitless.example:8443/")).toBe(
      "https://apps.acme.com:8443",
    );
  });

  it("the platform's page is told the domain, the hash and where to land", () => {
    const url = new URL(
      handoverPageUrl("https://app.simitless.example/", {
        domain: "apps.acme.com",
        stateHash: "h4sh",
        to: "/t/customers?view=open",
      }),
    );
    expect(url.origin).toBe("https://app.simitless.example");
    expect(url.pathname).toBe("/handover");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      domain: "apps.acme.com",
      state: "h4sh",
      to: "/t/customers?view=open",
    });
  });

  it("the platform's page is told a proof is wanted only when one was asked for", () => {
    const ask = { domain: "apps.acme.com", stateHash: "h4sh", to: "/" };
    const plain = new URL(handoverPageUrl("https://app.simitless.example", ask));
    expect(plain.searchParams.has("proof")).toBe(false);
    const wanted = new URL(
      handoverPageUrl("https://app.simitless.example", { ...ask, proof: true }),
    );
    expect(wanted.searchParams.get("proof")).toBe("1");
    // And asking is `proof=1`, exactly.
    expect(wantsProof("1")).toBe(true);
    for (const not of [undefined, null, "", "0", "true", "yes", "11"]) {
      expect(wantsProof(not), String(not)).toBe(false);
    }
  });

  it("the domain's accept route is given the code and nothing else", () => {
    const code = newCode(scope, "s3cret");
    const url = new URL(acceptUrl("https://apps.acme.com", code));
    expect(url.origin).toBe("https://apps.acme.com");
    expect(url.pathname).toBe(`/api/auth${ACCEPT_PATH}`);
    expect([...url.searchParams.keys()]).toEqual(["code"]);
    expect(url.searchParams.get("code")).toBe(code);
  });
});

describe("what is kept beside a code", () => {
  const record = { userId: "user_1", stateHash: hashOf("s"), to: "/t/customers", proved: false };

  it("round-trips", () => {
    expect(decodeRecord(encodeRecord(record))).toEqual(record);
    const proved = { ...record, proved: true };
    expect(decodeRecord(encodeRecord(proved))).toEqual(proved);
  });

  it("carries a proof only as the server's own mark", () => {
    // B136. A record written before the field existed, or with anything in
    // it that is not exactly `true`, is a record without a proof.
    const { proved: _left, ...older } = record;
    expect(decodeRecord(JSON.stringify(older))?.proved).toBe(false);
    for (const not of ["true", 1, "yes", {}, [], null]) {
      const decoded = decodeRecord(JSON.stringify({ ...record, proved: not }));
      expect(decoded?.proved, JSON.stringify(not)).toBe(false);
    }
  });

  it("is nothing when it is not a record", () => {
    for (const not of [
      "",
      null,
      "not json",
      "[]",
      '"text"',
      JSON.stringify({ ...record, userId: "" }),
      JSON.stringify({ ...record, stateHash: 7 }),
      JSON.stringify({ userId: "user_1", stateHash: "h" }),
    ]) {
      expect(decodeRecord(not), String(not)).toBeNull();
    }
  });

  it("is nothing when its landing is not one this module would have written", () => {
    for (const to of ["//evil.example", "https://evil.example", "/api/auth/sign-out", ""]) {
      expect(decodeRecord(JSON.stringify({ ...record, to })), to).toBeNull();
    }
  });
});

describe("who is handed over without a question", () => {
  const stranger = { member: false, grantedApps: [] as string[] };

  it("a member of the domain's workspace, on any of its domains", () => {
    const member = { member: true, grantedApps: [] };
    expect(isKnown(member, { appId: null })).toBe(true);
    expect(isKnown(member, { appId: "app_crm" })).toBe(true);
  });

  it("a customer of an app, on that app's domain and on the workspace's", () => {
    const customer = { member: false, grantedApps: ["app_crm"] };
    expect(isKnown(customer, { appId: "app_crm" })).toBe(true);
    expect(isKnown(customer, { appId: null })).toBe(true);
  });

  it("not a customer of one app on another app's domain", () => {
    const customer = { member: false, grantedApps: ["app_crm"] };
    expect(isKnown(customer, { appId: "app_billing" })).toBe(false);
  });

  it("not somebody the workspace has never heard of", () => {
    expect(isKnown(stranger, { appId: null })).toBe(false);
    expect(isKnown(stranger, { appId: "app_crm" })).toBe(false);
  });

  it("a stranger is asked, until they have said yes; nobody known ever is", () => {
    expect(needsAsking(false, false)).toBe(true);
    expect(needsAsking(false, true)).toBe(false);
    expect(needsAsking(true, false)).toBe(false);
    expect(needsAsking(true, true)).toBe(false);
  });
});

describe("what a hand-over replaces", () => {
  // B143.
  it("the confined session the browser arrived with, whoever's and wherever it was confined", () => {
    expect(endsWithHandover({ scopeWorkspaceId: "ws_here" })).toBe(true);
    expect(endsWithHandover({ scopeWorkspaceId: "ws_elsewhere" })).toBe(true);
  });

  it("never a session for the whole account", () => {
    expect(endsWithHandover({ scopeWorkspaceId: null })).toBe(false);
    expect(endsWithHandover({ scopeWorkspaceId: "" })).toBe(false);
    expect(endsWithHandover({})).toBe(false);
  });

  it("nothing, for a browser that arrived with none", () => {
    expect(endsWithHandover(null)).toBe(false);
    expect(endsWithHandover(undefined)).toBe(false);
  });
});

describe("what counts as signing in", () => {
  // B144.
  it("not the session a hand-over makes", () => {
    expect(isSignIn(ACCEPT_PATH)).toBe(false);
  });

  it("every other way a session is made, an emailed link on a custom domain among them", () => {
    for (const path of [
      "/sign-in/email",
      "/sign-up/email",
      "/magic-link/verify",
      "/two-factor/verify-totp",
      "/passkey/verify-authentication",
      "/callback/:id",
      BEGIN_PATH,
    ])
      expect(isSignIn(path), path).toBe(true);
  });

  it("a session made outside any request is recorded, not let through unseen", () => {
    expect(isSignIn(undefined)).toBe(true);
    expect(isSignIn(null)).toBe(true);
  });

  it("the hook asks before it records, and nothing else decides", () => {
    const auth = readFileSync(join(import.meta.dirname, "auth.ts"), "utf8");
    const asked = auth.indexOf("if (!isSignIn(context?.path)) return;");
    expect(asked).toBeGreaterThan(-1);
    expect(asked).toBeLessThan(auth.indexOf("await recordSignIn(session, context)"));
    expect(auth.match(/isSignIn\(/g)).toHaveLength(1);
  });
});

describe("whose page may ask", () => {
  const platform = "https://app.simitless.example";

  it("the platform's own", () => {
    expect(fromPlatformItself("https://app.simitless.example", platform)).toBe(true);
    expect(fromPlatformItself("https://app.simitless.example", `${platform}/`)).toBe(true);
  });

  it("not a custom domain's, though the deployment serves it", () => {
    expect(fromPlatformItself("https://apps.acme.com", platform)).toBe(false);
  });

  it("not a neighbour's: another scheme, port or subdomain", () => {
    expect(fromPlatformItself("http://app.simitless.example", platform)).toBe(false);
    expect(fromPlatformItself("https://app.simitless.example:8443", platform)).toBe(false);
    expect(fromPlatformItself("https://evil.app.simitless.example", platform)).toBe(false);
  });

  it("not a request that does not say", () => {
    expect(fromPlatformItself(undefined, platform)).toBe(false);
    expect(fromPlatformItself("", platform)).toBe(false);
    expect(fromPlatformItself("null", platform)).toBe(false);
  });
});

describe("the hand-over and the rules it lives under", () => {
  const source = (file: string) => readFileSync(join(import.meta.dirname, file), "utf8");

  it("both of the domain's routes are ways in, for a session already confined", () => {
    expect(confinedMayCallAuth(BEGIN_PATH)).toBe(true);
    expect(confinedMayCallAuth(ACCEPT_PATH)).toBe(true);
    expect(confinedMayCallAuth("/domain/anything-else")).toBe(false);
  });

  it("the mount reads a code on the path the plugin accepts it on", () => {
    // `domainLink.ts` names the path itself, because this module is built on
    // that one. Two spellings of one route would leave a code read by the
    // host it arrived on: on the platform's host, a whole session.
    expect(source("domainLink.ts")).toContain(`const HANDOVER_ACCEPT_PATH = "${ACCEPT_PATH}";`);
  });

  it("the platform's route is not one a confined session may call", () => {
    // Refused by default: not under a workspace, and not on the open list.
    expect(source("confinement.ts")).not.toContain("/api/handover");
  });

  it("a proof is recorded only for a record the server marked, on the session just checked", () => {
    // B136. The mark is written by the route, after it has asked whether the
    // platform's own session is fresh; the plugin records it on the session
    // it made and has already found to be confined.
    const plugin = source("domainHandoverPlugin.ts");
    const recorded = plugin.indexOf("await recordStepUp(user.id, session.token)");
    expect(recorded).toBeGreaterThan(plugin.indexOf("if (record.proved) {"));
    expect(recorded).toBeGreaterThan(
      plugin.indexOf("stored?.scopeWorkspaceId !== bound.workspaceId"),
    );
    const route = readFileSync(join(import.meta.dirname, "../routes/handover.ts"), "utf8");
    expect(route.indexOf("proved = true;")).toBeGreaterThan(route.indexOf("if (!state.fresh) {"));
    // One place sets it, and it is not from the request.
    expect(route.match(/proved = /g)).toHaveLength(2);
    expect(route).not.toMatch(/proved:\s*body\./);
  });

  it("the session a browser arrived with ends only once its new one is good", () => {
    // B143. After every refusal there is, and before the cookie is replaced.
    const plugin = source("domainHandoverPlugin.ts");
    const ended = plugin.indexOf("deleteSession(previous.token)");
    expect(ended).toBeGreaterThan(plugin.lastIndexOf("throw refuse("));
    expect(ended).toBeLessThan(plugin.indexOf("await setSessionCookie("));
    // One session is ended there, and it is the one the cookie named: not
    // every session the person has on the domain.
    expect(plugin).not.toMatch(/deleteSessions\(|revokeSessions|delete\(sessions\)/);
  });

  it("the plugin checks the session it made, not only the one it meant to make", () => {
    const plugin = source("domainHandoverPlugin.ts");
    expect(plugin).toContain("stored?.scopeWorkspaceId !== bound.workspaceId");
    expect(plugin.indexOf("stored?.scopeWorkspaceId")).toBeLessThan(
      plugin.indexOf("await setSessionCookie("),
    );
  });
});
