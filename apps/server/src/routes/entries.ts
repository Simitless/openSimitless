import type { FastifyInstance } from "fastify";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { createEntrySchema, dataSchema, filterSchema, updateEntrySchema } from "@simitless/core";
import { currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { translateFilters } from "../modules/entries/filters";
import { prepareEntryData } from "../modules/entries/prepare";
import { triggerWorkflows } from "../modules/workflows/engine";
import { validateEntryData, type FieldRow } from "../modules/entries/validate";

const filterListSchema = z.array(filterSchema);
import { registry } from "../plugins";
import { bus } from "../realtime";

const { entries, types } = dataSchema;

async function fieldsOfType(
  db: Awaited<ReturnType<typeof dataDbForWorkspace>>["db"],
  workspaceId: string,
  typeId: string,
): Promise<FieldRow[]> {
  return db
    .select({ id: types.id, kind: types.kind, name: types.name, config: types.config })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)));
}

export default async function entryRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  app.get("/workspaces/:workspaceId/applications/:appId/entries", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const query = request.query as { typeId?: string; q?: string; limit?: string; filters?: string };
    if (!query.typeId) return reply.code(400).send({ error: "typeId query param is required" });
    const limit = Math.min(Number(query.limit) || 50, 200);

    const { db } = await dataDbForWorkspace(workspaceId);
    const conditions = [
      eq(entries.workspaceId, workspaceId),
      eq(entries.appId, appId),
      eq(entries.typeId, query.typeId),
    ];
    if (query.q) {
      // Full-text search over the generated tsvector column.
      conditions.push(sql`search @@ websearch_to_tsquery('simple', ${query.q})`);
    }
    if (query.filters) {
      let parsed;
      try {
        parsed = filterListSchema.parse(JSON.parse(query.filters));
      } catch {
        return reply.code(400).send({ error: "filters must be a JSON array of {fieldId, op, value}" });
      }
      const fields = await fieldsOfType(db, workspaceId, query.typeId);
      const { conditions: filterConditions, errors } = translateFilters(fields, parsed, registry);
      if (errors.length > 0) return reply.code(400).send({ error: errors.join("; ") });
      conditions.push(...filterConditions);
    }
    return db
      .select()
      .from(entries)
      .where(and(...conditions))
      .orderBy(desc(entries.updatedAt))
      .limit(limit);
  });

  app.post("/workspaces/:workspaceId/applications/:appId/entries", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const body = createEntrySchema.parse(request.body);
    const connection = await dataDbForWorkspace(workspaceId);
    const { db } = connection;

    const fields = await fieldsOfType(db, workspaceId, body.typeId);
    const data = prepareEntryData(fields, body.data, registry, { isCreate: true });
    const errors = validateEntryData(fields, data, registry);
    if (errors.length > 0) return reply.code(422).send({ errors });

    const [entry] = await db
      .insert(entries)
      .values({
        workspaceId,
        appId,
        typeId: body.typeId,
        data,
        createdBy: currentUserId(request),
      })
      .returning();
    if (!entry) throw new Error("insert returned no row");

    bus.publish({
      scope: "entries",
      action: "created",
      workspaceId,
      appId,
      typeId: body.typeId,
      id: entry.id,
    });
    triggerWorkflows(
      "entryCreated",
      { workspaceId, appId, typeId: body.typeId, entryId: entry.id, data, depth: 0 },
      connection,
    );
    return reply.code(201).send(entry);
  });

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const body = updateEntrySchema.parse(request.body);
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;

      const [existing] = await db
        .select()
        .from(entries)
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "entry not found" });

      const fields = await fieldsOfType(db, workspaceId, existing.typeId);
      const merged = prepareEntryData(
        fields,
        { ...(existing.data as Record<string, unknown>), ...body.data },
        registry,
        { isCreate: false },
      );
      const errors = validateEntryData(fields, merged, registry);
      if (errors.length > 0) return reply.code(422).send({ errors });

      const [updated] = await db
        .update(entries)
        .set({ data: merged, updatedAt: new Date() })
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .returning();

      bus.publish({
        scope: "entries",
        action: "updated",
        workspaceId,
        appId,
        typeId: existing.typeId,
        id: entryId,
      });
      triggerWorkflows(
        "entryUpdated",
        { workspaceId, appId, typeId: existing.typeId, entryId, data: merged, depth: 0 },
        connection,
      );
      return updated;
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const deleted = await db
        .delete(entries)
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .returning({ id: entries.id, typeId: entries.typeId });
      if (deleted.length === 0) return reply.code(404).send({ error: "entry not found" });

      bus.publish({
        scope: "entries",
        action: "deleted",
        workspaceId,
        appId,
        typeId: deleted[0]?.typeId,
        id: entryId,
      });
      return reply.code(204).send();
    },
  );
}
