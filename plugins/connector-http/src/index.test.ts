import { describe, expect, it } from "vitest";
import { assertPublicHost, atPath, isBlockedIp, parseCsvRows } from "./index";

describe("connector-http SSRF guard", () => {
  it("blocks loopback, private, link-local and CGNAT IPv4", () => {
    for (const ip of [
      "127.0.0.1",
      "0.0.0.0",
      "10.1.2.3",
      "172.16.5.4",
      "172.31.255.255",
      "192.168.0.1",
      "169.254.169.254", // cloud metadata
      "100.64.0.1", // CGNAT
      "224.0.0.1", // multicast
    ]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
  });

  it("blocks loopback, ULA, link-local and IPv4-mapped IPv6", () => {
    for (const ip of ["::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "::ffff:127.0.0.1"]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
  });

  it("allows ordinary public addresses", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "203.0.113.10", "2606:4700:4700::1111"]) {
      expect(isBlockedIp(ip), ip).toBe(false);
    }
  });

  it("rejects non-IP strings", () => {
    expect(isBlockedIp("not-an-ip")).toBe(true);
  });

  it("rejects localhost and internal names before resolving", async () => {
    await expect(assertPublicHost("localhost")).rejects.toThrow();
    await expect(assertPublicHost("foo.internal")).rejects.toThrow();
    await expect(assertPublicHost("127.0.0.1")).rejects.toThrow();
    await expect(assertPublicHost("[::1]".replace(/[[\]]/g, ""))).rejects.toThrow();
  });
});

describe("atPath", () => {
  it("reads dot paths and returns undefined for misses", () => {
    expect(atPath({ a: { b: [1, 2] } }, "a.b")).toEqual([1, 2]);
    expect(atPath({ a: 1 }, "a.b.c")).toBeUndefined();
    expect(atPath([1, 2], "")).toEqual([1, 2]);
  });
});

/**
 * `csv-url`'s parsing step (M39 P2) — the fetch itself is SSRF-guarded and so
 * cannot be pointed at a local fixture in a unit test; see `fetchRows`'s own
 * comment. This is everything downstream of getting the text back.
 */
describe("parseCsvRows", () => {
  it("keys each row by its header", () => {
    expect(parseCsvRows("Name,Age\nAda,30\nGrace,40")).toEqual([
      { Name: "Ada", Age: "30" },
      { Name: "Grace", Age: "40" },
    ]);
  });

  it("skips blank lines", () => {
    expect(parseCsvRows("Name\n\nAda\n\n\nGrace\n")).toEqual([{ Name: "Ada" }, { Name: "Grace" }]);
  });

  it("honours CSV quoting, including an embedded comma", () => {
    expect(parseCsvRows('Name,Note\n"Doe, Jane","hi"')).toEqual([
      { Name: "Doe, Jane", Note: "hi" },
    ]);
  });

  it("returns an empty array for an empty source", () => {
    expect(parseCsvRows("")).toEqual([]);
  });
});
