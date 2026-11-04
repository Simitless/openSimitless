import { and, eq, ne } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { controlDb } from "../db/control";

/**
 * The pre-account hijack, and what closes it.
 *
 * Sign-up does not demand a verified address, so anybody can register
 * `victim@example.com` with a password of their choosing, set up whatever they
 * like on it, and wait. The day the real owner arrives through a door that
 * *does* prove the address — a magic link, the deployment's SAML IdP, the
 * operator's `admin:verify` — the account becomes theirs, and everything the
 * squatter enrolled beforehand comes with it unless something removes it.
 *
 * Better Auth 1.7 already does half of this. Its magic-link verify, on an
 * unverified account, deletes every linked credential and every session before
 * marking the address proved (`revokeUnprovenAccountAccess`), and its OAuth
 * callback refuses to link a provider to an unverified local account at all
 * (`accountLinking.requireLocalEmailVerified`, which `auth.ts` pins on). What
 * it cannot know about are the credentials this platform adds beside its own
 * tables: an API token (M33), a passkey (B56) and a TOTP enrolment (B55) all
 * outlive a password reset, and each is a way back in — the TOTP one is worse,
 * since it locks the rightful owner out of their own password sign-in.
 *
 * So "the address has just been proved for the first time" discards all three.
 */

/**
 * The Better Auth endpoints whose user update means exactly that.
 *
 * Only the magic-link verify: its sole user write is the verified flag, made
 * after it has already stripped credentials and sessions from an unverified
 * account. The ordinary `/verify-email` link is deliberately absent — it is
 * clicked by somebody who just signed up, and discarding the enrolments of the
 * person who made them would punish every normal account for the rare squat.
 */
const PROVING_PATHS = new Set(["/magic-link/verify"]);

export function provesUnprovenAccount(path: string | undefined): boolean {
  return path !== undefined && PROVING_PATHS.has(path);
}

type Tx = Parameters<Parameters<typeof controlDb.transaction>[0]>[0];

async function discardEnrolments(tx: Tx, userId: string): Promise<void> {
  const { apiTokens, passkeys, stepUpVerifications, twoFactors, users } = controlSchema;
  await tx.delete(apiTokens).where(eq(apiTokens.userId, userId));
  await tx.delete(passkeys).where(eq(passkeys.userId, userId));
  await tx.delete(twoFactors).where(eq(twoFactors.userId, userId));
  await tx.delete(stepUpVerifications).where(eq(stepUpVerifications.userId, userId));
  await tx.update(users).set({ twoFactorEnabled: false }).where(eq(users.id, userId));
}

/** Discard what the platform lets an account enrol beyond Better Auth's own tables. */
export async function revokePlatformEnrolments(userId: string): Promise<void> {
  await controlDb.transaction((tx) => discardEnrolments(tx, userId));
}

/**
 * The whole claim, for the doors Better Auth does not handle itself: a password
 * reset on a never-proved account, a SAML assertion, the operator's
 * `admin:verify`. Every session and every linked sign-in method goes, and the
 * enrolments above; the address is marked proved.
 *
 * `keepPassword` for the two doors where the password is the proof — a reset
 * has just set it, and `admin:verify` has just checked it. A SAML claim keeps
 * nothing: the directory proved the address, not whoever chose the password.
 */
export async function claimUnprovenAccount(
  userId: string,
  options: { keepPassword: boolean },
): Promise<void> {
  const { accounts, sessions, users } = controlSchema;
  await controlDb.transaction(async (tx) => {
    await tx
      .delete(accounts)
      .where(
        options.keepPassword
          ? and(eq(accounts.userId, userId), ne(accounts.providerId, "credential"))
          : eq(accounts.userId, userId),
      );
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await discardEnrolments(tx, userId);
    await tx
      .update(users)
      .set({ emailVerified: true, updatedAt: new Date() })
      .where(eq(users.id, userId));
  });
}
