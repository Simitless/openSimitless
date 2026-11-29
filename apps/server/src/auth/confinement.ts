/**
 * B130 — what a session created on a custom domain may reach.
 *
 * A custom domain is a hostname its tenant controls. They proved they hold
 * its DNS when they verified it, and they hold it still: the name can be
 * pointed at another server tomorrow, with a valid certificate. So anything
 * left on that name — a session cookie above all — is something the tenant,
 * or whoever takes the name over, can collect.
 *
 * Until this, a session was tied to nothing. One made by signing in on
 * `crm.acme.com` was the person's whole account when presented on the
 * platform's own host: every workspace they belong to, their password and
 * tokens, another tenant's portal. The cookie is host-only, which stops the
 * *browser* carrying it elsewhere and does nothing about the host's owner.
 *
 * So a session made on a custom domain is **confined**: it carries the
 * workspace that domain is a name for, and is refused everywhere else.
 * What a tenant can collect is then worth access to the tenant's own
 * workspace, which they own.
 *
 * ## Refused unless allowed
 *
 * The rule has to hold for routes nobody has written yet, so it is not a
 * list of what to refuse:
 *
 * - a route **under a workspace** (`:workspaceId` in its path) is allowed
 *   for that workspace and refused for any other;
 * - a route **not under a workspace** is refused, unless it is named in
 *   `CONFINED_OPEN_ROUTES` — a short list, each entry with its reason;
 * - Better Auth's own routes (`/api/auth/*`) are refused unless they are
 *   how a session is made, read or ended (`confinedMayCallAuth`).
 *
 * A route added tomorrow without `:workspaceId` is refused to a confined
 * session without anybody remembering this file exists. That is the point.
 *
 * Pure: `auth/session.ts` asks it, with the route Fastify matched.
 */

/** The workspace a session is good for, and the domain it was made on. */
export interface SessionScope {
  workspaceId: string;
  domain: string;
}

/**
 * The header the server sets on a request it hands to Better Auth, saying
 * where the session about to be created was asked for. Set by the server on
 * every such request and never forwarded from the client: a caller who could
 * name their own scope could name none.
 */
export const SCOPE_HEADER = "x-simitless-session-scope";

/** The value for "the platform's own host": present, and saying so. */
const PLATFORM = "platform";

export function encodeScope(scope: SessionScope | null): string {
  return scope ? `${scope.workspaceId} ${scope.domain}` : PLATFORM;
}

/**
 * Read the header back. `undefined` is "nobody decided" — a different answer
 * from "the platform's host", and the one that must not create a session:
 * a sign-in path that forgot to say where it was would otherwise mint an
 * unconfined session from a custom domain.
 */
export function decodeScope(value: string | null | undefined): SessionScope | null | undefined {
  if (!value) return undefined;
  if (value === PLATFORM) return null;
  const [workspaceId, domain, ...rest] = value.split(" ");
  if (!workspaceId || !domain || rest.length > 0) return undefined;
  return { workspaceId, domain };
}

/** The scope a stored session carries, or null for one that is not confined. */
export function scopeOfSession(session: {
  scopeWorkspaceId?: string | null;
  scopeDomain?: string | null;
}): SessionScope | null {
  if (!session.scopeWorkspaceId) return null;
  return { workspaceId: session.scopeWorkspaceId, domain: session.scopeDomain ?? "" };
}

/**
 * Routes outside any workspace that a confined session may still call.
 *
 * Each is here because the web app cannot draw a page on a custom domain
 * without it, or because it touches nothing but the caller's own screen.
 * `method url`, as Fastify registers it. `confinement.test.ts` checks every
 * entry against the routes the server really has, so a renamed route does
 * not leave a dead permission behind.
 */
export const CONFINED_OPEN_ROUTES: ReadonlySet<string> = new Set([
  // The list of "my workspaces" — answered with the one workspace (the
  // route narrows itself, as it does for a workspace-scoped API token).
  "GET /api/workspaces",
  // Search across workspaces, narrowed the same way.
  "GET /api/search",
  // How dates, numbers and the language are shown to this person. Read on
  // every page; writing it is the language picker in the header.
  "GET /api/me/prefs",
  "POST /api/me/prefs",
  // The terms gate stands in front of the app on a first sign-in, wherever
  // that sign-in happens.
  "GET /api/me/terms",
  "POST /api/me/terms/accept",
  // The feedback button is on every page.
  "POST /api/feedback",
  // B136 — whether this session has to prove itself again before an export
  // (B57). Reading it is what lets the page put up a prompt in place of a
  // refusal. *Giving* the proof stays closed: that is `POST`, it takes a
  // password or a code, and it is done on the platform and handed over.
  "GET /api/me/step-up",
]);

