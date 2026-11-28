import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../app";
import { recordedRoutes } from "../modules/openapi";
import {
  authPathOf,
  CONFINED_OPEN_ROUTES,
  confinedMayCallAuth,
  confinedVerdict,
  confinedWorkspaces,
  decodeScope,
  encodeScope,
  refusal,
  scopeOfSession,
} from "./confinement";

/**
 * B130. A session made on a custom domain is good for that domain's
 * workspace. The property worth testing is not "these routes are refused"
 * but "a route nobody has thought about is refused": the list of what a
 * confined session may reach is short and closed, and everything else falls
 * outside it by default.
 */

const WS = "ws_01m7bhnnnmer79r6m8pt8crgv7";
const OTHER = "ws_01m7bhnnnmer79r6m8pt8crgv8";
const scope = { workspaceId: WS, domain: "crm.acme.com" };

describe("what a confined session may reach", () => {
  it("a route under its own workspace, and not the same route under another", () => {
    const route = { method: "GET", pattern: "/api/workspaces/:workspaceId/applications" };
    expect(confinedVerdict(scope, { ...route, workspaceId: WS })).toEqual({ allowed: true });
    expect(confinedVerdict(scope, { ...route, workspaceId: OTHER }).allowed).toBe(false);
  });

  it("the portal of its own workspace, which never checks membership, and no other tenant's", () => {
    const route = { method: "GET", pattern: "/api/portal/:workspaceId/:appId/entries" };
    expect(confinedVerdict(scope, { ...route, workspaceId: WS }).allowed).toBe(true);
    expect(confinedVerdict(scope, { ...route, workspaceId: OTHER }).allowed).toBe(false);
  });

  it("nothing outside a workspace that is not named", () => {
    for (const [method, pattern] of [
      ["GET", "/api/me/tokens"],
      ["POST", "/api/me/tokens"],
      ["GET", "/api/notifications"],
      ["POST", "/api/workspaces"],
      ["GET", "/api/admin/users"],
      ["POST", "/api/me/step-up"],
      // A route that does not exist yet.
      ["GET", "/api/me/something-added-next-year"],
    ] as const) {
      expect(confinedVerdict(scope, { method, pattern }), pattern).toEqual({
        allowed: false,
        error: refusal(scope),
      });
    }
  });

  it("the few things outside a workspace a page cannot be drawn without", () => {
    expect(confinedVerdict(scope, { method: "GET", pattern: "/api/workspaces" }).allowed).toBe(
      true,
    );
    expect(confinedVerdict(scope, { method: "GET", pattern: "/api/me/prefs" }).allowed).toBe(true);
    // The method is part of it: reading the list is not creating a workspace.
    expect(confinedVerdict(scope, { method: "POST", pattern: "/api/workspaces" }).allowed).toBe(
      false,
    );
  });

  it("goes by the route's own shape, not by a workspace id somewhere in the request", () => {
    // `:workspaceId` has to be a segment of the pattern. A route that merely
    // mentions workspaces, with the right id in hand, is still outside one.
    expect(
      confinedVerdict(scope, { method: "GET", pattern: "/api/me/tokens", workspaceId: WS }).allowed,
    ).toBe(false);
    expect(
      confinedVerdict(scope, {
        method: "GET",
        pattern: "/api/things/:workspaceIdentifier",
        workspaceId: WS,
      }).allowed,
    ).toBe(false);
    // And a route under a workspace with no id resolved is not "its own".
    expect(
      confinedVerdict(scope, { method: "GET", pattern: "/api/workspaces/:workspaceId" }).allowed,
    ).toBe(false);
  });

  it("says which domain it is for, so the refusal can be acted on", () => {
    expect(refusal(scope)).toContain("crm.acme.com");
    expect(refusal(scope)).toContain("sign in on the platform itself");
  });
});

