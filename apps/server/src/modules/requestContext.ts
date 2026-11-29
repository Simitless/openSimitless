import { AsyncLocalStorage } from "node:async_hooks";

/**
 * B142 — what a request knows about itself, for the code that writes down
 * what it did.
 *
 * One fact so far: **the custom domain its session was made on**, or none.
 *
 * A session made on a custom domain is confined to that domain's workspace
 * (B130). The tenant controls the hostname, so a session collected there
 * can be used by the tenant — inside their own workspace, which they own
 * and can read anyway. What they gain is that the audit trail says a member
 * did it. So the trail says where each entry came from: an action made
 * through `crm.acme.com` is marked as such, and one made on the platform's
 * own host, where the tenant holds nothing, is not.
 *
 * ## Why it rides with the request
 *
 * Fifty-five places write an activity entry and eight write a record's
 * history, across twenty-odd files. A domain that each had to be handed and
 * had to pass on would be missing from the fifty-sixth. Here the two writers
 * (`modules/audit.ts`) ask, and nobody in between has to know.
 *
 * The cost is that it is implicit, and implicit state has to be impossible
 * to get wrong from outside. So:
 *
 * - it is **set by the server**, in the one place a session is resolved
 *   (`sessionOf`, `auth/session.ts`) and the one place one is about to be
 *   made (the `/api/auth/*` mount) — never from anything a request sends;
 * - it only ever goes from "none" to a domain within a request, and a
 *   request has one session, so it cannot be argued back to "none";
 * - outside a request there is no store, and the answer is "none": a
 *   scheduled job, a queue worker and a migration act for nobody's session.
 */

interface RequestFacts {
  /** The custom domain this request's session was made on. */
  viaDomain: string | null;
}

const facts = new AsyncLocalStorage<RequestFacts>();

/**
 * Run the rest of a request with a place to keep its facts. Called once per
 * request, from the first hook, with the continuation: everything the
 * request goes on to do, awaited or not, sees the same store.
 */
export function withRequestFacts<T>(run: () => T): T {
  return facts.run({ viaDomain: null }, run);
}

/**
 * This request's session was made on `domain`. Nothing happens for a
 * session on the platform's own host, or outside a request.
 */
export function sayVia(domain: string | null | undefined): void {
  const store = facts.getStore();
  if (store && domain) store.viaDomain = domain;
}

/** The custom domain this request's session was made on, or null. */
export function viaDomain(): string | null {
  return facts.getStore()?.viaDomain ?? null;
}
