import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CHALLENGE_PATH,
  domainLimitError,
  newVerificationToken,
  normaliseDomain,
  verifyDomainOwnership,
} from "./domains";

describe("normaliseDomain (M49)", () => {
  it("accepts a plain hostname", () => {
    expect(normaliseDomain("App.Acme.COM")).toBe("app.acme.com");
  });
  it("strips scheme, port and path from a pasted URL", () => {
    expect(normaliseDomain("https://app.acme.com:8080/portal")).toBe("app.acme.com");
  });
  it("rejects internal / loopback names", () => {
    expect(normaliseDomain("localhost")).toBeNull();
    expect(normaliseDomain("db.internal")).toBeNull();
    expect(normaliseDomain("thing.local")).toBeNull();
  });
  it("rejects malformed hostnames", () => {
    expect(normaliseDomain("no-dot")).toBeNull();
    expect(normaliseDomain("-bad.example.com")).toBeNull();
    expect(normaliseDomain("a b.com")).toBeNull();
  });
});

describe("newVerificationToken", () => {
  it("is prefixed and unique", () => {
    const a = newVerificationToken();
    const b = newVerificationToken();
    expect(a).toMatch(/^simitless-verify-[0-9a-f]{32}$/);
    expect(a).not.toBe(b);
  });
});

describe("verifyDomainOwnership HTTP method", () => {
  let server: Server;
  let host: string;
  const token = "simitless-verify-abc123";

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === CHALLENGE_PATH) {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end(`${token}\n`); // trailing whitespace must be tolerated
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    if (addr && typeof addr === "object") host = `127.0.0.1:${addr.port}`;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it("verifies when the well-known file matches the token", async () => {
    const result = await verifyDomainOwnership(host, token, { allowLocal: true });
    expect(result).toEqual({ ok: true, method: "http" });
  });

  it("fails when the token does not match", async () => {
    const result = await verifyDomainOwnership(host, "wrong-token", { allowLocal: true });
    expect(result.ok).toBe(false);
  });
});

// B117 — a count per workspace in place of a paywall.
describe("the limit on a workspace's custom domains", () => {
  it("lets a workspace under its limit claim another", () => {
    expect(domainLimitError(0, 10)).toBeNull();
    expect(domainLimitError(9, 10)).toBeNull();
  });

  it("refuses at the limit, and says both numbers", () => {
    expect(domainLimitError(10, 10)).toBe(
      "this workspace has 10 custom domains, and its limit is 10; remove one, or ask for the limit to be raised",
    );
    // Over it, as after an operator lowers a limit: nothing is taken away,
    // and nothing more is added.
    expect(domainLimitError(12, 10)).toContain("has 12 custom domains");
    expect(domainLimitError(1, 1)).toContain("has 1 custom domain,");
  });

  it("reads zero as no limit, as every quota here does", () => {
    expect(domainLimitError(0, 0)).toBeNull();
    expect(domainLimitError(5000, 0)).toBeNull();
  });
});
