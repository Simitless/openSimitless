import { useQuery } from "@tanstack/react-query";
import { rememberHost } from "./addresses";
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
 *
 * The same answer is what lets an address on the host leave out the
 * workspace and app the host already names (B121, `addresses.ts`), so
 * whatever is learned here is passed on to it.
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

interface Saved {
  at: number;
  target: HostTarget | null;
}

/**
 * The last answer for this host, however old.
 *
 * In `localStorage`, not the session's: a short address (B121) only opens
 * once the host's target is known, and the commonest way to meet one is a
 * link opened in a new tab, which starts with an empty session store. Shared
 * between tabs, that tab reads the address right the first time instead of
 * showing "Loading…" for a round trip. Nothing in it is private — it is what
 * a public endpoint says about the host the page is already on.
 */
function saved(host: string): Saved | undefined {
  try {
    const raw = window.localStorage.getItem(storageKey(host));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Saved;
    return typeof parsed?.at === "number" ? parsed : undefined;
  } catch {
    // Private windows and blocked storage: ask the server, as if never asked.
    return undefined;
  }
}

function remember(host: string, target: HostTarget | null, now: number): void {
  try {
    window.localStorage.setItem(storageKey(host), JSON.stringify({ at: now, target }));
  } catch {
    // Nothing depends on it having been kept.
  }
}

const currentHost = () => (typeof window === "undefined" ? "" : window.location.host);

/** What an address needs to know of a target, or null on the platform's own host. */
const scopeOf = (target: HostTarget | null) =>
  target ? { workspaceId: target.workspaceId, appId: target.appId } : null;

/**
 * Tell `addresses.ts` what this host is, from the last answer — of any age.
 *
 * Called once, before the router reads its first address. With it, a reload
 * of `crm.acme.com/t/customers` is matched as the long path at once; without
 * it — a first visit — the router sees a path no route matches and the shell
 * asks before deciding (router.tsx).
 *
 * An old answer is believed here although the front door would ask again
 * (`TTL_MS`), because the two mistakes are not the same size. A domain is
 * pointed somewhere else perhaps once in its life, and until the next answer
 * arrives a short address opens under the old target. Not believing it costs
 * every reload after five minutes: a blank "Loading…" on a short address,
 * and long addresses for the rest of the visit when the page reloaded was
 * one the host does not shorten (`/account`), where nothing asks at all.
 * `hostAnswerIsOld` is what gets the next answer fetched meanwhile.
 *
 * Only "this is somebody's domain" is believed. "It is not" is the same as
 * not knowing, as far as reading an address goes.
 */
export function primeHostScope(): void {
  const kept = saved(currentHost());
  if (kept?.target) rememberHost(scopeOf(kept.target));
}

/**
 * Whether this host was a custom domain when last asked, too long ago to go
 * on believing unchecked. The shell asks again in the background when so.
 * Never true on the platform's own host, which is therefore never asked
 * outside its front door.
 */
export function hostAnswerIsOld(): boolean {
  const kept = saved(currentHost());
  return kept?.target != null && Date.now() - kept.at >= TTL_MS;
}

/**
 * The host's target, asked once and kept for a few minutes.
 *
 * A failure to ask falls back on the last answer, however old: the app keeps
 * opening offline (B77), where this request cannot be made at all, and a
 * short address read without the host's target is a page that does not
 * exist. With no earlier answer it reads as "not a custom domain". On the
 * platform's own host that is the truth; on a customer's it means `/` shows
 * what it showed before B109 — a worse page and not a broken one.
 */
export function useHostTarget(enabled: boolean) {
  const host = currentHost();
  return useQuery({
    queryKey: ["host-target", host],
    enabled,
    staleTime: TTL_MS,
    retry: false,
    queryFn: async (): Promise<HostTarget | null> => {
      const now = Date.now();
      const kept = saved(host);
      let target: HostTarget | null;
      if (kept && now - kept.at < TTL_MS) {
        target = kept.target;
      } else {
        try {
          target = await api.hostTarget();
          remember(host, target, now);
        } catch {
          target = kept?.target ?? null;
        }
      }
      rememberHost(scopeOf(target));
      return target;
    },
  });
}
