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
import {
  currentRole,
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { appLockGuard } from "../modules/appLock";
import { recordConfigHistory } from "../modules/configHistory";
import { entryTableFor } from "../modules/entries/entryTable";
import { translateFilters, zoneForField } from "../modules/entries/filters";
import {
  clampBins,
  type HistogramAxis,
  histogramAxis,
  histogramGrid,
} from "../modules/entries/histogram";
import { entryReadAccess } from "../modules/entries/read";
import { resolveRequestZone } from "../modules/requestZone";
import { storageKeyOf } from "../modules/entries/storageEncoding";
import type { FieldRow } from "../modules/entries/validate";
import {
  type DateBucket,
  dateBucketExpr,
  keyLiteral,
  numericExpr,
} from "../modules/entries/valueExpr";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { dashboards, types } = dataSchema;

const AGGREGATES = new Set(["count", "sum", "avg", "min", "max"]);

const filterListSchema = z.array(filterSchema).max(20);

/**
 * Editing a dashboard is an admin capability, and always was meant to be:
 * `ROLE_CAPABILITIES` grants `dashboard.edit` at admin, the custom-roles UI
 * offers it as a control, and nothing enforced it — so the declared floor
 * was decorative and any member could add, rewrite or delete a dashboard.
 *
 * Reading one is deliberately NOT gated: a dashboard is what a member opens.
 */
const requireDashboardEdit = { preHandler: requireCapability("dashboard.edit") };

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

/**
 * M40 P2 — the cap when grouping by TWO fields, where a row is a cell rather
 * than a bar. 50 cells is a 7×7 grid, too coarse to be the default for a
 * heatmap; 400 (20×20) is where a dashboard card stops being readable
 * anyway, so the ceiling refuses precision nobody could see.
 */
function clampCellLimit(raw: string | undefined): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 200;
  return Math.min(Math.trunc(parsed), 400);
}

/**
 * B31 x/y series (legacy graph mechanics, adapted):
 *
 * Legacy plotted raw points — no aggregation — of up to ten (x, y) field
 * pairs per graph, each series carrying its own x. Its renderer formatted
 * every series against series[0]'s x anyway, so the port makes the honest
 * shape explicit: ONE x field per widget, up to ten numeric y fields as the
 * series. The ≤10 cap moves server-side (legacy only hid the add button;
 * the method accepted an eleventh happily), and the point cap drops from
 * legacy's 200k rows — a bound set for client-side fetching it no longer
 * needs — to one sized for a chart.
 */
export const MAX_SERIES = 10;
const X_DATE_KINDS = new Set(["date", "datetime"]);
const Y_NUMERIC_KINDS = new Set([
  "number",
  "money",
  "slider",
  "rating",
  "duration",
  "cumulvote",
  "voting",
  "order",
  "indexselect",
  "identicode",
]);

/**
 * How far a datetime group is rounded down. Day by default: it is the bucket
 * people mean by "per day" and the only one a chart of a few weeks can read.
 * An unknown value falls back rather than erroring — a widget saved with a
 * unit a later build renamed should still draw.
 */
function bucketOf(raw: string | undefined): DateBucket {
  return raw === "month" || raw === "year" ? raw : "day";
}

function clampPointLimit(raw: string | undefined): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 1000;
  return Math.min(Math.trunc(parsed), 5000);
}

/**
 * M40 P3 — which bin a value lands in, in SQL.
 *
 * The edges are *not* recomputed here. `min` and `width` come from
 * `histogramAxis`, which also rendered the labels, and ride in as bound
 * parameters — so the arithmetic that places a row and the arithmetic that
 * names its bin are the same numbers, and cannot drift when one side's
 * rounding changes. A collapsed axis (every value identical) has no width to
 * divide by, so it is a constant 0 rather than a division-by-zero.
 */
function binExpr(value: SQL, axis: HistogramAxis): SQL {
  if (axis.width <= 0) return sql`0`;
  return sql`least(greatest(floor((${value} - ${axis.min}::float) / ${axis.width}::float)::int, 0), ${axis.count - 1}::int)`;
}

