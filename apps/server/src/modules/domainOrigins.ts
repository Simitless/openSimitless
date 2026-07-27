import { env } from "../config";
import { verifiedDomains } from "./domains";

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

/** Build both schemes for a hostname: TLS in production, http for local dev. */
export function originsForDomain(domain: string): string[] {
  return [`https://${domain}`, `http://${domain}`];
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
  const origins = [...staticOrigins(), ...domains.flatMap(originsForDomain)];
  cache = { origins, at: now };
  return origins;
}

/** Drop the cache — called when a domain is verified, expired or removed. */
export function invalidateOriginCache(): void {
  cache = null;
}

/** Is this exact origin allowed to carry credentials? */
export async function isAllowedOrigin(origin: string, now = Date.now()): Promise<boolean> {
  return (await allowedOrigins(now)).includes(origin);
}
