import { and, eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { dataSchema } from "@simitless/core";
import { dataDbForWorkspace, type DataDb } from "../db/routing";

const { applications } = dataSchema;

/**
 * M41 app locks. "schema" freezes the structure (types); "full" freezes
 * every configuration surface (types, views, dashboards, workflows,
 * document templates, app settings, SMTP) AND forbids deleting records —
 * the append-only mode regulated apps (accounting…) need. Records can
 * still be created and edited under both levels; every edit is snapshotted
 * into the hash-chained history.
 */
export const appLockSchema = z.object({
  level: z.enum(["schema", "full"]),
  digest: z.string(),
  lockedBy: z.string(),
  lockedAt: z.string(),
  platformVersion: z.string().nullable().default(null),
  sha: z.string().nullable().default(null),
});

export type AppLock = z.infer<typeof appLockSchema>;

export function asAppLock(value: unknown): AppLock | null {
  const parsed = appLockSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function appLockOf(
  db: DataDb,
  workspaceId: string,
  appId: string,
): Promise<AppLock | null> {
  const [row] = await db
    .select({ lockState: applications.lockState })
    .from(applications)
    .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
    .limit(1);
  return asAppLock(row?.lockState);
}

export type LockedAspect = "schema" | "config" | "data-delete";

export function lockBlocks(lock: AppLock | null, aspect: LockedAspect): boolean {
  if (!lock) return false;
  if (lock.level === "full") return true;
  return aspect === "schema";
}

const MUTATING = new Set(["POST", "PATCH", "PUT", "DELETE"]);

/**
 * Route-plugin preHandler: 423 Locked when the app's lock covers this
 * aspect. Skips non-mutating methods, routes without :appId, and any URL
 * segment listed in `except` (e.g. running an existing workflow).
 */
export function appLockGuard(
  aspect: LockedAspect,
  options?: { except?: string[]; only?: string[]; methods?: string[] },
) {
  const methods = new Set(options?.methods ?? [...MUTATING]);
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!methods.has(request.method)) return;
    const { workspaceId, appId } = (request.params ?? {}) as {
      workspaceId?: string;
      appId?: string;
    };
    if (!workspaceId || !appId) return;
    // Match carve-outs against the route path only. request.url carries the
    // query string, so matching it let `?x=/run` satisfy an except:["/run"]
    // carve-out and bypass the lock; the registered route template is immune
    // to both the query string and to param values.
    const routePath = request.routeOptions?.url ?? request.url.split("?")[0] ?? request.url;
    if (options?.except?.some((segment) => routePath.includes(segment))) return;
    if (options?.only && !options.only.some((segment) => routePath.includes(segment))) return;
    const { db } = await dataDbForWorkspace(workspaceId);
    const lock = await appLockOf(db, workspaceId, appId);
    if (lockBlocks(lock, aspect)) {
      return reply
        .code(423)
        .send({ error: `this app is ${lock?.level}-locked — unlock it in the app settings first` });
    }
  };
}
