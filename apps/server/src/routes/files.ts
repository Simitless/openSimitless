import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { requireAppAccess } from "../auth/appAccess";
import { requireUser, requireWorkspaceMember } from "../auth/session";
import { env } from "../config";
import { storage, uploadsRoot } from "../modules/storage";
import { buildStorageKey, storageKeyOf } from "../modules/storageKeys";

export { uploadsRoot } from "../modules/storage";

/**
 * Bytes used by a workspace's uploads (local driver, legacy file quotas).
 *
 * Recursive since files are foldered per app and table: a flat `readdir` would
 * see three directories, count none of them, and report every workspace as
 * using nothing — a quota that silently stops applying.
 */
async function workspaceStorageBytes(workspaceId: string): Promise<number> {
  const walk = async (directory: string): Promise<number> => {
    let total = 0;
    for (const item of await readdir(directory, { withFileTypes: true })) {
      const full = path.join(directory, item.name);
      if (item.isDirectory()) total += await walk(full);
      else {
        const info = await stat(full).catch(() => null);
        if (info?.isFile()) total += info.size;
      }
    }
    return total;
  };
  try {
    return await walk(path.join(uploadsRoot, workspaceId));
  } catch {
    return 0; // no uploads yet
  }
}

/**
 * File uploads (legacy tools/uploadZone + Slingshot/S3), behind a storage
 * driver: local disk (served by @fastify/static at /files/…) or S3 when
 * S3_BUCKET is set. S3 objects are reached through the presign-redirect
 * route below, so stored URLs never expire and membership is enforced.
 */
export default async function fileRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  /**
   * Take one uploaded part and store it under `scope`.
   *
   * Shared by the two upload routes below, which differ only in how deep the
   * file lands — the quota, the naming and the response shape are the same
   * question wherever the bytes came from.
   */
  const receive = async (
    request: FastifyRequest,
    reply: FastifyReply,
    scope: { workspaceId: string; appId?: string | undefined; typeId?: string | undefined },
  ) => {
    const part = await request.file();
    if (!part) return reply.code(400).send({ error: "no file in request" });

    const buffer = await part.toBuffer();
    if (storage.kind === "local" && env.MAX_STORAGE_MB_PER_WORKSPACE > 0) {
      const used = await workspaceStorageBytes(scope.workspaceId);
      if (used + buffer.byteLength > env.MAX_STORAGE_MB_PER_WORKSPACE * 1024 * 1024) {
        return reply.code(403).send({
          error: `workspace storage quota reached (${Math.round(used / 1024 / 1024)}/${env.MAX_STORAGE_MB_PER_WORKSPACE} MB)`,
        });
      }
    }
    const stored = await storage.put(buildStorageKey(scope, part.filename), buffer, part.mimetype);

    // `name` is the name the user chose, untouched — it is what the UI shows
    // and what a download is called. Only the key is standardised.
    return reply.code(201).send({
      url: stored.url,
      name: part.filename,
      size: buffer.byteLength,
      mime: part.mimetype,
    });
  };

  /** A workspace-level asset: its icon, and anything not owned by one app. */
  app.post("/workspaces/:workspaceId/files", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    return receive(request, reply, { workspaceId });
  });

  /**
   * A file belonging to an app, and to one of its tables when `typeId` says
   * so. App-scoped as a *route* rather than as a query parameter so the
   * `requireAppAccess` hook above applies to it: that hook reads the app from
   * the params, and an appId smuggled in a query string would be a path
   * segment nobody had checked the caller could use.
   */
  app.post("/workspaces/:workspaceId/applications/:appId/files", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { typeId } = request.query as { typeId?: string };
    return receive(request, reply, { workspaceId, appId, typeId });
  });

  /**
   * S3 driver: redirect to a fresh presigned GET url.
   *
   * A wildcard, not a `:fileName`: the key below the workspace is now a path
   * (`<appId>/<typeId>/<file>`), and a single-segment param would 404 every
   * file uploaded since the tree.
   */
  app.get("/workspaces/:workspaceId/files/*", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const rest = (request.params as Record<string, string>)["*"] ?? "";
    if (!storage.presignGet)
      return reply.code(404).send({ error: "not using a presigning storage driver" });
    // Through the parser rather than concatenated: this is request-controlled
    // path data reaching a storage key, and `storageKeyOf` is what refuses a
    // traversal segment. A key it will not parse is not a key we wrote.
    const key = storageKeyOf(`/api/workspaces/${workspaceId}/files/${rest}`);
    if (!key) return reply.code(404).send({ error: "not found" });
    return reply.redirect(await storage.presignGet(key), 302);
  });
}
