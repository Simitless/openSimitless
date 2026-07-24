import { anonymousClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Same-origin in dev (Vite proxies /api to the server) and in prod (Caddy).
export const authClient = createAuthClient({ plugins: [anonymousClient()] });

export const { useSession, signIn, signUp, signOut } = authClient;
export const requestPasswordReset = authClient.requestPasswordReset;
export const resetPassword = authClient.resetPassword;
export const changePassword = authClient.changePassword;
export const updateUser = authClient.updateUser;
export const sendVerificationEmail = authClient.sendVerificationEmail;
export const deleteUser = authClient.deleteUser;
