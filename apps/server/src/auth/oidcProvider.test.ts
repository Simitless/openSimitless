import { describe, expect, it } from "vitest";
import { configuredOidcProvider } from "./oidcProvider";

/**
 * What counts as configured — the same claim `socialProviders.test.ts` pins:
 * a half-configured provider must not exist, because it would be offered.
 */

const complete = {
  OIDC_ISSUER: "https://id.example.com/realms/acme",
  OIDC_CLIENT_ID: "simitless",
  OIDC_CLIENT_SECRET: "s3cret",
};

describe("configuredOidcProvider", () => {
  it("requires issuer, client id and client secret — all three or nothing", () => {
    expect(configuredOidcProvider(complete)).not.toBeNull();
    for (const key of Object.keys(complete)) {
      expect(configuredOidcProvider({ ...complete, [key]: "" }), key).toBeNull();
      expect(configuredOidcProvider({ ...complete, [key]: "  " }), key).toBeNull();
      expect(configuredOidcProvider({ ...complete, [key]: undefined }), key).toBeNull();
    }
  });

  it("defaults the label and scopes, and lets the deployment override them", () => {
    const defaulted = configuredOidcProvider(complete);
    expect(defaulted?.name).toBe("SSO");
    expect(defaulted?.scopes).toEqual(["openid", "profile", "email"]);
    const named = configuredOidcProvider({
      ...complete,
      OIDC_NAME: "Acme SSO",
      OIDC_SCOPES: "openid email groups",
    });
    expect(named?.name).toBe("Acme SSO");
    expect(named?.scopes).toEqual(["openid", "email", "groups"]);
  });

  it("normalises a trailing slash off the issuer, and refuses a non-URL", () => {
    expect(
      configuredOidcProvider({ ...complete, OIDC_ISSUER: "https://id.example.com/" })?.issuer,
    ).toBe("https://id.example.com");
    expect(configuredOidcProvider({ ...complete, OIDC_ISSUER: "not a url" })).toBeNull();
    expect(
      configuredOidcProvider({ ...complete, OIDC_ISSUER: "ldap://id.example.com" }),
    ).toBeNull();
  });
});
