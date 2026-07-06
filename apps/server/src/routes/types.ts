import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import { createTypeSchema, dataSchema, OBJECT_KIND } from "@simitless/core";
import { requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { types } = dataSchema;

export default async function typeRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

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
}