export type Verdict = { allowed: true } | { allowed: false; error: string };

/** What a refused caller is told: what the session is, and where to go instead. */
export function refusal(scope: SessionScope): string {
  return scope.domain
    ? `this session is for ${scope.domain} only — sign in on the platform itself for anything else`
    : "this session is confined to one workspace — sign in on the platform itself for anything else";
}

/**
 * May a confined session call this route?
 *
 * `pattern` is the route as registered (`/api/workspaces/:workspaceId/…`),
 * not the URL that was asked for: the URL is the caller's to write, and a
 * workspace id in a query string or a body is not what puts a route under a
 * workspace.
 */
export function confinedVerdict(
  scope: SessionScope,
  route: { method: string; pattern: string; workspaceId?: string },
): Verdict {
  const refused: Verdict = { allowed: false, error: refusal(scope) };
  if (route.pattern.split("/").includes(":workspaceId")) {
    return route.workspaceId === scope.workspaceId ? { allowed: true } : refused;
  }
  return CONFINED_OPEN_ROUTES.has(`${route.method.toUpperCase()} ${route.pattern}`)
    ? { allowed: true }
    : refused;
}

/**
 * Better Auth routes a confined session may call: the ones that make a
 * session, read it, or end it. Everything else under `/api/auth/` manages
 * the account — password, email, second factor, passkeys, other sessions,
 * linked providers, deletion — and a session that could do any of those
 * could make itself a whole one.
 *
 * Prefixes, because the sign-in family is open-ended (`/sign-in/email`,
 * `/sign-in/social`, `/sign-in/oauth2`, …) and every member of it is a way
 * in, not a way to change anything. An unknown path is refused.
 */
const AUTH_OPEN_PREFIXES = [
  "/get-session",
  "/sign-out",
  "/sign-in/",
  "/sign-up/",
  "/callback/",
  "/oauth2/callback/",
  "/sso/",
  "/magic-link/verify",
  // B134 — being handed a session by the platform is a way in too, and the
  // session it makes is for this same domain.
  "/domain/begin",
  "/domain/accept",
  // The second step of a sign-in, taken before any session exists.
  "/two-factor/verify-",
  "/two-factor/send-otp",
  "/passkey/generate-authenticate-options",
  "/passkey/verify-authentication",
  // Proving or recovering an address is done by link, with no session at all.
  "/verify-email",
  "/request-password-reset",
  "/reset-password",
  "/error",
  "/ok",
] as const;

/**
 * The path Better Auth will route on, for a URL as the client wrote it.
 *
 * Resolved exactly as the mount resolves it before handing the request over
 * (`new URL(request.url, base)`), and that is the whole point: the check has
 * to be made on what will be *served*, not on what was *sent*. A URL parser
 * folds `sign-in/../change-password` into `change-password`; a check on the
 * raw string would have read that as a way in and let it through.
 *
 * What follows `/api/auth`, or the whole path when it has left that prefix —
 * which no list of open routes contains.
 */
export function authPathOf(rawUrl: string, base: string): string {
  const { pathname } = new URL(rawUrl, base);
  const prefix = "/api/auth";
  return pathname.startsWith(`${prefix}/`) ? pathname.slice(prefix.length) : pathname;
}

/** `path` is what follows `/api/auth`, as `authPathOf` resolves it. */
export function confinedMayCallAuth(path: string): boolean {
  return AUTH_OPEN_PREFIXES.some((prefix) =>
    prefix.endsWith("/") || prefix.endsWith("-")
      ? path.startsWith(prefix)
      : // A whole segment: `/reset-password/{token}` yes, `/reset-passwords` no.
        path === prefix || path.startsWith(`${prefix}/`),
  );
}

/**
 * The workspaces a confined session's socket hears about: its own, and only
 * while the person is still in it. Recomputed whenever membership changes,
 * which is why it is a function of both and not a set stored once.
 */
export function confinedWorkspaces(
  memberOf: ReadonlySet<string>,
  scope: SessionScope | null,
): Set<string> {
  if (!scope) return new Set(memberOf);
  return new Set(memberOf.has(scope.workspaceId) ? [scope.workspaceId] : []);
}
