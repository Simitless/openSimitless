/**
 * B6 — the OIDC provider this deployment signs makers in with, if any.
 *
 * The enterprise self-host ask: "our people sign in with our IdP" — Keycloak,
 * Entra, Okta, Authelia. One provider per deployment, from four environment
 * variables, because that is what a self-hosted instance IS: one
 * organisation's install, with one directory behind it. Multi-tenant SSO
 * (per-workspace IdPs, domain claims, SCIM provisioning) is a different
 * product surface and deliberately not this.
 *
 * Same shape as `socialProviders.ts`, for the same reason: a pure function of
 * the environment, so "what counts as configured" is testable without a
 * process to set variables on. Issuer, client id and client secret are
 * complete-or-absent — a half-configured provider would draw a button that
 * leads to an error page nobody reading it can fix.
 */

export interface OidcProvider {
  /** The IdP's issuer URL; discovery is `<issuer>/.well-known/openid-configuration`. */
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** What the sign-in button calls it — "Acme SSO", defaults to "SSO". */
  name: string;
  scopes: string[];
}

export function configuredOidcProvider(
  source: Record<string, string | undefined>,
): OidcProvider | null {
  const issuer = source.OIDC_ISSUER?.trim();
  const clientId = source.OIDC_CLIENT_ID?.trim();
  const clientSecret = source.OIDC_CLIENT_SECRET?.trim();
  if (!issuer || !clientId || !clientSecret) return null;
  try {
    const parsed = new URL(issuer);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  } catch {
    return null;
  }
  return {
    // Discovery URLs are issuer + a well-known path; a trailing slash here
    // would double up into `//.well-known`.
    issuer: issuer.replace(/\/+$/, ""),
    clientId,
    clientSecret,
    name: source.OIDC_NAME?.trim() || "SSO",
    scopes: (source.OIDC_SCOPES?.trim() || "openid profile email").split(/\s+/),
  };
}
