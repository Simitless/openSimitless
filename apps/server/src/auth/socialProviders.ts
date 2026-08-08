/**
 * B28 (M48 P3) — which OAuth providers this deployment can offer.
 *
 * Its own module, and a pure function of the environment, because the claim
 * worth testing is not "Better Auth mounts Google" but **what counts as
 * configured**: a client id with no secret is a half-configured provider, and
 * offering it would give a portal user a button that leads to an error page
 * they cannot do anything about. The auth config calls this; nothing else knows
 * the variable names.
 *
 * Credentials are deployment-wide rather than per app. A per-app client id
 * would mean every maker registering their own OAuth application with the
 * provider, proving a domain, and handing this platform a client secret to
 * store — a large ask and a secret-custody problem, bought for a consent screen
 * that says their name instead of the operator's. One client per deployment is
 * what a hosted platform normally is, and a self-hoster registering their own
 * is the same two variables.
 *
 * Maker sign-in is untouched: that is B6 (SSO), a different question with
 * different requirements — directories, domain claims, provisioning.
 */

export interface OAuthCredentials {
  clientId: string;
  clientSecret: string;
}

/** The variable pair behind each provider we know how to offer. */
const PROVIDERS = [
  { name: "google", id: "GOOGLE_CLIENT_ID", secret: "GOOGLE_CLIENT_SECRET" },
  { name: "github", id: "GITHUB_CLIENT_ID", secret: "GITHUB_CLIENT_SECRET" },
] as const;

/**
 * The providers whose credentials are both present.
 *
 * Takes the environment rather than reading it, so the half-configured case can
 * be tested without a process to set variables on.
 */
export function configuredSocialProviders(
  source: Record<string, string | undefined>,
): Record<string, OAuthCredentials> {
  const configured: Record<string, OAuthCredentials> = {};
  for (const provider of PROVIDERS) {
    const clientId = source[provider.id];
    const clientSecret = source[provider.secret];
    // Both, or neither. Trimmed because these arrive from a `.env` file or a
    // deployment console, where a value that is one space is a value somebody
    // meant to leave empty.
    if (clientId?.trim() && clientSecret?.trim())
      configured[provider.name] = { clientId: clientId.trim(), clientSecret: clientSecret.trim() };
  }
  return configured;
}
