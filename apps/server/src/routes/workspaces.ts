import type { FastifyInstance } from "fastify";
import { desc, eq } from "drizzle-orm";
import { controlSchema, createWorkspaceSchema } from "@simitless/core";
import { currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { controlDb } from "../db/control";
import { bus } from "../realtime";

const { workspaces, workspaceMembers, workspaceDatabases } = controlSchema;

export default async function workspaceRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  /** Workspaces the current user is a member of. */
  app.get("/workspaces", async (request) => {
    const rows = await controlDb
      .select({ workspace: workspaces, role: workspaceMembers.role })
      .from(workspaces)
      .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(eq(workspaceMembers.userId, currentUserId(request)))
      .orderBy(desc(workspaces.createdAt));
    return rows.map((row) => ({ ...row.workspace, role: row.role }));
  });

  app.get("/workspaces/:workspaceId", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const [workspace] = await controlDb
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1);
    if (!workspace) return reply.code(404).send({ error: "workspace not found" });
    return workspace;
  });

  app.post("/workspaces", async (request, reply) => {
    const body = createWorkspaceSchema.parse(request.body);
    const userId = currentUserId(request);

    const [workspace] = await controlDb
      .insert(workspaces)
      .values({ name: body.name, slug: body.slug, createdBy: userId })
      .returning();
    if (!workspace) throw new Error("insert returned no row");

    await controlDb
      .insert(workspaceMembers)
      .values({ workspaceId: workspace.id, userId, role: "owner" });
    // Routing row: NULL database_url = default shared data database.
    await controlDb.insert(workspaceDatabases).values({ workspaceId: workspace.id });

    bus.publish({ scope: "workspaces", action: "created", workspaceId: workspace.id });
    return reply.code(201).send(workspace);
  });
}
