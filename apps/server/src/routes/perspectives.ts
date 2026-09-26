import type { FastifyInstance } from "fastify";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import {
  controlSchema,
  createPerspectiveSchema,
  dataSchema,
  roleAtLeast,
  updatePerspectiveSchema,
} from "@simitless/core";
import { currentRole, currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { controlDb } from "../db/control";
import { requireAppAccess } from "../auth/appAccess";
import { dataDbForWorkspace } from "../db/routing";
import { bus } from "../realtime";
import { appLockGuard } from "../modules/appLock";

const { perspectives } = dataSchema;
const { perspectiveShares } = controlSchema;

const sharedBodySchema = z.object({ shared: z.boolean().optional() });

/**
 * A perspective is managed by its creator, by any admin (who curates shared
 * views), or by anyone when it is legacy owner-less (created before ownership
 * was tracked). Gates edit / delete / set-default / share — previously only
 * the client-side `isMine` flag guarded these, so any member could mutate
 * another member's saved view by calling the API directly.
 */
function canManagePerspective(
  request: Parameters<typeof currentRole>[0],
  createdBy: string | null,
): boolean {
  if (createdBy === null) return true;
  if (createdBy === currentUserId(request)) return true;
  return roleAtLeast(currentRole(request), "admin");
}

export default async function perspectiveRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook("preHandler", appLockGuard("config"));

  app.get("/workspaces/:workspaceId/applications/:appId/perspectives", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { typeId } = request.query as { typeId?: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    const me = currentUserId(request);
    const conditions = [eq(perspectives.workspaceId, workspaceId), eq(perspectives.appId, appId)];
    if (typeId) conditions.push(eq(perspectives.typeId, typeId));
    // Visible: my own + shared + legacy owner-less (created before ownership).
    const visible = or(
      eq(perspectives.createdBy, me),
      eq(perspectives.isShared, true),
      isNull(perspectives.createdBy),
    );
    if (visible) conditions.push(visible);
    const rows = await db
      .select()
      .from(perspectives)
      .where(and(...conditions))
      .orderBy(asc(perspectives.sortOrder), asc(perspectives.createdAt));
    // Flag ownership so the client can gate edit/share/delete (legacy `by`).
    return rows.map((row) => ({ ...row, isMine: row.createdBy === null || row.createdBy === me }));
  });

  app.post(
    "/workspaces/:workspaceId/applications/:appId/perspectives",
    { schema: { zodBody: createPerspectiveSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = createPerspectiveSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [perspective] = await db
        .insert(perspectives)
        .values({ workspaceId, appId, createdBy: currentUserId(request), ...body })
        .returning();
      if (!perspective) throw new Error("insert returned no row");
      bus.publish({ scope: "perspectives", action: "created", workspaceId, appId });
      return reply.code(201).send(perspective);
    },
  );

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/perspectives/:perspectiveId",
    { schema: { zodBody: updatePerspectiveSchema } },
    async (request, reply) => {
      const { workspaceId, appId, perspectiveId } = request.params as {
        workspaceId: string;
        appId: string;
        perspectiveId: string;
      };
      const body = updatePerspectiveSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [existing] = await db
        .select({ createdBy: perspectives.createdBy })
        .from(perspectives)
        .where(
          and(
            eq(perspectives.workspaceId, workspaceId),
            eq(perspectives.appId, appId),
            eq(perspectives.id, perspectiveId),
          ),
        )
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "perspective not found" });
      if (!canManagePerspective(request, existing.createdBy))
        return reply.code(403).send({ error: "only the owner can edit this perspective" });
      const [updated] = await db
        .update(perspectives)
        .set({ ...body, updatedBy: currentUserId(request), updatedAt: new Date() })
        .where(
          and(
            eq(perspectives.workspaceId, workspaceId),
            eq(perspectives.appId, appId),
            eq(perspectives.id, perspectiveId),
          ),
        )
        .returning();
      if (!updated) return reply.code(404).send({ error: "perspective not found" });
      bus.publish({ scope: "perspectives", action: "updated", workspaceId, appId });
      return updated;
    },
  );

  /** Mark as the table's default view (legacy defaultPerspective). */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/perspectives/:perspectiveId/default",
    async (request, reply) => {
      const { workspaceId, appId, perspectiveId } = request.params as {
        workspaceId: string;
        appId: string;
        perspectiveId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [target] = await db
        .select({
          typeId: perspectives.typeId,
          isDefault: perspectives.isDefault,
          createdBy: perspectives.createdBy,
        })
        .from(perspectives)
        .where(
          and(
            eq(perspectives.workspaceId, workspaceId),
            eq(perspectives.appId, appId),
            eq(perspectives.id, perspectiveId),
          ),
        )
        .limit(1);
      if (!target) return reply.code(404).send({ error: "perspective not found" });
      // Setting the table's default-for-everyone is owner-or-admin, not any member.
      if (!canManagePerspective(request, target.createdBy))
        return reply
          .code(403)
          .send({ error: "only the owner or an admin can set the default view" });
      // Toggle off when already default; otherwise move the flag.
      await db
        .update(perspectives)
        .set({ isDefault: false })
        .where(
          and(eq(perspectives.workspaceId, workspaceId), eq(perspectives.typeId, target.typeId)),
        );
      if (!target.isDefault) {
        await db
          .update(perspectives)
          .set({ isDefault: true, updatedAt: new Date() })
          .where(
            and(
              eq(perspectives.workspaceId, workspaceId),
              eq(perspectives.appId, appId),
              eq(perspectives.id, perspectiveId),
            ),
          );
      }
      bus.publish({ scope: "perspectives", action: "updated", workspaceId, appId });
      return { id: perspectiveId, isDefault: !target.isDefault };
    },
  );

  /**
   * Toggle workspace sharing (legacy sharePerspective — the `public` flag):
   * a shared perspective appears in every member's telescope dropdown.
   * Sharing clears the default flag (legacy sets `default: false`).
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/perspectives/:perspectiveId/shared",
    {
      schema: {
        summary: "Share or unshare a perspective",
        description: "Only the perspective's owner (or an admin) may change this.",
        zodBody: sharedBodySchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, perspectiveId } = request.params as {
        workspaceId: string;
        appId: string;
        perspectiveId: string;
      };
      const { shared } = sharedBodySchema.parse(request.body ?? {});
      const { db } = await dataDbForWorkspace(workspaceId);
      const [target] = await db
        .select({ createdBy: perspectives.createdBy })
        .from(perspectives)
        .where(
          and(
            eq(perspectives.workspaceId, workspaceId),
            eq(perspectives.appId, appId),
            eq(perspectives.id, perspectiveId),
          ),
        )
        .limit(1);
      if (!target) return reply.code(404).send({ error: "perspective not found" });
      // Only the owner (or an admin, or legacy owner-less) may change sharing.
      if (!canManagePerspective(request, target.createdBy))
        return reply.code(403).send({ error: "only the owner can share this perspective" });
      const nextShared = shared !== false;
      const [updated] = await db
        .update(perspectives)
        .set({ isShared: nextShared, isDefault: false, updatedAt: new Date() })
        .where(
          and(
            eq(perspectives.workspaceId, workspaceId),
            eq(perspectives.appId, appId),
            eq(perspectives.id, perspectiveId),
          ),
        )
        .returning({ id: perspectives.id, isShared: perspectives.isShared });
      bus.publish({ scope: "perspectives", action: "updated", workspaceId, appId });
      return updated;
    },
  );

  /** Create/rotate a public share token (legacy publications). */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/perspectives/:perspectiveId/share",
    async (request, reply) => {
      const { workspaceId, appId, perspectiveId } = request.params as {
        workspaceId: string;
        appId: string;
        perspectiveId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [perspective] = await db
        .select({ id: perspectives.id })
        .from(perspectives)
        .where(
          and(
            eq(perspectives.workspaceId, workspaceId),
            eq(perspectives.appId, appId),
            eq(perspectives.id, perspectiveId),
          ),
        )
        .limit(1);
      if (!perspective) return reply.code(404).send({ error: "perspective not found" });

      await controlDb
        .delete(perspectiveShares)
        .where(eq(perspectiveShares.perspectiveId, perspectiveId));
      const token = crypto.randomUUID();
      await controlDb.insert(perspectiveShares).values({
        token,
        workspaceId,
        perspectiveId,
        createdBy: currentUserId(request),
      });
      return reply.code(201).send({ token });
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/perspectives/:perspectiveId/share",
    async (request, reply) => {
      const { workspaceId, appId, perspectiveId } = request.params as {
        workspaceId: string;
        appId: string;
        perspectiveId: string;
      };
      // The same "is it in this app" as creating one. The share row lives in the
      // control plane, beside every other workspace's, so the id alone used to
      // let any member of any workspace revoke anybody's public link.
      const { db } = await dataDbForWorkspace(workspaceId);
      const [perspective] = await db
        .select({ id: perspectives.id })
        .from(perspectives)
        .where(
          and(
            eq(perspectives.workspaceId, workspaceId),
            eq(perspectives.appId, appId),
            eq(perspectives.id, perspectiveId),
          ),
        )
        .limit(1);
      if (!perspective) return reply.code(404).send({ error: "perspective not found" });
      await controlDb
        .delete(perspectiveShares)
        .where(
          and(
            eq(perspectiveShares.workspaceId, workspaceId),
            eq(perspectiveShares.perspectiveId, perspectiveId),
          ),
        );
      return reply.code(204).send();
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/perspectives/:perspectiveId",
    async (request, reply) => {
      const { workspaceId, appId, perspectiveId } = request.params as {
        workspaceId: string;
        appId: string;
        perspectiveId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [existing] = await db
        .select({ createdBy: perspectives.createdBy })
        .from(perspectives)
        .where(
          and(
            eq(perspectives.workspaceId, workspaceId),
            eq(perspectives.appId, appId),
            eq(perspectives.id, perspectiveId),
          ),
        )
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "perspective not found" });
      if (!canManagePerspective(request, existing.createdBy))
        return reply.code(403).send({ error: "only the owner can delete this perspective" });
      const deleted = await db
        .delete(perspectives)
        .where(
          and(
            eq(perspectives.workspaceId, workspaceId),
            eq(perspectives.appId, appId),
            eq(perspectives.id, perspectiveId),
          ),
        )
        .returning({ id: perspectives.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "perspective not found" });
      bus.publish({ scope: "perspectives", action: "deleted", workspaceId, appId });
      return reply.code(204).send();
    },
  );
}
