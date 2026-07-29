import { createDashboardSchema, dataSchema, updateDashboardSchema } from "@simitless/core";
import { and, asc, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { requireAppAccess } from "../auth/appAccess";
import { currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { appLockGuard } from "../modules/appLock";
import { recordConfigHistory } from "../modules/configHistory";
import { entryTableFor } from "../modules/entries/entryTable";
import { storageKeyOf } from "../modules/entries/storageEncoding";
import { bus } from "../realtime";

const { dashboards, types } = dataSchema;

const AGGREGATES = new Set(["count", "sum", "avg", "min", "max"]);

export default async function dashboardRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook("preHandler", appLockGuard("config"));

  app.get("/workspaces/:workspaceId/applications/:appId/dashboards", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return db
      .select()
      .from(dashboards)
      .where(and(eq(dashboards.workspaceId, workspaceId), eq(dashboards.appId, appId)))
      .orderBy(asc(dashboards.createdAt));
  });

  app.post(
    "/workspaces/:workspaceId/applications/:appId/dashboards",
    { schema: { zodBody: createDashboardSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = createDashboardSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [dashboard] = await db
        .insert(dashboards)
        .values({ workspaceId, appId, ...body, createdBy: currentUserId(request) })
        .returning();
      if (!dashboard) throw new Error("insert returned no row");
      bus.publish({ scope: "dashboards", action: "created", workspaceId, appId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "dashboard.created",
        changedBy: currentUserId(request),
      });
      return reply.code(201).send(dashboard);
    },
  );

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/dashboards/:dashboardId",
    { schema: { zodBody: updateDashboardSchema } },
    async (request, reply) => {
      const { workspaceId, appId, dashboardId } = request.params as {
        workspaceId: string;
        appId: string;
        dashboardId: string;
      };
      const body = updateDashboardSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [updated] = await db
        .update(dashboards)
        .set({ ...body, updatedBy: currentUserId(request), updatedAt: new Date() })
        .where(and(eq(dashboards.workspaceId, workspaceId), eq(dashboards.id, dashboardId)))
        .returning();
      if (!updated) return reply.code(404).send({ error: "dashboard not found" });
      bus.publish({ scope: "dashboards", action: "updated", workspaceId, appId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "dashboard.updated",
        changedBy: currentUserId(request),
      });
      return updated;
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/dashboards/:dashboardId",
    async (request, reply) => {
      const { workspaceId, appId, dashboardId } = request.params as {
        workspaceId: string;
        appId: string;
        dashboardId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const deleted = await db
        .delete(dashboards)
        .where(and(eq(dashboards.workspaceId, workspaceId), eq(dashboards.id, dashboardId)))
        .returning({ id: dashboards.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "dashboard not found" });
      bus.publish({ scope: "dashboards", action: "deleted", workspaceId, appId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "dashboard.deleted",
        changedBy: currentUserId(request),
      });
      return reply.code(204).send();
    },
  );

  /**
   * Aggregations for stat cards and graphs:
   *   ?typeId=&agg=count|sum|avg|min|max[&fieldId=][&groupBy=]
   * Returns { value } or, with groupBy, [{ key, value }].
   */
  app.get("/workspaces/:workspaceId/applications/:appId/stats", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const query = request.query as {
      typeId?: string;
      agg?: string;
      fieldId?: string;
      groupBy?: string;
    };
    const agg = query.agg ?? "count";
    if (!query.typeId) return reply.code(400).send({ error: "typeId is required" });
    if (!AGGREGATES.has(agg)) return reply.code(400).send({ error: `unknown aggregate ${agg}` });
    if (agg !== "count" && !query.fieldId)
      return reply.code(400).send({ error: `${agg} requires fieldId` });

    const { db } = await dataDbForWorkspace(workspaceId);
    const table = entryTableFor(query.typeId);
    const scope = and(eq(table.workspaceId, workspaceId), eq(table.appId, appId));
    // agg is whitelist-validated above; fieldId/groupBy are bound parameters.
    // They arrive as FIELD ids from the client and have to be resolved to the
    // stored keys before they can address anything in `data`.
    const dashFields = await db
      .select({ id: types.id, storageKey: types.storageKey })
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, query.typeId)));
    const keyOfFieldId = (id: string | undefined): string => {
      const field = dashFields.find((candidate) => candidate.id === id);
      return field ? storageKeyOf(field) : (id ?? "");
    };
    const aggExpr =
      agg === "count"
        ? sql<number>`count(*)::int`
        : sql<number>`${sql.raw(agg)}((data->>${keyOfFieldId(query.fieldId)})::numeric)::float`;

    if (query.groupBy) {
      const rows = await db
        .select({
          key: sql<string>`coalesce(data->>${keyOfFieldId(query.groupBy)}, '—')`,
          value: aggExpr,
        })
        .from(table)
        .where(scope)
        .groupBy(sql`1`)
        .orderBy(sql`2 DESC`)
        .limit(50);
      return rows;
    }
    const [row] = await db.select({ value: aggExpr }).from(table).where(scope);
    return { value: row?.value ?? 0 };
  });
}
