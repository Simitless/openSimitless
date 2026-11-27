/**
 * B130 — whether this browser's session is one made on a custom domain.
 *
 * Such a session is good for that domain's workspace and nothing else
 * (`apps/server/src/auth/confinement.ts`): the server refuses the account's
 * own pages, notifications, invitations, the admin screens. The web app has
 * to know, or it draws forms that can only fail and a bell that can only
 * error. What it shows instead is where the account is managed.
 */

export interface Confinement {
  /** The custom domain the session was made on. */
  domain: string;
}

/**
 * Read it from what `get-session` answers. The two fields are the server's
 * (`sessions.scope_workspace_id`, `scope_domain`); the auth client's types
 * do not know them, hence the shape accepted here.
 */
export function confinementOf(session: unknown): Confinement | null {
  const inner = (session as { session?: { scopeWorkspaceId?: unknown; scopeDomain?: unknown } })
    ?.session;
  if (!inner || typeof inner.scopeWorkspaceId !== "string" || !inner.scopeWorkspaceId) return null;
  return { domain: typeof inner.scopeDomain === "string" ? inner.scopeDomain : "" };
}

/**
 * The pages that are about the account and not about a workspace: all of
 * them answer "not here" to a confined session, so one panel stands in for
 * each. By first segment, so `/admin/anything` is covered with `/admin`.
 */
const ACCOUNT_HEADS = new Set(["account", "notifications", "invitations", "admin"]);

export function isAccountPath(pathname: string): boolean {
  return ACCOUNT_HEADS.has(pathname.split("/").filter(Boolean)[0] ?? "");
}

/** `https://apps.example.com/` → `apps.example.com`, for a sentence. */
export function hostOf(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}
