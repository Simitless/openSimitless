import type { SessionScope } from "../auth/confinement";
import { env } from "../config";
import { normaliseDomain } from "./domains";
import { hostSiteOf } from "./hostSite";

/**
 * B130 — what a session asked for on this host is good for.
 *
 * A verified custom domain: the workspace it is a name for. Anything else —
 * the platform's own host, an unverified name, no `Host` at all — is null,
 * the whole account, as a session always was.
 *
 * Read from `Host`, which a browser cannot forge and anything else can. That
 * is the right way round: forging the platform's name takes credentials that
 * already open the whole account, and forging a tenant's only asks for less.
 */
export async function scopeForHost(hostHeader: string | undefined): Promise<SessionScope | null> {
  const site = await hostSiteOf(hostHeader, env.WEB_URL);
  const domain = hostHeader ? normaliseDomain(hostHeader) : null;
  return site && domain ? { workspaceId: site.workspaceId, domain } : null;
}
