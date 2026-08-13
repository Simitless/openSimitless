import { describe, expect, it } from "vitest";
import { configuredSamlProvider, emailFromAssertion } from "./samlProvider";

/**
 * What counts as configured — the same claim `oidcProvider.test.ts` pins, with
 * one addition that matters more here: the certificate is required. SAML's
 * whole security model is the IdP's signature, so a deployment that could omit
 * the key would be one accepting unsigned assertions.
 */

const complete = {
  SAML_IDP_ENTRY_POINT: "https://adfs.example.com/adfs/ls/",
  SAML_IDP_ISSUER: "http://adfs.example.com/adfs/services/trust",
  SAML_IDP_CERT: "MIIC+base64+looking+content",
  BETTER_AUTH_URL: "https://simitless.example.com",
};

describe("configuredSamlProvider", () => {
  it("requires the entry point, the issuer and the certificate — all three or nothing", () => {
    expect(configuredSamlProvider(complete)).not.toBeNull();
    for (const key of ["SAML_IDP_ENTRY_POINT", "SAML_IDP_ISSUER", "SAML_IDP_CERT"]) {
      expect(configuredSamlProvider({ ...complete, [key]: "" }), key).toBeNull();
      expect(configuredSamlProvider({ ...complete, [key]: "   " }), key).toBeNull();
      expect(configuredSamlProvider({ ...complete, [key]: undefined }), key).toBeNull();
    }
  });

  it("takes the certificate with or without its PEM armour", () => {
    const armoured = configuredSamlProvider({
      ...complete,
      SAML_IDP_CERT:
        "-----BEGIN CERTIFICATE-----\nMIIC+base64+looking\n+content\n-----END CERTIFICATE-----",
    });
    expect(armoured?.cert).toBe("MIIC+base64+looking+content");
    expect(configuredSamlProvider(complete)?.cert).toBe("MIIC+base64+looking+content");
  });

  it("refuses a certificate that is not base64, at boot rather than at sign-in", () => {
    expect(configuredSamlProvider({ ...complete, SAML_IDP_CERT: "not a cert!" })).toBeNull();
    expect(configuredSamlProvider({ ...complete, SAML_IDP_CERT: "<xml/>" })).toBeNull();
  });

  it("refuses an entry point that is not an http(s) URL", () => {
    expect(
      configuredSamlProvider({ ...complete, SAML_IDP_ENTRY_POINT: "adfs.example" }),
    ).toBeNull();
    expect(
      configuredSamlProvider({ ...complete, SAML_IDP_ENTRY_POINT: "ldap://adfs.example.com" }),
    ).toBeNull();
  });

  it("derives our entity id from the deployment URL, and lets the IdP's name for us win", () => {
    expect(configuredSamlProvider(complete)?.spEntityId).toBe(
      "https://simitless.example.com/api/auth/saml/acs",
    );
    expect(
      configuredSamlProvider({ ...complete, BETTER_AUTH_URL: "https://simitless.example.com/" })
        ?.spEntityId,
    ).toBe("https://simitless.example.com/api/auth/saml/acs");
    expect(
      configuredSamlProvider({ ...complete, SAML_SP_ENTITY_ID: "urn:acme:simitless" })?.spEntityId,
    ).toBe("urn:acme:simitless");
  });

  it("defaults the button label and has no email attribute unless told", () => {
    expect(configuredSamlProvider(complete)?.name).toBe("SSO");
    expect(configuredSamlProvider(complete)?.emailAttribute).toBeNull();
    const named = configuredSamlProvider({
      ...complete,
      SAML_NAME: "Acme SSO",
      SAML_EMAIL_ATTRIBUTE: "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress",
    });
    expect(named?.name).toBe("Acme SSO");
    expect(named?.emailAttribute).toBe(
      "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress",
    );
  });
});

describe("emailFromAssertion", () => {
  const claim = "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress";

  it("takes an email NameID when there is no configured attribute", () => {
    expect(emailFromAssertion("ada@example.test", {}, null)).toBe("ada@example.test");
  });

  it("prefers the configured attribute over the NameID", () => {
    // ADFS's shape: a transient NameID nobody can mail, and the address in a
    // claim. Reading the NameID first here would make every session belong to
    // a different account on every sign-in.
    expect(emailFromAssertion("AAdzZWNyZXQ=", { [claim]: "ada@example.test" }, claim)).toBe(
      "ada@example.test",
    );
  });

  it("unwraps a single-valued attribute delivered as an array", () => {
    expect(emailFromAssertion(undefined, { [claim]: ["ada@example.test"] }, claim)).toBe(
      "ada@example.test",
    );
  });

  it("falls back to the NameID when the configured attribute is absent", () => {
    expect(emailFromAssertion("ada@example.test", {}, claim)).toBe("ada@example.test");
  });

  it("refuses a NameID that is not an address rather than inventing one", () => {
    // The whole point: a transient or persistent id is an identifier, not an
    // address, and treating it as one would create an account per sign-in.
    expect(emailFromAssertion("AAdzZWNyZXQ=", {}, null)).toBeNull();
    expect(emailFromAssertion("S-1-5-21-1004336348", {}, null)).toBeNull();
    expect(emailFromAssertion(undefined, {}, claim)).toBeNull();
    expect(emailFromAssertion("ada@localhost", {}, null)).toBeNull();
    expect(emailFromAssertion("not an email", {}, null)).toBeNull();
  });

  it("lowercases and trims, so one person is one account", () => {
    expect(emailFromAssertion("  Ada@Example.Test  ", {}, null)).toBe("ada@example.test");
  });
});
