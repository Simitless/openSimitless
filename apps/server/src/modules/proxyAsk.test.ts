import { describe, expect, it } from "vitest";
import { isProxyCertificateQuestion } from "./proxyAsk";

const ask = "/api/public/domain?domain=apps.acme.com";
const fromCaddy = { url: ask, peer: "172.18.0.5", forwardedFor: undefined };

describe("the proxy's certificate question", () => {
  it("is recognised when Caddy asks it from inside", () => {
    expect(isProxyCertificateQuestion(fromCaddy)).toBe(true);
    expect(isProxyCertificateQuestion({ ...fromCaddy, peer: "::ffff:10.0.0.4" })).toBe(true);
    expect(isProxyCertificateQuestion({ ...fromCaddy, peer: "127.0.0.1" })).toBe(true);
  });

  it("is not anything that came through a proxy", () => {
    // Caddy writes this header on everything it forwards; a visitor asking
    // the same question in the same words still arrives with it.
    expect(isProxyCertificateQuestion({ ...fromCaddy, forwardedFor: "203.0.113.9" })).toBe(false);
    expect(isProxyCertificateQuestion({ ...fromCaddy, forwardedFor: "" })).toBe(false);
    expect(isProxyCertificateQuestion({ ...fromCaddy, forwardedFor: ["203.0.113.9"] })).toBe(false);
  });

  it("is not a caller on a public address, forwarded or not", () => {
    expect(isProxyCertificateQuestion({ ...fromCaddy, peer: "203.0.113.9" })).toBe(false);
    expect(isProxyCertificateQuestion({ ...fromCaddy, peer: undefined })).toBe(false);
    expect(isProxyCertificateQuestion({ ...fromCaddy, peer: "not-an-address" })).toBe(false);
  });

  it("is only that one route, asked in Caddy's own words", () => {
    // The web app's question (`?host=`) is a visitor's, and stays limited.
    const inside = { peer: "172.18.0.5", forwardedFor: undefined };
    for (const url of [
      "/api/public/domain?host=apps.acme.com",
      "/api/public/domain",
      "/api/public/domains?domain=apps.acme.com",
      "/api/public/p/abc?domain=apps.acme.com",
      "/api/open/ws/app?domain=apps.acme.com",
    ]) {
      expect(isProxyCertificateQuestion({ url, ...inside }), url).toBe(false);
    }
  });
});
