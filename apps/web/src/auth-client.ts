import { createAuthClient } from "better-auth/react";

// Same-origin in dev (Vite proxies /api to the server) and in prod (Caddy).
export const authClient = createAuthClient();

export const { useSession, signIn, signUp, signOut } = authClient;
