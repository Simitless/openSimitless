import { and, eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { controlSchema } from "@simitless/core";
import { controlDb } from "../db/control";
import { auth } from "./auth";

declare module "fastify" {
  interface FastifyRequest {
    userId?: string;
  }
}

/** preHandler: resolve the Better Auth session; 401 when absent. */
export async function requireUser(request: FastifyRequest, reply: FastifyReply) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(request.headers),
  });
  if (!session) {
    return reply.code(401).send({ error: "authentication required" });
  }
  request.userId = session.user.id;
}

/**
 * preHandler (after requireUser): 403 unless the user is a member of the
 * workspace in the route params. No-op on routes without :workspaceId.
 */
export async function requireWorkspaceMember(request: FastifyRequest, reply: FastifyReply) {
  const { workspaceId } = (request.params ?? {}) as { workspaceId?: string };
  if (!workspaceId || !request.userId) return;

  const rows = await controlDb
    .select({ role: controlSchema.workspaceMembers.role })
    .from(controlSchema.workspaceMembers)
    .where(
      and(
        eq(controlSchema.workspaceMembers.workspaceId, workspaceId),
        eq(controlSchema.workspaceMembers.userId, request.userId),
      ),
    )
    .limit(1);
  if (rows.length === 0) {
    return reply.code(403).send({ error: "not a member of this workspace" });
  }
}

/** The authenticated user id; only call after requireUser ran. */
export function currentUserId(request: FastifyRequest): string {
  if (!request.userId) throw new Error("route is missing the requireUser preHandler");
  return request.userId;
}
