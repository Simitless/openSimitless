import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { controlSchema, effectiveCapabilities, type CapabilityKey } from "@simitless/core";
import { controlDb } from "../db/control";
import { auth } from "./auth";
import { roleAtLeast, type Role } from "./roles";

declare module "fastify" {
  interface FastifyRequest {
    userId?: string;
    memberRole?: string;
    /** M56: effective capability set in the route's workspace (role floor +
     * any custom-role grants). Populated by requireWorkspaceMember. */
    capabilities?: Set<string>;
    /** True when authenticated with an API token instead of a session. */
    viaApiToken?: boolean;
    /** M38 token scope: set only when viaApiToken. */
    tokenScope?: { workspaceId: string | null; readOnly: boolean };
  }
}

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** last_used_at write throttle: once per token per minute is plenty. */
const lastUsedWritten = new Map<string, number>();

interface ResolvedToken {
  userId: string;
  workspaceId: string | null;
  readOnly: boolean;
}

async function resolveApiToken(header: string | undefined): Promise<ResolvedToken | null> {
  if (!header?.startsWith("Bearer sim_")) return null;
  const token = header.slice("Bearer ".length);
  const { apiTokens } = controlSchema;
  const [row] = await controlDb
    .select({
      id: apiTokens.id,
      userId: apiTokens.userId,
      workspaceId: apiTokens.workspaceId,
      readOnly: apiTokens.readOnly,
    })
    .from(apiTokens)
    .where(eq(apiTokens.tokenHash, hashApiToken(token)))
    .limit(1);
  if (!row) return null;
  const last = lastUsedWritten.get(row.id) ?? 0;
  if (Date.now() - last > 60_000) {
    lastUsedWritten.set(row.id, Date.now());
    void controlDb
      .update(apiTokens)
      .set({ lastUsedAt: new Date() })
      .where(eq(apiTokens.id, row.id))
      .catch(() => {});
  }
  return { userId: row.userId, workspaceId: row.workspaceId, readOnly: row.readOnly };
}

/**
 * preHandler: authenticate the request — a personal API token
 * (`Authorization: Bearer sim_…`, M33) or the Better Auth session cookie.
 * 401 when neither resolves.
 */
export async function requireUser(request: FastifyRequest, reply: FastifyReply) {
  const resolved = await resolveApiToken(request.headers.authorization);
  if (resolved) {
    // M38 scope: read-only tokens may only read, everywhere.
    if (resolved.readOnly && request.method !== "GET" && request.method !== "HEAD") {
      return reply.code(403).send({ error: "this token is read-only" });
    }
    request.userId = resolved.userId;
    request.viaApiToken = true;
    request.tokenScope = { workspaceId: resolved.workspaceId, readOnly: resolved.readOnly };
    return;
  }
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

  // M38 scope: workspace-scoped tokens cannot leave their workspace.
  if (request.tokenScope?.workspaceId && request.tokenScope.workspaceId !== workspaceId) {
    return reply.code(403).send({ error: "this token is scoped to another workspace" });
  }

  const rows = await controlDb
    .select({
      role: controlSchema.workspaceMembers.role,
      customBaseRole: controlSchema.customRoles.baseRole,
      customCapabilities: controlSchema.customRoles.capabilities,
    })
    .from(controlSchema.workspaceMembers)
    .leftJoin(
      controlSchema.customRoles,
      eq(controlSchema.workspaceMembers.customRoleId, controlSchema.customRoles.id),
    )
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
  request.memberRole = rows[0]?.role;
  // M56: effective capabilities = built-in role floor + custom-role grants.
  // A custom role can only ADD to its base role, so we take the higher of the
  // member's role and the custom role's base role as the floor.
  const custom = rows[0];
  const grants = Array.isArray(custom?.customCapabilities)
    ? (custom.customCapabilities as string[])
    : [];
  const floorRole =
    custom?.customBaseRole && roleAtLeast(custom.customBaseRole, request.memberRole as Role)
      ? custom.customBaseRole
      : request.memberRole;
  request.capabilities = effectiveCapabilities(floorRole, grants);
  // Viewers are read-only across the whole workspace surface — except
  // removing their own membership (leaving the workspace).
  const params = (request.params ?? {}) as { userId?: string };
  const isSelfLeave =
    request.method === "DELETE" &&
    request.url.includes("/members/") &&
    params.userId === request.userId;
  if (
    !roleAtLeast(request.memberRole, "member") &&
    !isSelfLeave &&
    request.method !== "GET" &&
    request.method !== "HEAD"
  ) {
    return reply.code(403).send({ error: "your role is read-only in this workspace" });
  }
}

/**
 * Route-level preHandler factory (after requireWorkspaceMember): 403 unless
 * the member's role is at least `minimum`.
 */
export function requireRole(minimum: Role) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!roleAtLeast(request.memberRole, minimum)) {
      return reply.code(403).send({ error: `requires the ${minimum} role` });
    }
  };
}

/**
 * Route-level preHandler factory (after requireWorkspaceMember): 403 unless the
 * member's effective capabilities include `capability`. For members without a
 * custom role this is identical to the built-in role's floor, so it is a safe
 * drop-in for requireRole where finer, capability-level control is wanted.
 */
export function requireCapability(capability: CapabilityKey) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.capabilities?.has(capability)) {
      return reply.code(403).send({ error: `requires the "${capability}" capability` });
    }
  };
}

/** Whether the member has a capability in the route's workspace (post-member). */
export function hasCapability(request: FastifyRequest, capability: CapabilityKey): boolean {
  return request.capabilities?.has(capability) ?? false;
}

/** The member's role in the route's workspace; only after requireWorkspaceMember ran. */
export function currentRole(request: FastifyRequest): string {
  return request.memberRole ?? "member";
}

/** The authenticated user id; only call after requireUser ran. */
export function currentUserId(request: FastifyRequest): string {
  if (!request.userId) throw new Error("route is missing the requireUser preHandler");
  return request.userId;
}
