import { describe, expect, it } from "vitest";
import { domainTarget } from "./domainTarget";

describe("what a customer points their domain at", () => {
  it("is the platform's own host when nothing is configured", () => {
    expect(domainTarget("", "https://apps.example.com")).toBe("apps.example.com");
    expect(domainTarget("   ", "https://apps.example.com/")).toBe("apps.example.com");
    // A local run: the one name there is.
    expect(domainTarget("", "http://localhost:5173")).toBe("localhost");
  });

  it("is the operator's name when they set one", () => {
    // A DNS-only name beside a platform name that goes through a CDN.
    expect(domainTarget("domains.example.com", "https://apps.example.com")).toBe(
      "domains.example.com",
    );
  });

  it("is a bare host name, whatever was pasted", () => {
    const web = "https://apps.example.com";
    expect(domainTarget("https://Domains.Example.com/", web)).toBe("domains.example.com");
    expect(domainTarget("domains.example.com:443", web)).toBe("domains.example.com");
    expect(domainTarget("domains.example.com.", web)).toBe("domains.example.com");
  });

  it("falls back to the platform's host for a setting that is not a host name", () => {
    const web = "https://apps.example.com";
    for (const wrong of ["203.0.113.5 or so", "under_score.example.com", "-bad.example.com", "a b"])
      expect(domainTarget(wrong, web), wrong).toBe("apps.example.com");
  });

  it("is nothing when neither is a host name", () => {
    expect(domainTarget("", "not a url at all")).toBeNull();
  });
});
