import { domainOrigin } from "../auth/domainHandover";
import { env } from "../config";
import { verifiedDomains } from "./domains";
import { appsDomainLabel } from "./hostSite";

/**
 * Which browser origins may carry a session.
 *
 * A portal served from a customer's own hostname is a different origin from
 * the platform's, so the static `CORS_ORIGIN` list cannot cover it — a
 * customer adds `shop.acme.com` long after the server was configured. The
 * allow-list is therefore derived from the verified custom domains, and
 * refreshed on a short TTL so that expiring or deleting a domain (M49 P2
 * re-verification) withdraws its trust without a restart.
 *
 * What this deliberately does NOT do is widen the session cookie. Cookies stay
 * host-only — no `Domain=` attribute — so a session minted on
 * `shop.acme.com` is not replayable on the platform's own host, nor on any
 * other customer's domain. Two portals on two customer domains are two
 * separate sessions, which is the property you want when the hostname is
 * controlled by someone who is not you.
 */

/** Short enough that a revoked domain stops being trusted promptly. */
const TTL_MS = 60_000;

let cache: { origins: string[]; at: number } | null = null;

/** The statically configured origins (the platform's own web app). */
export function staticOrigins(): string[] {
  return env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * The origins a verified hostname may send requests from.
 *
 * https only in production. A browser's `Origin` names the scheme *it* used,
 * so a portal behind a TLS-terminating proxy still arrives as `https://` —
 * the http twin was only ever needed by local development, and in production
 * it was an origin whose every byte, cookie included, crosses the network in
 * the clear, trusted on the strength of a DNS record.
 *
 * **And on the port the deployment is reached on (B140).** An `Origin` also
 * names the port, whenever it is not the scheme's default, and this list is
 * matched exactly. Built without one, it described a custom domain on 443
 * and nowhere else: on a self-host at `:8443`, or a developer's `:5173`, a
 * page on a customer's domain was a stranger to the server that served it.
 * The auth library turned its sign-out away, and both sockets were refused
 * before they opened.
 *
 * Which port is not asked of anybody. A custom domain is served by the same
 * proxy on the same listener as the platform (`docker/caddy/Caddyfile`), so
 * it is reached as the platform is, and `platformUrl` says how — the rule
 * the hand-over already redirects by (`domainOrigin`, B134). That adds one
 * origin, for one port. No other port of the name is trusted: another port
 * is another program, and the domain's owner need not be the one running it.
 */
export function originsForDomain(
  domain: string,
  production = env.NODE_ENV === "production",
  platformUrl = env.WEB_URL,
): string[] {
  const origins = production ? [`https://${domain}`] : [`https://${domain}`, `http://${domain}`];
  let asServed: string | null = null;
  try {
    asServed = domainOrigin(domain, platformUrl);
  } catch {
    // An address that is not one says nothing about a port.
  }
  // In production, never over http, whatever the platform's own address
  // says: a deployment configured with an `http://` address is a mistake to
  // be found, not a reason to trust a customer's domain in the clear.
  if (asServed && (!production || asServed.startsWith("https://"))) origins.push(asServed);
  return [...new Set(origins)];
}

/**
 * B156 — whether an origin is a workspace's host on the apps domain, as the
 * deployment serves it.
 *
 * A rule rather than a list: every workspace has such a host, the moment it
 * exists, and listing them would mean a query per refresh that grows with
 * the deployment. Trusting a name of the apps domain is safe in a way a
 * custom domain's is not: the deployment's operator holds that domain, so no
 * tenant can point it anywhere else. Not reached for unless the origin is
 * exactly one of that host's: scheme, port and all.
 */
export function isAppsDomainOrigin(
  origin: string,
  appsDomain = env.PUBLIC_APPS_DOMAIN,
  production = env.NODE_ENV === "production",
  platformUrl = env.WEB_URL,
): boolean {
  if (!appsDomain) return false;
  let host: string;
  try {
    const url = new URL(origin);
    if (url.origin !== origin) return false;
    host = url.hostname;
  } catch {
    return false;
  }
  if (!appsDomainLabel(host, appsDomain)) return false;
  return originsForDomain(host, production, platformUrl).includes(origin);
}

/**
 * The apps domain as patterns, for the one consumer that takes patterns
 * rather than asking: Better Auth's `trustedOrigins`, where `*` stands for
 * a workspace's label. The same scheme and port rule as a custom domain.
 */
export function appsDomainOriginPatterns(
  appsDomain = env.PUBLIC_APPS_DOMAIN,
  production = env.NODE_ENV === "production",
  platformUrl = env.WEB_URL,
): string[] {
  return appsDomain ? originsForDomain(`*.${appsDomain}`, production, platformUrl) : [];
}

/** Static origins plus every verified custom domain. Cached for {@link TTL_MS}. */
export async function allowedOrigins(now = Date.now()): Promise<string[]> {
  if (cache && now - cache.at < TTL_MS) return cache.origins;
  let domains: string[] = [];
  try {
    domains = await verifiedDomains();
  } catch (error) {
    // A control-plane hiccup must not lock everyone out of the platform's own
    // web app, so fall back to the static list rather than to nothing.
    console.error("[domains] could not load verified domains for origins:", error);
    return staticOrigins();
  }
  const origins = [...staticOrigins(), ...domains.flatMap((domain) => originsForDomain(domain))];
  cache = { origins, at: now };
  return origins;
}

/** Drop the cache — called when a domain is verified, expired or removed. */
export function invalidateOriginCache(): void {
  cache = null;
}

/**
 * B158 — whether an origin names the host a request arrived on.
 *
 * `hostHeader` is the request's `Host`, which a browser sets and a page
 * cannot. It may carry the scheme's default port where an origin never
 * does, so that port is dropped before comparing; any other port must
 * match, as it must in an origin.
 */
export function sameHost(origin: string, hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  let url: URL;
  try {
    url = new URL(origin);
    if (url.origin !== origin) return false;
  } catch {
    return false;
  }
  let host = hostHeader.trim().toLowerCase();
  const defaultPort = url.protocol === "https:" ? ":443" : url.protocol === "http:" ? ":80" : "";
  if (defaultPort && host.endsWith(defaultPort)) host = host.slice(0, -defaultPort.length);
  return url.host === host;
}

/**
 * B158 — may a request from `origin`, arriving on `requestHost`, carry a
 * session?
 *
 * The platform's own origins: anywhere, as before. A tenant's origin (a
 * verified custom domain, or a workspace's host on the apps domain): only on
 * its own host. Before this, one list answered for the whole instance, so a
 * page on workspace A's domain was a trusted origin for requests to the
 * platform and to workspace B's domain — harmless only for as long as every
 * session cookie stayed `SameSite=Lax` and no tenant could run script on a
 * host that is not theirs.
 *
 * "Its own host" is enough to mean "its own workspace": the web app talks to
 * the host that served it and nothing else (the hand-over crosses hosts by
 * navigation, which no origin check sees), and a session made on a tenant's
 * host is confined to that host's workspace (B130). So no workspace has to
 * be looked up, here or per route.
 */
export function originTrusted(
  origin: string,
  requestHost: string | undefined,
  platform: string[],
  tenant: string[],
  isApps: (origin: string) => boolean = isAppsDomainOrigin,
): boolean {
  if (platform.includes(origin)) return true;
  if (!sameHost(origin, requestHost)) return false;
  return tenant.includes(origin) || isApps(origin);
}

/** Is this exact origin allowed to carry credentials to this host? */
export async function isAllowedOrigin(
  origin: string,
  requestHost: string | undefined,
  now = Date.now(),
): Promise<boolean> {
  return originTrusted(origin, requestHost, platformOrigins(), await allowedOrigins(now));
}

/**
 * B158 — Better Auth's `trustedOrigins` for one request: the platform's own
 * origins, and the tenant origins of the host it arrived on. Without a host
 * (Better Auth asking outside any request, which no browser can cause), the
 * whole list as before: there is no origin to check there, only redirect
 * targets, and P-S9 has already moved every one of those onto the platform.
 */
export async function trustedOriginsFor(requestHost: string | undefined): Promise<string[]> {
  const platform = platformOrigins();
  const tenant = await allowedOrigins();
  if (requestHost === undefined)
    return [...new Set([...platform, ...tenant, ...appsDomainOriginPatterns()])];
  const host = requestHost.trim().toLowerCase();
  const hostname = host.startsWith("[")
    ? host.slice(0, host.indexOf("]") + 1)
    : (host.split(":")[0] ?? host);
  const candidates = [...tenant, ...originsForDomain(hostname)];
  const own = candidates.filter((origin) => originTrusted(origin, requestHost, platform, tenant));
  return [...new Set([...platform, ...own])];
}

/**
 * The platform's own origins: where the web app and the API live, and nothing
 * a tenant can add.
 *
 * The distinction from {@link allowedOrigins} is the whole of P-S9. Better
 * Auth uses one `trustedOrigins` list for two different questions — "may a
 * request from this page carry a session?" and "may an emailed link send its
 * token here?" — and a customer's verified domain is a fine answer to the
 * first and a terrible one to the second. Verifying a domain proves somebody
 * controls its DNS, which any tenant can do for a domain of their own; as a
 * trusted redirect, `request-password-reset` for a stranger's address with
 * `redirectTo` on that domain delivered the stranger's reset token to the
 * tenant the moment the link was clicked.
 */
export function platformOrigins(): string[] {
  const own = [env.WEB_URL, env.BETTER_AUTH_URL].flatMap((url) => {
    try {
      return [new URL(url).origin];
    } catch {
      return [];
    }
  });
  return [...new Set([...staticOrigins(), ...own])];
}

/**
 * Where an auth redirect should really go, or undefined to leave it alone.
 *
 * An absolute http(s) URL off the platform is moved onto the web app, keeping
 * its path. Moved rather than refused so that a portal served on a custom
 * domain keeps working: the SPA serves the same routes on every host, so
 * `https://shop.acme.com/reset-password` and `${WEB_URL}/reset-password` are
 * the same page, and finishing a reset — or landing after a social sign-in,
 * whose session cookie is host-only on the auth host anyway — on the
 * platform's own host is correct rather than merely tolerable.
 *
 * Relative paths and non-http schemes are left to Better Auth's own check,
 * which already refuses a protocol-relative `//evil.example` and anything it
 * does not trust.
 */
export function platformRedirectTarget(
  value: unknown,
  own: string[],
  webUrl: string,
): string | undefined {
  if (typeof value !== "string" || value.startsWith("/")) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  if (own.includes(url.origin)) return undefined;
  return `${new URL(webUrl).origin}${url.pathname}${url.search}${url.hash}`;
}

/**
 * L6 — may a WebSocket upgrade from this `Origin` proceed?
 *
 * Browsers always send `Origin` on a WebSocket handshake and never let a page
 * forge it, while the `/ws` endpoints authenticate by cookie alone — the exact
 * shape of cross-site WebSocket hijacking: a page elsewhere opens a socket and
 * the browser attaches the visitor's session to it. CORS does not apply to
 * WebSockets, so nothing else was checking.
 *
 * A missing `Origin` is allowed because it can only come from something that
 * is not a browser, and such a client had to present the cookie itself — it
 * is not riding on anybody's ambient session.
 */
export function webSocketOriginAllowed(
  origin: string | undefined,
  requestHost: string | undefined,
  allowed: string[],
  platform: string[] = platformOrigins(),
): boolean {
  if (origin === undefined || origin === "") return true;
  // B158 — the same rule as every other request: a tenant's page opens a
  // socket on its own host, and only there.
  return originTrusted(origin, requestHost, platform, allowed);
}
