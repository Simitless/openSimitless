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
