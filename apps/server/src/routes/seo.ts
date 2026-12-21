import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import { controlSchema, dataSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { dataDbForWorkspace, readAcrossWorkspaces } from "../db/routing";
import { getTemplateDefinition, getTemplateIconPath, listTemplates } from "@simitless/templates";
import { contentLangsOf } from "../modules/entries/i18n";
import { signConfigFileUrls } from "../modules/fileUrls";
import { htmlPage, PLATFORM_PAGE_CSP } from "../modules/html";
import { metaPage, SITE_LOCALES, sitemapXml } from "../modules/seo";
import {
  addressOnAppsDomain,
  appsOriginOf,
  type HostSite,
  hostSiteOf,
  longPublicAddress,
  type PublicSurface,
  publicPathOn,
  siteNames,
} from "../modules/hostSite";
import { type PublicAddress, resolvePublicAddress } from "../modules/publicAddress";
import { previewSummary, templatePreview } from "../modules/templatePreview";

const { perspectiveShares } = controlSchema;
const { applications, perspectives, types } = dataSchema;

/** Public site origin: the first CORS origin is the web app's address. */
function siteOrigin(): string {
  return env.CORS_ORIGIN.split(",")[0]!.trim().replace(/\/$/, "");
}

/**
 * B122 — the custom domain a request arrived on, with the origin its visitor
 * sees. Null on the platform's own host, which is the common case and costs
 * no query (`hostSiteOf`).
 *
 * `request.protocol`, not the forwarded header read by hand: it honours
 * `TRUST_PROXY`, so behind the shipped proxy it is https and from anybody
 * else's header it is not.
 */
interface OwnSite {
  site: HostSite;
  origin: string;
}

async function ownSiteOf(request: FastifyRequest): Promise<OwnSite | null> {
  const host = request.headers.host;
  const site = await hostSiteOf(host, siteOrigin());
  return site && host ? { site, origin: `${request.protocol}://${host}` } : null;
}

/**
 * B156 — where a public page asked for on the platform's own host has moved
 * to, or null to answer it here.
 *
 * Only where the deployment has an apps domain, only on the platform's host
 * (a custom domain is somebody's own name for the page, and answers for it),
 * and only for an app that is public: a private one is the same "not found"
 * it always was, and a stranger learns nothing from where it would have
 * gone. Past slugs resolve, so a link printed before a rename lands on the
 * workspace's current host.
 */
async function movedToAppsDomain(request: FastifyRequest): Promise<string | null> {
  if (!env.PUBLIC_APPS_DOMAIN) return null;
  const parts = longPublicAddress(request.url);
  if (!parts) return null;
  if (await ownSiteOf(request)) return null;
  const address = await resolvePublicAddress(parts.workspaceRef, parts.appRef);
  if (!address) return null;
  const origin = appsOriginOf(address.workspaceSlug);
  return origin ? addressOnAppsDomain(parts, address, origin) : null;
}

interface AppMeta {
  /**
   * The origin the page is canonically on, when it is not the platform's: a
   * public app asked for on a custom domain that names it (B122).
   */
  origin?: string;
  title: string;
  description: string | null;
  image: string | null;
  locales: readonly string[];
  /**
   * The address this page should be known by, when it is not the one that
   * was asked for: an open app reached by its ids is canonically at its
   * names (B92), and a canonical link is exactly where to say so.
   */
  path?: string;
}

/**
 * B25 — robots.txt, sitemap.xml and bot-facing meta HTML for the public
 * pages. Registered WITHOUT the /api prefix: in production Caddy routes
 * these paths (and, for link-preview bots, the public page paths) to the
 * server; browsers keep getting the SPA from nginx.
 */
export default async function seoRoutes(app: FastifyInstance) {
  app.get("/robots.txt", async (request, reply) => {
    // On a customer's domain the sitemap is that domain's own (below), so
    // this must not send a crawler to the platform's.
    const own = await ownSiteOf(request);
    reply.header("Content-Type", "text/plain; charset=utf-8");
    return [
      "User-agent: *",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /files/",
      `Sitemap: ${own?.origin ?? siteOrigin()}/sitemap.xml`,
      "",
    ].join("\n");
  });

  /**
   * B122 — the sitemap of a custom domain: the open apps it is a name for,
   * at the addresses they have there, and nothing else.
   *
   * It used to be the platform's sitemap on every host. So `crm.acme.com`
   * told a search engine about the platform's marketing pages and every
   * other tenant's open apps, all under the platform's origin — addresses a
   * sitemap on that host has no business listing, and none of Acme's own.
   */
  async function ownSitemap({ site, origin }: OwnSite): Promise<string> {
    const { db } = await dataDbForWorkspace(site.workspaceId);
    const rows = await db
      .select({
        id: applications.id,
        slug: applications.slug,
        config: applications.config,
        updatedAt: applications.updatedAt,
      })
      .from(applications)
      .where(
        and(
          eq(applications.workspaceId, site.workspaceId),
          eq(applications.open, true),
          ...(site.appId ? [eq(applications.id, site.appId)] : []),
        ),
      );
    return sitemapXml(
      origin,
      rows.map((row) => {
        const contentLangs = contentLangsOf(row.config);
        return {
          loc: `${origin}${publicPathOn(site, "open", {
            workspaceId: site.workspaceId,
            // Never printed: the host names the workspace, so no address
            // on it does.
            workspaceSlug: site.workspaceId,
            appId: row.id,
            appSlug: row.slug,
          })}`,
          lastmod: row.updatedAt,
          locales: contentLangs.length > 0 ? contentLangs : SITE_LOCALES,
        };
      }),
    );
  }

  /** Every open app (across all data databases) + the public marketing pages. */
  app.get("/sitemap.xml", async (request, reply) => {
    const own = await ownSiteOf(request);
    if (own) {
      reply.header("Content-Type", "application/xml; charset=utf-8");
      return ownSitemap(own);
    }
    const origin = siteOrigin();
    const urls = [
      { loc: `${origin}/welcome`, locales: SITE_LOCALES },
      // M32: the template catalogue and one demo page per template — the
      // platform's indexable surface ("free CRM template", …).
      { loc: `${origin}/templates`, locales: SITE_LOCALES },
      // The security posture is a differentiator nobody can act on if they
      // cannot find it (POSITION.md §3.5).
      { loc: `${origin}/security`, locales: SITE_LOCALES },
      { loc: `${origin}/your-data`, locales: SITE_LOCALES },
      { loc: `${origin}/how-to-compare`, locales: SITE_LOCALES },
      ...listTemplates().map((template) => ({
        loc: `${origin}/templates/${template.slug}`,
        locales: SITE_LOCALES,
      })),
    ];
    // One read across every workspace, not a connection per workspace: this
    // URL is public, and what it costs must not grow with the number of
    // tenants a deployment has. See `readAcrossWorkspaces`.
    // B156 — with an apps domain, open apps are not the platform host's to
    // list: each is in its workspace host's own sitemap, above.
    const openApps = env.PUBLIC_APPS_DOMAIN
      ? []
      : await readAcrossWorkspaces<{
          id: string;
          slug: string;
          workspace_id: string;
          config: unknown;
          updated_at: Date;
        }>(
          "applications",
          (from) => `SELECT id, slug, workspace_id, config, updated_at FROM ${from} WHERE open`,
        );
    // The address a search engine is given is the one a person can read
    // (B92). One control query for every workspace's slug, not one per app.
    const workspaceSlugs = new Map(
      openApps.length === 0
        ? []
        : (
            await controlDb
              .select({ id: controlSchema.workspaces.id, slug: controlSchema.workspaces.slug })
              .from(controlSchema.workspaces)
          ).map((row) => [row.id, row.slug]),
    );
    for (const row of openApps) {
      const contentLangs = contentLangsOf(row.config as Parameters<typeof contentLangsOf>[0]);
      urls.push({
        // An id is always a valid address, so that is the fallback for a
        // workspace deleted between the two reads.
        loc: `${origin}/open/${workspaceSlugs.get(row.workspace_id) ?? row.workspace_id}/${
          workspaceSlugs.has(row.workspace_id) ? row.slug : row.id
        }`,
        lastmod: row.updated_at,
        locales: contentLangs.length > 0 ? contentLangs : SITE_LOCALES,
      } as (typeof urls)[number]);
    }
    reply.header("Content-Type", "application/xml; charset=utf-8");
    return sitemapXml(origin, urls);
  });

  // ---- bot meta pages ------------------------------------------------------

  async function openAppMeta(workspaceId: string, appId: string): Promise<AppMeta | null> {
    const { db } = await dataDbForWorkspace(workspaceId);
    const [application] = await db
      .select({ name: applications.name, open: applications.open, config: applications.config })
      .from(applications)
      .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
      .limit(1);
    if (!application?.open) return null;
    const config = signConfigFileUrls(application.config, Date.now() / 1000) as {
      description?: string;
      iconUrl?: string;
    } | null;
    const image = config?.iconUrl
      ? config.iconUrl.startsWith("http")
        ? config.iconUrl
        : `${siteOrigin()}${config.iconUrl}`
      : null;
    const contentLangs = contentLangsOf(application.config);
    return {
      title: `${application.name} — Simitless`,
      description: config?.description ?? null,
      image,
      locales: contentLangs.length > 0 ? contentLangs : SITE_LOCALES,
    };
  }

  async function shareMeta(token: string): Promise<AppMeta | null> {
    const [share] = await controlDb
      .select({
        workspaceId: perspectiveShares.workspaceId,
        perspectiveId: perspectiveShares.perspectiveId,
      })
      .from(perspectiveShares)
      .where(eq(perspectiveShares.token, token))
      .limit(1);
    if (!share) return null;
    const { db } = await dataDbForWorkspace(share.workspaceId);
    const [perspective] = await db
      .select({ name: perspectives.name, typeId: perspectives.typeId })
      .from(perspectives)
      .where(eq(perspectives.id, share.perspectiveId))
      .limit(1);
    if (!perspective) return null;
    const [table] = await db
      .select({ name: types.name })
      .from(types)
      .where(eq(types.id, perspective.typeId))
      .limit(1);
    return {
      title: `${perspective.name || table?.name || "Shared view"} — Simitless`,
      description: "A read-only view shared from a Simitless application.",
      image: null,
      locales: SITE_LOCALES,
    };
  }

  /**
   * Register a page under its locale-less path and the optional-locale
   * variant. An unknown locale segment 404s (bots only ever land here).
   */
  function metaRoute(
    path: string,
    load: (params: Record<string, string>, request: FastifyRequest) => Promise<AppMeta | null>,
  ): void {
    const handler = async (request: FastifyRequest, reply: FastifyReply) => {
      const moved = await movedToAppsDomain(request);
      if (moved) return reply.redirect(moved, 301);
      const params = request.params as Record<string, string>;
      const locale = params.locale ?? null;
      if (locale && !(SITE_LOCALES as readonly string[]).includes(locale))
        return reply.code(404).send({ error: "not found" });
      const meta = await load(params, request);
      if (!meta) return reply.code(404).send({ error: "not found" });
      // Reconstruct the locale-less path from the concrete params.
      const concrete = path.replace(/:(\w+)/g, (_, name: string) => params[name] ?? "");
      htmlPage(reply, PLATFORM_PAGE_CSP);
      return reply.send(
        metaPage({
          origin: meta.origin ?? siteOrigin(),
          path: meta.path ?? concrete,
          locale,
          title: meta.title,
          description: meta.description,
          image: meta.image,
          locales: meta.locales,
        }),
      );
    };
    app.get(path, handler);
    app.get(`/:locale${path}`, handler);
  }

  metaRoute("/welcome", async () => ({
    title: "Simitless — build your own data application",
    description:
      "Create custom data applications without code: tables, forms, views, automation and sharing — your data, your structure.",
    image: null,
    locales: SITE_LOCALES,
  }));

  metaRoute("/security", async () => ({
    title: "Security — Simitless",
    description:
      "Passkeys, two-factor, SSO, SAML and SCIM, step-up verification and device recognition — in the open-source build, with no enterprise tier.",
    image: null,
    locales: SITE_LOCALES,
  }));

  metaRoute("/your-data", async () => ({
    title: "Your data — Simitless",
    description:
      "Start hosted, move to your own Postgres, take everything with you. Per-workspace database routing, exports that round-trip, and an AGPL licence that makes the exit permanent.",
    image: null,
    locales: SITE_LOCALES,
  }));

  metaRoute("/how-to-compare", async () => ({
    title: "How to compare — Simitless",
    description:
      "Eight questions worth asking any low-code data platform, and our own answers — including where we are behind.",
    image: null,
    locales: SITE_LOCALES,
  }));

  metaRoute("/templates", async () => ({
    title: "Application templates — Simitless",
    description: `${listTemplates().length} ready-made data applications you can open and adapt: CRM, inventory, projects, events and more — no code required.`,
    image: null,
    locales: SITE_LOCALES,
  }));

  /** One indexable card per template, described from its own definition. */
  metaRoute("/templates/:slug", async (params) => {
    const slug = params.slug!;
    const definition = getTemplateDefinition(slug);
    if (!definition) return null;
    const preview = templatePreview(definition);
    return {
      title: `${preview.name} template — Simitless`,
      description: previewSummary(preview),
      image: getTemplateIconPath(slug) ? `${siteOrigin()}/api/templates/${slug}/icon` : null,
      locales: SITE_LOCALES,
    };
  });

  /**
   * Where a public app's page is, for the request that asked: on a custom
   * domain that names the app, that domain and the short address it has
   * there (B122); anywhere else, the platform and the address in names (B92).
   */
  function placed(
    surface: PublicSurface,
    address: PublicAddress,
    own: OwnSite | null,
  ): Pick<AppMeta, "origin" | "path"> {
    const site = own?.site ?? null;
    if (own && siteNames(site, address)) {
      return { path: publicPathOn(site, surface, address), origin: own.origin };
    }
    // B156 — with an apps domain, a public page's canonical home is its
    // workspace's host there, wherever else it was asked for.
    const apps = appsOriginOf(address.workspaceSlug);
    if (apps) {
      const host: HostSite = { workspaceId: address.workspaceId, appId: null };
      return { path: publicPathOn(host, surface, address), origin: apps };
    }
    return { path: publicPathOn(site, surface, address) };
  }

  async function openMeta(
    address: PublicAddress | null,
    own: OwnSite | null,
  ): Promise<AppMeta | null> {
    if (!address) return null;
    const meta = await openAppMeta(address.workspaceId, address.appId);
    return meta && { ...meta, ...placed("open", address, own) };
  }

  /** Portal apps are usually not open; fall back to a generic card. */
  async function portalMeta(address: PublicAddress | null, own: OwnSite | null): Promise<AppMeta> {
    const open = address
      ? await openAppMeta(address.workspaceId, address.appId).catch(() => null)
      : null;
    return {
      ...(open ?? {
        title: "Member portal — Simitless",
        description: "Sign in to access this Simitless portal.",
        image: null,
        locales: SITE_LOCALES,
      }),
      ...(address ? placed("portal", address, own) : {}),
    };
  }

  // The two segments may be ids or names; either way the canonical address
  // is the one in names. A private app is the same 404 as one that does not
  // exist (modules/publicAddress.ts).
  metaRoute("/open/:workspaceId/:appId", async (params, request) =>
    openMeta(
      await resolvePublicAddress(params.workspaceId!, params.appId!),
      await ownSiteOf(request),
    ),
  );

  // B122 — the short addresses a custom domain gives its public pages. The
  // workspace, and on an app's domain the app, come from the host. Each
  // exists on one kind of domain only: `/open` names nothing on a
  // workspace's, `/open/crm` nothing on an app's, and neither anything on
  // the platform's own host — the same three answers the web app gives.
  metaRoute("/open", async (_params, request) => {
    const own = await ownSiteOf(request);
    if (!own?.site.appId) return null;
    return openMeta(await resolvePublicAddress(own.site.workspaceId, own.site.appId), own);
  });
  metaRoute("/open/:appRef", async (params, request) => {
    const own = await ownSiteOf(request);
    if (!own || own.site.appId) return null;
    return openMeta(await resolvePublicAddress(own.site.workspaceId, params.appRef!), own);
  });

  metaRoute("/p/:token", (params) => shareMeta(params.token!));

  metaRoute("/create/:workspaceId/:secret", async () => ({
    title: "Submit a record — Simitless",
    description: "Add a record through a shared Simitless form.",
    image: null,
    locales: SITE_LOCALES,
  }));

  // B156 — an address inside a public app (`/open/acme/crm/t/customers`) has
  // no card of its own, but it moves with the app. Nothing else answers
  // here: the web app serves these paths to browsers, and this route is only
  // reached where the proxy sends them to the server.
  for (const path of ["/open/:workspaceId/:appId/*", "/portal/:workspaceId/:appId/*"]) {
    const deeper = async (request: FastifyRequest, reply: FastifyReply) => {
      const moved = await movedToAppsDomain(request);
      if (moved) return reply.redirect(moved, 301);
      return reply.code(404).send({ error: "not found" });
    };
    app.get(path, deeper);
    app.get(`/:locale${path}`, deeper);
  }

  metaRoute("/portal/:workspaceId/:appId", async (params, request) =>
    portalMeta(
      await resolvePublicAddress(params.workspaceId!, params.appId!).catch(() => null),
      await ownSiteOf(request),
    ),
  );
  // A short portal address that names no public app is not found, where the
  // long one answers with the generic card whatever it is asked. All that
  // tells anybody is whether an app of this domain is public, which the
  // public lookup and the domain's own front door already say.
  metaRoute("/portal", async (_params, request) => {
    const own = await ownSiteOf(request);
    if (!own?.site.appId) return null;
    const address = await resolvePublicAddress(own.site.workspaceId, own.site.appId);
    return address && portalMeta(address, own);
  });
  metaRoute("/portal/:appRef", async (params, request) => {
    const own = await ownSiteOf(request);
    if (!own || own.site.appId) return null;
    const address = await resolvePublicAddress(own.site.workspaceId, params.appRef!);
    return address && portalMeta(address, own);
  });
}
