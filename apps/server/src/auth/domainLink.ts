import { AsyncLocalStorage } from "node:async_hooks";
import type { SessionScope } from "./confinement";

/**
 * B133 — a sign-in link that goes to a customer's own domain.
 *
 * A portal on `crm.acme.com` emails its customers a sign-in link. Until
 * this, the link went to the platform's host and signed them in *there*,
 * because a link to a tenant's hostname is a link the tenant can collect
 * (P-S9): the name is theirs to point anywhere, and whatever is sent to it
 * reaches whoever answers.
 *
 * B130 made a session created on a custom domain worth only that domain's
 * workspace. That would be enough if the link could only be followed where
 * it points — and it cannot be made so. A token is a string; whoever has
 * collected it can present it to the platform's own host instead, where the
 * session it makes would be a whole one.
 *
 * So the scope is **in the token**. One issued for a custom domain says, in
 * its own text, which workspace and domain it is for, and the server reads
 * the session's scope from there before it looks at the host
 * (`scopeOfToken`, used by the `/api/auth/*` mount). The token is a random
 * secret that Better Auth looks up exactly, so the part that names the
 * scope cannot be altered or stripped: the result is a token that does not
 * exist.
 *
 * - _Rejected: a table from token to scope._ It says the same thing in a
 *   second place that then has to be kept, expired and cleaned in step with
 *   Better Auth's own.
 * - _Rejected: the scope beside the token, signed._ A caller presenting the
 *   token without it would be presenting an ordinary token.
 *
 * Everything else about the link is unchanged and is Better Auth's own:
 * the same route verifies it, it proves the mailbox to the same standard,
 * and an unproven account is cleaned up the same way.
 */

/** What a request for a domain's sign-in link carries to where the link is made. */
export interface DomainLinkRequest {
  /** The workspace the link's session will be confined to, and the domain. */
  scope: SessionScope;
  /** The origin the request arrived on, as its visitor sees it. */
  origin: string;
  /** Where on that origin the link lands: the portal's address there. */
  path: string;
  /** For the email: what the customer is signing in to. */
  appName: string;
}

/**
 * How the portal's route tells the emailed-link plugin that this link is for
 * a domain. The plugin's `generateToken` is given the address and nothing
 * else, so the request cannot be handed to it as an argument; it is in
 * scope for the length of the call instead.
 */
export const domainLinkRequest = new AsyncLocalStorage<DomainLinkRequest>();

/** Marks a token as one that carries a scope, and versions how. */
const MARK = "sd1";

const base64url = (text: string) => Buffer.from(text, "utf8").toString("base64url");

/**
 * A token bound to a scope: `sd1.{workspace}.{domain}.{secret}`.
 *
 * The domain is encoded because it contains dots, which separate the parts;
 * a workspace id and the secret never do. `secret` is the random part, made
 * by the same generator as an ordinary token: the binding adds what the
 * token is for and takes nothing away from how hard it is to guess.
 */
export function bindToken(scope: SessionScope, secret: string): string {
  return [MARK, scope.workspaceId, base64url(scope.domain), secret].join(".");
}

/**
 * The scope a token carries, or null for an ordinary one.
 *
 * Null for anything that is not exactly the shape `bindToken` writes. That
 * is safe in both directions: a token that fails to parse is treated as an
 * ordinary one, and an ordinary one is whatever Better Auth finds in its
 * table — which, for a string somebody made up, is nothing.
 */
export function scopeOfToken(token: string | null | undefined): SessionScope | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== MARK) return null;
  const [, workspaceId, encodedDomain, secret] = parts as [string, string, string, string];
  if (!/^ws_[0-9a-z]+$/.test(workspaceId) || !secret) return null;
  let domain: string;
  try {
    domain = Buffer.from(encodedDomain, "base64url").toString("utf8");
  } catch {
    return null;
  }
  // Round-trips, so two spellings of one token cannot name two domains.
  if (!domain || base64url(domain) !== encodedDomain) return null;
  return { workspaceId, domain };
}

/** The path Better Auth verifies an emailed link on, below `/api/auth`. */
export const VERIFY_PATH = "/magic-link/verify";

/**
 * Where a hand-over's code is accepted (B134, `domainHandover.ts`). Named
 * here and not imported from there: that module is built on this one.
 */
const HANDOVER_ACCEPT_PATH = "/domain/accept";

/**
 * The scope a request to the auth routes carries in itself, ahead of the
 * host it arrived on: a domain-bound token being verified, or a hand-over's
 * code being accepted. Null for every other request, which is scoped by its
 * host as before (B130).
 */
export function scopeOfAuthRequest(authPath: string, query: URLSearchParams): SessionScope | null {
  if (authPath === VERIFY_PATH) return scopeOfToken(query.get("token"));
  if (authPath === HANDOVER_ACCEPT_PATH) return scopeOfToken(query.get("code"));
  return null;
}

/**
 * The link in the email: the verification route on the customer's own
 * domain, landing on the portal's address there.
 */
export function domainLinkUrl(request: DomainLinkRequest, token: string): string {
  const query = new URLSearchParams({ token, callbackURL: request.path });
  return `${request.origin}/api/auth${VERIFY_PATH}?${query}`;
}

/**
 * Where a followed link lands, as a path on the host it was followed on —
 * or null to leave the library's redirect alone.
 *
 * The link asks to land on `/portal`. Better Auth resolves that against its
 * own base URL before redirecting, so the customer who followed a link on
 * `crm.acme.com` was sent to the platform's host for the last step: signed
 * in on their own domain and looking at somebody else's. Making the
 * redirect relative again keeps the landing on the host the link was
 * followed on.
 *
 * Only for a redirect to the library's own origin, which is what a relative
 * landing became. Anything else — an address somebody put in the link by
 * hand, which P-S9 has already moved onto the platform — is not this
 * module's to redirect. And a path is all it ever yields, so the most a
 * crafted link can choose is which page of the customer's own domain opens.
 */
export function landingPath(location: string | null | undefined, authBase: string): string | null {
  if (!location) return null;
  let target: URL;
  let base: URL;
  try {
    base = new URL(authBase);
    target = new URL(location, base);
  } catch {
    return null;
  }
  if (target.origin !== base.origin) return null;
  // One leading slash, exactly. A path beginning `//` is, to a browser
  // reading a `Location`, another host: `//evil.example` would have sent the
  // customer there from their own domain. The library refuses such a landing
  // when the link is made; this does not rely on that.
  const path = `/${target.pathname.replace(/^[/\\]+/, "")}`;
  return `${path}${target.search}${target.hash}`;
}

/** What the email says. English, as every message the server writes is. */
export function domainLinkMail(
  request: DomainLinkRequest,
  url: string,
): { subject: string; text: string } {
  return {
    subject: `Your sign-in link for ${request.appName}`,
    text:
      `Follow this link to sign in to ${request.appName} at ${request.scope.domain}:\n\n` +
      `${url}\n\n` +
      "The link expires in a few minutes and can be used once. " +
      `If you didn't request it, you can ignore this email.`,
  };
}
