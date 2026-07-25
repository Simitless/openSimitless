import type { FastifyInstance } from "fastify";
import { and, asc, eq, sql } from "drizzle-orm";
import { createTypeSchema, dataSchema, OBJECT_KIND, updateTypeSchema } from "@simitless/core";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { requireAppAccess } from "../auth/appAccess";
import { dataDbForWorkspace } from "../db/routing";
import { registry } from "../plugins";
import { recordConfigHistory } from "../modules/configHistory";
import { bus } from "../realtime";
import { appLockGuard } from "../modules/appLock";

const { types, entries } = dataSchema;

/** Schema mutation (create/edit/remove tables & fields) is an admin capability. */
const requireSchemaEdit = { preHandler: requireCapability("schema.edit") };

/**
 * Validate a field's configured `defaultValue` against its own kind at
 * save time. Otherwise a wrong-typed default (e.g. "Unknown" on a number
 * field) is stored happily and then makes EVERY create that omits the field
 * fail validation. Returns an error message when the default is invalid, or
 * null when it's absent/valid.
 */
function invalidDefaultValue(kind: string, config: unknown): string | null {
  const cfg = (config ?? {}) as { defaultValue?: unknown };
  if (cfg.defaultValue === undefined || cfg.defaultValue === null) return null;
  const plugin = registry.getFieldType(kind);
  if (!plugin) return null; // object/container nodes have no default semantics
  const raw: unknown = cfg.defaultValue;
  const normalized: unknown = plugin.normalize ? plugin.normalize(raw as never, cfg as never) : raw;
  const result = plugin.validate(normalized as never, cfg as never);
  return result.ok ? null : (result.message ?? "invalid default value");
}

export default async function typeRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook("preHandler", appLockGuard("schema"));

  app.get("/workspaces/:workspaceId/applications/:appId/types", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return db
      .select()
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)))
      .orderBy(asc(types.sortOrder), asc(types.createdAt));
  });

  app.post("/workspaces/:workspaceId/applications/:appId/types", requireSchemaEdit, async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const body = createTypeSchema.parse(request.body);

    if (body.kind !== OBJECT_KIND && !registry.getFieldType(body.kind)) {
      return reply.code(400).send({
        error: `unknown field kind "${body.kind}"`,
        knownKinds: [OBJECT_KIND, ...registry.listFieldTypes().map((f) => f.kind)],
      });
    }
    const badDefault = invalidDefaultValue(body.kind, body.config);
    if (badDefault) return reply.code(400).send({ error: `default value: ${badDefault}` });

    const { db } = await dataDbForWorkspace(workspaceId);
    const [type] = await db
      .insert(types)
      .values({
        workspaceId,
        appId,
        parentId: body.parentId ?? null,
        kind: body.kind,
        name: body.name,
        config: body.config,
        sortOrder: body.sortOrder,
        createdBy: currentUserId(request),
      })
      .returning();
    if (!type) throw new Error("insert returned no row");

    bus.publish({ scope: "types", action: "created", workspaceId, appId, id: type.id });
    recordConfigHistory(db, { workspaceId, appId, action: "type.created", changedBy: currentUserId(request) });
    return reply.code(201).send(type);
  });

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId",
    requireSchemaEdit,
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const body = updateTypeSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      // Validate a changed default value against the field's kind.
      if (body.config !== undefined) {
        const [node] = await db
          .select({ kind: types.kind })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
          .limit(1);
        if (node) {
          const badDefault = invalidDefaultValue(node.kind, body.config);
          if (badDefault) return reply.code(400).send({ error: `default value: ${badDefault}` });
        }
      }
      const [updated] = await db
        .update(types)
        .set({ ...body, updatedBy: currentUserId(request), updatedAt: new Date() })
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .returning();
      if (!updated) return reply.code(404).send({ error: "type not found" });
      bus.publish({ scope: "types", action: "updated", workspaceId, appId, id: typeId });
      recordConfigHistory(db, { workspaceId, appId, action: "type.updated", changedBy: currentUserId(request) });
      return updated;
    },
  );

  /** Deleting a field keeps entry data (orphaned keys are ignored); deleting a table cascades to child fields. */
  app.delete(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId",
    requireSchemaEdit,
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const { force } = request.query as { force?: string };
      const { db } = await dataDbForWorkspace(workspaceId);

      const [node] = await db
        .select({ kind: types.kind })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .limit(1);
      if (!node) return reply.code(404).send({ error: "type not found" });

      // Deleting a table that still holds records would leave its entries
      // orphaned (kept, but with no field definitions and unreachable). Refuse
      // unless ?force=true is passed, and then delete the records too so the
      // outcome is explicit rather than silent data rot.
      if (node.kind === OBJECT_KIND) {
        const [{ count } = { count: 0 }] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(entries)
          .where(and(eq(entries.workspaceId, workspaceId), eq(entries.typeId, typeId)));
        if (count > 0 && force !== "true") {
          return reply.code(409).send({
            error: `this table still holds ${count} record(s); pass ?force=true to delete them with the table`,
            entries: count,
          });
        }
        if (count > 0) {
          await db
            .delete(entries)
            .where(and(eq(entries.workspaceId, workspaceId), eq(entries.typeId, typeId)));
        }
      }

      const deleted = await db
        .delete(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .returning({ id: types.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "type not found" });
      bus.publish({ scope: "types", action: "deleted", workspaceId, appId, id: typeId });
      recordConfigHistory(db, { workspaceId, appId, action: "type.deleted", changedBy: currentUserId(request) });
      return reply.code(204).send();
    },
  );
}