describe("the auth library's routes, for a confined session", () => {
  it("may be used to get in, to read the session, and to leave", () => {
    for (const path of [
      "/get-session",
      "/sign-out",
      "/sign-in/email",
      "/sign-in/social",
      "/sign-in/magic-link",
      "/sign-up/email",
      "/magic-link/verify",
      "/callback/google",
      "/oauth2/callback/oidc",
      "/two-factor/verify-totp",
      "/two-factor/verify-backup-code",
      "/passkey/verify-authentication",
      "/verify-email",
      "/reset-password",
      "/reset-password/some-token",
    ]) {
      expect(confinedMayCallAuth(path), path).toBe(true);
    }
  });

  it("may not be used to change the account", () => {
    for (const path of [
      "/change-password",
      "/change-email",
      "/update-user",
      "/delete-user",
      "/list-sessions",
      "/revoke-session",
      "/revoke-sessions",
      "/revoke-other-sessions",
      "/link-social",
      "/unlink-account",
      "/list-accounts",
      "/set-password",
      "/two-factor/enable",
      "/two-factor/disable",
      "/two-factor/get-totp-uri",
      "/two-factor/generate-backup-codes",
      "/passkey/generate-register-options",
      "/passkey/verify-registration",
      "/passkey/delete-passkey",
      "/passkey/list-user-passkeys",
      "/send-verification-email",
      // Close to an open one, and not it.
      "/get-session-extended",
      "/reset-passwords",
      // A route the library adds in its next version.
      "/something-new",
      "",
    ]) {
      expect(confinedMayCallAuth(path), path).toBe(false);
    }
  });
});

describe("the path the auth library will serve, not the one that was sent", () => {
  const base = "https://apps.example.com";
  const served = (url: string) => authPathOf(url, base);

  it("is what follows /api/auth, without the query", () => {
    expect(served("/api/auth/get-session")).toBe("/get-session");
    expect(served("/api/auth/magic-link/verify?token=abc&callbackURL=%2F")).toBe(
      "/magic-link/verify",
    );
  });

  it("folds dot segments, as the request handed to the library does", () => {
    // Found in review: on the raw string this starts with /sign-in/ and was
    // let through; the library would have served /change-password.
    for (const sneaky of [
      "/api/auth/sign-in/../change-password",
      "/api/auth/sign-in/%2e%2e/change-password",
      "/api/auth/sign-in/%2E%2E/change-password",
      "/api/auth/sign-up/email/../../change-password",
      "/api/auth/./change-password",
    ]) {
      expect(served(sneaky), sneaky).toBe("/change-password");
      expect(confinedMayCallAuth(served(sneaky)), sneaky).toBe(false);
    }
  });

  it("is not on any list once it has left /api/auth", () => {
    for (const out of ["/api/auth/../workspaces", "/api/auth/sign-in/../../me/tokens"]) {
      expect(served(out).startsWith("/api/"), out).toBe(true);
      expect(confinedMayCallAuth(served(out)), out).toBe(false);
    }
  });

  it("does not turn an odd spelling of an open route into something else", () => {
    // Refused rather than guessed at: the library would not serve these as
    // the open route either.
    for (const odd of ["/api/auth//get-session", "/api/auth/Get-Session"]) {
      expect(confinedMayCallAuth(served(odd)), odd).toBe(false);
    }
    // An encoded slash stays inside its segment; it is still under /sign-in/.
    expect(served("/api/auth/sign-in/..%2Fchange-password")).toBe("/sign-in/..%2Fchange-password");
    // Below an open route is still that route's family, and nothing else's.
    expect(confinedMayCallAuth(served("/api/auth/get-session/"))).toBe(true);
  });
});

