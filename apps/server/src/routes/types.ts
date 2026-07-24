import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import { createTypeSchema, dataSchema, OBJECT_KIND, updateTypeSchema } from "@simitless/core";
import { currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { requireAppAccess } from "../auth/appAccess";
import { dataDbForWorkspace } from "../db/routing";
import { registry } from "../plugins";
import { bus } from "../realtime";
import { appLockGuard } from "../modules/appLock";

const { types } = dataSchema;

export default async function typeRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook("preHandler", appLockGuard("schema"));

  app.get("/workspaces/:workspaceId/applications/:appId/types", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return db
      .select()
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)))
      .orderBy(asc(types.sortOrder), asc(types.createdAt));
  });

  app.post("/workspaces/:workspaceId/applications/:appId/types", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const body = createTypeSchema.parse(request.body);

    if (body.kind !== OBJECT_KIND && !registry.getFieldType(body.kind)) {
      return reply.code(400).send({
        error: `unknown field kind "${body.kind}"`,
        knownKinds: [OBJECT_KIND, ...registry.listFieldTypes().map((f) => f.kind)],
      });
    }

    const { db } = await dataDbForWorkspace(workspaceId);
    const [type] = await db
      .insert(types)
      .values({
        workspaceId,
        appId,
        parentId: body.parentId ?? null,
        kind: body.kind,
        name: body.name,
        config: body.config,
        sortOrder: body.sortOrder,
      })
      .returning();
    if (!type) throw new Error("insert returned no row");

    bus.publish({ scope: "types", action: "created", workspaceId, appId, id: type.id });
    return reply.code(201).send(type);
  });

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId",
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const body = updateTypeSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [updated] = await db
        .update(types)
        .set({ ...body, updatedBy: currentUserId(request), updatedAt: new Date() })
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .returning();
      if (!updated) return reply.code(404).send({ error: "type not found" });
      bus.publish({ scope: "types", action: "updated", workspaceId, appId, id: typeId });
      return updated;
    },
  );

  /** Deleting a field keeps entry data (orphaned keys are ignored); deleting a table cascades to child fields. */
  app.delete(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId",
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const deleted = await db
        .delete(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .returning({ id: types.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "type not found" });
      bus.publish({ scope: "types", action: "deleted", workspaceId, appId, id: typeId });
      return reply.code(204).send();
    },
  );
}
