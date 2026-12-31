import { filterTreeSchema } from "@simitless/core";
import { and, eq, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import { currentRole, currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { env } from "../config";
import { dataDbForWorkspace } from "../db/routing";
import { displayValueOf } from "../modules/entries/display";
import { entryTableFor } from "../modules/entries/entryTable";
import { filterFieldIds, translateFilterTree } from "../modules/entries/filters";
import { readAccessOfType } from "../modules/entries/read";
import { fromStorage, storageKeyOf } from "../modules/entries/storageEncoding";
import { tooManyAttempts } from "../modules/rateLimit";
import { resolveRequestZone } from "../modules/requestZone";
import { roadFrom, routeUrl } from "../modules/roadRoute";
import { registry } from "../plugins";

/**
 * More dots than this and a map is a stain, whatever draws it. The answer says
 * when it stopped here, so the map can ask for a filter.
 */
const MAX_PLACES = 5000;

const PLACE_KINDS = new Set(["latlng", "latlngmap"]);

const pointSchema = z
  .string()
  .regex(/^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/)
  .transform((text) => {
    const [lat, lng] = text.split(",").map(Number) as [number, number];
    return { lat, lng };
  });

/** B169 — what a map asks the server. */
export default async function placeRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  /**
   * A table's records that are somewhere, as dots: an id, a label, a point and
   * the value that colours it. The list route answers 200 whole records at a
   * time, and a map of the first 200 customers is a wrong map.
   */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/places",
    {
      schema: {
        summary: "A table's records as points on a map",
        description:
          "Needs `typeId` and `fieldId` (a coordinates field). `colorFieldId` returns that field's " +
          `value as \`color\`. \`filterTree\` as on the list route. At most ${MAX_PLACES}.`,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const query = request.query as {
        typeId?: string;
        fieldId?: string;
        colorFieldId?: string;
        filterTree?: string;
      };
      if (!query.typeId || !query.fieldId)
        return reply.code(400).send({ error: "typeId and fieldId query params are required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      const access = await readAccessOfType(db, workspaceId, query.typeId, {
        role: currentRole(request),
        userId: currentUserId(request),
      });
      if (access.denied)
        return reply.code(403).send({ error: "you don't have access to this data type" });
      const { fields } = access;
      const field = fields.find((candidate) => candidate.id === query.fieldId);
      if (!field || !PLACE_KINDS.has(field.kind))
        return reply.code(400).send({ error: "fieldId must be a coordinates field of the table" });
      if (!access.canRead(field.id))
        return reply.code(403).send({ error: `you don't have access to "${field.name}"` });

      const zone = await resolveRequestZone(request, workspaceId);
      let filter: SQL | undefined;
      if (query.filterTree) {
        let tree: z.infer<typeof filterTreeSchema>;
        try {
          tree = filterTreeSchema.parse(JSON.parse(query.filterTree));
        } catch {
          return reply
            .code(400)
            .send({ error: "filterTree must be a JSON {match, conditions[]} group" });
        }
        // Filtering on a hidden field and counting what is left reads it.
        const refused = fields.find(
          (candidate) =>
            filterFieldIds(tree).includes(candidate.id) && !access.canRead(candidate.id),
        );
        if (refused)
          return reply.code(403).send({ error: `you don't have access to "${refused.name}"` });
        const { condition, errors } = translateFilterTree(fields, tree, registry, zone);
        if (errors.length > 0) return reply.code(400).send({ error: errors.join("; ") });
        filter = condition;
      }

      const table = entryTableFor(query.typeId);
      const rows = await db
        .select({ id: table.id, data: table.data })
        .from(table)
        .where(
          and(
            eq(table.workspaceId, workspaceId),
            eq(table.appId, appId),
            ...access.rowConditions,
            filter,
            sql`jsonb_typeof(${table.data}->${storageKeyOf(field)}->'lat') = 'number'`,
            sql`jsonb_typeof(${table.data}->${storageKeyOf(field)}->'lng') = 'number'`,
          ),
        )
        .orderBy(table.id)
        .limit(MAX_PLACES + 1);
      return {
        truncated: rows.length > MAX_PLACES,
        places: rows.slice(0, MAX_PLACES).map((row) => {
          const data = access.scrub(fromStorage(fields, row.data));
          const { lat, lng } = data[field.id] as { lat: number; lng: number };
          return {
            id: row.id,
            label: displayValueOf(fields, data, registry, row.id, zone, access.config),
            lat,
            lng,
            color: query.colorFieldId ? (data[query.colorFieldId] ?? null) : null,
          };
        }),
      };
    },
  );

  /**
   * The way by road between two points, from the server this deployment named
   * (`ROUTER_URL`). Asked by us and not by the browser, so what leaves is two
   * points and not who wanted to know.
   */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/road",
    { schema: { summary: "The way by road between two points (`from` and `to`, `lat,lng`)" } },
    async (request, reply) => {
      const query = z.object({ from: pointSchema, to: pointSchema }).safeParse(request.query);
      if (!query.success)
        return reply.code(400).send({ error: "from and to must each be `lat,lng`" });
      const url = routeUrl(env.ROUTER_URL, query.data.from, query.data.to);
      if (!url)
        return reply
          .code(501)
          .send({ error: "this deployment has no road router configured (ROUTER_URL)" });
      // One person clicking down a list is well inside this; a script using
      // the deployment's router as its own is not.
      const buckets = [{ key: `road:${currentUserId(request)}`, max: 60 }];
      if (await tooManyAttempts(reply, buckets, 60_000)) return reply;
      try {
        const response = await fetch(url, {
          headers: { "User-Agent": "Simitless-Platform/1.0 (self-hosted)" },
          signal: AbortSignal.timeout(8000),
        });
        const road = response.ok ? roadFrom(await response.json()) : null;
        return road ?? reply.code(502).send({ error: "no road was found between the two" });
      } catch (error) {
        return reply
          .code(502)
          .send({ error: error instanceof Error ? error.message : String(error) });
      }
    },
  );
}
