import { createHash, timingSafeEqual } from "node:crypto";
import type { SessionScope } from "./confinement";
import { bindToken, scopeOfToken } from "./domainLink";

/**
 * B134 — signing in on a custom domain through the platform.
 *
 * A password is not the only way into an account, and it is the only one
 * that could be used on a customer's domain. A passkey is bound to the
 * platform's name. Single sign-on and a social provider finish with a
 * redirect, and that redirect lands on the platform on purpose (P-S9): a
 * custom domain is a hostname its tenant controls, and nothing worth the
 * whole account is sent to it. And somebody already signed in on the
 * platform had to sign in again on every customer's domain, by typing their
 * password into a page on a name the tenant can point anywhere.
 *
 * So the sign-in happens **on the platform**, where every method works and
 * the address bar says whose page it is, and the result is **handed over**:
 *
 * 1. `GET {domain}/api/auth/domain/begin` — the domain remembers that this
 *    browser asked (a secret in a cookie) and sends it to the platform's
 *    `/handover` page with the secret's hash.
 * 2. The platform's page (`routes/handover.ts`), with the person signed in
 *    there: somebody the workspace already knows is handed over at once,
 *    anybody else is asked first. Then a **code** is made and the browser is
 *    sent back to the domain with it.
 * 3. `GET {domain}/api/auth/domain/accept?code=…` — the code is spent, the
 *    browser is the one that asked, and a session is made on the domain.
 *
 * ## What the code is worth
 *
 * The code travels in a redirect to a tenant's hostname, so the tenant can
 * collect it — exactly as they could a step-2 sign-in link (B133) — and the
 * same answer applies: it carries the workspace and domain it was issued
 * for **in its own text**, and the session it makes is confined to that
 * workspace (B130) whichever host it is presented on. It is single use and
 * lives for a minute, which is generous for one redirect.
 *
 * ## Why the domain keeps a secret
 *
 * Without it, anybody could finish a hand-over they did not start: an
 * attacker makes a code for *their own* account and gets somebody to open
 * the accept link, and that person is now working, on a domain they trust,
 * in the attacker's account. So the code is tied to the browser that began:
 * the domain's cookie holds a secret, the platform is told only its hash,
 * and the code is refused unless the browser presenting it holds the secret
 * that hashes to what the code was made for. The hash and not the secret
 * goes through the platform's address so that the address — which sits in
 * a history and a referrer — is not enough to finish with.
 *
 * ## Why some people are asked
 *
 * A hand-over tells the domain who somebody is. For a member of that
 * domain's workspace, or a customer with access to one of its apps, the
 * tenant knew already and a question would be noise. For anybody else it
 * would let a tenant's page learn the identity of every signed-in visitor
 * by sending them through, so they are asked on the platform's page, by
 * name of the domain, and nothing leaves until they say yes.
 *
 * ## A proof can ride along (B136)
 *
 * Some actions ask for a fresh proof that it is still the same person
 * (B57): an export, a backup, a generated document. The proof is a
 * password, a code or a trip to the identity provider, and none of those is
 * given on a custom domain (B130, B135) — so a session made there could
 * never be fresh, and a member on their company's own domain could not
 * export a table.
 *
 * The proof is given where every credential is given, on the platform, and
 * comes back the way the sign-in does. The domain's `begin` route is asked
 * for one (`proof=1`); the platform's page gets it from the person before it
 * asks for a code; the route makes the code only if the platform's own
 * session really is fresh, and marks it; and `accept` records the proof on
 * the session it makes. Nothing the browser carries says "proved": the mark
 * is in the row kept beside the code, written by the server that checked.
 *
 * Pure: the plugin (`domainHandoverPlugin.ts`) and the route
 * (`routes/handover.ts`) do the reading and writing.
 */

/** The two routes on the domain, below `/api/auth`. */
export const BEGIN_PATH = "/domain/begin";
export const ACCEPT_PATH = "/domain/accept";

/** The domain's cookie: the secret of the hand-over this browser began. */
export const STATE_COOKIE = "simitless.handover";

/** How long the domain waits for its browser to come back: a sign-in's worth. */
export const STATE_TTL_SECONDS = 15 * 60;

/** How long a code lives. It has one redirect to cross. */
export const CODE_TTL_MS = 60_000;

/** SHA-256, in the alphabet a query string carries untouched. */
export function hashOf(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("base64url");
}

