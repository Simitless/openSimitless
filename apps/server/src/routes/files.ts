import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { requireUser, requireWorkspaceMember } from "../auth/session";
import { env } from "../config";

export const uploadsRoot = path.resolve(env.UPLOADS_DIR);

/**
 * File uploads (legacy tools/uploadZone + Slingshot/S3): local-disk driver.
 * Bytes land under UPLOADS_DIR/<workspaceId>/<uuid>-<name> and are served
 * by @fastify/static at /files/… — URLs are unguessable but public once
 * known (same model as legacy S3 links); signed URLs can come with an S3
 * driver later.
 */
export default async function fileRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  app.post("/workspaces/:workspaceId/files", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const part = await request.file();
    if (!part) return reply.code(400).send({ error: "no file in request" });

    const buffer = await part.toBuffer();
    const safeName = part.filename.replaceAll(/[^\w.\-()+ ]/g, "_").slice(0, 120) || "file";
    const id = crypto.randomUUID();
    const directory = path.join(uploadsRoot, workspaceId);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, `${id}-${safeName}`), buffer);

    return reply.code(201).send({
      url: `/files/${workspaceId}/${id}-${safeName}`,
      name: part.filename,
      size: buffer.byteLength,
      mime: part.mimetype,
    });
  });
}
