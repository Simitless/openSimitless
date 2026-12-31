import { dataSchema, idSchema } from "@simitless/core";
import { Cron } from "croner";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { fieldsOfType } from "../modules/connectors/fields";
import { syncConnector } from "../modules/connectors/sync";
import { registry } from "../plugins";

const { connectors, types } = dataSchema;

const configSchema = z.record(z.string(), z.unknown()).default({});

const createSchema = z.object({
  typeId: idSchema("type"),
  kind: z.string().min(1).max(64),
  config: configSchema,
});

const updateSchema = z.object({ config: configSchema });

/**
 * `matchFieldId` (upsert) and `schedule` (M39 P2 scheduled sync, a cron
 * expression like a workflow's `schedule` trigger) are host-level concerns
 * layered over a plugin's own config keys, so they are checked here rather
 * than left to the plugin — the same split inbound webhooks make between
 * "the platform validates `matchFieldId` against real fields" and "the
 * plugin interprets the rest."
 */
function configErrors(config: Record<string, unknown>, fields: { id: string }[]): string | null {
  if (config.matchFieldId !== undefined) {
    if (typeof config.matchFieldId !== "string") return "matchFieldId must be a field id";
    if (!fields.some((field) => field.id === config.matchFieldId))
      return "matchFieldId must be a field of this table";
  }
  // `null` turns it off: a PATCH merges, so leaving the key out keeps it.
  if (config.schedule !== undefined && config.schedule !== null) {
    if (typeof config.schedule !== "string") return "schedule must be a cron expression";
    try {
      new Cron(config.schedule);
    } catch {
      return "schedule must be a valid cron expression";
    }
  }
  return null;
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
    { preHandler: requireCapability("connector.manage") },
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
      preHandler: requireCapability("connector.manage"),
      schema: {
        summary: "Create a connector",
        description:
          "The target table must belong to this application. `config.matchFieldId` (a " +
          "field of this table) turns a repeated sync of the same source value into an " +
          "update instead of a new row; `config.schedule` (a cron expression) syncs " +
          "automatically instead of only on demand.",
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
      const fields = await fieldsOfType(db, workspaceId, body.typeId);
      const configError = configErrors(body.config, fields);
      if (configError) return reply.code(400).send({ error: configError });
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

  /**
   * Update a connector's config — mint the schedule/match field without
   * losing `lastSyncAt` (a delete+recreate would reset it, which would make
   * the very next scheduled scan think it had never synced).
   */
  app.patch(
    "/workspaces/:workspaceId/applications/:appId/connectors/:connectorId",
    {
      preHandler: requireCapability("connector.manage"),
      schema: {
        summary: "Update a connector's config",
        description: "Merges into the stored config; keys not present are left unchanged.",
        zodBody: updateSchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, connectorId } = request.params as {
        workspaceId: string;
        appId: string;
        connectorId: string;
      };
      const body = updateSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [existing] = await db
        .select()
        .from(connectors)
        .where(
          and(
            eq(connectors.workspaceId, workspaceId),
            eq(connectors.appId, appId),
            eq(connectors.id, connectorId),
          ),
        )
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "connector not found" });
      const merged = { ...(existing.config as Record<string, unknown>), ...body.config };
      const fields = await fieldsOfType(db, workspaceId, existing.typeId);
      const configError = configErrors(merged, fields);
      if (configError) return reply.code(400).send({ error: configError });
      const [updated] = await db
        .update(connectors)
        .set({ config: merged })
        .where(
          and(
            eq(connectors.workspaceId, workspaceId),
            eq(connectors.appId, appId),
            eq(connectors.id, connectorId),
          ),
        )
        .returning();
      return updated;
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/connectors/:connectorId",
    { preHandler: requireCapability("connector.manage") },
    async (request, reply) => {
      const { workspaceId, appId, connectorId } = request.params as {
        workspaceId: string;
        appId: string;
        connectorId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      await db
        .delete(connectors)
        .where(
          and(
            eq(connectors.workspaceId, workspaceId),
            eq(connectors.appId, appId),
            eq(connectors.id, connectorId),
          ),
        );
      return reply.code(204).send();
    },
  );

  /**
   * Run a sync on demand — the same logic a scheduled connector's automatic
   * sync runs (`modules/connectors/scheduler.ts`), just triggered by a click
   * instead of a cron match.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/connectors/:connectorId/sync",
    { preHandler: requireCapability("connector.manage") },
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
        .where(
          and(
            eq(connectors.workspaceId, workspaceId),
            eq(connectors.appId, appId),
            eq(connectors.id, connectorId),
          ),
        )
        .limit(1);
      if (!connector) return reply.code(404).send({ error: "connector not found" });
      if (!registry.getConnector(connector.kind))
        return reply.code(400).send({ error: `unknown connector kind "${connector.kind}"` });

      const fields = await fieldsOfType(db, workspaceId, connector.typeId);
      try {
        const result = await syncConnector(
          db,
          registry,
          { ...connector, config: connector.config as Record<string, unknown> },
          fields,
        );
        return result;
      } catch (error) {
        return reply
          .code(502)
          .send({ error: error instanceof Error ? error.message : String(error) });
      }
    },
  );
}
