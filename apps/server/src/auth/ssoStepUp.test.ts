import { describe, expect, it } from "vitest";
import { authorizeUrl, decodeState, encodeState, safeReturnTo } from "./ssoStepUp";

const provider = {
  issuer: "https://idp.test",
  clientId: "client-1",
  clientSecret: "shh",
  name: "Acme SSO",
  scopes: ["openid", "profile", "email"],
};

describe("safeReturnTo", () => {
  it("keeps a same-origin path", () => {
    expect(safeReturnTo("/w/ws_1/a/app_1")).toBe("/w/ws_1/a/app_1");
  });

  it("refuses a protocol-relative URL, which a browser reads as another site", () => {
    // The classic open redirect that hides inside a "starts with /" check.
    expect(safeReturnTo("//evil.test/steal")).toBe("/");
  });

  it("refuses an absolute URL and anything that is not a path", () => {
    expect(safeReturnTo("https://evil.test")).toBe("/");
    expect(safeReturnTo("javascript:alert(1)")).toBe("/");
    expect(safeReturnTo(undefined)).toBe("/");
    expect(safeReturnTo("")).toBe("/");
  });
});

describe("state", () => {
  const state = {
    sessionToken: "ses_abc",
    returnTo: "/account",
    nonce: "n0nce",
    issuedAt: Date.now(),
  };

  it("round-trips what it was given", () => {
    expect(decodeState(encodeState(state))).toEqual(state);
  });

  it("refuses a tampered payload", () => {
    const [payload, signature] = encodeState(state).split(".");
    const forged = Buffer.from(
      JSON.stringify({ ...state, sessionToken: "ses_someone_else" }),
    ).toString("base64url");
    expect(decodeState(`${forged}.${signature}`)).toBeNull();
    expect(decodeState(`${payload}.not-the-signature`)).toBeNull();
    expect(decodeState("nonsense")).toBeNull();
  });

  it("expires, so a state left in a browser tab overnight is not a proof", () => {
    const old = { ...state, issuedAt: Date.now() - 11 * 60_000 };
    expect(decodeState(encodeState(old))).toBeNull();
  });
});

describe("authorizeUrl", () => {
  const url = new URL(
    authorizeUrl({
      authorizationEndpoint: "https://idp.test/authorize",
      provider,
      redirectUri: "https://app.test/api/me/step-up/sso/callback",
      state: "state-value",
      nonce: "nonce-value",
    }),
  );

  it("asks the IdP to re-authenticate rather than reuse its session", () => {
    expect(url.searchParams.get("prompt")).toBe("login");
  });

  it("also sends max_age=0, which is what makes auth_time REQUIRED", () => {
    // Not redundant with prompt=login: an IdP may ignore prompt, and this is
    // what turns "please re-authenticate" into something checkable.
    expect(url.searchParams.get("max_age")).toBe("0");
  });

  it("carries the ordinary code-flow parameters", () => {
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("client-1");
    expect(url.searchParams.get("scope")).toBe("openid profile email");
    expect(url.searchParams.get("state")).toBe("state-value");
    expect(url.searchParams.get("nonce")).toBe("nonce-value");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://app.test/api/me/step-up/sso/callback",
    );
  });
});
