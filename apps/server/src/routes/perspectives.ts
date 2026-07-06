import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import {
  createPerspectiveSchema,
  dataSchema,
  updatePerspectiveSchema,
} from "@simitless/core";
import { requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { bus } from "../realtime";

const { perspectives } = dataSchema;

export default async function perspectiveRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  app.get("/workspaces/:workspaceId/applications/:appId/perspectives", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { typeId } = request.query as { typeId?: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    const conditions = [eq(perspectives.workspaceId, workspaceId), eq(perspectives.appId, appId)];
    if (typeId) conditions.push(eq(perspectives.typeId, typeId));
    return db
      .select()
      .from(perspectives)
      .where(and(...conditions))
      .orderBy(asc(perspectives.sortOrder), asc(perspectives.createdAt));
  });

  app.post(
    "/workspaces/:workspaceId/applications/:appId/perspectives",
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = createPerspectiveSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [perspective] = await db
        .insert(perspectives)
        .values({ workspaceId, appId, ...body })
        .returning();
      if (!perspective) throw new Error("insert returned no row");
      bus.publish({ scope: "perspectives", action: "created", workspaceId, appId });
      return reply.code(201).send(perspective);
    },
  );

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/perspectives/:perspectiveId",
    async (request, reply) => {
      const { workspaceId, appId, perspectiveId } = request.params as {
        workspaceId: string;
        appId: string;
        perspectiveId: string;
      };
      const body = updatePerspectiveSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [updated] = await db
        .update(perspectives)
        .set({ ...body, updatedAt: new Date() })
        .where(and(eq(perspectives.workspaceId, workspaceId), eq(perspectives.id, perspectiveId)))
        .returning();
      if (!updated) return reply.code(404).send({ error: "perspective not found" });
      bus.publish({ scope: "perspectives", action: "updated", workspaceId, appId });
      return updated;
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
      const deleted = await db
        .delete(perspectives)
        .where(and(eq(perspectives.workspaceId, workspaceId), eq(perspectives.id, perspectiveId)))
        .returning({ id: perspectives.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "perspective not found" });
      bus.publish({ scope: "perspectives", action: "deleted", workspaceId, appId });
      return reply.code(204).send();
    },
  );
}
