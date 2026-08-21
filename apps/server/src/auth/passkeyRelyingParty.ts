/**
 * B56 — which site a passkey belongs to.
 *
 * WebAuthn binds a credential to a **relying party id** (a domain) and refuses
 * to release it to any other, which is the whole reason a passkey cannot be
 * phished: the browser, not the user, decides whether this page is the site
 * the key was made for. So the id has to be the domain the person actually
 * visits — the web app — and not the API's own origin, which in development
 * is a different port and in some deployments a different host entirely.
 *
 * Derived from `WEB_URL` rather than configured separately, because a second
 * key that must agree with the first is a second key to get wrong; the one
 * value already means "where this deployment lives".
 */
export interface RelyingParty {
  /** The domain a credential is bound to — no scheme, no port. */
  rpID: string;
  /** The exact origin the ceremony must come from, with no trailing slash. */
  origin: string;
}

/**
 * `null` when the URL cannot be parsed, which is the honest answer: a
 * deployment that cannot say where it lives cannot offer an unphishable
 * credential, and enrolling one against a guessed domain would produce a
 * passkey nobody can ever sign in with.
 */
export function relyingPartyOf(webUrl: string): RelyingParty | null {
  let url: URL;
  try {
    url = new URL(webUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.hostname !== "localhost") {
    // WebAuthn is a secure-context API. Plain http is allowed for localhost
    // and nowhere else, so an http:// deployment would enrol credentials the
    // browser then refuses to use — a failure that surfaces at sign-in, long
    // after the person thought they were protected.
    return null;
  }
  return { rpID: url.hostname, origin: url.origin };
}
