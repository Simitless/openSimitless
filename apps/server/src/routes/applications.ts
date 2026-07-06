import type { FastifyInstance } from "fastify";
import { desc, eq } from "drizzle-orm";
import { createApplicationSchema, dataSchema } from "@simitless/core";
import { requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { bus } from "../realtime";

const { applications } = dataSchema;

export default async function applicationRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  app.get("/workspaces/:workspaceId/applications", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return db
      .select()
      .from(applications)
      .where(eq(applications.workspaceId, workspaceId))
      .orderBy(desc(applications.createdAt));
  });

  app.post("/workspaces/:workspaceId/applications", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const body = createApplicationSchema.parse(request.body);
    const { db } = await dataDbForWorkspace(workspaceId);

    const [application] = await db
      .insert(applications)
      .values({ workspaceId, name: body.name, slug: body.slug })
      .returning();
    if (!application) throw new Error("insert returned no row");

    bus.publish({ scope: "applications", action: "created", workspaceId, id: application.id });
    return reply.code(201).send(application);
  });
}
