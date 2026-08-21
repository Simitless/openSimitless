import { describe, expect, it } from "vitest";
import { relyingPartyOf } from "./passkeyRelyingParty";

describe("relyingPartyOf", () => {
  it("takes the domain from the web app, port and all stripped from the id", () => {
    expect(relyingPartyOf("https://app.example.com")).toEqual({
      rpID: "app.example.com",
      origin: "https://app.example.com",
    });
  });

  it("keeps the port on the origin, because the ceremony is checked against it", () => {
    expect(relyingPartyOf("http://localhost:5173")).toEqual({
      rpID: "localhost",
      origin: "http://localhost:5173",
    });
  });

  it("drops a trailing slash — simplewebauthn compares origins as strings", () => {
    expect(relyingPartyOf("https://example.com/")?.origin).toBe("https://example.com");
  });

  it("ignores a path, which is not part of an origin", () => {
    expect(relyingPartyOf("https://example.com/app")?.origin).toBe("https://example.com");
  });

  it("refuses plain http off localhost rather than enrol an unusable credential", () => {
    expect(relyingPartyOf("http://example.com")).toBeNull();
  });

  it("refuses what it cannot parse", () => {
    expect(relyingPartyOf("")).toBeNull();
    expect(relyingPartyOf("example.com")).toBeNull();
  });
});
