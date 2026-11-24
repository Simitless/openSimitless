import { isPrivatePeer } from "./trustProxy";

/**
 * Is this request the proxy asking whether it may get a certificate (B111)?
 *
 * Caddy's on-demand TLS asks `GET /api/public/domain?domain=<host>` before it
 * orders a certificate for a customer's domain, and again when it loads one
 * it already has after a restart. That is the same route a browser on a
 * custom domain asks at `/`, which is public and so is rate-limited per
 * client address — and every one of Caddy's questions arrives from Caddy's
 * own address. One bucket, 120 a minute by default.
 *
 * So a deployment with a few hundred custom domains would, on the minute
 * after a proxy restart, refuse some of its own customers' sites a
 * certificate; and anybody opening connections with made-up host names could
 * hold that bucket full and keep a newly verified domain from ever getting
 * one. The limit is there to stop a visitor walking the resolver, and Caddy
 * is not a visitor.
 *
 * What tells the two apart, without a secret to manage:
 *
 * - it is that route, asked in Caddy's own words (`?domain=`, where the web
 *   app sends `?host=`);
 * - the connection comes from a private address — the Docker network, or the
 *   same host — where the public internet cannot be;
 * - and it carries no `X-Forwarded-For`. Everything that comes *through* a
 *   proxy has one, because the proxy writes it. Only something already
 *   inside, talking to the server directly, arrives without.
 *
 * All three, or it is limited like anything else. The answer it gets is the
 * same either way, and is yes or no about a host name: the exemption lifts a
 * limit, it does not open anything.
 */
export function isProxyCertificateQuestion(request: {
  url: string;
  peer: string | undefined;
  forwardedFor: unknown;
}): boolean {
  const [path, search = ""] = request.url.split("?");
  if (path !== "/api/public/domain") return false;
  if (!new URLSearchParams(search).has("domain")) return false;
  if (request.forwardedFor !== undefined) return false;
  return request.peer !== undefined && isPrivatePeer(request.peer);
}
