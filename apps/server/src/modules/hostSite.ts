import { controlSchema } from "@simitless/core";
import { eq } from "drizzle-orm";
import { controlDb } from "../db/control";
import { normaliseDomain } from "./domains";
import type { PublicAddress } from "./publicAddress";

/**
 * What the host a request arrived on is somebody's own name for (B122).
 *
 * The web app has asked this of `GET /api/public/domain` since B109 and
 * leaves the workspace — and the app — out of an address accordingly (B121).
 * The server has three pages of its own that are read on a customer's host
 * by something other than the web app: the link preview a crawler is handed,
 * `robots.txt` and `sitemap.xml`. Until those ask the same question, a short
 * public address previews as nothing, and a customer's domain serves a
 * sitemap of every tenant's apps under the platform's name.
 *
 * Read from the `Host` header and nothing else. It is the caller's to forge,
 * and all a forged one can do is name a domain somebody has already proved:
 * the answer is then that domain's own pages, which are public.
 */

const { customDomains } = controlSchema;

export interface HostSite {
  workspaceId: string;
  /** Null when the domain is the whole workspace's. */
  appId: string | null;
}

/** The surfaces a public app is reached on. */
export type PublicSurface = "open" | "portal";

/**
 * Whether a host's site contains an app: its own domain, or its workspace's.
 * On another workspace's domain an app is still *reachable* — every host
 * serves every route — but that domain is not a name for it.
 */
export function siteNames(
  site: HostSite | null,
  app: { workspaceId: string; appId: string },
): site is HostSite {
  if (!site || site.workspaceId !== app.workspaceId) return false;
  return site.appId === null || site.appId === app.appId;
}

/**
 * The address of a public page on a host, leaving out what the host says.
 *
 * The same three shapes the web app's translation produces
 * (`apps/web/src/addresses.ts`), and they have to stay the same: this is the
 * canonical link a crawler is given, and the address it names is one the web
 * app must then read back.
 */
export function publicPathOn(
  site: HostSite | null,
  surface: PublicSurface,
  address: PublicAddress,
): string {
  if (!siteNames(site, address)) {
    return `/${surface}/${address.workspaceSlug}/${address.appSlug}`;
  }
  return site.appId ? `/${surface}` : `/${surface}/${address.appSlug}`;
}

/** The bare host of an origin or a `Host` header: no scheme, port or path. */
export function bareHost(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "");
}

/**
 * The verified custom domain a request's host is, or null.
 *
 * `platformOrigin` is the deployment's own address: a request on it is the
 * common case by far and is answered without a query.
 */
export async function hostSiteOf(
  hostHeader: string | undefined,
  platformOrigin: string,
): Promise<HostSite | null> {
  if (!hostHeader) return null;
  const domain = normaliseDomain(hostHeader);
  if (!domain || domain === bareHost(platformOrigin)) return null;
  const [row] = await controlDb
    .select({
      workspaceId: customDomains.workspaceId,
      appId: customDomains.appId,
      verifiedAt: customDomains.verifiedAt,
    })
    .from(customDomains)
    .where(eq(customDomains.domain, domain))
    .limit(1);
  return row?.verifiedAt ? { workspaceId: row.workspaceId, appId: row.appId } : null;
}
