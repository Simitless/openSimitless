/**
 * Who is a platform admin — the pure half of `requirePlatformAdmin` and of the
 * operator's `admin:verify` command.
 *
 * Admin is deployment-level: an address in `ADMIN_EMAILS`, decided by whoever
 * controls the server's environment (B78). What that rule quietly depended on
 * is that an account *holding* the address had proved it owned it. Sign-up is
 * open and never demands verification — a self-host without SMTP could not
 * deliver the link anyway — so matching `users.email` alone meant the first
 * visitor to register the listed address was the admin, whether or not they
 * could read its mail. On a fresh deployment that is a race the operator
 * does not know they are in.
 *
 * So the address has to be verified as well as listed. A deployment with email
 * gets that from the ordinary verification link; one without has no link to
 * click, and the operator proves it from the only place a stranger cannot
 * reach: a shell on the server (`pnpm admin:verify`, below).
 */

/** Parse `ADMIN_EMAILS` the one way every reader of it should. */
export function parseAdminEmails(raw: string): Set<string> {
  return new Set(
    raw
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export type AdminStanding = "admin" | "notListed" | "unverified";

/**
 * Where an account stands against the admin list. Three answers rather than a
 * boolean because the refusal an operator reads has to say which of the two
 * things is missing — "not in ADMIN_EMAILS" and "in it but not proved" have
 * different remedies, and the second is new enough to be surprising.
 */
export function adminStanding(
  user: { email: string; emailVerified: boolean | null } | null | undefined,
  admins: Set<string>,
): AdminStanding {
  if (!user || !admins.has(user.email.toLowerCase())) return "notListed";
  return user.emailVerified ? "admin" : "unverified";
}

/**
 * What the operator's command should do with the account it was pointed at.
 *
 * The password is asked for, and has to match, because the account at a listed
 * address may not be the operator's: whoever signed up first holds it. Marking
 * *that* account verified would hand the stranger the admin role with the
 * operator's own signature on it. A password the operator chose proves the
 * account is theirs; one that does not match is the one case this command
 * exists to catch, and it says so rather than "wrong password".
 */
export type AdminVerifyDecision =
  | { ok: true; alreadyVerified: boolean }
  | { ok: false; reason: string };

export function adminVerifyDecision(facts: {
  email: string;
  listed: boolean;
  exists: boolean;
  emailVerified: boolean;
  hasPassword: boolean;
  passwordMatches: boolean;
}): AdminVerifyDecision {
  if (!facts.listed)
    return {
      ok: false,
      reason: `${facts.email} is not in ADMIN_EMAILS — add it there first; this command only proves ownership of a listed address.`,
    };
  if (!facts.exists)
    return {
      ok: false,
      reason: `no account uses ${facts.email} yet — sign up with it in the browser, then run this again.`,
    };
  if (facts.emailVerified) return { ok: true, alreadyVerified: true };
  if (!facts.hasPassword)
    return {
      ok: false,
      reason: `the account at ${facts.email} has no password to check — sign in through your identity provider or a magic link instead, which verifies the address on the way in.`,
    };
  if (!facts.passwordMatches)
    return {
      ok: false,
      reason:
        `that is not the password of the account at ${facts.email}. If you did not create ` +
        "that account, somebody else registered the address first: reset its password from " +
        "the sign-in page (without SMTP the link is printed in the server log), then run this again.",
    };
  return { ok: true, alreadyVerified: false };
}
