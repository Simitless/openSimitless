import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { idSchema, dataSchema } from "@simitless/core";
import { currentRole, currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { requireStepUp } from "../auth/stepUp";
import { requireAppAccess } from "../auth/appAccess";
import { dataDbForWorkspace } from "../db/routing";
import { logAction } from "../modules/audit";
import { readAccessOfType } from "../modules/entries/read";
import { escapeHtml } from "../modules/html";
import {
  docTemplatesOf,
  renderDocTemplate,
  sanitizeTemplateBody,
  templateContainers,
} from "../modules/docTemplates";
import { registry } from "../plugins";
import { appLockGuard } from "../modules/appLock";

const { docTemplates } = dataSchema;

const createTemplateSchema = z.object({
  typeId: idSchema("type"),
  name: z.string().min(1).max(200),
  body: z.string().max(200_000).default(""),
});
const updateTemplateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  body: z.string().max(200_000).optional(),
});

/** Document templates (legacy transformmodels): CRUD + per-record rendering. */
export default async function docTemplateRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook("preHandler", appLockGuard("config"));

  app.get("/workspaces/:workspaceId/applications/:appId/doc-templates", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { typeId } = request.query as { typeId?: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return docTemplatesOf(db, workspaceId, appId, typeId);
  });

  /** Containers usable in {{#each:…}} for a table (editor helper). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/doc-templates/containers",
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const { typeId } = request.query as { typeId?: string };
      if (!typeId) return reply.code(400).send({ error: "typeId is required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      return templateContainers(db, workspaceId, typeId);
    },
  );

  app.post(
    "/workspaces/:workspaceId/applications/:appId/doc-templates",
    { schema: { zodBody: createTemplateSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = createTemplateSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [template] = await db
        .insert(docTemplates)
        .values({
          workspaceId,
          appId,
          typeId: body.typeId,
          name: body.name,
          body: sanitizeTemplateBody(body.body),
          createdBy: currentUserId(request),
        })
        .returning();
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "doc-template.created",
        detail: { appId, templateId: template?.id, name: body.name },
      });
      return reply.code(201).send(template);
    },
  );

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/doc-templates/:templateId",
    { schema: { zodBody: updateTemplateSchema } },
    async (request, reply) => {
      const { workspaceId, appId, templateId } = request.params as {
        workspaceId: string;
        appId: string;
        templateId: string;
      };
      const body = updateTemplateSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [updated] = await db
        .update(docTemplates)
        .set({
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.body !== undefined ? { body: sanitizeTemplateBody(body.body) } : {}),
          updatedBy: currentUserId(request),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(docTemplates.workspaceId, workspaceId),
            eq(docTemplates.appId, appId),
            eq(docTemplates.id, templateId),
          ),
        )
        .returning();
      if (!updated) return reply.code(404).send({ error: "template not found" });
      return updated;
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/doc-templates/:templateId",
    async (request, reply) => {
      const { workspaceId, appId, templateId } = request.params as {
        workspaceId: string;
        appId: string;
        templateId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const deleted = await db
        .delete(docTemplates)
        .where(
          and(
            eq(docTemplates.workspaceId, workspaceId),
            eq(docTemplates.appId, appId),
            eq(docTemplates.id, templateId),
          ),
        )
        .returning({ id: docTemplates.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "template not found" });
      return reply.code(204).send();
    },
  );

  /** Render a record through a template — printable HTML page. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/document/:templateId",
    async (request, reply) => {
      const { workspaceId, appId, entryId, templateId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
        templateId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [template] = await db
        .select({
          id: docTemplates.id,
          typeId: docTemplates.typeId,
          name: docTemplates.name,
          body: docTemplates.body,
        })
        .from(docTemplates)
        .where(
          and(
            eq(docTemplates.workspaceId, workspaceId),
            eq(docTemplates.appId, appId),
            eq(docTemplates.id, templateId),
          ),
        )
        .limit(1);
      if (!template) return reply.code(404).send({ error: "template not found" });
      // The template names its table, so the record is read from that one —
      // a record of another table is simply not found there.
      const reader = { role: currentRole(request), userId: currentUserId(request) };
      // The renderer resolves this again (and again at every nested level);
      // the route resolves it once more because it is the half that owns the
      // status code — a denied table is a 403, not a page of HTML comments.
      const access = await readAccessOfType(db, workspaceId, template.typeId, reader);
      if (access.denied)
        return reply.code(403).send({ error: "you don't have access to this data type" });
      const html = await renderDocTemplate(
        db,
        registry,
        workspaceId,
        template,
        template.typeId,
        entryId,
        reader,
      );
      const page = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(template.name)}</title><style>body{font-family:system-ui,sans-serif;margin:2rem auto;max-width:52rem;line-height:1.5}@media print{body{margin:0;max-width:none}}</style></head><body>${html}</body></html>`;
      reply.header("Content-Type", "text/html; charset=utf-8");
      return reply.send(page);
    },
  );

  /**
   * B18 (legacy bulk print/PDF): render MANY records through one template as
   * a single printable page, one document per record separated by page
   * breaks — invoices for a filtered month, labels for a selection.
   *
   * B57 — behind a step-up, with the export routes. This renders up to 200
   * records in full, every field, into printable HTML; that it arrives as a
   * page rather than a CSV changes nothing about how much data leaves.
   */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/doc-templates/:templateId/bulk",
    { preHandler: requireStepUp },
    async (request, reply) => {
      const { workspaceId, appId, templateId } = request.params as {
        workspaceId: string;
        appId: string;
        templateId: string;
      };
      const { entryIds } = request.query as { entryIds?: string };
      const ids = (entryIds ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
        .slice(0, 200); // hard page cap — a print run, not an export pipeline
      if (ids.length === 0) return reply.code(400).send({ error: "entryIds is required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      const [template] = await db
        .select({
          id: docTemplates.id,
          typeId: docTemplates.typeId,
          name: docTemplates.name,
          body: docTemplates.body,
        })
        .from(docTemplates)
        .where(
          and(
            eq(docTemplates.workspaceId, workspaceId),
            eq(docTemplates.appId, appId),
            eq(docTemplates.id, templateId),
          ),
        )
        .limit(1);
      if (!template) return reply.code(404).send({ error: "template not found" });
      const reader = { role: currentRole(request), userId: currentUserId(request) };
      const access = await readAccessOfType(db, workspaceId, template.typeId, reader);
      if (access.denied)
        return reply.code(403).send({ error: "you don't have access to this data type" });
      const documents: string[] = [];
      for (const entryId of ids) {
        // An id from another table renders as "record not found" (same as the
        // single-record route) — the template's own table is the only one
        // looked in, and the UI only offers matching templates anyway.
        documents.push(
          await renderDocTemplate(
            db,
            registry,
            workspaceId,
            template,
            template.typeId,
            entryId,
            reader,
          ),
        );
      }
      const body = documents
        .map((html) => `<section style="break-after: page">${html}</section>`)
        .join("\n");
      const page = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(template.name)} × ${documents.length}</title><style>body{font-family:system-ui,sans-serif;margin:2rem auto;max-width:52rem;line-height:1.5}@media print{body{margin:0;max-width:none}}</style></head><body>${body}</body></html>`;
      reply.header("Content-Type", "text/html; charset=utf-8");
      return reply.send(page);
    },
  );
}
