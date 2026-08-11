import { anonymousClient, genericOAuthClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Same-origin in dev (Vite proxies /api to the server) and in prod (Caddy).
export const authClient = createAuthClient({
  // B6: genericOAuthClient adds `signIn.oauth2` for the deployment's own IdP.
  plugins: [anonymousClient(), genericOAuthClient()],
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
export const revokeSession = authClient.revokeSession;
export const revokeOtherSessions = authClient.revokeOtherSessions;
