import type { FastifyInstance } from "fastify";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { controlSchema, createWorkspaceSchema, dataSchema } from "@simitless/core";
import {
  currentUserId,
  requireRole,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { logAction } from "../modules/audit";
import { bus } from "../realtime";

const { workspaces, workspaceMembers, workspaceDatabases } = controlSchema;

const updateWorkspaceSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
});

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

  app.patch(
    "/workspaces/:workspaceId",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const body = updateWorkspaceSchema.parse(request.body);
      if (Object.keys(body).length === 0)
        return reply.code(400).send({ error: "nothing to update" });
      const [updated] = await controlDb
        .update(workspaces)
        .set(body)
        .where(eq(workspaces.id, workspaceId))
        .returning();
      if (!updated) return reply.code(404).send({ error: "workspace not found" });
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "workspace.updated",
        detail: body,
      });
      bus.publish({ scope: "workspaces", action: "updated", workspaceId });
      return updated;
    },
  );

  /** Owner-only. Purges the workspace's data-plane rows, then the control rows (cascade). */
  app.delete(
    "/workspaces/:workspaceId",
    { preHandler: requireRole("owner") },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      await db.delete(dataSchema.entryVotes).where(eq(dataSchema.entryVotes.workspaceId, workspaceId));
      await db.delete(dataSchema.entriesHistory).where(eq(dataSchema.entriesHistory.workspaceId, workspaceId));
      await db.delete(dataSchema.webhooksLog).where(eq(dataSchema.webhooksLog.workspaceId, workspaceId));
      await db.delete(dataSchema.entries).where(eq(dataSchema.entries.workspaceId, workspaceId));
      await db.delete(dataSchema.perspectives).where(eq(dataSchema.perspectives.workspaceId, workspaceId));
      await db.delete(dataSchema.dashboards).where(eq(dataSchema.dashboards.workspaceId, workspaceId));
      await db.delete(dataSchema.workflows).where(eq(dataSchema.workflows.workspaceId, workspaceId));
      await db.delete(dataSchema.types).where(eq(dataSchema.types.workspaceId, workspaceId));
      await db.delete(dataSchema.applications).where(eq(dataSchema.applications.workspaceId, workspaceId));
      const deleted = await controlDb
        .delete(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .returning({ id: workspaces.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "workspace not found" });
      logAction({ userId: currentUserId(request), workspaceId, kind: "workspace.deleted" });
      bus.publish({ scope: "workspaces", action: "deleted", workspaceId });
      return reply.code(204).send();
    },
  );
}