/** Whether a browser's secret is the one a code was made for. */
export function stateMatches(secret: string | null | undefined, expectedHash: string): boolean {
  if (!secret || !expectedHash) return false;
  const given = Buffer.from(hashOf(secret));
  const wanted = Buffer.from(expectedHash);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/**
 * Where the person lands on the domain afterwards: a path on it, and
 * nothing else.
 *
 * It arrives in a query string anybody can write, twice (to the domain and
 * to the platform), and ends up in a `Location`. So it is reduced to a path
 * that begins with exactly one slash — `//host` and `/\host` are other
 * sites to a browser — and anything that is not a path is the front page.
 * The most a crafted link can choose is which page of the domain opens.
 */
export function landingOn(to: string | null | undefined): string {
  if (!to?.startsWith("/")) return "/";
  let parsed: URL;
  try {
    parsed = new URL(to, "http://domain.invalid");
  } catch {
    return "/";
  }
  if (parsed.origin !== "http://domain.invalid") return "/";
  const path = `/${parsed.pathname.replace(/^[/\\]+/, "")}`;
  // The hand-over's own routes are not somewhere to land: accept would be
  // asked to accept nothing, and begin would start the whole thing again.
  if (path.startsWith("/api/")) return "/";
  return `${path}${parsed.search}${parsed.hash}`;
}

/**
 * A custom domain's origin, as its visitors reach it.
 *
 * The scheme and the port are the platform's own: a custom domain is served
 * by the same proxy on the same listener (`docker/caddy/Caddyfile`), so
 * whatever the platform's address says about those is true of the domain
 * too. Nothing the caller sends is used, which is what makes this safe to
 * redirect to: the host is a name from `custom_domains` and the rest is
 * configuration.
 */
export function domainOrigin(domain: string, platformUrl: string): string {
  const platform = new URL(platformUrl);
  return `${platform.protocol}//${domain}${platform.port ? `:${platform.port}` : ""}`;
}

/**
 * Whether a request came from the platform's own pages, by its `Origin`.
 *
 * Exactly the platform's origin. Not "an origin this deployment allows",
 * which includes every custom domain: the one page that must not be able to
 * answer the platform's question on a visitor's behalf is the tenant's.
 */
export function fromPlatformItself(origin: string | undefined, platformUrl: string): boolean {
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(platformUrl).origin;
  } catch {
    return false;
  }
}

/** Step 1's redirect: the platform's page, told which domain is asking. */
export function handoverPageUrl(
  platformUrl: string,
  ask: { domain: string; stateHash: string; to: string; proof?: boolean },
): string {
  const query = new URLSearchParams({ domain: ask.domain, state: ask.stateHash, to: ask.to });
  // B136 — only when asked for, so that an ordinary sign-in's address is
  // what it was and nobody is asked for a proof they did not need.
  if (ask.proof) query.set("proof", "1");
  return `${platformUrl.replace(/\/+$/, "")}/handover?${query}`;
}

/** How a request says it wants a proof to ride along: `proof=1`, exactly. */
export function wantsProof(value: string | null | undefined): boolean {
  return value === "1";
}

/** Step 2's redirect: back to the domain, with the code. */
export function acceptUrl(origin: string, code: string): string {
  return `${origin}/api/auth${ACCEPT_PATH}?${new URLSearchParams({ code })}`;
}

/**
 * A code: a random secret bound to its scope, in the same shape as a
 * domain's sign-in link (`bindToken`), so the one reader serves both and
 * the server can tell what a code is for before it has looked anything up.
 */
export function newCode(scope: SessionScope, secret: string): string {
  return bindToken(scope, secret);
}

/** The scope a code names, or null for a string that is not a code. */
export const scopeOfCode = scopeOfToken;

/** What marks a row of the auth library's short-lived values as a code's. */
export const HANDOVER_PREFIX = "domain-handover:";

/**
 * What a code is filed under. Its hash, so that a read of the table — a
 * backup, a log line, a support query — yields nothing that can be spent.
 */
export function identifierOf(code: string): string {
  return `${HANDOVER_PREFIX}${hashOf(code)}`;
}

/** What is kept beside a code until it is spent. */
export interface HandoverRecord {
  /** Who signed in on the platform. */
  userId: string;
  /** The hash of the secret the asking browser holds. */
  stateHash: string;
  /** Where on the domain to land. Already a path (`landingOn`). */
  to: string;
  /**
   * B136 — the person proved themselves on the platform just before this
   * code was made, and the session it makes starts out fresh (B57). Written
   * by the route that checked, and by nothing else.
   */
  proved: boolean;
}

