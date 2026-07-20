import type { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { dataSchema, importRowsSchema } from "@simitless/core";
import { currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { entriesToCsv, rowsToEntryData } from "../modules/entries/csv";
import { prepareEntryData } from "../modules/entries/prepare";
import { validateEntryData, type FieldRow } from "../modules/entries/validate";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { entries, types } = dataSchema;

const MAX_IMPORT_ROWS = 5000;

export default async function ioRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  /** CSV export of a type's entries (legacy data/export/dataOut). */
  app.get("/workspaces/:workspaceId/applications/:appId/export", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { typeId } = request.query as { typeId?: string };
    if (!typeId) return reply.code(400).send({ error: "typeId is required" });

    const { db } = await dataDbForWorkspace(workspaceId);
    const fields = (await db
      .select({ id: types.id, kind: types.kind, name: types.name, config: types.config })
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];
    const rows = await db
      .select({ data: entries.data })
      .from(entries)
      .where(
        and(
          eq(entries.workspaceId, workspaceId),
          eq(entries.appId, appId),
          eq(entries.typeId, typeId),
        ),
      )
      .orderBy(desc(entries.updatedAt))
      .limit(10_000);

    const csv = entriesToCsv(fields, rows as { data: Record<string, unknown> }[], registry);
    reply.header("Content-Type", "text/csv; charset=utf-8");
    reply.header("Content-Disposition", `attachment; filename="export-${typeId}.csv"`);
    return reply.send(csv);
  });

  /**
   * Bulk CSV import (legacy data/import wizard): the client parses the CSV
   * and sends raw string cells + a column→field mapping; each plugin's
   * deserialize converts cells, then rows are validated and inserted.
   * Returns per-row errors; valid rows are inserted regardless.
   */
  app.post("/workspaces/:workspaceId/applications/:appId/import", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const body = importRowsSchema.parse(request.body);
    if (body.rows.length > MAX_IMPORT_ROWS)
      return reply.code(400).send({ error: `at most ${MAX_IMPORT_ROWS} rows per import` });

    const { db } = await dataDbForWorkspace(workspaceId);
    const fields = (await db
      .select({ id: types.id, kind: types.kind, name: types.name, config: types.config })
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, body.typeId)))) as FieldRow[];

    const payloads = rowsToEntryData(fields, body.columns, body.rows, registry);
    const userId = currentUserId(request);
    const rowErrors: { row: number; messages: string[] }[] = [];
    const validPayloads: Record<string, unknown>[] = [];

    // Bulk imports skip cross-entry compute context (a per-row resolve on up
    // to 5000 rows is prohibitive) — formulas using parent()/ref()/refs()
    // evaluate to null here and settle on the next edit or recompute pass.
    payloads.forEach((payload, index) => {
      const data = prepareEntryData(fields, payload, registry, { isCreate: true });
      const errors = validateEntryData(fields, data, registry);
      if (errors.length > 0) {
        rowErrors.push({ row: index + 1, messages: errors.map((error) => error.message) });
      } else {
        validPayloads.push(data);
      }
    });

    let imported = 0;
    if (validPayloads.length > 0) {
      await db.insert(entries).values(
        validPayloads.map((data) => ({
          workspaceId,
          appId,
          typeId: body.typeId,
          data,
          createdBy: userId,
        })),
      );
      imported = validPayloads.length;
      bus.publish({
        scope: "entries",
        action: "created",
        workspaceId,
        appId,
        typeId: body.typeId,
      });
    }

    return { imported, failed: rowErrors.length, errors: rowErrors.slice(0, 50) };
  });
}
