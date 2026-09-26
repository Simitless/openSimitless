import { controlSchema } from "@simitless/core";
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
import { pageTypeIdOf } from "../modules/publicPage";

const { pageShares } = controlSchema;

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
      const pageTypeId = await pageTypeIdOf(db, workspaceId, appId);
      if (!pageTypeId) return null;
      const table = entryTableFor(pageTypeId);
      const [page] = await db
        .select({ id: table.id })
        .from(table)
        .where(
          and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), eq(table.id, pageId)),
        )
        .limit(1);
      return page ? { pageTypeId } : null;
    }

    /**
     * The share rows sit in the control plane beside every other workspace's,
     * so a page id alone reaches all of them: reading or revoking by it let a
     * member of any workspace fetch somebody else's public token — which *is*
     * read access to their page — or take their link down.
     */
    const shareOf = (workspaceId: string, appId: string, pageId: string) =>
      and(
        eq(pageShares.workspaceId, workspaceId),
        eq(pageShares.appId, appId),
        eq(pageShares.pageId, pageId),
      );

    /** Is this page published, and if so under which token? */
    scoped.get(base, async (request) => {
      const { workspaceId, appId, pageId } = request.params as {
        workspaceId: string;
        appId: string;
        pageId: string;
      };
      const [share] = await controlDb
        .select({ token: pageShares.token, createdAt: pageShares.createdAt })
        .from(pageShares)
        .where(shareOf(workspaceId, appId, pageId))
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
      await controlDb.delete(pageShares).where(shareOf(workspaceId, appId, pageId));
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
      const { workspaceId, appId, pageId } = request.params as {
        workspaceId: string;
        appId: string;
        pageId: string;
      };
      await controlDb.delete(pageShares).where(shareOf(workspaceId, appId, pageId));
      return reply.code(204).send();
    });
  });
}
