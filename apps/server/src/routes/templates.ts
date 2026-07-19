import type { FastifyInstance } from "fastify";
import { getTemplateDefinition, listTemplates } from "@simitless/templates";
import { requireUser } from "../auth/session";

/**
 * M21 — the open starter-app catalog. The gallery lists templates and fetches
 * a definition; instantiating one goes through the normal application-import
 * route (`POST /workspaces/:id/applications/import`), which remaps ids.
 */
export default async function templateRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);

  app.get("/templates", async () => listTemplates());

  app.get("/templates/:slug", async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const definition = getTemplateDefinition(slug);
    if (!definition) return reply.code(404).send({ error: "template not found" });
    return definition;
  });
}
