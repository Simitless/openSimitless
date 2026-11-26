import { createHmac, timingSafeEqual } from "node:crypto";
import { assertPublicHost, type SafeResponse, safeFetch } from "@simitless/connector-http";
import { env } from "../config";

/**
 * B124 — does a custom domain reach this deployment?
 *
 * Proving a name is yours (a TXT record) and pointing it somewhere (a CNAME)
 * are two records and two jobs. The settings screen checked the first and
 * only described the second (B119), so "verified" was shown over a domain
 * that opened nothing.
 *
 * ## Asked of the name, not read from its records
 *
 * Comparing the domain's DNS with this deployment's would be the obvious
 * check and is wrong in the two cases that are hardest to set up: an apex
 * domain, which cannot carry a CNAME and is pointed by an ALIAS, a flattened
 * record or a bare address; and a domain behind a CDN, whose records name the
 * CDN. In both, the records do not mention this deployment and the site
 * works. So the check asks the question a visitor's browser asks: request a
 * page on the name and see who answers.
 *
 * ## What only this deployment can answer
 *
 * `REACH_PATH`, on a verified custom domain, returns an HMAC of the domain
 * under the server's own secret. A parked page, a registrar's holding site
 * and another Simitless deployment all answer *something* on a name; none of
 * them can answer that. The domain's verification token would not do as the
 * secret — it is published in DNS, which is the point of it.
 *
 * Nothing rests on this being unforgeable: it sets a label on the owner's
 * own screen. It is an HMAC because "the right bytes came back" should mean
 * one thing.
 *
 * ## Over HTTPS
 *
 * The shipped proxy redirects every plain-HTTP request, and the first HTTPS
 * request to a new name is what makes it order the certificate (B111). So
 * the check is also what a maker would otherwise have to do by hand — visit
 * the name once — and it can fail that first time while the certificate is
 * being issued, then pass.
 */

/** Under `/api/`, so every proxy that serves the app already sends it here. */
export const REACH_PATH = "/api/public/domain/reach";

/** Long enough for an ordinary answer; a first certificate may take longer. */
const TIMEOUT_MS = 12_000;

/** What this deployment answers on `domain`, and nobody else can. */
export function reachProof(domain: string, secret: string = env.BETTER_AUTH_SECRET): string {
  return createHmac("sha256", secret).update(`simitless-domain-reach:${domain}`).digest("hex");
}

export type ReachResult = { reached: true } | { reached: false; detail: string };

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Read an answer from the name. On its own so the three ways of not being
 * here can be told apart in a test without a network:
 *
 * - **the proof**: this deployment answered;
 * - **anything else that is a page**: the name points at another server;
 * - **a refusal**: usually this deployment's own 404, from a proxy that
 *   serves the name but a server that does not know it as a verified domain
 *   — or anybody else's.
 */
export function judgeReach(
  response: Pick<SafeResponse, "ok" | "status" | "text">,
  expected: string,
): ReachResult {
  if (response.ok && sameText(response.text.trim(), expected)) return { reached: true };
  if (response.ok) {
    return { reached: false, detail: "another site answers on this name, not this one" };
  }
  return { reached: false, detail: `the name answered with HTTP ${response.status}` };
}

/**
 * Ask the name itself. Never throws: every failure is a reason to show.
 *
 * Behind the same guard as the ownership check, for the same reason — the
 * host is a tenant's choice and must not be an internal address — so a name
 * that resolves to a private address reads as "not here", which on a
 * deployment reached only over a private network is a wrong answer and a
 * harmless one (OPERATIONS.md).
 */
export async function checkDomainReach(
  domain: string,
  fetcher: typeof safeFetch = safeFetch,
  guard: (host: string) => Promise<void> = assertPublicHost,
): Promise<ReachResult> {
  try {
    await guard(domain);
    const response = await fetcher(`https://${domain}${REACH_PATH}`, {
      // A redirect is somebody else's server speaking; this deployment
      // answers the path where it stands.
      maxRedirects: 0,
      timeoutMs: TIMEOUT_MS,
      maxBytes: 1024,
      headers: { accept: "text/plain" },
    });
    return judgeReach(response, reachProof(domain));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { reached: false, detail: `no answer from the name: ${reason}`.slice(0, 500) };
  }
}

/** The two columns a check writes, whichever way it went. */
export function reachColumns(result: ReachResult, now: Date) {
  return { reachCheckedAt: now, reachError: result.reached ? null : result.detail };
}
