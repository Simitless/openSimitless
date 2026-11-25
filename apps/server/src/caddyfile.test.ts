import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * B111 — the shipped proxy config, read as text.
 *
 * This is not `caddy validate`, and does not replace it: no Caddy binary is
 * available where this suite runs, and only Caddy knows whether a directive
 * is spelled the way the installed version wants (the command is at the top
 * of the Caddyfile). What this pins is the handful of properties the design
 * rests on and a later edit could undo without any parser objecting:
 *
 * - a customer's domain is served by **the same site body** as the
 *   platform's own, so its headers and framing rules cannot drift;
 * - a certificate is only ever ordered after **asking the server**, at a
 *   path the server really serves;
 * - nothing in a comment is something Caddy substitutes before it parses.
 */
const root = path.resolve(import.meta.dirname, "../../..");
const caddyfile = readFileSync(path.join(root, "docker/caddy/Caddyfile"), "utf8");

/** The file with comments removed: a `#` starts one at the start of a token. */
const code = caddyfile
  .split("\n")
  .map((line) => line.replace(/(^|\s)#.*$/, ""))
  .join("\n");

/** Top-level blocks as `[header, body]`, by matching braces. */
function topLevelBlocks(text: string): [string, string][] {
  const blocks: [string, string][] = [];
  let depth = 0;
  let header = "";
  let body = "";
  for (const char of text) {
    if (char === "{" && !header.endsWith("$") && depth === 0) {
      depth = 1;
      continue;
    }
    if (depth === 0) {
      header += char;
      continue;
    }
    if (char === "{") depth++;
    if (char === "}") depth--;
    if (depth === 0) {
      blocks.push([header.trim(), body]);
      header = "";
      body = "";
      continue;
    }
    body += char;
  }
  expect(depth, "braces balance").toBe(0);
  expect(header.trim(), "nothing after the last block").toBe("");
  return blocks;
}

// `{$DOMAIN}` is an address, not a block: stand a word in for it first.
const blocks = topLevelBlocks(code.replace(/\{\$DOMAIN\}/g, "PLATFORM_HOST"));
const bodyOf = (header: string) => blocks.find(([name]) => name === header)?.[1];

describe("the shipped Caddyfile", () => {
  it("opens with the global options, as Caddy requires", () => {
    expect(blocks[0]?.[0]).toBe("");
    expect(blocks[0]?.[1]).toContain("on_demand_tls");
  });

  it("has the platform's own site, a catch-all for customers' domains, and an http redirect", () => {
    expect(blocks.map(([name]) => name)).toEqual([
      "",
      "(spa_csp)",
      "(simitless_site)",
      "PLATFORM_HOST",
      "https://",
      "http://",
    ]);
  });

  it("serves a customer's domain with the very same body as the platform's own", () => {
    const own = bodyOf("PLATFORM_HOST") ?? "";
    const theirs = bodyOf("https://") ?? "";
    expect(own.trim()).toBe("import simitless_site");
    // The catch-all adds how its certificate is obtained, and nothing else.
    expect(theirs.replace(/\s+/g, " ").trim()).toBe("tls { on_demand } import simitless_site");
    // So everything that routes or sets a header lives in the shared snippet.
    for (const site of [own, theirs]) {
      expect(site).not.toMatch(/reverse_proxy|header|handle/);
    }
    expect(bodyOf("(simitless_site)")).toMatch(/reverse_proxy server:3001/);
    expect(bodyOf("(simitless_site)")).toMatch(/import spa_csp 'none'/);
  });

  it("orders a certificate on demand only after asking the server, at a route it serves", () => {
    const ask = /on_demand_tls\s*\{\s*ask\s+(\S+)\s*\}/.exec(blocks[0]?.[1] ?? "")?.[1];
    expect(ask).toBe("http://server:3001/api/public/domain");
    // The path is the resolver's, registered under the API's `/api` prefix.
    const routes = readFileSync(path.join(root, "apps/server/src/routes/domains.ts"), "utf8");
    expect(routes).toContain('app.get("/public/domain"');
    // And it is not routed back through a site, where it would be a visitor.
    expect(ask).not.toMatch(/^https?:\/\/(\{|localhost|PLATFORM_HOST)/);
  });

  it("believes nobody's forwarded address unless the operator names a proxy", () => {
    expect(blocks[0]?.[1]).toMatch(
      /servers\s*\{\s*trusted_proxies static \{\$TRUSTED_PROXIES:127\.0\.0\.1\/32\}\s*\}/,
    );
    // Not the private ranges: behind Docker's port mapping a visitor can
    // arrive from one, and would then be believed about who they are.
    expect(code).not.toContain("private_ranges");
  });

  it("sends a crawler on every public path to the server, the short ones included", () => {
    // B122: on a customer's domain a public page can be `/open` or
    // `/open/crm`. Caddy's `/open/*` matches the second and not the first.
    const matcher = /@linkbots \{[^}]*?\bpath ([^\n]+)/.exec(code)?.[1]?.trim().split(/\s+/) ?? [];
    for (const surface of ["open", "portal"]) {
      for (const pattern of [
        `/${surface}`,
        `/${surface}/*`,
        `/*/${surface}`,
        `/*/${surface}/*`,
        `/*/${surface}/*/*`,
      ]) {
        expect(matcher, pattern).toContain(pattern);
      }
    }
  });

  it("keeps substitutions out of comments", () => {
    // `{$NAME}` is replaced before parsing, comments included. A value with
    // a newline in it would end the comment and become configuration.
    const inComments = caddyfile
      .split("\n")
      .map((line) => /(^|\s)#(.*)$/.exec(line)?.[2] ?? "")
      .filter((comment) => comment.includes("{$"));
    expect(inComments).toEqual([]);
  });
});
