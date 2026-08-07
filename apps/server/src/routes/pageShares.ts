import { controlSchema, dataSchema, PAGE_KIND } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { entryTableFor } from "../modules/entries/entryTable";

const { pageShares } = controlSchema;
const { types } = dataSchema;

/**
 * Publishing a page (M60 P2).
 *
 * Minting a share needs `member`, not merely membership. Deciding that
 * something leaves the workspace is a heavier act than being allowed to read
 * it, and a `viewer` — who may be an outside collaborator — should not be able
 * to turn what they can see into a public URL.
 */
export default async function pageShareRoutes(app: FastifyInstance) {
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", requireWorkspaceMember);
    scoped.addHook("preHandler", requireAppAccess);

    const base = "/workspaces/:workspaceId/applications/:appId/pages/:pageId/share";

    /**
     * Confirm the page is a page, in this app, before anything is minted.
     *
     * Not a formality: the id arrives from the URL, and without this a caller
     * could publish any row in the workspace — a customer record, say — through
     * a route whose reader assumes it is looking at prose.
     */
    async function findPage(workspaceId: string, appId: string, pageId: string) {
      const { db } = await dataDbForWorkspace(workspaceId);
      const [pageType] = await db
        .select({ id: types.id })
        .from(types)
        .where(
          and(
            eq(types.workspaceId, workspaceId),
            eq(types.appId, appId),
            eq(types.kind, PAGE_KIND),
          ),
        )
        .limit(1);
      if (!pageType) return null;
      const table = entryTableFor(pageType.id);
      const [page] = await db
        .select({ id: table.id })
        .from(table)
        .where(
          and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), eq(table.id, pageId)),
        )
        .limit(1);
      return page ? { pageTypeId: pageType.id } : null;
    }

    /** Is this page published, and if so under which token? */
    scoped.get(base, async (request) => {
      const { pageId } = request.params as { pageId: string };
      const [share] = await controlDb
        .select({ token: pageShares.token, createdAt: pageShares.createdAt })
        .from(pageShares)
        .where(eq(pageShares.pageId, pageId))
        .limit(1);
      return { token: share?.token ?? null, createdAt: share?.createdAt ?? null };
    });

    scoped.post(base, { preHandler: requireCapability("page.share") }, async (request, reply) => {
      const { workspaceId, appId, pageId } = request.params as {
        workspaceId: string;
        appId: string;
        pageId: string;
      };
      const page = await findPage(workspaceId, appId, pageId);
      if (!page) return reply.code(404).send({ error: "page not found" });

      // Replace rather than accumulate, so "unpublish" can never leave an
      // older token still working.
      await controlDb.delete(pageShares).where(eq(pageShares.pageId, pageId));
      const token = crypto.randomUUID();
      await controlDb.insert(pageShares).values({
        token,
        workspaceId,
        appId,
        pageTypeId: page.pageTypeId,
        pageId,
        createdBy: currentUserId(request),
      });
      return reply.code(201).send({ token });
    });

    scoped.delete(base, { preHandler: requireCapability("page.share") }, async (request, reply) => {
      const { pageId } = request.params as { pageId: string };
      await controlDb.delete(pageShares).where(eq(pageShares.pageId, pageId));
      return reply.code(204).send();
    });
  });
}
