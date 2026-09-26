import { controlSchema } from "@simitless/core";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import {
  buildAppDefinition,
  collectDefinitionIdMap,
  definitionGraphError,
  definitionSchema,
  insertAppFromDefinition,
  remapDefinition,
} from "../modules/appBundle";
import { logAction } from "../modules/audit";
import { recordInstall, republishRefusal } from "../modules/marketplaceCommerce";
import {
  marketplaceCommerceInfoForDisplay,
  marketplaceInstallRefusal,
  priceStateOf,
} from "../modules/marketplaceHooks";
import { listingOfAppWhere } from "../modules/marketplaceListing";
import { appQuotaError } from "../modules/quota";
import { templatePreview } from "../modules/templatePreview";
import { definitionWithoutSecrets } from "../modules/typeSecrets";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { marketplaceListings } = controlSchema;

const publishBodySchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(2000).optional().default(""),
  category: z.string().max(40).optional().default("other"),
});

const listQuerySchema = z.object({
  q: z.string().max(200).optional(),
  category: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(24),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

/**
 * B29 — Marketplace: publish an app, another workspace installs a fresh
 * copy. Free (no payments — the roadmap entry explains why); legacy's own
 * `market` flag just linked to the live app, no install step at all.
 *
 * The install mechanic reuses the M21 template-instantiation pipeline
 * (`applications/import`'s remap + quota + insert), applied to a listing's
 * stored definition snapshot instead of a file-based template.
 */
export default async function marketplaceRoutes(app: FastifyInstance) {
  // ---- Public: browse / discover — no auth, mirrors templates.ts ----------

  app.get(
    "/marketplace/listings",
    { schema: { summary: "Browse the marketplace", zodQuerystring: listQuerySchema } },
    async (request) => {
      const { q, category, limit, offset } = listQuerySchema.parse(request.query);
      const conditions = [
        ...(q
          ? [
              or(
                ilike(marketplaceListings.title, `%${q}%`),
                ilike(marketplaceListings.description, `%${q}%`),
              )!,
            ]
          : []),
        ...(category ? [eq(marketplaceListings.category, category)] : []),
      ];
      const where = conditions.length > 0 ? and(...conditions) : undefined;
      const [rows, countRows] = await Promise.all([
        controlDb
          .select({
            id: marketplaceListings.id,
            title: marketplaceListings.title,
            description: marketplaceListings.description,
            category: marketplaceListings.category,
            installCount: marketplaceListings.installCount,
            publishedAt: marketplaceListings.publishedAt,
          })
          .from(marketplaceListings)
          .where(where)
          .orderBy(desc(marketplaceListings.publishedAt))
          .limit(limit)
          .offset(offset),
        controlDb
          .select({ count: sql<number>`count(*)::int` })
          .from(marketplaceListings)
          .where(where),
      ]);
      return { listings: rows, total: countRows[0]?.count ?? 0 };
    },
  );

  /** M32-shaped preview (same module templates.ts uses), off the stored snapshot. */
  app.get("/marketplace/listings/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const [row] = await controlDb
      .select()
      .from(marketplaceListings)
      .where(eq(marketplaceListings.id, id))
      .limit(1);
    if (!row) return reply.code(404).send({ error: "listing not found" });
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      installCount: row.installCount,
      publishedAt: row.publishedAt,
      preview: templatePreview(row.definition),
      // B29 P2: pricing, when a commercial module owns it (null in the
      // open build — see modules/marketplaceHooks.ts). A failing lookup
      // shows the page without a price rather than a 500; the install
      // below stays gated either way.
      commerce: await marketplaceCommerceInfoForDisplay(row.id, (error) =>
        request.log.error({ err: error, listingId: row.id }, "commerce lookup failed"),
      ),
    };
  });

  // ---- Authenticated: publish / unpublish, gated on the SOURCE app --------

  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", requireWorkspaceMember);
    scoped.addHook("preHandler", requireAppAccess);
    scoped.addHook("preHandler", requireCapability("app.edit"));

    scoped.get(
      "/workspaces/:workspaceId/applications/:appId/marketplace/listing",
      async (request) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const [row] = await controlDb
          .select()
          .from(marketplaceListings)
          .where(listingOfAppWhere(workspaceId, appId))
          .limit(1);
        if (!row) return { published: false as const };
        return {
          published: true as const,
          id: row.id,
          title: row.title,
          description: row.description,
          category: row.category,
          installCount: row.installCount,
          publishedAt: row.publishedAt,
          updatedAt: row.updatedAt,
        };
      },
    );

    scoped.post(
      "/workspaces/:workspaceId/applications/:appId/marketplace/publish",
      {
        schema: {
          summary: "Publish (or republish) an app to the marketplace",
          description:
            "Snapshots the app's current definition. Republishing an already-published " +
            "app refreshes the snapshot and metadata in place — one listing per app.",
          zodBody: publishBodySchema,
        },
      },
      async (request, reply) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const body = publishBodySchema.parse(request.body);
        const { db } = await dataDbForWorkspace(workspaceId);
        const built = await buildAppDefinition(db, workspaceId, appId);
        if (!built) return reply.code(404).send({ error: "application not found" });
        // C-S7: a copy installed from a paid listing is not its installer's
        // to give away — republishing it free is reselling somebody's work.
        const provenanceRefusal = await republishRefusal(workspaceId, appId);
        if (provenanceRefusal)
          return reply.code(provenanceRefusal.status).send({ error: provenanceRefusal.error });
        // Every buyer installs this snapshot; none of them may hold the
        // publisher's create link or webhook secret (modules/typeSecrets.ts).
        const definition = definitionWithoutSecrets(built.definition);

        const [existing] = await controlDb
          .select({ id: marketplaceListings.id })
          .from(marketplaceListings)
          .where(listingOfAppWhere(workspaceId, appId))
          .limit(1);
        if (existing) {
          await controlDb
            .update(marketplaceListings)
            .set({
              title: body.title,
              description: body.description,
              category: body.category,
              definition,
              updatedAt: new Date(),
            })
            .where(eq(marketplaceListings.id, existing.id));
        } else {
          await controlDb.insert(marketplaceListings).values({
            workspaceId,
            appId,
            title: body.title,
            description: body.description,
            category: body.category,
            definition,
            publishedBy: currentUserId(request),
          });
        }
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: existing ? "marketplace.republished" : "marketplace.published",
          detail: { appId, title: body.title },
        });
        return reply.code(existing ? 200 : 201).send({ published: true });
      },
    );

    scoped.delete(
      "/workspaces/:workspaceId/applications/:appId/marketplace/listing",
      async (request, reply) => {
        const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
        const deleted = await controlDb
          .delete(marketplaceListings)
          .where(listingOfAppWhere(workspaceId, appId))
          .returning({ id: marketplaceListings.id });
        if (deleted.length === 0) return reply.code(404).send({ error: "not published" });
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "marketplace.unpublished",
          detail: { appId },
        });
        return reply.code(204).send();
      },
    );
  });

  // ---- Authenticated: install, gated on the TARGET workspace ---------------

  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", requireWorkspaceMember);
    // Installing creates an app — same gate and quota as creating one
    // directly or instantiating a template (applications.ts's /import route).
    scoped.addHook("preHandler", requireCapability("workspace.createApp"));

    scoped.post(
      "/workspaces/:workspaceId/marketplace/listings/:listingId/install",
      {
        schema: {
          summary: "Install a marketplace listing into this workspace",
          description:
            "Creates a brand-new app from the listing's snapshot (every id remapped) — " +
            "the source app and its data are never touched.",
        },
      },
      async (request, reply) => {
        const { workspaceId, listingId } = request.params as {
          workspaceId: string;
          listingId: string;
        };
        const [listing] = await controlDb
          .select({ definition: marketplaceListings.definition })
          .from(marketplaceListings)
          .where(eq(marketplaceListings.id, listingId))
          .limit(1);
        if (!listing) return reply.code(404).send({ error: "listing not found" });

        // B29 P2: a commercial module may gate this install behind a
        // purchase. The open build has no gate — every install is allowed —
        // unless a gate was registered here before and is now missing (C-S6).
        const refusal = await marketplaceInstallRefusal({
          workspaceId,
          listingId,
          userId: currentUserId(request),
        });
        if (refusal) return reply.code(refusal.status).send(refusal.body);
        // The price as the commerce module states it, recorded unchanged
        // beside the new app (C-S7).
        const priceAtInstall = await priceStateOf(listingId);

        const definition = definitionSchema.parse(listing.definition);
        const graphError = definitionGraphError(definition, registry);
        if (graphError) return reply.code(400).send({ error: graphError });

        const connection = await dataDbForWorkspace(workspaceId);
        const { db } = connection;
        const quotaError = await appQuotaError(db, workspaceId, currentUserId(request));
        if (quotaError) return reply.code(403).send({ error: quotaError });

        const remapped = remapDefinition(definition, collectDefinitionIdMap(definition));
        const application = await insertAppFromDefinition(
          connection,
          workspaceId,
          currentUserId(request),
          remapped,
        );
        await recordInstall({
          workspaceId,
          appId: application.id,
          listingId,
          priceAtInstall,
          installedBy: currentUserId(request),
        });

        await controlDb
          .update(marketplaceListings)
          .set({ installCount: sql`${marketplaceListings.installCount} + 1` })
          .where(eq(marketplaceListings.id, listingId));

        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "marketplace.installed",
          detail: { listingId, appId: application.id },
        });
        bus.publish({ scope: "applications", action: "created", workspaceId, id: application.id });
        return reply.code(201).send(application);
      },
    );
  });
}
