import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { isPrivatePeer, trustProxyOption } from "./trustProxy";

describe("trustProxyOption", () => {
  it("keeps the plain forms", () => {
    expect(trustProxyOption("")).toBe(false);
    expect(trustProxyOption("0")).toBe(false);
    expect(trustProxyOption("true")).toBe(true);
    expect(trustProxyOption(" 10.0.0.1, 10.0.0.0/8 ")).toEqual(["10.0.0.1", "10.0.0.0/8"]);
  });

  it("turns a hop count into trust of private peers only, never a bare number", () => {
    const trust = trustProxyOption("1");
    expect(typeof trust).toBe("function");
    const fn = trust as (address: string, hop: number) => boolean;
    // Caddy on the Docker network or the host.
    expect(fn("172.18.0.5", 0)).toBe(true);
    expect(fn("127.0.0.1", 0)).toBe(true);
    expect(fn("::ffff:10.1.2.3", 0)).toBe(true);
    // A client that reached the server directly cannot vouch for itself.
    expect(fn("203.0.113.9", 0)).toBe(false);
    // Only as many hops as configured.
    expect(fn("172.18.0.5", 1)).toBe(false);
  });
});

describe("isPrivatePeer", () => {
  it("knows the private, loopback and link-local ranges", () => {
    for (const address of [
      "10.0.0.1",
      "192.168.1.1",
      "172.31.255.255",
      "::1",
      "fd00::1",
      "fe80::1",
    ])
      expect(isPrivatePeer(address), address).toBe(true);
    for (const address of ["172.32.0.1", "8.8.8.8", "2001:db8::1", "not-an-ip"])
      expect(isPrivatePeer(address), address).toBe(false);
  });
});

/**
 * B111 — which address the server sees, on the two ways into a deployment
 * that has both a CDN and customers' own domains. Driven through Fastify
 * itself, because the claim is about what `request.ip` comes to, not about
 * what this module returns.
 *
 * `198.51.100.0/24` stands in for a CDN's published range, `172.18.0.5` for
 * Caddy on the Docker network, `203.0.113.x` for visitors.
 */
describe("the client address behind Caddy, with and without a CDN", () => {
  const CADDY = "172.18.0.5";
  const CDN = "198.51.100.7";
  const VISITOR = "203.0.113.9";

  async function seenAs(trustProxy: string, forwardedFor: string): Promise<string> {
    const app = Fastify({ trustProxy: trustProxyOption(trustProxy) });
    app.get("/ip", async (request) => request.ip);
    try {
      const response = await app.inject({
        method: "GET",
        url: "/ip",
        remoteAddress: CADDY,
        headers: { "x-forwarded-for": forwardedFor },
      });
      return response.body;
    } finally {
      await app.close();
    }
  }

  it("is the visitor's with one hop and no CDN", async () => {
    // Caddy discards what the visitor sent and writes what it saw.
    expect(await seenAs("1", VISITOR)).toBe(VISITOR);
  });

  it("is the CDN's, for everybody, when a CDN is counted as a second hop", async () => {
    // What the compose file used to advise. A count trusts private peers
    // only, and a CDN is on a public address: the chain stops at it.
    expect(await seenAs("2", `${VISITOR}, ${CDN}`)).toBe(CDN);
  });

  const LISTED = "172.16.0.0/12, 198.51.100.0/24";

  it("is the visitor's through the CDN when its ranges are listed", async () => {
    expect(await seenAs(LISTED, `${VISITOR}, ${CDN}`)).toBe(VISITOR);
  });

  it("is the visitor's on a custom domain, which does not go through the CDN", async () => {
    // Same setting, the other way in: Caddy saw the visitor directly.
    expect(await seenAs(LISTED, VISITOR)).toBe(VISITOR);
  });

  it("is not whatever a visitor through the CDN claims to be", async () => {
    // The CDN appends the address it saw to whatever the visitor sent.
    expect(await seenAs(LISTED, `10.9.9.9, ${VISITOR}, ${CDN}`)).toBe(VISITOR);
  });
});
