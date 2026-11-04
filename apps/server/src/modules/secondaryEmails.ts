/**
 * B22 secondary addresses — how long a verification link stays good.
 *
 * The link used to be good forever. That matters more than it sounds, because
 * a verified secondary can be promoted to primary and password resets follow
 * the primary: a months-old link sitting in a forwarded mailbox, an archived
 * ticket or a shared inbox was a standing offer to attach that address to the
 * account. A day is long enough to find the mail and short enough that an old
 * one is dead; "resend" mints a fresh link rather than re-sending the old one.
 */
export const VERIFY_LINK_TTL_MS = 24 * 60 * 60 * 1000;

export function verifyLinkExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + VERIFY_LINK_TTL_MS);
}

/** A link with no expiry recorded is dead: every live one is minted with one. */
export function verifyLinkUsable(
  expiresAt: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  return expiresAt instanceof Date && expiresAt.getTime() > now.getTime();
}
