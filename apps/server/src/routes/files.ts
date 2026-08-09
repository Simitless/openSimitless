import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import { requireUser, requireWorkspaceMember } from "../auth/session";
import { env } from "../config";
import { needsMultipart, planMultipart } from "../modules/directUpload";
import { storage, uploadsRoot } from "../modules/storage";
import { buildStorageKey, storageKeyOf, storageKeyPartsOf } from "../modules/storageKeys";

export { uploadsRoot } from "../modules/storage";

/**
 * A key this workspace may write, checked on the way back in.
 *
 * The key is minted server-side and handed to the client, which returns it on
 * every follow-up call — so by the time it reaches `part`/`complete`/`abort`
 * it is request data again, and a caller could send somebody else's. Parsing
 * it through `storageKeyPartsOf` also rejects any shape `put` never wrote,
 * which is what stops a crafted key from reaching a signature.
 */
function ownedByWorkspace(key: string, workspaceId: string): boolean {
  return storageKeyPartsOf(`/files/${key}`)?.workspaceId === workspaceId;
}

const directTicketSchema = z.object({
  fileName: z.string().min(1).max(400),
  mime: z.string().min(1).max(200),
  /** A claim: it picks the plan and enforces the ceiling, nothing more. */
  size: z.number().int().min(0),
  typeId: z.string().max(80).optional(),
});

const directPartSchema = z.object({
  key: z.string().min(1).max(1000),
  uploadId: z.string().min(1).max(500),
  partNumber: z.number().int().min(1).max(10_000),
});

const directCompleteSchema = z.object({
  key: z.string().min(1).max(1000),
  /** Absent for a single PUT: there are no parts to assemble. */
  uploadId: z.string().max(500).optional(),
  parts: z
    .array(z.object({ partNumber: z.number().int().min(1).max(10_000), etag: z.string().max(200) }))
    .max(10_000)
    .default([]),
  /** The name a person chose, echoed back for the record. */
  name: z.string().min(1).max(400),
});

const directAbortSchema = z.object({
  key: z.string().min(1).max(1000),
  uploadId: z.string().min(1).max(500),
});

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

  // ---- Direct-to-bucket upload (S3 only) -----------------------------------
  //
  // The bytes never pass through this server. Our job shrinks to minting the
  // key and signing a write to it — see `modules/directUpload.ts` for why
  // that matters once files are gigabytes rather than megabytes.
  //
  // App-scoped for the same reason the proxy upload is: `requireAppAccess`
  // reads the app from the route params, so an app id in a body would be a
  // path segment nobody checked the caller could write under.

  /**
   * Ask for permission to upload. Returns either one presigned PUT or a
   * multipart plan, depending on the declared size.
   *
   * `size` is a claim, not a fact — it only chooses the plan and enforces the
   * ceiling. What ends up recorded against the record is read back off the
   * object at completion.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/files/direct",
    { schema: { zodBody: directTicketSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { fileName, mime, size, typeId } = directTicketSchema.parse(request.body);
      if (!storage.direct)
        return reply.code(409).send({ error: "this deployment stores files locally" });
      if (env.MAX_UPLOAD_MB > 0 && size > env.MAX_UPLOAD_MB * 1024 * 1024) {
        return reply.code(413).send({
          error: `file too large (${Math.round(size / 1024 / 1024)} MB); the limit is ${env.MAX_UPLOAD_MB} MB`,
        });
      }

      // Minted here, never accepted from the client: a presigned URL is a
      // capability to write one named object, and letting the caller name it
      // is letting them write over anything in the bucket.
      const key = buildStorageKey({ workspaceId, appId, typeId }, fileName);
      const url = storage.urlFor(key);

      if (!needsMultipart(size)) {
        const put = await storage.direct.presignPut(key, mime, env.S3_SIGNED_URL_TTL);
        // `url` is where the record will point once the bytes land;
        // `uploadUrl` is where to send them. Two different things, and naming
        // them both `url` is how a record ends up storing a presigned link
        // that expires in an hour.
        return reply
          .code(201)
          .send({ mode: "put" as const, key, url, uploadUrl: put.url, headers: put.headers });
      }
      const plan = planMultipart(size);
      const uploadId = await storage.direct.createMultipart(key, mime);
      return reply.code(201).send({ mode: "multipart" as const, key, url, uploadId, ...plan });
    },
  );

  /**
   * A presigned URL for one part.
   *
   * One request per part rather than handing out every URL at ticket time: a
   * 5 TB upload is 10,000 signatures, most of a megabyte of response, and all
   * of them expiring together on a clock that started before the first byte
   * moved. Signing on demand means a part uploaded an hour in gets a fresh
   * signature.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/files/direct/part",
    { schema: { zodBody: directPartSchema } },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const { key, uploadId, partNumber } = directPartSchema.parse(request.body);
      if (!storage.direct)
        return reply.code(409).send({ error: "this deployment stores files locally" });
      // The key came back from us, but it came back *through a client*. Re-check
      // that it is this workspace's before signing another write to it.
      if (!ownedByWorkspace(key, workspaceId))
        return reply.code(403).send({ error: "not a key for this workspace" });
      return {
        url: await storage.direct.presignPart(key, uploadId, partNumber, env.S3_SIGNED_URL_TTL),
      };
    },
  );

  /**
   * Assemble the parts, then read the object back.
   *
   * The read-back is the point: everything before it was the client's account
   * of what it was doing. `size` and `mime` returned here come from the store,
   * so what a record ends up holding describes an object that demonstrably
   * exists — rather than a URL for something that failed halfway.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/files/direct/complete",
    { schema: { zodBody: directCompleteSchema } },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const { key, uploadId, parts, name } = directCompleteSchema.parse(request.body);
      if (!storage.direct)
        return reply.code(409).send({ error: "this deployment stores files locally" });
      if (!ownedByWorkspace(key, workspaceId))
        return reply.code(403).send({ error: "not a key for this workspace" });

      if (uploadId) await storage.direct.completeMultipart(key, uploadId, parts);
      const head = await storage.direct.head(key);
      if (!head) return reply.code(422).send({ error: "the upload did not produce an object" });

      return reply.code(201).send({
        url: storage.urlFor(key),
        name,
        size: head.size,
        mime: head.mime,
      });
    },
  );

  /**
   * Give up on a multipart upload.
   *
   * Worth a route of its own because object stores **bill for the parts of an
   * incomplete upload** and those parts do not appear in an ordinary listing —
   * an abandoned upload is a charge nobody can see. This covers the client
   * that tidies up after itself; the bucket's `AbortIncompleteMultipartUpload`
   * lifecycle rule covers the browser that was closed mid-upload, and both are
   * wanted. See docs/OPERATIONS.md.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/files/direct/abort",
    { schema: { zodBody: directAbortSchema } },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const { key, uploadId } = directAbortSchema.parse(request.body);
      if (!storage.direct)
        return reply.code(409).send({ error: "this deployment stores files locally" });
      if (!ownedByWorkspace(key, workspaceId))
        return reply.code(403).send({ error: "not a key for this workspace" });
      await storage.direct.abortMultipart(key, uploadId);
      return reply.code(204).send();
    },
  );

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
