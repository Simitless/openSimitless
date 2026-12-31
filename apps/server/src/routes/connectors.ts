import { dataSchema, idSchema } from "@simitless/core";
import { Cron } from "croner";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentRole,
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { type DataDb, dataDbForWorkspace } from "../db/routing";
import { fieldsOfType } from "../modules/connectors/fields";
import { twoWayError, twoWaySchema } from "../modules/connectors/merge";
import { resolveConnectorSecrets } from "../modules/connectors/secrets";
import { syncConnector } from "../modules/connectors/sync";
import { readAccessOfType } from "../modules/entries/read";
import type { FieldRow } from "../modules/entries/validate";
import { runConnectorExclusive } from "../modules/jobLock";
import { registry } from "../plugins";

const { connectors, types } = dataSchema;

const configSchema = z.record(z.string(), z.unknown()).default({});

const createSchema = z.object({
  typeId: idSchema("type"),
  kind: z.string().min(1).max(64),
  config: configSchema,
});

const syncSchema = z.object({ preview: z.boolean().optional() });

const updateSchema = z.object({ config: configSchema });

/**
 * `matchFieldId` (upsert) and `schedule` (M39 P2 scheduled sync, a cron
 * expression like a workflow's `schedule` trigger) are host-level concerns
 * layered over a plugin's own config keys, so they are checked here rather
 * than left to the plugin — the same split inbound webhooks make between
 * "the platform validates `matchFieldId` against real fields" and "the
 * plugin interprets the rest."
 */
function configErrors(
  config: Record<string, unknown>,
  fields: FieldRow[],
  kind: string,
): string | null {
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
  // `null` goes back to only reading, as it turns a schedule off.
  if (config.twoWay !== undefined && config.twoWay !== null)
    return twoWayError(config, fields, registry.getConnector(kind)?.twoWay !== undefined);
  return null;
}

/**
 * Whether this member may have the table sent out. A run acts for nobody and
 * sees every record and field, so somebody who may not see one could read it
 * in the service instead.
 */
async function sendRefusal(
  db: DataDb,
  request: FastifyRequest,
  typeId: string,
  config: Record<string, unknown>,
): Promise<string | null> {
  const { workspaceId } = request.params as { workspaceId: string };
  const access = await readAccessOfType(db, workspaceId, typeId, {
    role: currentRole(request),
    userId: currentUserId(request),
  });
  const { fields } = twoWaySchema.parse(config.twoWay);
  const [table] = await db
    .select({ parentId: types.parentId })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
    .limit(1);
  // A record of one belongs to a parent, and a service has no way to say which.
  if (table?.parentId) return "a table inside another cannot be kept in step";
  return access.denied ||
    access.rowConditions.length > 0 ||
    fields.some((pair) => !access.canRead(pair.fieldId))
    ? "you can only keep in step what you can see all of"
    : null;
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
      const configError = configErrors(body.config, fields, body.kind);
      if (configError) return reply.code(400).send({ error: configError });
      if (body.config.twoWay) {
        const refused = await sendRefusal(db, request, body.typeId, body.config);
        if (refused) return reply.code(403).send({ error: refused });
      }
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
      const configError = configErrors(merged, fields, existing.kind);
      if (configError) return reply.code(400).send({ error: configError });
      // On any change, not only to the fields: another base or another key is
      // another place for the same values to go.
      if (merged.twoWay) {
        const refused = await sendRefusal(db, request, existing.typeId, merged);
        if (refused) return reply.code(403).send({ error: refused });
      }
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

  /** The columns a connector's service has, or none where it cannot say. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/connectors/:connectorId/columns",
    { preHandler: requireCapability("connector.manage") },
    async (request, reply) => {
      const { workspaceId, appId, connectorId } = request.params as {
        workspaceId: string;
        appId: string;
        connectorId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [connector] = await db
        .select({ kind: connectors.kind, config: connectors.config })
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
      const service = registry.getConnector(connector.kind)?.twoWay;
      if (!service?.columns) return [];
      try {
        const config = await resolveConnectorSecrets(
          db,
          workspaceId,
          connector.config as Record<string, unknown>,
        );
        return await service.columns(config);
      } catch (error) {
        return reply
          .code(502)
          .send({ error: error instanceof Error ? error.message : String(error) });
      }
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
    {
      preHandler: requireCapability("connector.manage"),
      schema: {
        summary: "Run a connector now",
        description:
          "With `preview`, a connector that writes both ways reads both sides and answers " +
          "with what it would do, writing nothing on either.",
        zodBody: syncSchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, connectorId } = request.params as {
        workspaceId: string;
        appId: string;
        connectorId: string;
      };
      const { preview } = syncSchema.parse(request.body ?? {});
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
        const run = await runConnectorExclusive(connector.id, () =>
          syncConnector(
            db,
            registry,
            { ...connector, config: connector.config as Record<string, unknown> },
            fields,
            { preview },
          ),
        );
        if (!run.ran) return reply.code(409).send({ error: "this connector is syncing already" });
        return run.value;
      } catch (error) {
        return reply
          .code(502)
          .send({ error: error instanceof Error ? error.message : String(error) });
      }
    },
  );
}
