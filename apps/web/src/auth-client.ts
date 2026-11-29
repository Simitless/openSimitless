import { passkeyClient } from "@better-auth/passkey/client";
import { anonymousClient, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { pendingUntilAnswered } from "./sessionRead";

// Same-origin in dev (Vite proxies /api to the server) and in prod (Caddy).
export const authClient = createAuthClient({
  // B6 needs no client plugin any more: Better Auth 1.7 folded the generic
  // OAuth provider into the core `signIn.social` endpoint, so the deployment's
  // own IdP is reached by provider id like any other. `genericOAuthClient` and
  // `signIn.oauth2` are both gone with it.
  // B55: twoFactorClient adds enrolment and the sign-in challenge. It takes
  // no redirect handler on purpose — a redirect would lose the sign-in the
  // challenge belongs to, so `AuthForm` renders the second step in place and
  // keeps one screen responsible for "are you who you say you are".
  // B56: passkeyClient wraps the browser's WebAuthn calls; the ceremony is
  // the browser's, and only its result ever reaches us.
  plugins: [anonymousClient(), twoFactorClient(), passkeyClient()],
});

export const { signIn, signUp, signOut } = authClient;

/**
 * B141 — the session, pending only until it has been answered once.
 *
 * Every page that decides what to draw from the session reads it here. The
 * auth client's own hook calls a signed-out session "pending" on every
 * re-read, and it re-reads whenever the tab comes back into view; the pages
 * that blank themselves while the session is pending then threw away what
 * a visitor had typed (`sessionRead.ts`).
 *
 * One flag for the page's whole life, and not one per component: "has the
 * session been read" is a fact about the tab, and a component mounted later
 * should not have to find it out again.
 */
let sessionAnswered = false;
export function useSession(): ReturnType<typeof authClient.useSession> {
  const [state, answered] = pendingUntilAnswered(authClient.useSession(), sessionAnswered);
  sessionAnswered = answered;
  return state;
}
export const requestPasswordReset = authClient.requestPasswordReset;
export const resetPassword = authClient.resetPassword;
export const changePassword = authClient.changePassword;
export const updateUser = authClient.updateUser;
export const sendVerificationEmail = authClient.sendVerificationEmail;
export const deleteUser = authClient.deleteUser;
// B22 sessions screen (Better Auth core endpoints, no plugin needed).
export const listSessions = authClient.listSessions;
// B55 — the second factor. Enrolment and disabling both re-ask for the
// password: turning protection ON from a stolen session would be an odd
// attack, but turning it OFF is the first thing an intruder would try.
export const twoFactorApi = authClient.twoFactor;
// B56 — passkeys. `signIn.passkey` runs the WebAuthn ceremony and lands a
// session; the rest manage the credentials an account has enrolled.
export const passkeyApi = authClient.passkey;
export const signInPasskey = authClient.signIn.passkey;
export const revokeSession = authClient.revokeSession;
export const revokeOtherSessions = authClient.revokeOtherSessions;
