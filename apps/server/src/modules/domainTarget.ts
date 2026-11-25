/**
 * B119 — the host name a customer points their own domain at.
 *
 * The custom domains screen told them to "point it at this platform" and
 * never said at what, because nothing knew. It is the operator's to choose:
 *
 * - on the simple deployment, the platform's own name, which is the default
 *   here (the host of `WEB_URL`);
 * - with a CDN in front of that name, a second, DNS-only name that reaches
 *   the proxy directly, because a customer's `CNAME` to a name somebody
 *   else's CDN proxies is refused (docs/OPERATIONS.md, "A CDN in front").
 *   That one cannot be guessed, so it is a setting: `CUSTOM_DOMAIN_TARGET`.
 *
 * A name, never an address. An address is what an `A` record needs and is
 * exactly what an operator changes when they move the server; a name moves
 * with it, and the screen says to look the address up from the name for the
 * one case that needs it (a domain with no subdomain).
 */
const HOST_RE = /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*$/;

/** A bare host name out of whatever was configured, or null if it is not one. */
function hostOf(value: string): string | null {
  const host = value
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
  return host.length > 0 && host.length <= 253 && HOST_RE.test(host) ? host : null;
}

/**
 * The configured target, else the web app's own host, else nothing.
 *
 * A setting that is not a host name is passed over rather than shown: a
 * record a customer copies into their DNS has to be one that can work, and
 * the platform's own name is a better guess than a typo.
 */
export function domainTarget(configured: string, webUrl: string): string | null {
  return hostOf(configured) ?? hostOf(webUrl);
}
