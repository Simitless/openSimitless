import { describe, expect, it } from "vitest";
import { isPrivateAddress } from "./geoip";

describe("isPrivateAddress", () => {
  it("knows the addresses no provider could answer for", () => {
    for (const ip of [
      "10.1.2.3",
      "127.0.0.1",
      "192.168.1.10",
      "172.16.0.1",
      "172.31.255.254",
      "169.254.1.1",
      "100.64.0.1",
      "::1",
      "fe80::1",
      "fd00::1",
      "::ffff:192.168.0.1",
    ]) {
      expect(isPrivateAddress(ip), `${ip} should be private`).toBe(true);
    }
  });

  it("lets a public address through", () => {
    for (const ip of ["203.0.113.9", "8.8.8.8", "172.32.0.1", "2001:db8::1"]) {
      expect(isPrivateAddress(ip), `${ip} should be public`).toBe(false);
    }
  });

  it("treats nothing at all as private, rather than looking it up", () => {
    expect(isPrivateAddress("")).toBe(true);
    expect(isPrivateAddress("   ")).toBe(true);
  });
});
