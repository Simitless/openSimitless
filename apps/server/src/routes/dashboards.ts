import {
  createDashboardSchema,
  dataSchema,
  type EntryFilter,
  filterSchema,
  updateDashboardSchema,
} from "@simitless/core";
import { and, asc, eq, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import { currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { appLockGuard } from "../modules/appLock";
import { recordConfigHistory } from "../modules/configHistory";
import { entryTableFor } from "../modules/entries/entryTable";
import { translateFilters } from "../modules/entries/filters";
import { storageKeyOf } from "../modules/entries/storageEncoding";
import type { FieldRow } from "../modules/entries/validate";
import { numericExpr } from "../modules/entries/valueExpr";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { dashboards, types } = dataSchema;

const AGGREGATES = new Set(["count", "sum", "avg", "min", "max"]);

const filterListSchema = z.array(filterSchema).max(20);

/** Parse the ?filters= JSON — a flat AND list, the entries route's shape. */
function parseFilters(raw: string): { filters: EntryFilter[] } | { error: string } {
  try {
    const parsed = filterListSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return { error: "filters must be a JSON array of {fieldId, op, value}" };
    return { filters: parsed.data as EntryFilter[] };
  } catch {
    return { error: "filters is not valid JSON" };
  }
}

/** Bucket cap: the old hard-coded 50 stays the default and the ceiling stands at 200. */
function clampLimit(raw: string | undefined): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 50;
  return Math.min(Math.trunc(parsed), 200);
}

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
   *   [&filters=<json>][&sort=key|value][&dir=asc|desc][&limit=N]
   * Returns { value } or, with groupBy, [{ key, value }].
   *
   * B31 additions (legacy per-graph mechanics): `filters` scopes the
   * aggregation with the same flat filter shape the entries list takes —
   * a widget can chart "status = active" without a saved perspective —
   * and `sort`/`dir`/`limit` order the buckets by key (alphabetical /
   * chronological, since dates are ISO strings) or by value. The numeric
   * cast goes through `numericExpr`'s regex guard, so one dirty value in
   * a column degrades to NULL instead of a 500 (the entries list already
   * treats casts this way; the old bare cast here predates that rule).
   */
  app.get("/workspaces/:workspaceId/applications/:appId/stats", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const query = request.query as {
      typeId?: string;
      agg?: string;
      fieldId?: string;
      groupBy?: string;
      filters?: string;
      sort?: string;
      dir?: string;
      limit?: string;
    };
    const agg = query.agg ?? "count";
    if (!query.typeId) return reply.code(400).send({ error: "typeId is required" });
    if (!AGGREGATES.has(agg)) return reply.code(400).send({ error: `unknown aggregate ${agg}` });
    if (agg !== "count" && !query.fieldId)
      return reply.code(400).send({ error: `${agg} requires fieldId` });

    const { db } = await dataDbForWorkspace(workspaceId);
    const table = entryTableFor(query.typeId);
    // agg is whitelist-validated above; fieldId/groupBy are bound parameters.
    // They arrive as FIELD ids from the client and have to be resolved to the
    // stored keys before they can address anything in `data`.
    const dashFields = (await db
      .select({
        id: types.id,
        kind: types.kind,
        name: types.name,
        config: types.config,
        storageKey: types.storageKey,
      })
      .from(types)
      .where(
        and(eq(types.workspaceId, workspaceId), eq(types.parentId, query.typeId)),
      )) as FieldRow[];
    const keyOfFieldId = (id: string | undefined): string => {
      const field = dashFields.find((candidate) => candidate.id === id);
      return field ? storageKeyOf(field) : (id ?? "");
    };

    const conditions: SQL[] = [
      eq(table.workspaceId, workspaceId) as SQL,
      eq(table.appId, appId) as SQL,
    ];
    if (query.filters) {
      const parsed = parseFilters(query.filters);
      if ("error" in parsed) return reply.code(400).send({ error: parsed.error });
      const translated = translateFilters(dashFields, parsed.filters, registry);
      if (translated.errors.length > 0)
        return reply.code(400).send({ error: translated.errors.join("; ") });
      conditions.push(...translated.conditions);
    }
    const scope = and(...conditions);

    const aggExpr =
      agg === "count"
        ? sql<number>`count(*)::int`
        : sql<number>`${sql.raw(agg)}(${numericExpr(keyOfFieldId(query.fieldId))})::float`;

    if (query.groupBy) {
      const sortByKey = query.sort === "key";
      const descending = query.dir === undefined ? !sortByKey : query.dir === "desc";
      const orderExpr = sortByKey ? sql`1` : sql`2`;
      const limit = clampLimit(query.limit);
      const rows = await db
        .select({
          key: sql<string>`coalesce(data->>${keyOfFieldId(query.groupBy)}, '—')`,
          value: aggExpr,
        })
        .from(table)
        .where(scope)
        .groupBy(sql`1`)
        .orderBy(descending ? sql`${orderExpr} DESC` : sql`${orderExpr} ASC`)
        .limit(limit);
      return rows;
    }
    const [row] = await db.select({ value: aggExpr }).from(table).where(scope);
    return { value: row?.value ?? 0 };
  });
}
