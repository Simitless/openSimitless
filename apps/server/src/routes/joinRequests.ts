import type { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { controlSchema } from "@simitless/core";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { controlDb } from "../db/control";
import { logAction } from "../modules/audit";
import { notifyUser } from "../modules/notify";
import { bus } from "../realtime";

const { joinRequests, users, workspaceMembers, workspaces } = controlSchema;

const requestSchema = z.object({ message: z.string().max(1000).default("") });
const decideSchema = z.object({ role: z.enum(["viewer", "member", "admin"]).default("member") });

/** Join requests (legacy requestJoinWorkspace/validate/reject). */
export default async function joinRequestRoutes(app: FastifyInstance) {
  // Requesting requires a session but NOT membership (that's the point).
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);

    scoped.post(
      "/workspaces/:workspaceId/join-requests",
      {
        schema: { summary: "Ask to join a workspace", zodBody: requestSchema },
      },
      async (request, reply) => {
        const { workspaceId } = request.params as { workspaceId: string };
        const body = requestSchema.parse(request.body ?? {});
        const userId = currentUserId(request);

        const [workspace] = await controlDb
          .select({ id: workspaces.id, name: workspaces.name })
          .from(workspaces)
          .where(eq(workspaces.id, workspaceId))
          .limit(1);
        if (!workspace) return reply.code(404).send({ error: "workspace not found" });
        const [member] = await controlDb
          .select({ userId: workspaceMembers.userId })
          .from(workspaceMembers)
          .where(
            and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
          )
          .limit(1);
        if (member) return reply.code(400).send({ error: "you are already a member" });

        const [existing] = await controlDb
          .select({ id: joinRequests.id })
          .from(joinRequests)
          .where(
            and(
              eq(joinRequests.workspaceId, workspaceId),
              eq(joinRequests.userId, userId),
              eq(joinRequests.status, "pending"),
            ),
          )
          .limit(1);
        if (existing) return { id: existing.id, status: "pending" };

        const [created] = await controlDb
          .insert(joinRequests)
          .values({ workspaceId, userId, message: body.message })
          .returning();

        // Nudge the people who can decide.
        const [requester] = await controlDb
          .select({ name: users.name, email: users.email })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        const deciders = await controlDb
          .select({ userId: workspaceMembers.userId, role: workspaceMembers.role })
          .from(workspaceMembers)
          .where(eq(workspaceMembers.workspaceId, workspaceId));
        for (const decider of deciders) {
          if (decider.role !== "admin" && decider.role !== "owner") continue;
          await notifyUser({
            userId: decider.userId,
            kind: "join-request",
            title: `${requester?.name || requester?.email || "Someone"} asked to join "${workspace.name}"`,
            link: `/w/${workspaceId}/settings`,
          });
        }
        return reply.code(201).send({ id: created?.id, status: "pending" });
      },
    );
  });

  // Reviewing is member-guarded, admin+.
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", requireWorkspaceMember);

    scoped.get(
      "/workspaces/:workspaceId/join-requests",
      { preHandler: requireCapability("workspace.manageMembers") },
      async (request) => {
        const { workspaceId } = request.params as { workspaceId: string };
        return controlDb
          .select({
            id: joinRequests.id,
            userId: joinRequests.userId,
            message: joinRequests.message,
            createdAt: joinRequests.createdAt,
            name: users.name,
            email: users.email,
          })
          .from(joinRequests)
          .innerJoin(users, eq(users.id, joinRequests.userId))
          .where(and(eq(joinRequests.workspaceId, workspaceId), eq(joinRequests.status, "pending")))
          .orderBy(desc(joinRequests.createdAt));
      },
    );

    for (const decision of ["approve", "reject"] as const) {
      scoped.post(
        `/workspaces/:workspaceId/join-requests/:requestId/${decision}`,
        {
          preHandler: requireCapability("workspace.manageMembers"),
          schema: {
            summary: `${decision === "approve" ? "Approve" : "Decline"} a join request`,
            zodBody: decideSchema,
          },
        },
        async (request, reply) => {
          const { workspaceId, requestId } = request.params as {
            workspaceId: string;
            requestId: string;
          };
          const body = decideSchema.parse(request.body ?? {});
          const [pending] = await controlDb
            .select()
            .from(joinRequests)
            .where(
              and(
                eq(joinRequests.workspaceId, workspaceId),
                eq(joinRequests.id, requestId),
                eq(joinRequests.status, "pending"),
              ),
            )
            .limit(1);
          if (!pending) return reply.code(404).send({ error: "pending request not found" });

          if (decision === "approve") {
            await controlDb
              .insert(workspaceMembers)
              .values({ workspaceId, userId: pending.userId, role: body.role })
              .onConflictDoNothing();
          }
          await controlDb
            .update(joinRequests)
            .set({
              status: decision === "approve" ? "approved" : "rejected",
              decidedBy: currentUserId(request),
              decidedAt: new Date(),
            })
            .where(eq(joinRequests.id, requestId));
          const [workspace] = await controlDb
            .select({ name: workspaces.name })
            .from(workspaces)
            .where(eq(workspaces.id, workspaceId))
            .limit(1);
          await notifyUser({
            userId: pending.userId,
            kind: `join-${decision}d`,
            title:
              decision === "approve"
                ? `Your request to join "${workspace?.name}" was approved`
                : `Your request to join "${workspace?.name}" was declined`,
            link: decision === "approve" ? `/w/${workspaceId}` : undefined,
            severity: decision === "approve" ? "success" : "info",
          });
          logAction({
            userId: currentUserId(request),
            workspaceId,
            kind: `join-request.${decision}d`,
            detail: { requesterId: pending.userId },
          });
          bus.publish({ scope: "workspaces", action: "updated", workspaceId });
          return { ok: true };
        },
      );
    }
  });
}