/** Parse ?y= — a JSON array of 1..10 field ids. */
function parseYFields(raw: string): { yFieldIds: string[] } | { error: string } {
  try {
    const parsed = z.array(z.string().min(1)).min(1).max(MAX_SERIES).safeParse(JSON.parse(raw));
    if (!parsed.success) return { error: `y must be a JSON array of 1 to ${MAX_SERIES} field ids` };
    return { yFieldIds: parsed.data };
  } catch {
    return { error: "y is not valid JSON" };
  }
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
    { ...requireDashboardEdit, schema: { zodBody: createDashboardSchema } },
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
    { ...requireDashboardEdit, schema: { zodBody: updateDashboardSchema } },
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
        .where(
          and(
            eq(dashboards.workspaceId, workspaceId),
            eq(dashboards.appId, appId),
            eq(dashboards.id, dashboardId),
          ),
        )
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
    requireDashboardEdit,
    async (request, reply) => {
      const { workspaceId, appId, dashboardId } = request.params as {
        workspaceId: string;
        appId: string;
        dashboardId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const deleted = await db
        .delete(dashboards)
        .where(
          and(
            eq(dashboards.workspaceId, workspaceId),
            eq(dashboards.appId, appId),
            eq(dashboards.id, dashboardId),
          ),
        )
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
      groupBy2?: string;
      filters?: string;
      sort?: string;
      dir?: string;
      limit?: string;
      x?: string;
      y?: string;
      groupUnit?: string;
      groupUnit2?: string;
      binX?: string;
      binY?: string;
      bins?: string;
    };
    const agg = query.agg ?? "count";
    const xyMode = typeof query.x === "string" && query.x !== "";
    // M40 P3 — either bin field puts the request in histogram mode, so a
    // half-configured widget gets told what is missing rather than quietly
    // being answered as an ordinary aggregate.
    const binMode = !xyMode && Boolean(query.binX || query.binY);
    if (!query.typeId) return reply.code(400).send({ error: "typeId is required" });
    if (!xyMode && !binMode) {
      if (!AGGREGATES.has(agg)) return reply.code(400).send({ error: `unknown aggregate ${agg}` });
      if (agg !== "count" && !query.fieldId)
        return reply.code(400).send({ error: `${agg} requires fieldId` });
    }

    const { db } = await dataDbForWorkspace(workspaceId);
    const table = entryTableFor(query.typeId);
    const [typeRow] = await db
      .select({ config: types.config })
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.id, query.typeId)))
      .limit(1);
    if (!typeRow) return reply.code(404).send({ error: "type not found" });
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

    /**
     * The three read controls, on the surface that had none of them.
     *
     * `entryReadAccess` exists because these checks were once inlined in the
     * entries route alone, so anything reading records another way skipped
     * them — and its own docstring lists dashboards among the surfaces that
     * use it. This one never did, and a chart is a very direct way to ask
     * about data: `max()` returns a stored value, a group key IS the value,
     * the x/y mode returns the rows themselves, and a filter on a column
     * answers questions about it one bit at a time.
     */
    const role = currentRole(request);
    const access = entryReadAccess(
      query.typeId,
      typeRow.config,
      dashFields,
      role,
      currentUserId(request),
    );
    if (access.denied)
      return reply.code(403).send({ error: "you don't have access to this table" });

    // Parsed here rather than in the x/y branch below so the field ACL sees
    // every id the request names, wherever in the query it appears.
    let yFieldIds: string[] = [];
    if (xyMode) {
      const parsedY = parseYFields(query.y ?? "");
      if ("error" in parsedY) return reply.code(400).send({ error: parsedY.error });
      yFieldIds = parsedY.yFieldIds;
    }
    let filters: EntryFilter[] = [];
    if (query.filters) {
      const parsed = parseFilters(query.filters);
      if ("error" in parsed) return reply.code(400).send({ error: parsed.error });
      filters = parsed.filters;
    }
    for (const fieldId of [
      query.fieldId,
      query.groupBy,
      query.groupBy2,
      query.x,
      query.binX,
      query.binY,
      ...yFieldIds,
      ...filters.map((filter) => filter.fieldId),
    ]) {
      if (!fieldId || access.canRead(fieldId)) continue;
      const field = dashFields.find((candidate) => candidate.id === fieldId);
      // Named but unreadable. An unknown id falls through to the per-branch
      // "unknown field" 400 — a 403 for a field that does not exist would
      // itself answer a question about which fields exist.
      if (field) return reply.code(403).send({ error: `you don't have access to "${field.name}"` });
    }

    const conditions: SQL[] = [
      eq(table.workspaceId, workspaceId) as SQL,
      eq(table.appId, appId) as SQL,
      ...access.rowConditions,
    ];
    if (filters.length > 0) {
      const translated = translateFilters(
        dashFields,
        filters,
        registry,
        await resolveRequestZone(request, workspaceId),
      );
      if (translated.errors.length > 0)
        return reply.code(400).send({ error: translated.errors.join("; ") });
      conditions.push(...translated.conditions);
    }
    const scope = and(...conditions);

    // B31 x/y mode: raw multi-series points, one query per series (≤10).
    if (xyMode) {
      const xField = dashFields.find((candidate) => candidate.id === query.x);
      if (!xField) return reply.code(400).send({ error: "unknown x field" });
      const xIsDate = X_DATE_KINDS.has(xField.kind);
      if (!xIsDate && !Y_NUMERIC_KINDS.has(xField.kind))
        return reply.code(400).send({ error: "x must be a numeric or date field" });
      const yFields = [];
      for (const id of yFieldIds) {
        const field = dashFields.find((candidate) => candidate.id === id);
        if (!field) return reply.code(400).send({ error: `unknown y field ${id}` });
        if (!Y_NUMERIC_KINDS.has(field.kind))
          return reply.code(400).send({ error: `"${field.name}" is not a numeric field` });
        yFields.push(field);
      }
      const limit = clampPointLimit(query.limit);
      const xKey = storageKeyOf(xField);
      const xExpr = xIsDate
        ? sql<string>`data->>${xKey}`
        : sql<number>`(${numericExpr(xKey)})::float`;
      const series = [];
      for (const yField of yFields) {
        const yExpr = sql<number>`(${numericExpr(storageKeyOf(yField))})::float`;
        // Rows where either axis is empty are dropped (legacy's $exists
        // guard); points come back x-ascending (legacy always led the sort
        // with the series' own x).
        const rows = await db
          .select({ x: xExpr, y: yExpr })
          .from(table)
          .where(and(scope, sql`${xExpr} IS NOT NULL`, sql`${yExpr} IS NOT NULL`))
          .orderBy(sql`1 ASC`)
          .limit(limit);
        series.push({
          label: yField.name,
          points: rows.map((row) => [row.x, row.y] as [number | string, number]),
        });
      }
      return { xKind: xIsDate ? "time" : "number", series };
    }

    /**
     * M40 P3 — the 2-D histogram: two NUMERIC fields, binned into a grid.
     *
     * The heatmap that shipped with M40 P2 charts two *categorical* fields,
     * one cell per combination that exists. This asks the other question —
     * how a pair of measurements is distributed — which needs bins, and bins
     * need the data's own range, so it is two queries: the bounds, then the
     * counts. A single CTE could do it in one round trip, but then the edges
     * would be computed in SQL while the labels were computed in JavaScript,
     * and the first change to a rounding rule would silently mislabel every
     * bar. Instead `histogramAxis` decides the edges once and the query is
     * handed its numbers.
     *
     * Cells are **counts**, not `agg`: the grid is dense (see
     * `histogramGrid`), and an empty bin holds zero records honestly, while
     * its average of some third field is undefined and has nowhere to be
     * said.
     */
    if (binMode) {
      const xField = dashFields.find((candidate) => candidate.id === query.binX);
      const yField = dashFields.find((candidate) => candidate.id === query.binY);
      if (!xField || !yField)
        return reply.code(400).send({ error: "a histogram needs two numeric fields" });
      for (const field of [xField, yField]) {
        if (!Y_NUMERIC_KINDS.has(field.kind))
          return reply.code(400).send({ error: `"${field.name}" is not a numeric field` });
      }
      const xValue = sql<number>`(${numericExpr(storageKeyOf(xField))})::float`;
      const yValue = sql<number>`(${numericExpr(storageKeyOf(yField))})::float`;
      // Both axes are bounded over the SAME rows the cells count, so a record
      // carrying only x cannot stretch the x range into a column that nothing
      // can ever fall in.
      const complete = and(scope, sql`${xValue} IS NOT NULL`, sql`${yValue} IS NOT NULL`);
      const [bounds] = await db
        .select({
          xMin: sql<number | null>`min(${xValue})`,
          xMax: sql<number | null>`max(${xValue})`,
          yMin: sql<number | null>`min(${yValue})`,
          yMax: sql<number | null>`max(${yValue})`,
        })
        .from(table)
        .where(complete);
      // No row has both fields: an empty grid, not a grid of zeroes. There is
      // no range to bin, so there are no bins to label.
      if (bounds?.xMin == null || bounds.yMin == null) return [];
      const bins = clampBins(query.bins);
      const xAxis = histogramAxis(Number(bounds.xMin), Number(bounds.xMax), bins);
      const yAxis = histogramAxis(Number(bounds.yMin), Number(bounds.yMax), bins);
      const counts = await db
        .select({
          x: binExpr(xValue, xAxis),
          y: binExpr(yValue, yAxis),
          value: sql<number>`count(*)::int`,
        })
        .from(table)
        .where(complete)
        .groupBy(sql`1, 2`);
      return histogramGrid(
        xAxis,
        yAxis,
        counts.map((row) => ({ x: Number(row.x), y: Number(row.y), value: Number(row.value) })),
      );
    }

    const aggExpr =
      agg === "count"
        ? sql<number>`count(*)::int`
        : sql<number>`${sql.raw(agg)}(${numericExpr(keyOfFieldId(query.fieldId))})::float`;

    if (query.groupBy) {
      const sortByKey = query.sort === "key";
      const descending = query.dir === undefined ? !sortByKey : query.dir === "desc";
      const orderExpr = sortByKey ? sql`1` : sql`2`;
      /**
       * B35 P3 — grouping a `datetime` groups by a calendar bucket, not by the
       * stored string.
       *
       * The raw value is distinct per millisecond, so a hundred meetings gave
       * a hundred buckets of one and the chart was a picket fence. (True
       * before B35 too, when the naive form was distinct per minute — instants
       * did not cause this, they are what makes it fixable.) Which day an
       * instant belongs to depends on the reader, so the truncation happens in
       * the same zone the rest of the request is answered in.
       */
      const zone = await resolveRequestZone(request, workspaceId);
      const keyExprFor = (fieldId: string, unit: string | undefined) => {
        const groupField = dashFields.find((candidate) => candidate.id === fieldId);
        return groupField && ["datetime", "date"].includes(groupField.kind)
          ? dateBucketExpr(keyOfFieldId(fieldId), zoneForField(groupField, zone), bucketOf(unit))
          : sql`data->>${keyLiteral(keyOfFieldId(fieldId))}`;
      };
      const keyExpr = keyExprFor(query.groupBy, query.groupUnit);

      /**
       * M40 P2 — a second dimension turns buckets into cells: `{key, key2,
       * value}` rows for heatmaps and sankeys. `sort`/`dir` are deliberately
       * ignored here — they order a bar list, and a grid's axes have exactly
       * one honest order, the keys' own (which for date buckets is
       * chronological). "Largest first" on a heatmap would shuffle both axes
       * per cell value and draw noise.
       */
      if (query.groupBy2) {
        const key2Expr = keyExprFor(query.groupBy2, query.groupUnit2);
        return db
          .select({
            key: sql<string>`coalesce(${keyExpr}, '—')`,
            key2: sql<string>`coalesce(${key2Expr}, '—')`,
            value: aggExpr,
          })
          .from(table)
          .where(scope)
          .groupBy(sql`1, 2`)
          .orderBy(sql`1 ASC`, sql`2 ASC`)
          .limit(clampCellLimit(query.limit));
      }

      const rows = await db
        .select({
          key: sql<string>`coalesce(${keyExpr}, '—')`,
          value: aggExpr,
        })
        .from(table)
        .where(scope)
        .groupBy(sql`1`)
        .orderBy(descending ? sql`${orderExpr} DESC` : sql`${orderExpr} ASC`)
        .limit(clampLimit(query.limit));
      return rows;
    }
    const [row] = await db.select({ value: aggExpr }).from(table).where(scope);
    return { value: row?.value ?? 0 };
  });
}
