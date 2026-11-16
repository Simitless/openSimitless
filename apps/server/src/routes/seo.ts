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
import { resolvePublicAddress } from "../modules/publicAddress";
import { previewSummary, templatePreview } from "../modules/templatePreview";

const { perspectiveShares } = controlSchema;
const { applications, perspectives, types } = dataSchema;

/** Public site origin: the first CORS origin is the web app's address. */
function siteOrigin(): string {
  return env.CORS_ORIGIN.split(",")[0]!.trim().replace(/\/$/, "");
}

interface AppMeta {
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
  app.get("/robots.txt", async (_request, reply) => {
    reply.header("Content-Type", "text/plain; charset=utf-8");
    return [
      "User-agent: *",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /files/",
      `Sitemap: ${siteOrigin()}/sitemap.xml`,
      "",
    ].join("\n");
  });

  /** Every open app (across all data databases) + the public marketing pages. */
  app.get("/sitemap.xml", async (_request, reply) => {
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
    const openApps = await readAcrossWorkspaces<{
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
    load: (params: Record<string, string>) => Promise<AppMeta | null>,
  ): void {
    const handler = async (request: FastifyRequest, reply: FastifyReply) => {
      const params = request.params as Record<string, string>;
      const locale = params.locale ?? null;
      if (locale && !(SITE_LOCALES as readonly string[]).includes(locale))
        return reply.code(404).send({ error: "not found" });
      const meta = await load(params);
      if (!meta) return reply.code(404).send({ error: "not found" });
      // Reconstruct the locale-less path from the concrete params.
      const concrete = path.replace(/:(\w+)/g, (_, name: string) => params[name] ?? "");
      htmlPage(reply, PLATFORM_PAGE_CSP);
      return reply.send(
        metaPage({
          origin: siteOrigin(),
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

  // The two segments may be ids or names; either way the canonical address
  // is the one in names. A private app is the same 404 as one that does not
  // exist (modules/publicAddress.ts).
  metaRoute("/open/:workspaceId/:appId", async (params) => {
    const address = await resolvePublicAddress(params.workspaceId!, params.appId!);
    if (!address) return null;
    const meta = await openAppMeta(address.workspaceId, address.appId);
    return meta && { ...meta, path: `/open/${address.workspaceSlug}/${address.appSlug}` };
  });

  metaRoute("/p/:token", (params) => shareMeta(params.token!));

  metaRoute("/create/:workspaceId/:secret", async () => ({
    title: "Submit a record — Simitless",
    description: "Add a record through a shared Simitless form.",
    image: null,
    locales: SITE_LOCALES,
  }));

  /** Portal apps are usually not open; fall back to a generic card. */
  metaRoute("/portal/:workspaceId/:appId", async (params) => {
    const address = await resolvePublicAddress(params.workspaceId!, params.appId!).catch(
      () => null,
    );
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
      ...(address ? { path: `/portal/${address.workspaceSlug}/${address.appSlug}` } : {}),
    };
  });
}
