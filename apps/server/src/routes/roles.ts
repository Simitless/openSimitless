import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { controlSchema, OPEN_CAPABILITIES, ROLES } from "@simitless/core";
import { controlDb } from "../db/control";
import { requireCapability, requireUser, requireWorkspaceMember } from "../auth/session";

const { customRoles, workspaceMembers } = controlSchema;

// Only capabilities the open platform exposes are grantable here; commercial
// (billing/selling) capabilities are enforced by the closed layer, if present.
const OPEN_KEYS = OPEN_CAPABILITIES.map((c) => c.key) as [string, ...string[]];

const roleBodySchema = z.object({
  name: z.string().min(1).max(80),
  baseRole: z.enum(ROLES).default("member"),
  capabilities: z.array(z.enum(OPEN_KEYS)).default([]),
});

export default async function roleRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  /** List the workspace's custom roles. Any member may read them. */
  app.get("/workspaces/:workspaceId/roles", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    return controlDb
      .select()
      .from(customRoles)
      .where(eq(customRoles.workspaceId, workspaceId));
  });

  app.post(
    "/workspaces/:workspaceId/roles",
    { preHandler: requireCapability("workspace.manageMembers") },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const body = roleBodySchema.parse(request.body);
      const [created] = await controlDb
        .insert(customRoles)
        .values({
          workspaceId,
          name: body.name,
          baseRole: body.baseRole,
          capabilities: body.capabilities,
        })
        .returning();
      return reply.code(201).send(created);
    },
  );

  app.patch(
    "/workspaces/:workspaceId/roles/:roleId",
    { preHandler: requireCapability("workspace.manageMembers") },
    async (request, reply) => {
      const { workspaceId, roleId } = request.params as {
        workspaceId: string;
        roleId: string;
      };
      const body = roleBodySchema.partial().parse(request.body);
      const [updated] = await controlDb
        .update(customRoles)
        .set(body)
        .where(and(eq(customRoles.workspaceId, workspaceId), eq(customRoles.id, roleId)))
        .returning();
      if (!updated) return reply.code(404).send({ error: "role not found" });
      return updated;
    },
  );

  app.delete(
    "/workspaces/:workspaceId/roles/:roleId",
    { preHandler: requireCapability("workspace.manageMembers") },
    async (request, reply) => {
      const { workspaceId, roleId } = request.params as {
        workspaceId: string;
        roleId: string;
      };
      // Members referencing this role fall back to their built-in role
      // (custom_role_id ON DELETE SET NULL).
      await controlDb
        .delete(customRoles)
        .where(and(eq(customRoles.workspaceId, workspaceId), eq(customRoles.id, roleId)));
      return reply.code(204).send();
    },
  );

  /** Assign (or clear) a member's custom role. */
  app.patch(
    "/workspaces/:workspaceId/members/:userId/custom-role",
    { preHandler: requireCapability("workspace.manageMembers") },
    async (request, reply) => {
      const { workspaceId, userId } = request.params as {
        workspaceId: string;
        userId: string;
      };
      const { customRoleId } = z
        .object({ customRoleId: z.uuid().nullable() })
        .parse(request.body);
      if (customRoleId) {
        const [role] = await controlDb
          .select({ id: customRoles.id })
          .from(customRoles)
          .where(and(eq(customRoles.workspaceId, workspaceId), eq(customRoles.id, customRoleId)))
          .limit(1);
        if (!role) return reply.code(400).send({ error: "unknown custom role" });
      }
      const [updated] = await controlDb
        .update(workspaceMembers)
        .set({ customRoleId })
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspaceId),
            eq(workspaceMembers.userId, userId),
          ),
        )
        .returning();
      if (!updated) return reply.code(404).send({ error: "member not found" });
      return updated;
    },
  );
}
