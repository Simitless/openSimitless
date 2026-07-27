import { and, eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { dataSchema } from "@simitless/core";
import { dataDbForWorkspace } from "../db/routing";
import { roleAtLeast } from "./roles";

/**
 * Per-app access restriction (legacy role groups, simplified): when an app's
 * restricted_to allow-list is set, only listed members and workspace admins+
 * may touch its app-scoped routes. Runs after requireWorkspaceMember.
 * Rows are cached briefly to keep the per-request cost negligible.
 */
const cache = new Map<string, { restrictedTo: unknown; at: number }>();
const CACHE_TTL_MS = 15_000;

/** Tests/settings writes can clear the cache eagerly. */
export function invalidateAppAccessCache(appId?: string): void {
  if (appId) cache.delete(appId);
  else cache.clear();
}

export async function requireAppAccess(request: FastifyRequest, reply: FastifyReply) {
  const { workspaceId, appId } = (request.params ?? {}) as {
    workspaceId?: string;
    appId?: string;
  };
  if (!workspaceId || !appId || !request.userId) return;
  if (roleAtLeast(request.memberRole, "admin")) return;

  let cached = cache.get(appId);
  if (!cached || Date.now() - cached.at > CACHE_TTL_MS) {
    const { db } = await dataDbForWorkspace(workspaceId);
    const [application] = await db
      .select({ restrictedTo: dataSchema.applications.restrictedTo })
      .from(dataSchema.applications)
      .where(
        and(
          eq(dataSchema.applications.workspaceId, workspaceId),
          eq(dataSchema.applications.id, appId),
        ),
      )
      .limit(1);
    cached = { restrictedTo: application?.restrictedTo ?? null, at: Date.now() };
    cache.set(appId, cached);
  }
  const allowList = cached.restrictedTo;
  if (Array.isArray(allowList) && !allowList.includes(request.userId)) {
    return reply.code(403).send({ error: "this app is restricted" });
  }
}
