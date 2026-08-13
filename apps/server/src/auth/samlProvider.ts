/**
 * B6 P3 — the SAML IdP this deployment signs makers in with, if any.
 *
 * P1's OIDC already covers Keycloak, Entra, Okta, Authelia and Google, so
 * this exists for the deployments those cannot reach: the ADFS and
 * Shibboleth-era directories where SAML 2.0 is the only federation on offer.
 * One IdP per deployment, for the same reason OIDC has one — a self-hosted
 * instance IS one organisation's install, with one directory behind it.
 *
 * Same shape as `oidcProvider.ts` and `socialProviders.ts`: a pure function of
 * the environment, so "what counts as configured" is testable without a
 * process to set variables on, and complete-or-absent so a half-configured
 * IdP never draws a button that leads somewhere nobody reading it can fix.
 *
 * The certificate is deliberately NOT optional. SAML's entire security model
 * is "this assertion carries the IdP's signature"; a deployment that could
 * omit the key would be one where an unsigned assertion is accepted, which is
 * an authentication bypass wearing a configuration flag. See `samlPlugin.ts`
 * for the verification that key is used for.
 */

export interface SamlProvider {
  /** Where the browser is sent to authenticate (the IdP's SSO endpoint). */
  entryPoint: string;
  /** The IdP's entity id — asserted against the Response's Issuer. */
  issuer: string;
  /** The IdP's signing certificate: PEM body, no header/footer, no newlines. */
  cert: string;
  /**
   * Our own entity id, which the IdP knows us by and which every assertion
   * must name as its Audience. Defaults to the deployment's ACS URL, because
   * that is the one identifier an administrator configuring the IdP has
   * already had to type.
   */
  spEntityId: string;
  /** What the sign-in button calls it — "Acme SSO", defaults to "SSO". */
  name: string;
  /**
   * The assertion attribute holding the email address, when the IdP does not
   * put it in the NameID. ADFS commonly sends the schemas.xmlsoap.org
   * emailaddress claim with a transient NameID, so this is the difference
   * between working and not on the exact directories this feature is for.
   */
  emailAttribute: string | null;
}

/** Strip PEM armour and whitespace — an admin will paste either form. */
function normaliseCert(raw: string): string {
  return raw
    .replace(/-----(BEGIN|END) CERTIFICATE-----/g, "")
    .replace(/\s+/g, "")
    .trim();
}

export function configuredSamlProvider(
  source: Record<string, string | undefined>,
): SamlProvider | null {
  const entryPoint = source.SAML_IDP_ENTRY_POINT?.trim();
  const issuer = source.SAML_IDP_ISSUER?.trim();
  const cert = normaliseCert(source.SAML_IDP_CERT?.trim() ?? "");
  if (!entryPoint || !issuer || !cert) return null;
  try {
    const parsed = new URL(entryPoint);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  } catch {
    return null;
  }
  // Base64 is the only shape a certificate can arrive in once the armour is
  // off. Refusing a malformed one here means the failure is a missing button
  // at boot rather than an exception on somebody's sign-in.
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cert)) return null;
  const baseUrl = (source.BETTER_AUTH_URL?.trim() || "").replace(/\/+$/, "");
  const spEntityId = source.SAML_SP_ENTITY_ID?.trim() || `${baseUrl}/api/auth/saml/acs`;
  return {
    entryPoint,
    issuer,
    cert,
    spEntityId,
    name: source.SAML_NAME?.trim() || "SSO",
    emailAttribute: source.SAML_EMAIL_ATTRIBUTE?.trim() || null,
  };
}

/**
 * The email an assertion is claiming, or null if it is not claiming one.
 *
 * Pure, and separate from the plugin, because this is where a mistake is
 * expensive: everything downstream treats the return value as an address the
 * IdP has vouched for. A NameID that is not an address (ADFS transient ids,
 * Shibboleth persistent ids) is NOT accepted as one — the configured
 * attribute is the only other place an address may come from, and if neither
 * yields one the sign-in is refused rather than guessed at.
 */
export function emailFromAssertion(
  nameId: string | undefined,
  attributes: Record<string, unknown>,
  emailAttribute: string | null,
): string | null {
  const candidates: unknown[] = [];
  if (emailAttribute) candidates.push(attributes[emailAttribute]);
  candidates.push(nameId);
  for (const candidate of candidates) {
    // samlify hands multi-valued attributes back as arrays; a single-valued
    // one may still arrive as an array of one.
    const value = Array.isArray(candidate) ? candidate[0] : candidate;
    if (typeof value !== "string") continue;
    const trimmed = value.trim().toLowerCase();
    // Deliberately narrow: one @, something either side, a dot in the domain.
    // This is not RFC 5322 — it is "did the directory hand us an address" —
    // and a stricter answer here is the safer one, because a false positive
    // becomes an account.
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return trimmed;
  }
  return null;
}
