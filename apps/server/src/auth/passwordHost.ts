import type { SessionScope } from "./confinement";

/**
 * B135 — no password is taken on a custom domain.
 *
 * A custom domain is a hostname its tenant controls (B130). A password is
 * the one credential that opens the whole account and does not expire: a
 * session collected there is confined and ends, a sign-in link or a
 * hand-over's code is confined and single use, and a password is neither.
 * So the pages on a customer's domain stopped asking for one — the sign-in
 * page there is the door through the platform (B134), a portal's card is
 * the emailed link (B133) — and this is the other half: the server does not
 * accept one there either.
 *
 * It cannot stop a password being *typed* on a tenant's hostname. A tenant
 * who points the name at a server of their own can put up any page they
 * like, and what is typed there never reaches this code. What it does is
 * make "the real page never asks" true of the system and not only of this
 * week's web app: a form that came back by accident would not work, and
 * neither would a script written against a customer's domain.
 *
 * ## By what a request carries, not by its path
 *
 * For the auth library's routes the rule is on the **body**: a request to
 * `/api/auth/*` carrying a password field is refused on a custom domain,
 * whichever route it is for. A list of paths would have to name
 * `/sign-in/email`, `/sign-up/email`, `/reset-password`,
 * `/change-password`, the second factor's enrolment, account deletion —
 * and then be remembered when the library adds one. The fields are three,
 * and a new route that takes a password takes it under one of them.
 *
 * That rule is only safe to apply to the auth library's own routes. Outside
 * them a field called `password` is as often somebody's SMTP server's, or a
 * shared page's, and a member of a workspace has to be able to set those on
 * their own domain. So the platform's own routes that take the *account's*
 * password are named instead (`routes/portal.ts` is the one that is
 * reachable there), and `passwordHost.test.ts` reads the route files and
 * fails when a schema gains a password nobody has classified.
 *
 * Pure: the mount (`app.ts`) and the portal's route ask it.
 */

/** The names an account's password travels under in the auth library's bodies. */
export const PASSWORD_FIELDS = ["password", "newPassword", "currentPassword"] as const;

/** Whether a parsed request body carries a password, by its top-level fields. */
export function carriesPassword(body: unknown): boolean {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return false;
  return PASSWORD_FIELDS.some((field) => {
    const value = (body as Record<string, unknown>)[field];
    // Present at all, whatever it holds: an empty or malformed password is
    // still a request to do something with one, and the answer on this host
    // is the same.
    return value !== undefined && value !== null;
  });
}

/** What a refused request is told: where passwords are taken instead. */
export interface PasswordRefusal {
  error: string;
  /** For a client that wants to act on it and not only show it. */
  passwordElsewhere: true;
  /** The platform's own address. */
  platformUrl: string;
}

export function passwordRefusal(scope: SessionScope, platformUrl: string): PasswordRefusal {
  let platform = platformUrl;
  try {
    platform = new URL(platformUrl).host;
  } catch {
    // Said as configured, then.
  }
  return {
    error:
      `passwords are not used on ${scope.domain} — sign in through ${platform}, ` +
      "or with a sign-in link sent by email",
    passwordElsewhere: true,
    platformUrl,
  };
}
