import { dataSchema, idSchema } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import { currentUserId, requireRole, requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { entryTableFor } from "../modules/entries/entryTable";
import { prepareEntryData } from "../modules/entries/prepare";
import { toStorage } from "../modules/entries/storageEncoding";
import { type FieldRow, validateEntryData } from "../modules/entries/validate";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { connectors, types } = dataSchema;

const createSchema = z.object({
  typeId: idSchema("type"),
  kind: z.string().min(1).max(64),
  config: z.record(z.string(), z.unknown()).default({}),
});

async function fieldsOfType(
  db: Awaited<ReturnType<typeof dataDbForWorkspace>>["db"],
  workspaceId: string,
  typeId: string,
): Promise<FieldRow[]> {
  return db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)));
}

export default async function connectorRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  /** List the connectors configured on a type. */
  // Admin-only: connector config holds source URLs that may embed API
  // keys/credentials — not for every member with app access to read.
  app.get(
    "/workspaces/:workspaceId/applications/:appId/connectors",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { typeId } = request.query as { typeId?: string };
      if (!typeId) return reply.code(400).send({ error: "typeId is required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      return db
        .select()
        .from(connectors)
        .where(
          and(
            eq(connectors.workspaceId, workspaceId),
            eq(connectors.appId, appId),
            eq(connectors.typeId, typeId),
          ),
        );
    },
  );

  /** Add a connector (admin+ — it configures an external data pull). */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/connectors",
    {
      preHandler: requireRole("admin"),
      schema: {
        summary: "Create a connector",
        description: "The target table must belong to this application.",
        zodBody: createSchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = createSchema.parse(request.body);
      if (!registry.getConnector(body.kind))
        return reply.code(400).send({ error: `unknown connector kind "${body.kind}"` });
      const { db } = await dataDbForWorkspace(workspaceId);
      // The target type must be a table of THIS app — otherwise a connector
      // created under app A's access-checked URL could sync into app B's type.
      const [table] = await db
        .select({ id: types.id })
        .from(types)
        .where(
          and(
            eq(types.workspaceId, workspaceId),
            eq(types.appId, appId),
            eq(types.id, body.typeId),
          ),
        )
        .limit(1);
      if (!table) return reply.code(400).send({ error: "type not found in this app" });
      const [created] = await db
        .insert(connectors)
        .values({
          workspaceId,
          appId,
          typeId: body.typeId,
          kind: body.kind,
          config: body.config,
          createdBy: currentUserId(request),
        })
        .returning();
      return reply.code(201).send(created);
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/connectors/:connectorId",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId, connectorId } = request.params as {
        workspaceId: string;
        connectorId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      await db
        .delete(connectors)
        .where(and(eq(connectors.workspaceId, workspaceId), eq(connectors.id, connectorId)));
      return reply.code(204).send();
    },
  );

  /**
   * Run a sync: the plugin fetches rows from the source; each row is mapped
   * onto the type's fields by matching source keys to field names (case-
   * insensitive), validated, and appended as new records.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/connectors/:connectorId/sync",
    { preHandler: requireRole("admin") },
    async (request, reply) => {
      const { workspaceId, appId, connectorId } = request.params as {
        workspaceId: string;
        appId: string;
        connectorId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [connector] = await db
        .select()
        .from(connectors)
        .where(and(eq(connectors.workspaceId, workspaceId), eq(connectors.id, connectorId)))
        .limit(1);
      if (!connector) return reply.code(404).send({ error: "connector not found" });
      const plugin = registry.getConnector(connector.kind);
      if (!plugin)
        return reply.code(400).send({ error: `unknown connector kind "${connector.kind}"` });

      let rows: Record<string, unknown>[];
      try {
        rows = await plugin.fetchRows(connector.config as Record<string, unknown>);
      } catch (error) {
        return reply
          .code(502)
          .send({ error: error instanceof Error ? error.message : String(error) });
      }

      const fields = await fieldsOfType(db, workspaceId, connector.typeId);
      // Map source keys → field ids by (case-insensitive) name.
      const byName = new Map(fields.map((field) => [field.name.toLowerCase(), field.id]));
      const userId = currentUserId(request);
      let inserted = 0;
      const errors: string[] = [];
      const MAX_ROWS = 2000;
      for (const row of rows.slice(0, MAX_ROWS)) {
        const mapped: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(row)) {
          const fieldId = byName.get(key.toLowerCase());
          if (fieldId !== undefined) mapped[fieldId] = value;
        }
        if (Object.keys(mapped).length === 0) continue; // nothing matched this row
        const data = prepareEntryData(fields, mapped, registry, { isCreate: true });
        const validation = validateEntryData(fields, data, registry);
        if (validation.length > 0) {
          if (errors.length < 20) errors.push(validation.map((e) => e.message).join("; "));
          continue;
        }
        await db.insert(entryTableFor(connector.typeId)).values({
          workspaceId,
          appId,
          data: toStorage(fields, data),
          createdBy: userId,
        });
        inserted++;
      }
      await db
        .update(connectors)
        .set({ lastSyncAt: new Date() })
        .where(eq(connectors.id, connectorId));
      bus.publish({
        scope: "entries",
        action: "created",
        workspaceId,
        appId,
        typeId: connector.typeId,
      });
      return {
        fetched: rows.length,
        inserted,
        failed: errors.length,
        errors: errors.slice(0, 20),
        truncated: rows.length > MAX_ROWS,
      };
    },
  );
}
