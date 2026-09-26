import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { apiTokenRefusal } from "./session";

/**
 * P-S3 — API tokens were accepted on the routes that change who an account
 * is: a workspace-scoped token could add an address, verify it, promote it to
 * primary and reset the password through it.
 *
 * The refusal is declared per route (`sessionOnly`), so this holds the list:
 * every address, token and device-forgetting route in `routes/me.ts` must
 * carry the declaration. A new identity route added without it fails here,
 * which is the whole point — the declaration is easy to forget and silent
 * when forgotten.
 */
describe("identity routes refuse API tokens", () => {
  it("refuses a token only where the route declares it", () => {
    expect(apiTokenRefusal({ viaApiToken: true, sessionOnly: true })).toMatch(/API tokens/);
    expect(apiTokenRefusal({ viaApiToken: false, sessionOnly: true })).toBeNull();
    expect(apiTokenRefusal({ viaApiToken: true, sessionOnly: undefined })).toBeNull();
  });

  it("declares sessionOnly on every identity route in me.ts", () => {
    const source = readFileSync(join(__dirname, "../routes/me.ts"), "utf8");
    const route =
      /scoped\.(get|post|delete|patch|put)\(\s*"(\/me\/(?:emails|tokens)[^"]*|\/me\/devices\/:deviceId)"/g;
    const found: string[] = [];
    for (const match of source.matchAll(route)) {
      // The options object sits between the path and the handler.
      const rest = source.slice(match.index! + match[0].length);
      const options = rest.slice(0, rest.search(/async \(/));
      found.push(`${match[1]} ${match[2]}`);
      expect(options, `${match[1]!.toUpperCase()} ${match[2]} is not sessionOnly`).toMatch(
        /SESSION_ONLY/,
      );
    }
    // The list is not allowed to shrink by accident either.
    expect(found).toEqual(
      expect.arrayContaining([
        "delete /me/devices/:deviceId",
        "get /me/tokens",
        "post /me/tokens",
        "delete /me/tokens/:tokenId",
        "get /me/emails",
        "post /me/emails",
        "post /me/emails/:emailId/resend",
        "delete /me/emails/:emailId",
        "post /me/emails/:emailId/primary",
      ]),
    );
  });

  it("wants a fresh step-up to add an address or change the primary", () => {
    const source = readFileSync(join(__dirname, "../routes/me.ts"), "utf8");
    for (const path of ["/me/emails", "/me/emails/:emailId/primary"]) {
      const at = source.search(new RegExp(`scoped\\.post\\(\\s*"${path}",`));
      expect(at, path).toBeGreaterThan(-1);
      const rest = source.slice(at);
      expect(rest.slice(0, rest.search(/async \(/)), path).toMatch(/preHandler: requireStepUp/);
    }
  });
});
