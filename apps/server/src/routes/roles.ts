import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { idSchema, controlSchema, OPEN_CAPABILITIES, roleAtLeast, ROLES } from "@simitless/core";
import type { Role } from "@simitless/core";
import { controlDb } from "../db/control";
import {  currentRole,
  currentUserId,
  hasCapability,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import type { CapabilityKey } from "@simitless/core";

const { customRoles, workspaceMembers } = controlSchema;

// Only capabilities the open platform exposes are grantable here; commercial
// (billing/selling) capabilities are enforced by the closed layer, if present.
const OPEN_KEYS = OPEN_CAPABILITIES.map((c) => c.key) as [string, ...string[]];

const roleBodySchema = z.object({
  name: z.string().min(1).max(80),
  baseRole: z.enum(ROLES).default("member"),
  capabilities: z.array(z.enum(OPEN_KEYS)).default([]),
});

const assignRoleSchema = z.object({ customRoleId: idSchema("customRole").nullable() });

/**
 * Privilege-escalation guard: a member who can manage members must not be able
 * to mint or assign a role more powerful than their own. Returns an error
 * message when the requested base role outranks the caller's role, or when it
 * grants a capability the caller does not themselves hold; null when safe.
 */
function grantExceedsCaller(
  request: Parameters<typeof currentRole>[0],
  baseRole: string | undefined,
  capabilities: readonly string[] | undefined,
): string | null {
  if (baseRole && !roleAtLeast(currentRole(request), baseRole as Role))
    return `you cannot grant a role based on "${baseRole}" — it is above your own role`;
  for (const cap of capabilities ?? []) {
    if (!hasCapability(request, cap as CapabilityKey))
      return `you cannot grant the "${cap}" capability, which you do not hold`;
  }
  return null;
}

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
    {
      preHandler: requireCapability("workspace.manageMembers"),
      schema: {
        summary: "Create a custom role",
        description:
          "A base role plus additive capabilities. A caller cannot grant more than they hold.",
        zodBody: roleBodySchema,
      },
    },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const body = roleBodySchema.parse(request.body);
      const escalation = grantExceedsCaller(request, body.baseRole, body.capabilities);
      if (escalation) return reply.code(403).send({ error: escalation });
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
    {
      preHandler: requireCapability("workspace.manageMembers"),
      schema: { summary: "Update a custom role", zodBody: roleBodySchema.partial() },
    },
    async (request, reply) => {
      const { workspaceId, roleId } = request.params as {
        workspaceId: string;
        roleId: string;
      };
      const body = roleBodySchema.partial().parse(request.body);
      const escalation = grantExceedsCaller(request, body.baseRole, body.capabilities);
      if (escalation) return reply.code(403).send({ error: escalation });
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
    {
      preHandler: requireCapability("workspace.manageMembers"),
      schema: {
        summary: "Assign a custom role to a member",
        description: "Send `null` to clear it. A caller cannot assign one to themselves.",
        zodBody: assignRoleSchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, userId } = request.params as {
        workspaceId: string;
        userId: string;
      };
      const { customRoleId } = assignRoleSchema.parse(request.body);
      // A caller must not elevate their own privileges by assigning themselves a
      // powerful role. Owners already hold every capability without one.
      if (userId === currentUserId(request))
        return reply.code(403).send({ error: "you cannot change your own role" });
      if (customRoleId) {
        const [role] = await controlDb
          .select({
            id: customRoles.id,
            baseRole: customRoles.baseRole,
            capabilities: customRoles.capabilities,
          })
          .from(customRoles)
          .where(and(eq(customRoles.workspaceId, workspaceId), eq(customRoles.id, customRoleId)))
          .limit(1);
        if (!role) return reply.code(400).send({ error: "unknown custom role" });
        // Can't hand out a role more powerful than the assigner's own — else a
        // manageMembers holder assigns an owner-base role an owner once created.
        const escalation = grantExceedsCaller(
          request,
          role.baseRole,
          (role.capabilities ?? []) as string[],
        );
        if (escalation) return reply.code(403).send({ error: escalation });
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
