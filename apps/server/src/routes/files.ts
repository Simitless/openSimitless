import type { FastifyInstance } from "fastify";
import { requireAppAccess } from "../auth/appAccess";
import { requireUser, requireWorkspaceMember } from "../auth/session";
import { storage } from "../modules/storage";

export { uploadsRoot } from "../modules/storage";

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

  app.post("/workspaces/:workspaceId/files", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const part = await request.file();
    if (!part) return reply.code(400).send({ error: "no file in request" });

    const buffer = await part.toBuffer();
    const safeName = part.filename.replaceAll(/[^\w.\-()+ ]/g, "_").slice(0, 120) || "file";
    const stored = await storage.put(
      workspaceId,
      `${crypto.randomUUID()}-${safeName}`,
      buffer,
      part.mimetype,
    );

    return reply.code(201).send({
      url: stored.url,
      name: part.filename,
      size: buffer.byteLength,
      mime: part.mimetype,
    });
  });

  /** S3 driver: redirect to a fresh presigned GET url. */
  app.get("/workspaces/:workspaceId/files/:fileName", async (request, reply) => {
    const { workspaceId, fileName } = request.params as {
      workspaceId: string;
      fileName: string;
    };
    if (!storage.presignGet)
      return reply.code(404).send({ error: "not using a presigning storage driver" });
    const url = await storage.presignGet(`${workspaceId}/${fileName}`);
    return reply.redirect(url, 302);
  });
}