export function encodeRecord(record: HandoverRecord): string {
  return JSON.stringify(record);
}

/** Null for anything that is not exactly a record: a row that was not ours. */
export function decodeRecord(value: string | null | undefined): HandoverRecord | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const { userId, stateHash, to, proved } = parsed as Record<string, unknown>;
  if (typeof userId !== "string" || !userId) return null;
  if (typeof stateHash !== "string" || !stateHash) return null;
  if (typeof to !== "string" || landingOn(to) !== to) return null;
  // `true` and nothing like it: a proof is the one field here that grants
  // something, so anything short of the server's own mark is no proof.
  return { userId, stateHash, to, proved: proved === true };
}

/** What the platform knows about the person and the domain's workspace. */
export interface Standing {
  /** A member of the workspace the domain is a name for. */
  member: boolean;
  /** The apps of that workspace the person has been granted. */
  grantedApps: readonly string[];
}

/**
 * Whether the domain's tenant already knows this person, so that handing
 * them over tells the tenant nothing new.
 *
 * A member always. A customer with a grant, when the domain is a name for
 * what they were granted: the app's own domain, or the workspace's, which
 * names every app in it. A grant on app A does not make somebody known to
 * app B's domain — the same tenant, but a different door, and the test for
 * "no question" is that this very hand-over is one they would expect.
 */
export function isKnown(standing: Standing, site: { appId: string | null }): boolean {
  if (standing.member) return true;
  return site.appId === null
    ? standing.grantedApps.length > 0
    : standing.grantedApps.includes(site.appId);
}

/**
 * B143 — whether the session a browser arrived with ends as its new one
 * begins.
 *
 * The new session's cookie overwrites the old one's. From then on nothing in
 * that browser can use the old session or sign it out, and it would sit in
 * the person's list of sessions until it expired: one more line for every
 * time they confirmed it was them (B136), which is a hand-over made on
 * purpose by somebody already signed in.
 *
 * Only the session *this browser presented*: the same person signed in on
 * the domain in another browser keeps that one. Whose it was does not come
 * into it, because the cookie is overwritten whoever it was. And only a
 * confined one. The accept route does not succeed on the platform's host,
 * so a whole-account session should never arrive here; if one ever did,
 * ending it is not this route's to do.
 */
export function endsWithHandover(
  presented: { scopeWorkspaceId?: string | null } | null | undefined,
): boolean {
  return Boolean(presented?.scopeWorkspaceId);
}

/**
 * B144 — whether a session being made is somebody signing in.
 *
 * Every session that is created is recorded as a sign-in (B58): which
 * browser it was, and an email to the account when it is one never seen
 * before. A browser is known by a cookie, and a cookie belongs to the
 * hostname that set it. So the browser somebody has used on the platform
 * for a year arrived on each custom domain as a stranger: a second line
 * under "Devices" for the same browser, and "a new device signed in",
 * seconds after they chose to go there. A warning that fires when nothing
 * happened teaches people that it means nothing.
 *
 * A hand-over is not a sign-in. The person signed in on the platform, and
 * that was recorded there, with the browser it happened in. What the accept
 * route makes is a session for them on another hostname, and it is written
 * down as that (`auth.handover`, B142).
 *
 * Only the accept route. An emailed link followed on a custom domain (B133)
 * is a sign-in on that hostname, and is still recorded as one.
 *
 * The other way to quiet it was to carry the platform's device cookie over
 * to the domain, so that the browser would be recognised there. That
 * hostname is the tenant's, and the cookie is what makes a later sign-in to
 * the account pass as a browser we know.
 */
export function isSignIn(path: string | null | undefined): boolean {
  return path !== ACCEPT_PATH;
}

/** What the platform's page is told. */
export type HandoverAnswer =
  /** Send the browser here: the domain's accept route, with a code. */
  | { go: string }
  /** Ask first: this person is a stranger to the domain's workspace. */
  | { ask: { domain: string; email: string } };

/**
 * Hand over, or ask?
 *
 * `agreed` is the person's own yes, from the platform's page. It is only
 * ever needed by a stranger; somebody known is handed over whether or not
 * it was said.
 */
export function needsAsking(known: boolean, agreed: boolean): boolean {
  return !known && !agreed;
}
