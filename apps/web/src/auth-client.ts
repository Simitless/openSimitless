import { anonymousClient, genericOAuthClient, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Same-origin in dev (Vite proxies /api to the server) and in prod (Caddy).
export const authClient = createAuthClient({
  // B6: genericOAuthClient adds `signIn.oauth2` for the deployment's own IdP.
  // B55: twoFactorClient adds enrolment and the sign-in challenge. It takes
  // no redirect handler on purpose — a redirect would lose the sign-in the
  // challenge belongs to, so `AuthForm` renders the second step in place and
  // keeps one screen responsible for "are you who you say you are".
  plugins: [anonymousClient(), genericOAuthClient(), twoFactorClient()],
});

export const { useSession, signIn, signUp, signOut } = authClient;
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
export const revokeSession = authClient.revokeSession;
export const revokeOtherSessions = authClient.revokeOtherSessions;
