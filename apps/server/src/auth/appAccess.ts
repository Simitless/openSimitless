import { and, eq, inArray } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { dataSchema } from "@simitless/core";
import { dataDbForWorkspace } from "../db/routing";
import { roleAtLeast } from "./roles";

/**
 * Per-app access restriction (legacy role groups, simplified): when an app's
 * restricted_to allow-list is set, only listed members and workspace admins+
 * may touch its app-scoped routes. Runs after requireWorkspaceMember.
 * Rows are cached briefly to keep the per-request cost negligible.
 *
 * It is also where an app-scoped route learns that the app, and any table it
 * names, are really **in this workspace and this app**. Both used to be taken
 * on trust, and each was a way round the restriction:
 *
 * - The cache was keyed by app id alone, so a request naming workspace B's app
 *   under workspace A found no row in A, cached "unrestricted" for that id, and
 *   for the next 15 s every member of B could open B's restricted app. The key
 *   is now the pair, and an app that is not in the workspace is a 404 — for
 *   admins too, whose early return used to skip the lookup entirely. Admin
 *   rank is a statement about *this* workspace; it says nothing about an id
 *   from somebody else's.
 * - Record routes load a table by the `typeId` the client sends, and the app
 *   in the URL was only ever the one checked here. A member excluded from a
 *   restricted app could read and edit its records by naming an unrestricted
 *   app beside the restricted app's table. Every `typeId` a request carries
 *   is now required to belong to the app in its path, once, here — rather than
 *   in each of the fifty-odd routes that take one, where the next route
 *   written would be the one that forgot.
 */
const cache = new Map<string, { app: { restrictedTo: unknown } | null; at: number }>();
const CACHE_TTL_MS = 15_000;

/**
 * Which app each table belongs to. Positive answers only, and without a TTL:
 * a table never moves between apps and its id is never reused, so a hit can
 * only ever be right. A miss is not cached because a table created a moment
 * ago must be usable at once.
 */
const tableApps = new Map<string, string>();
const TABLE_CACHE_MAX = 10_000;

/** Cache key: an app id means nothing without the workspace it was asked about in. */
export function appCacheKey(workspaceId: string, appId: string): string {
  return `${workspaceId}:${appId}`;
}

/** Tests/settings writes can clear the cache eagerly. */
export function invalidateAppAccessCache(workspaceId?: string, appId?: string): void {
  if (workspaceId && appId) cache.delete(appCacheKey(workspaceId, appId));
  else cache.clear();
}

export type AppAccessDecision = "allow" | "not-found" | "restricted";

/**
 * The whole rule, without the database. `app` is the row found in the
 * workspace from the path, or null when there is none.
 */
export function appAccessDecision(
  app: { restrictedTo: unknown } | null,
  caller: { userId: string; isAdmin: boolean },
): AppAccessDecision {
  if (!app) return "not-found";
  if (caller.isAdmin) return "allow";
  const allowList = app.restrictedTo;
  if (Array.isArray(allowList) && !allowList.includes(caller.userId)) return "restricted";
  return "allow";
}

/**
 * Every table id a request names, wherever the route reads it from: the path,
 * the query string, or a JSON body's top level. Only non-empty strings — a
 * missing or malformed one is the route's own 400 to give.
 */
export function typeIdsNamedBy(request: {
  params?: unknown;
  query?: unknown;
  body?: unknown;
}): string[] {
  const found = new Set<string>();
  for (const source of [request.params, request.query, request.body]) {
    if (!source || typeof source !== "object" || Array.isArray(source)) continue;
    const typeId = (source as { typeId?: unknown }).typeId;
    if (typeof typeId === "string" && typeId !== "") found.add(typeId);
  }
  return [...found];
}

async function appRow(workspaceId: string, appId: string) {
  const key = appCacheKey(workspaceId, appId);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at <= CACHE_TTL_MS) return cached.app;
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
  const app = application ? { restrictedTo: application.restrictedTo ?? null } : null;
  cache.set(key, { app, at: Date.now() });
  return app;
}

/** Whether every one of `typeIds` is a table (or field) of this app. */
async function tablesAreInApp(
  workspaceId: string,
  appId: string,
  typeIds: string[],
): Promise<boolean> {
  const unknown = typeIds.filter(
    (typeId) => tableApps.get(appCacheKey(workspaceId, typeId)) !== appId,
  );
  if (unknown.length === 0) return true;
  const { db } = await dataDbForWorkspace(workspaceId);
  const rows = await db
    .select({ id: dataSchema.types.id, appId: dataSchema.types.appId })
    .from(dataSchema.types)
    .where(
      and(eq(dataSchema.types.workspaceId, workspaceId), inArray(dataSchema.types.id, unknown)),
    );
  if (tableApps.size > TABLE_CACHE_MAX) tableApps.clear();
  for (const row of rows) tableApps.set(appCacheKey(workspaceId, row.id), row.appId);
  return unknown.every((typeId) => rows.some((row) => row.id === typeId && row.appId === appId));
}

export async function requireAppAccess(request: FastifyRequest, reply: FastifyReply) {
  const { workspaceId, appId } = (request.params ?? {}) as {
    workspaceId?: string;
    appId?: string;
  };
  if (!workspaceId || !appId || !request.userId) return;

  const decision = appAccessDecision(await appRow(workspaceId, appId), {
    userId: request.userId,
    isAdmin: roleAtLeast(request.memberRole, "admin"),
  });
  if (decision === "not-found") return reply.code(404).send({ error: "application not found" });
  if (decision === "restricted") return reply.code(403).send({ error: "this app is restricted" });

  const typeIds = typeIdsNamedBy(request);
  if (typeIds.length > 0 && !(await tablesAreInApp(workspaceId, appId, typeIds)))
    return reply.code(404).send({ error: "type not found" });
}