describe("saying where a session was asked for", () => {
  it("round-trips the platform's own host and a custom domain", () => {
    expect(decodeScope(encodeScope(null))).toBeNull();
    expect(decodeScope(encodeScope(scope))).toEqual(scope);
  });

  it("tells 'nobody said' apart from 'the platform's host'", () => {
    // The first must not create a session; the second creates a whole one.
    expect(decodeScope(undefined)).toBeUndefined();
    expect(decodeScope(null)).toBeUndefined();
    expect(decodeScope("")).toBeUndefined();
    expect(decodeScope(encodeScope(null))).toBeNull();
  });

  it("reads nothing into a value it does not recognise", () => {
    expect(decodeScope(WS)).toBeUndefined();
    expect(decodeScope(`${WS} crm.acme.com and more`)).toBeUndefined();
  });

  it("reads a stored session's scope, and none from an ordinary session", () => {
    expect(scopeOfSession({ scopeWorkspaceId: WS, scopeDomain: "crm.acme.com" })).toEqual(scope);
    expect(scopeOfSession({ scopeWorkspaceId: null, scopeDomain: null })).toBeNull();
    expect(scopeOfSession({})).toBeNull();
  });
});

describe("what a confined socket hears about", () => {
  it("its own workspace, while the person is still in it", () => {
    expect([...confinedWorkspaces(new Set([WS, OTHER]), scope)]).toEqual([WS]);
    // Removed from the workspace since: nothing, not everything else.
    expect([...confinedWorkspaces(new Set([OTHER]), scope)]).toEqual([]);
  });

  it("everything the person is in, for an ordinary session", () => {
    expect([...confinedWorkspaces(new Set([WS, OTHER]), null)].sort()).toEqual([WS, OTHER].sort());
  });
});

/**
 * The two things a unit test of the rule cannot see: that the list of open
 * routes names routes that exist, and that nothing reads a session without
 * going through the rule.
 */
describe("the rule and the server it is a rule for", () => {
  // Built once: the cost is the same quarter-second the OpenAPI test pays,
  // and under a loaded machine rather more.
  beforeAll(async () => {
    await buildApp();
  }, 60_000);

  it("every route a confined session is allowed outside a workspace really exists", () => {
    const registered = new Set(recordedRoutes().map((route) => `${route.method} ${route.url}`));
    for (const open of CONFINED_OPEN_ROUTES) {
      expect(registered.has(open), open).toBe(true);
      expect(open, "an open route is by definition outside a workspace").not.toContain(
        ":workspaceId",
      );
    }
  });

  it("the open routes are these, and adding one is a decision", () => {
    expect([...CONFINED_OPEN_ROUTES].sort()).toEqual([
      "GET /api/me/prefs",
      // B136 — reading whether a proof is needed. Giving one is not here.
      "GET /api/me/step-up",
      "GET /api/me/terms",
      "GET /api/search",
      "GET /api/workspaces",
      "POST /api/feedback",
      "POST /api/me/prefs",
      "POST /api/me/terms/accept",
    ]);
  });

  it("only one place asks the auth library for a session", () => {
    // `sessionOf` in auth/session.ts returns the session *with* what it is
    // good for. A second caller of `getSession` is a way to be signed in
    // without being confined, so there must not be one.
    const src = path.resolve(import.meta.dirname, "..");
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
          const hits = readFileSync(full, "utf8").match(/\.api\.getSession\(/g)?.length ?? 0;
          if (hits > 0) offenders.push(`${path.relative(src, full)} ×${hits}`);
        }
      }
    };
    walk(src);
    expect(offenders).toEqual(["auth/session.ts ×1"]);
  });

  it("only the routes that hand a request to the auth library say where it came from", () => {
    // `SCOPE_HEADER` is trusted by the session hook. It may be set where the
    // server itself builds the request and nowhere else.
    const src = path.resolve(import.meta.dirname, "..");
    const setters: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
          if (/SCOPE_HEADER\b/.test(readFileSync(full, "utf8"))) {
            setters.push(path.relative(src, full));
          }
        }
      }
    };
    walk(src);
    expect(setters.sort()).toEqual([
      "app.ts",
      "auth/auth.ts",
      "auth/confinement.ts",
      // B134 — reads it, as the session hook in `auth/auth.ts` does: the
      // hand-over's routes are told which domain they are on by the mount.
      "auth/domainHandoverPlugin.ts",
      "routes/portal.ts",
    ]);
  });
});
