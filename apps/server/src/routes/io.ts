import type { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { zipSync, strToU8 } from "fflate";
import PDFDocument from "pdfkit";
import { dataSchema, importRowsSchema, OBJECT_KIND } from "@simitless/core";
import { currentRole, currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { requireAppAccess } from "../auth/appAccess";
import { dataDbForWorkspace } from "../db/routing";
import { scrubEntryData } from "../modules/entries/acl";
import { entriesToCsv, rowsToEntryData } from "../modules/entries/csv";
import { prepareEntryData } from "../modules/entries/prepare";
import { validateEntryData, type FieldRow } from "../modules/entries/validate";
import { entryQuotaError } from "../modules/quota";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { entries, types } = dataSchema;

const MAX_IMPORT_ROWS = 5000;

export default async function ioRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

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

  /** Zip export: one CSV per table of the app (legacy full-app export). */
  app.get("/workspaces/:workspaceId/applications/:appId/export.zip", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    const allNodes = await db
      .select()
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
    const tables = allNodes.filter((node) => node.kind === OBJECT_KIND);

    const zipEntries: Record<string, Uint8Array> = {};
    for (const table of tables) {
      const fields = allNodes.filter(
        (node) => node.parentId === table.id && node.kind !== OBJECT_KIND,
      ) as FieldRow[];
      const rows = await db
        .select({ data: entries.data })
        .from(entries)
        .where(
          and(
            eq(entries.workspaceId, workspaceId),
            eq(entries.appId, appId),
            eq(entries.typeId, table.id),
          ),
        )
        .orderBy(desc(entries.updatedAt))
        .limit(10_000);
      const csv = entriesToCsv(fields, rows as { data: Record<string, unknown> }[], registry);
      const safe = table.name.replaceAll(/[^\w\- ]/g, "_") || table.id;
      zipEntries[`${safe}.csv`] = strToU8(csv);
    }

    const zipped = zipSync(zipEntries, { level: 6 });
    reply.header("Content-Type", "application/zip");
    reply.header("Content-Disposition", `attachment; filename="export-${appId}.zip"`);
    return reply.send(Buffer.from(zipped));
  });

  /** PDF sheet of one entry (legacy record print/PDF export). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/export.pdf",
    async (request, reply) => {
      const { workspaceId, entryId } = request.params as {
        workspaceId: string;
        entryId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [entry] = await db
        .select()
        .from(entries)
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .limit(1);
      if (!entry) return reply.code(404).send({ error: "entry not found" });
      const [table] = await db
        .select({ name: types.name })
        .from(types)
        .where(eq(types.id, entry.typeId))
        .limit(1);
      const fields = (await db
        .select({ id: types.id, kind: types.kind, name: types.name, config: types.config })
        .from(types)
        .where(
          and(eq(types.workspaceId, workspaceId), eq(types.parentId, entry.typeId)),
        )) as FieldRow[];
      const data = scrubEntryData(
        fields,
        entry.data as Record<string, unknown>,
        currentRole(request),
      );

      const document = new PDFDocument({ margin: 50 });
      const chunks: Buffer[] = [];
      document.on("data", (chunk: Buffer) => chunks.push(chunk));
      const finished = new Promise<Buffer>((resolve) =>
        document.on("end", () => resolve(Buffer.concat(chunks))),
      );

      document.fontSize(18).text(table?.name ?? "Record", { continued: false });
      document
        .fontSize(9)
        .fillColor("#666666")
        .text(`${entry.id} — ${new Date(entry.updatedAt).toISOString()}`)
        .moveDown();
      for (const field of fields) {
        if (field.kind === OBJECT_KIND) continue;
        const value = data[field.id];
        const plugin = registry.getFieldType(field.kind);
        const text =
          value === undefined || value === null
            ? "—"
            : (plugin?.toText?.(value, (field.config ?? {}) as never) ?? String(value));
        document.fontSize(9).fillColor("#666666").text(field.name.toUpperCase());
        document.fontSize(12).fillColor("#000000").text(text).moveDown(0.5);
      }
      document.end();
      const pdf = await finished;

      reply.header("Content-Type", "application/pdf");
      reply.header("Content-Disposition", `attachment; filename="entry-${entryId}.pdf"`);
      return reply.send(pdf);
    },
  );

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
    const quotaError = await entryQuotaError(db, workspaceId, body.rows.length);
    if (quotaError) return reply.code(403).send({ error: quotaError });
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
