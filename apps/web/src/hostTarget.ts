import { useQuery } from "@tanstack/react-query";
import { api, type HostTarget } from "./api";

/**
 * What the host this page is on was pointed at, and where `/` on it goes
 * (B109).
 *
 * A custom domain is somebody's own address for a workspace or for one app.
 * The server has been able to say which since M49 (`GET /api/public/domain`)
 * and nothing asked: the web app's `/` was the list of your workspaces on
 * every host, so `apps.acme.com` opened on a list that had nothing to do with
 * Acme, or on a bare sign-in form.
 *
 * Only `/` is redirected. Every other address already means the same thing
 * on every host — the app serves the same routes wherever it is — so a link
 * to a record or a public page works on a custom domain without this.
 */

/** Where the front door of this host leads, or null to leave `/` as it is. */
export type Home =
  | { to: "/w/$workspaceId"; params: { workspaceId: string } }
  | {
      to: "/w/$workspaceId/a/$appId" | "/open/$workspaceId/$appId" | "/portal/$workspaceId/$appId";
      params: { workspaceId: string; appId: string };
    };

/**
 * The rule, on its own so it can be tested without a browser.
 *
 * - **In the workspace**: the app, or the workspace. This is the signed-in
 *   product, on the customer's own name.
 * - **Not in it** (signed out, or signed in as somebody else — a portal's
 *   customers are that) **and the app has a public page**: that page. The
 *   open app before the portal where it has both, as the server decides.
 * - **Signed out, nothing public**: nowhere. `/` shows the sign-in form, and
 *   signing in comes back through here as a member.
 * - **Signed in, not a member, nothing public**: the mapped place all the
 *   same, which shows the usual "we can't find that page, or you may not
 *   have access to it". The alternative is their own list of workspaces
 *   under somebody else's name, which answers a question nobody on this
 *   host asked.
 */
export function homeFor(
  target: HostTarget | null,
  visitor: { signedIn: boolean; memberOf: readonly string[] },
): Home | null {
  if (!target) return null;
  const { workspaceId, appId, publicPage } = target;
  const inside: Home = appId
    ? { to: "/w/$workspaceId/a/$appId", params: { workspaceId, appId } }
    : { to: "/w/$workspaceId", params: { workspaceId } };
  if (visitor.signedIn && visitor.memberOf.includes(workspaceId)) return inside;
  if (appId && publicPage) {
    return {
      to: publicPage === "open" ? "/open/$workspaceId/$appId" : "/portal/$workspaceId/$appId",
      params: { workspaceId, appId },
    };
  }
  return visitor.signedIn ? inside : null;
}

/**
 * How long an answer is believed. Short, because the person most likely to
 * reload `/` on a custom host is the one who has just verified it and is
 * waiting to see it work; long enough that the platform's own front door
 * does not ask on every visit.
 */
const TTL_MS = 5 * 60_000;
const storageKey = (host: string) => `simitless.hostTarget:${host}`;

function remembered(host: string, now: number): HostTarget | null | undefined {
  try {
    const raw = window.sessionStorage.getItem(storageKey(host));
    if (!raw) return undefined;
    const saved = JSON.parse(raw) as { at: number; target: HostTarget | null };
    return now - saved.at < TTL_MS ? saved.target : undefined;
  } catch {
    // Private windows and blocked storage: ask the server, as if never asked.
    return undefined;
  }
}

function remember(host: string, target: HostTarget | null, now: number): void {
  try {
    window.sessionStorage.setItem(storageKey(host), JSON.stringify({ at: now, target }));
  } catch {
    // Nothing depends on it having been kept.
  }
}

/**
 * The host's target, asked once and kept for a few minutes.
 *
 * A failure to ask reads as "not a custom domain". On the platform's own
 * host that is the truth; on a customer's it means `/` shows what it showed
 * before this existed, which is a worse page and not a broken one — and the
 * app keeps opening offline (B77), where this request cannot be made at all.
 */
export function useHostTarget(enabled: boolean) {
  const host = typeof window === "undefined" ? "" : window.location.host;
  return useQuery({
    queryKey: ["host-target", host],
    enabled,
    staleTime: TTL_MS,
    retry: false,
    queryFn: async (): Promise<HostTarget | null> => {
      const now = Date.now();
      const kept = remembered(host, now);
      if (kept !== undefined) return kept;
      try {
        const target = await api.hostTarget();
        remember(host, target, now);
        return target;
      } catch {
        return null;
      }
    },
  });
}
