import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { carriesPassword, PASSWORD_FIELDS, passwordRefusal } from "./passwordHost";

/**
 * B135. A password is the one credential worth the whole account that does
 * not expire, and a custom domain is a hostname its tenant controls. The
 * server takes none there.
 */

describe("a request that carries a password", () => {
  it("is one with a password field, under any of the names the auth library uses", () => {
    expect(carriesPassword({ email: "a@example.test", password: "hunter2hunter2" })).toBe(true);
    expect(carriesPassword({ token: "t", newPassword: "hunter2hunter2" })).toBe(true);
    expect(carriesPassword({ currentPassword: "a", newPassword: "b" })).toBe(true);
    expect(carriesPassword({ currentPassword: "hunter2hunter2" })).toBe(true);
  });

  it("is one whatever the field holds", () => {
    // An empty or malformed password is still a request to use one here.
    expect(carriesPassword({ password: "" })).toBe(true);
    expect(carriesPassword({ password: 7 })).toBe(true);
    expect(carriesPassword({ password: { nested: true } })).toBe(true);
  });

  it("is not one without such a field", () => {
    expect(carriesPassword({ email: "a@example.test" })).toBe(false);
    expect(carriesPassword({ token: "t", callbackURL: "/portal" })).toBe(false);
    expect(carriesPassword({ password: undefined })).toBe(false);
    expect(carriesPassword({ password: null })).toBe(false);
    expect(carriesPassword({})).toBe(false);
  });

  it("is not one for a body that is not an object", () => {
    for (const body of [undefined, null, "password", 7, true, ["password"], [{ password: "x" }]]) {
      expect(carriesPassword(body), JSON.stringify(body)).toBe(false);
    }
  });

  it("goes by the field's exact name, and only at the top", () => {
    // What the auth library reads. A field it does not read is not a password
    // to it, and refusing on a guess would refuse a workspace's own settings.
    expect(carriesPassword({ Password: "x" })).toBe(false);
    expect(carriesPassword({ passwordHint: "x" })).toBe(false);
    expect(carriesPassword({ smtp: { password: "x" } })).toBe(false);
  });
});

describe("what a refused request is told", () => {
  const scope = { workspaceId: "ws_01abc", domain: "crm.acme.com" };

  it("says where it was refused and where to go, by name", () => {
    const refusal = passwordRefusal(scope, "https://app.simitless.example/");
    expect(refusal.error).toContain("crm.acme.com");
    expect(refusal.error).toContain("app.simitless.example");
    expect(refusal.error).not.toContain("https://");
  });

  it("carries the platform's address and a flag, for a client that acts on it", () => {
    const refusal = passwordRefusal(scope, "https://app.simitless.example");
    expect(refusal.passwordElsewhere).toBe(true);
    expect(refusal.platformUrl).toBe("https://app.simitless.example");
  });

  it("still answers when the platform's address is not one", () => {
    expect(passwordRefusal(scope, "not a url").error).toContain("not a url");
  });
});

describe("the rule and the server it is a rule for", () => {
  const src = path.resolve(import.meta.dirname, "..");
  const read = (file: string) => readFileSync(path.join(src, file), "utf8");

  it("the auth mount asks it before anything is handed to the auth library", () => {
    const app = read("app.ts");
    const asked = app.indexOf("carriesPassword(request.body)");
    expect(asked).toBeGreaterThan(-1);
    expect(asked).toBeLessThan(app.indexOf("await auth.handler(webRequest)"));
    // …and after the limiter, so a guess sent to a custom domain is counted.
    expect(asked).toBeGreaterThan(app.indexOf("tooManyAttempts(reply, attempts"));
  });

  it("every route of the platform's own that takes a password has been decided", () => {
    // The body rule covers `/api/auth/*`. Outside it, a schema field called
    // `password` may be the account's or may be a mail server's, and only a
    // person can say which. So each one is listed here with the answer, and a
    // new one fails this test until somebody gives it.
    const decided: Record<string, string> = {
      // The account's own, from somebody not signed in: refused on a custom
      // domain, in the route.
      "routes/portal.ts": "account",
    };
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
          const fields = new RegExp(`\\b(${PASSWORD_FIELDS.join("|")})\\??:\\s*z\\.`);
          if (fields.test(readFileSync(full, "utf8"))) found.push(path.relative(src, full));
        }
      }
    };
    walk(path.join(src, "routes"));
    expect(found.sort()).toEqual(Object.keys(decided).sort());
    // And the one that is the account's does refuse.
    const portal = read("routes/portal.ts");
    expect(portal).toContain("if (onDomain) return reply.code(403).send(passwordRefusal(");
    expect(portal.indexOf("passwordRefusal(onDomain")).toBeLessThan(
      portal.indexOf("auth.api.signUpEmail("),
    );
  });

  it("the step-up, which asks for the password again, is not open to a confined session", () => {
    // It reads its body without a schema, so the scan above cannot see it.
    // It needs a session, and a session on a custom domain is confined
    // (B130): `POST /api/me/step-up` is refused to it by default.
    // Reading whether a proof is needed is open to it (B136); giving one,
    // which is where the password goes, is not.
    const confinement = read("auth/confinement.ts");
    expect(confinement).toContain('"GET /api/me/step-up"');
    expect(confinement).not.toContain('"POST /api/me/step-up"');
  });
});
