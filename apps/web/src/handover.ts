/**
 * B134 — signing in on a custom domain through the platform, as the web app
 * sees it. The design is the server's: `apps/server/src/auth/domainHandover.ts`.
 *
 * Two pages take part. On the **domain**, the sign-in page offers a link to
 * the domain's own `begin` route, which sends the browser to the platform.
 * On the **platform**, `/handover` signs the person in if they are not, asks
 * the server whether this browser may be sent back as them, and sends it.
 */

/** The link on a custom domain's sign-in page: begin, and come back to `to`. */
export function beginHref(to: string, options: { proof?: boolean } = {}): string {
  const query = new URLSearchParams({ to });
  // B136 — come back recently verified: the platform asks for the password,
  // a code or the identity provider before it hands over (B57).
  if (options.proof) query.set("proof", "1");
  return `/api/auth/domain/begin?${query}`;
}

/** What the domain's `begin` route put in the platform page's address. */
export interface HandoverAsk {
  domain: string;
  state: string;
  to: string;
  /** B136 — the domain wants the session it gets to be recently verified. */
  proof: boolean;
}

/**
 * Read it back. Null when the address is not one `begin` wrote — a link
 * somebody shortened, or the page opened by hand — which the page says
 * rather than sending the server half a question.
 */
export function readAsk(search: string): HandoverAsk | null {
  const query = new URLSearchParams(search);
  const domain = query.get("domain") ?? "";
  const state = query.get("state") ?? "";
  if (!domain || !state) return null;
  return { domain, state, to: query.get("to") ?? "/", proof: query.get("proof") === "1" };
}

/**
 * A hand-over interrupted by a sign-in that leaves the page.
 *
 * Single sign-on and a social provider take the browser to another site and
 * bring it back to `/`, not to where it was: the address of the hand-over is
 * gone, and the person is signed in on the platform, looking at their
 * workspaces, having asked to be signed in somewhere else. So the address is
 * kept for the length of a sign-in and picked up at the front door.
 *
 * In `sessionStorage`: it belongs to this tab's errand and to nobody else's,
 * and it survives the trip to the provider and back, which is all it has to
 * do. Nothing in it is secret — it is the address this tab was already on.
 */
const PENDING_KEY = "simitless.pendingHandover";

/** As long as the domain waits for its browser (`STATE_TTL_SECONDS`). */
export const PENDING_TTL_MS = 15 * 60_000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * This tab's store, or one that keeps nothing. Reading `sessionStorage`
 * throws outright where storage is blocked, before any method is called,
 * so the three functions below cannot catch it themselves.
 */
export function tabStore(): Store {
  try {
    return window.sessionStorage;
  } catch {
    return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
}

/** `/handover?…`, exactly: the only address this will ever send a tab back to. */
function isHandoverAddress(address: unknown): address is string {
  return typeof address === "string" && address.startsWith("/handover?") && !address.includes("//");
}

export function rememberPending(address: string, store: Store, now: number): void {
  if (!isHandoverAddress(address) || !readAsk(address.slice("/handover".length))) return;
  try {
    store.setItem(PENDING_KEY, JSON.stringify({ at: now, address }));
  } catch {
    // Blocked storage: the hand-over still works by password, in place.
  }
}

/**
 * The address to go back to, once: reading it forgets it, so a person who
 * comes back to the front door later is not sent off again.
 */
export function takePending(store: Store, now: number): string | null {
  try {
    const raw = store.getItem(PENDING_KEY);
    if (!raw) return null;
    store.removeItem(PENDING_KEY);
    const kept = JSON.parse(raw) as { at?: unknown; address?: unknown };
    if (typeof kept.at !== "number" || now - kept.at > PENDING_TTL_MS || now < kept.at) return null;
    return isHandoverAddress(kept.address) ? kept.address : null;
  } catch {
    return null;
  }
}

/** Forget it without using it: the hand-over finished, or was turned down. */
export function forgetPending(store: Store): void {
  try {
    store.removeItem(PENDING_KEY);
  } catch {
    // Nothing depends on it.
  }
}
