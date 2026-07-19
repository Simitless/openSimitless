import { createReadStream } from "node:fs";
import type { FastifyInstance } from "fastify";
import { getTemplateDefinition, getTemplateIconPath, listTemplates } from "@simitless/templates";

/**
 * M21 — the open starter-app catalog. Templates are open content (CC-BY), so
 * the listing, definitions and icons are public: the gallery and the public
 * welcome page can show them without auth. Instantiating a template still goes
 * through the authenticated application-import route (which remaps ids).
 */
export default async function templateRoutes(app: FastifyInstance) {
  app.get("/templates", async () => listTemplates());

  app.get("/templates/:slug", async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const definition = getTemplateDefinition(slug);
    if (!definition) return reply.code(404).send({ error: "template not found" });
    return definition;
  });

  /** Branded icon for a template (webp). Long-cache — content is immutable. */
  app.get("/templates/:slug/icon", async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const path = getTemplateIconPath(slug);
    if (!path) return reply.code(404).send({ error: "no icon" });
    reply.header("content-type", "image/webp");
    reply.header("cache-control", "public, max-age=604800, immutable");
    return reply.send(createReadStream(path));
  });
}
