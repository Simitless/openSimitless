/**
 * B57 — step-up verification: proving it is still you, right now.
 *
 * A session is a long-lived answer to "who signed in", and bulk export is the
 * one gesture where that answer is not enough: an intruder holding a stolen
 * session does not need to break anything else to take a copy of the whole
 * workspace, and the taking looks exactly like a person doing their job.
 * Step-up asks for a *fresh* proof — a TOTP code, or the password — and lets
 * it stand for a few minutes, so the work of exporting several tables is not
 * several prompts.
 *
 * The rule is one pure function and a store, because the interesting part is
 * the rule: freshness, what counts as proof, and what happens to an account
 * that has no proof to offer.
 */

/** How long a step-up stands, unless the deployment says otherwise. */
export const DEFAULT_STEP_UP_TTL_MINUTES = 15;

/**
 * Is a recorded step-up still current?
 *
 * `ttlMinutes <= 0` means the deployment has turned step-up off, and the
 * answer is yes for everybody — the check is then a no-op rather than a
 * refusal, which is what "off" has to mean or an operator would disable a
 * security feature and lock their own exports.
 *
 * A stamp in the future counts as fresh. Two instances with slightly
 * disagreeing clocks would otherwise produce a step-up that is instantly
 * stale, and the failure would look like the prompt not working.
 */
export function stepUpFresh(
  verifiedAt: Date | null | undefined,
  now: Date,
  ttlMinutes: number,
): boolean {
  if (ttlMinutes <= 0) return true;
  if (!verifiedAt) return false;
  const age = now.getTime() - verifiedAt.getTime();
  if (!Number.isFinite(age)) return false;
  return age <= ttlMinutes * 60_000;
}

/** What an account could prove itself with, in the order worth offering. */
export type StepUpMethod = "totp" | "password" | "sso";

/**
 * The methods this account can actually use.
 *
 * Empty still means the gate stands down, and that is still deliberate: an
 * anonymous guest has no password, no second factor and no directory behind
 * them, so demanding a proof would not make them safer — it would lock them
 * out of their own data with no way forward.
 *
 * B61 removed the case that used to make that list empty most often. An
 * account that only ever arrives through an identity provider can now be sent
 * back to it to re-authenticate, so `sso` is a proof like the others — as long
 * as the deployment has an IdP configured AND this account is actually linked
 * to it. Offering it otherwise would draw a button that leads nowhere.
 */
export function stepUpMethods(account: {
  twoFactorEnabled?: boolean | null;
  hasPassword: boolean;
  /** B61: this deployment has an IdP and this account signs in through it. */
  ssoLinked?: boolean;
}): StepUpMethod[] {
  const methods: StepUpMethod[] = [];
  // TOTP first where it exists: it is the factor a stolen password does not
  // come with, so offering it first is offering the stronger proof first.
  if (account.twoFactorEnabled === true) methods.push("totp");
  if (account.hasPassword) methods.push("password");
  // Last of the three, because it is a round trip through another site: worth
  // offering where it is the only thing available, not worth preferring over
  // a code the person can type where they stand.
  if (account.ssoLinked === true) methods.push("sso");
  return methods;
}
