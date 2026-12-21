import { controlSchema, slugSchema } from "@simitless/core";
import { eq } from "drizzle-orm";
import { domainOrigin } from "../auth/domainHandover";
import { env } from "../config";
import { controlDb } from "../db/control";
import { normaliseDomain } from "./domains";
import type { PublicAddress } from "./publicAddress";
import { RESERVED_WORKSPACE_SLUGS } from "./slugs";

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

const { customDomains, workspaces } = controlSchema;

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
 * B156 — the workspace slug a host names on the apps domain, or null.
 *
 * `acme.apps.example.net` is `acme`. Exactly one label, and only one that
 * could be a slug and is not reserved: `www.apps.example.net` is the
 * operator's, and `a.b.apps.example.net` is nobody's (a wildcard certificate
 * covers one label, and so does the DNS record the setting asks for). The
 * apps domain itself names no workspace.
 */
export function appsDomainLabel(domain: string, appsDomain: string): string | null {
  if (!appsDomain) return null;
  const suffix = `.${appsDomain}`;
  if (!domain.endsWith(suffix)) return null;
  const label = domain.slice(0, -suffix.length);
  if (!label || label.includes(".")) return null;
  if (!slugSchema.safeParse(label).success || RESERVED_WORKSPACE_SLUGS.has(label)) return null;
  // A host name label is at most 63 characters; a slug may be 64.
  return label.length <= 63 ? label : null;
}

/**
 * B156 — the origin a workspace's public pages are served on, or null when
 * the deployment has no apps domain (or the slug cannot be a host name).
 * Scheme and port are the platform's, as for a custom domain: the same
 * proxy on the same listener serves both.
 */
export function appsOriginOf(
  workspaceSlug: string,
  appsDomain = env.PUBLIC_APPS_DOMAIN,
  platformUrl = env.WEB_URL,
): string | null {
  const host = `${workspaceSlug}.${appsDomain}`;
  if (!appsDomain || appsDomainLabel(host, appsDomain) !== workspaceSlug) return null;
  return domainOrigin(host, platformUrl);
}

/**
 * What a host name is a name for: a verified custom domain, or a workspace's
 * host on the apps domain (B156). Null for anything else.
 *
 * The one place that answers it. The site a request is on, the certificate
 * the proxy may issue, the hand-over that signs somebody in and the sessions
 * it makes all ask this, so that a workspace's host on the apps domain is a
 * name for that workspace in every one of them, exactly as a workspace-wide
 * custom domain it had verified would be.
 *
 * The current slug only, not one the workspace used to have: a past slug
 * may since have been given to somebody else's workspace, and the host is
 * where sessions are kept. Links that name an old slug arrive through the
 * platform's redirect, which resolves past slugs and sends them to the
 * current host.
 */
export async function siteOfDomain(
  domain: string,
  appsDomain = env.PUBLIC_APPS_DOMAIN,
): Promise<HostSite | null> {
  const label = appsDomainLabel(domain, appsDomain);
  if (label) {
    const [row] = await controlDb
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.slug, label))
      .limit(1);
    return row ? { workspaceId: row.id, appId: null } : null;
  }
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

/**
 * The site a request's host is a name for, or null.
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
  return siteOfDomain(domain);
}

/** A public address in the platform's long form, taken apart. */
export interface LongPublicAddress {
  /** `/fr` and the like, or "" when the address has no locale. */
  locale: string;
  surface: PublicSurface;
  workspaceRef: string;
  appRef: string;
  /** What follows the app: "" or a path starting with `/`. */
  rest: string;
  /** The query, with its `?`, or "". */
  search: string;
}

const LONG_PUBLIC_ADDRESS =
  /^(\/[a-z]{2,3}(?:-[A-Za-z0-9]+)?)?\/(open|portal)\/([^/?#]+)\/([^/?#]+)(\/[^?#]*)?(\?[^#]*)?$/;

/**
 * B156 — `/open/acme/crm/t/customers?x=1` as its parts, or null for any
 * other address. `/open/crm`, the short form a host that names a workspace
 * gives, is not a long address: one segment after the surface.
 */
export function longPublicAddress(url: string): LongPublicAddress | null {
  const match = LONG_PUBLIC_ADDRESS.exec(url);
  if (!match) return null;
  try {
    return {
      locale: match[1] ?? "",
      surface: match[2] as PublicSurface,
      workspaceRef: decodeURIComponent(match[3]!),
      appRef: decodeURIComponent(match[4]!),
      rest: match[5] ?? "",
      search: match[6] ?? "",
    };
  } catch {
    // A malformed escape is nobody's address.
    return null;
  }
}

/**
 * B156 — where a long public address on the platform's host now lives: the
 * workspace's host on the apps domain, with the short address that host
 * gives (B121) and everything after the app kept as it was. The app by its
 * current slug, whatever the old link called it.
 */
export function addressOnAppsDomain(
  parts: LongPublicAddress,
  address: PublicAddress,
  appsOrigin: string,
): string {
  const path = publicPathOn(
    { workspaceId: address.workspaceId, appId: null },
    parts.surface,
    address,
  );
  return `${appsOrigin}${parts.locale}${path}${parts.rest}${parts.search}`;
}
