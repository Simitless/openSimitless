import { dataSchema, importRowsSchema, OBJECT_KIND } from "@simitless/core";
import type {
  ExportField,
  ExportResult,
  ExportTableInput,
  FieldConfig,
} from "@simitless/plugin-sdk";
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import { strToU8, zipSync } from "fflate";
import PDFDocument from "pdfkit";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentRole,
  currentUserId,
  requireDataCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { requireStepUp } from "../auth/stepUp";
import { dataDbForWorkspace } from "../db/routing";
import { lockedFieldErrors, ownRowsOnly, typeAccessDenied } from "../modules/entries/acl";
import { rowsToEntryData } from "../modules/entries/csv";
import { displayValueOf } from "../modules/entries/display";
import { contentLangsOf, scrubI18n, withTranslationColumns } from "../modules/entries/i18n";
import { writeRulesOf } from "../modules/entries/constraints";
import { batchAggregateErrors } from "../modules/entries/childAggregates";
import { periodImportRefusal } from "../modules/entries/periodLock";
import { prepareEntryData } from "../modules/entries/prepare";
import { applySequences } from "../modules/entries/sequence";
import { logAction } from "../modules/audit";
import { entryTableFor } from "../modules/entries/entryTable";
import { entryReadAccess } from "../modules/entries/read";
import { fromStorage, i18nFromStorage, toStorage } from "../modules/entries/storageEncoding";
import { uniqueConstraintErrors } from "../modules/entries/unique";
import { type FieldRow, validateEntryData } from "../modules/entries/validate";
import { entryQuotaError } from "../modules/quota";
import { resolveScopeZone, resolveRequestZone } from "../modules/requestZone";
import { scheduleRecompute } from "../modules/entries/recompute";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { types } = dataSchema;

const MAX_IMPORT_ROWS = 5000;

/**
 * Field-type toText resolver handed to exporter plugins (M44), bound to the
 * zone an export is written in: the workspace's (B110's first rule, #393).
 * Never the request's. An export is a file that outlives the request and is
 * passed on, so two people downloading the same table get the same file;
 * every moment carries its offset, so a reader elsewhere loses nothing. The
 * exporter's own signature is unchanged.
 */
const toTextIn =
  (zone: string) =>
  (field: ExportField, value: unknown): string => {
    const plugin = registry.getFieldType(field.kind);
    return plugin?.toText ? plugin.toText(value, field.config, { zone }) : String(value);
  };

const asExportFields = (rows: FieldRow[]): ExportField[] =>
  rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    name: row.name,
    config: (row.config ?? {}) as FieldConfig,
  }));

/**
 * Sanitise a value destined for a `filename="..."` Content-Disposition
 * parameter: a raw `"` or CR/LF corrupts (or crashes) the header. Keeps the
 * ASCII-safe subset already used for zip member names.
 */
function safeFilename(name: string): string {
  return name.replaceAll(/[^\w\- ]/g, "_").trim() || "export";
}

/** Send an ExportResult as a download. */
function sendExport(reply: FastifyReply, result: ExportResult, filename: string) {
  reply.header("Content-Type", result.contentType);
  reply.header(
    "Content-Disposition",
    `attachment; filename="${safeFilename(filename)}.${result.extension}"`,
  );
  return reply.send(
    typeof result.content === "string" ? result.content : Buffer.from(result.content),
  );
}

export default async function ioRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  /**
   * Export a type's entries in a pluggable format (legacy data/export).
   *
   * B57 — behind a step-up. This is the route that hands over a whole table
   * in one request, so it is the one where a stolen session is worth the most
   * and where asking again costs the least: once every fifteen minutes, and
   * never for an account that has no way to answer.
   */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/export",
    { preHandler: requireStepUp },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { typeId, format = "csv" } = request.query as { typeId?: string; format?: string };
      if (!typeId) return reply.code(400).send({ error: "typeId is required" });
      const exporter = registry.getExporter(format);
      if (!exporter) return reply.code(400).send({ error: `unknown export format "${format}"` });

      const { db } = await dataDbForWorkspace(workspaceId);
      // Bind the type to the URL's app (a member of app A must not export app B's
      // table by passing its typeId under app A's access-checked URL).
      const [table] = await db
        .select({ name: types.name, config: types.config, storageKey: types.storageKey })
        .from(types)
        .where(
          and(eq(types.workspaceId, workspaceId), eq(types.appId, appId), eq(types.id, typeId)),
        )
        .limit(1);
      if (!table) return reply.code(404).send({ error: "type not found in this app" });
      const fields = (await db
        .select({
          id: types.id,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];

      // Same read controls as the entries list: type ACL (403), row-level
      // security (created_by filter) and field-ACL scrubbing.
      const access = entryReadAccess(
        typeId,
        table.config,
        fields,
        currentRole(request),
        currentUserId(request),
      );
      if (access.denied)
        return reply.code(403).send({ error: "you don't have access to this data type" });

      const entryTable = entryTableFor(typeId);
      const rows = await db
        .select({ data: entryTable.data, i18n: entryTable.i18n })
        .from(entryTable)
        .where(
          and(
            eq(entryTable.workspaceId, workspaceId),
            eq(entryTable.appId, appId),
            ...access.rowConditions,
          ),
        )
        .orderBy(desc(entryTable.updatedAt))
        .limit(10_000);

      // M58 P2: exports carry translations as extra per-language columns.
      const [appRow] = await db
        .select({ config: dataSchema.applications.config })
        .from(dataSchema.applications)
        .where(
          and(
            eq(dataSchema.applications.workspaceId, workspaceId),
            eq(dataSchema.applications.id, appId),
          ),
        )
        .limit(1);
      const merged = withTranslationColumns(
        fields,
        rows.map((row) => ({
          data: access.scrub(fromStorage(fields, row.data)),
          i18n: scrubI18n(i18nFromStorage(fields, row.i18n), fields, currentRole(request)),
        })),
        contentLangsOf(appRow?.config),
      );

      const result = await exporter.exportTable({
        tableName: table.name,
        fields: asExportFields(merged.fields),
        rows: merged.rows,
        toText: toTextIn(await resolveScopeZone(workspaceId)),
      });
      return sendExport(reply, result, `export-${table.name}`);
    },
  );

  /**
   * Whole-app export in a pluggable format. If the exporter has no
   * `exportApp`, the platform zips the per-table `exportTable` outputs
   * (so CSV yields the legacy one-CSV-per-table zip).
   */
  const exportApp = async (workspaceId: string, appId: string, format: string, r: FastifyReply) => {
    const exporter = registry.getExporter(format);
    if (!exporter) return r.code(400).send({ error: `unknown export format "${format}"` });
    const { db } = await dataDbForWorkspace(workspaceId);
    const allNodes = await db
      .select()
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
    const [application] = await db
      .select({
        name: dataSchema.applications.name,
        slug: dataSchema.applications.slug,
        config: dataSchema.applications.config,
      })
      .from(dataSchema.applications)
      .where(
        and(
          eq(dataSchema.applications.workspaceId, workspaceId),
          eq(dataSchema.applications.id, appId),
        ),
      )
      .limit(1);
    const contentLangs = contentLangsOf(application?.config);
    const tableNodes = allNodes.filter((node) => node.kind === OBJECT_KIND);

    const role = currentRole(r.request);
    const userId = currentUserId(r.request);
    const tableInputs: ExportTableInput[] = [];
    for (const table of tableNodes) {
      const fields = allNodes.filter(
        (node) => node.parentId === table.id && node.kind !== OBJECT_KIND,
      ) as FieldRow[];
      // Per-table read controls; a type the role may not read is skipped
      // (you export what you can see) rather than failing the whole app export.
      const access = entryReadAccess(table.id, table.config, fields, role, userId);
      if (access.denied) continue;
      const entryTable = entryTableFor(table.id);
      const rows = await db
        .select({ data: entryTable.data, i18n: entryTable.i18n })
        .from(entryTable)
        .where(
          and(
            eq(entryTable.workspaceId, workspaceId),
            eq(entryTable.appId, appId),
            ...access.rowConditions,
          ),
        )
        .orderBy(desc(entryTable.updatedAt))
        .limit(10_000);
      const merged = withTranslationColumns(
        fields,
        rows.map((row) => ({
          data: access.scrub(fromStorage(fields, row.data)),
          i18n: scrubI18n(i18nFromStorage(fields, row.i18n), fields, role),
        })),
        contentLangs,
      );
      tableInputs.push({
        tableName: table.name,
        fields: asExportFields(merged.fields),
        rows: merged.rows,
        toText: toTextIn(await resolveScopeZone(workspaceId)),
      });
    }
    const base = `export-${application?.slug ?? appId}`;

    if (exporter.exportApp) {
      const result = await exporter.exportApp({
        appName: application?.name ?? appId,
        tables: tableInputs,
      });
      return sendExport(r, result, base);
    }
    // Zip per-table exports.
    const zipEntries: Record<string, Uint8Array> = {};
    for (const input of tableInputs) {
      const result = await exporter.exportTable(input);
      const safe = input.tableName.replaceAll(/[^\w\- ]/g, "_") || "table";
      const content = typeof result.content === "string" ? strToU8(result.content) : result.content;
      zipEntries[`${safe}.${result.extension}`] = content;
    }
    const zipped = zipSync(zipEntries, { level: 6 });
    r.header("Content-Type", "application/zip");
    r.header("Content-Disposition", `attachment; filename="${base}.zip"`);
    return r.send(Buffer.from(zipped));
  };

  app.get(
    "/workspaces/:workspaceId/applications/:appId/export-app",
    { preHandler: requireStepUp },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { format = "csv" } = request.query as { format?: string };
      return exportApp(workspaceId, appId, format, reply);
    },
  );

  /** Back-compat: the app "export zip" link (CSV per table). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/export.zip",
    { preHandler: requireStepUp },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      return exportApp(workspaceId, appId, "csv", reply);
    },
  );

  /** PDF sheet of one entry (legacy record print/PDF export). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/export.pdf",
    async (request, reply) => {
      const { workspaceId, entryId } = request.params as {
        workspaceId: string;
        entryId: string;
      };
      const { typeId } = request.query as { typeId?: string };
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      const entryTable = entryTableFor(typeId);
      const [entry] = await db
        .select()
        .from(entryTable)
        .where(and(eq(entryTable.workspaceId, workspaceId), eq(entryTable.id, entryId)))
        .limit(1);
      if (!entry) return reply.code(404).send({ error: "entry not found" });
      const [table] = await db
        .select({ name: types.name, config: types.config, storageKey: types.storageKey })
        .from(types)
        .where(eq(types.id, typeId))
        .limit(1);
      const fields = (await db
        .select({
          id: types.id,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];
      // Same read controls as list/detail: type ACL, and row-level security
      // (a restricted member must not print another user's record as PDF).
      const access = entryReadAccess(
        typeId,
        table?.config,
        fields,
        currentRole(request),
        currentUserId(request),
      );
      if (access.denied)
        return reply.code(403).send({ error: "you don't have access to this data type" });
      if (
        ownRowsOnly(table?.config, currentRole(request), "read") &&
        entry.createdBy !== currentUserId(request)
      )
        return reply.code(403).send({ error: "you don't have access to this record" });
      const data = access.scrub(fromStorage(fields, entry.data));

      // The sheet is a document: on the workspace's clock, like an export.
      const sheetZone = await resolveScopeZone(workspaceId);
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
            : (plugin?.toText?.(value, (field.config ?? {}) as never, { zone: sheetZone }) ??
              String(value));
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
  app.post(
    "/workspaces/:workspaceId/applications/:appId/import",
    { ...requireDataCapability("data.import"), schema: { zodBody: importRowsSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = importRowsSchema.parse(request.body);
      if (body.rows.length > MAX_IMPORT_ROWS)
        return reply.code(400).send({ error: `at most ${MAX_IMPORT_ROWS} rows per import` });

      const { db } = await dataDbForWorkspace(workspaceId);
      const quotaError = await entryQuotaError(db, workspaceId, body.rows.length);
      if (quotaError) return reply.code(403).send({ error: quotaError });
      const fields = (await db
        .select({
          id: types.id,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(
          and(eq(types.workspaceId, workspaceId), eq(types.parentId, body.typeId)),
        )) as FieldRow[];

      // B19 nested-table import (legacy parent column / global parent): rows of
      // a nested table need a parent record — one for the whole file, or named
      // per row by a CSV column (matched by parent display label, or raw id).
      const [targetType] = await db
        .select({ parentId: types.parentId, config: types.config })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, body.typeId)))
        .limit(1);
      if (!targetType) return reply.code(404).send({ error: "type not found" });
      // B165 — a file of records is refused where one of them would be.
      if (typeAccessDenied(targetType.config, currentRole(request), "write"))
        return reply
          .code(403)
          .send({ error: "you don't have permission to add to this data type" });
      const isNested = targetType.parentId !== null;
      if (isNested && body.parentId === undefined && body.parentColumn === undefined)
        return reply.code(400).send({
          error: "this table is nested — provide parentId (one parent) or parentColumn",
        });
      let parentLabelToId: Map<string, string> | null = null;
      if (isNested && body.parentColumn !== undefined) {
        const parentFields = (await db
          .select({
            id: types.id,
            kind: types.kind,
            name: types.name,
            config: types.config,
            storageKey: types.storageKey,
          })
          .from(types)
          .where(
            and(eq(types.workspaceId, workspaceId), eq(types.parentId, targetType.parentId!)),
          )) as FieldRow[];
        const [parentConfig] = await db
          .select({ config: types.config, storageKey: types.storageKey })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, targetType.parentId!)))
          .limit(1);
        const parentTable = entryTableFor(targetType.parentId!);
        const parents = await db
          .select({ id: parentTable.id, data: parentTable.data })
          .from(parentTable)
          .where(eq(parentTable.workspaceId, workspaceId));
        parentLabelToId = new Map();
        for (const parent of parents) {
          // Raw id always resolves; the display label resolves first-wins.
          parentLabelToId.set(parent.id, parent.id);
          const label = displayValueOf(
            parentFields,
            // The parent belongs to the PARENT table, so its values decode with
            // that table's keys — not the table being imported into.
            fromStorage(parentFields, parent.data),
            registry,
            await resolveScopeZone(workspaceId),
            parent.id,
            (parentConfig?.config ?? {}) as Record<string, unknown>,
          );
          if (!parentLabelToId.has(label)) parentLabelToId.set(label, parent.id);
        }
      }

      // Once for the file, not once a row: it is one person, in one place. A
      // cell's wall clock is theirs (#391), as is a default's "today" (B107).
      const importZone = await resolveRequestZone(request, workspaceId);
      const payloads = rowsToEntryData(
        fields,
        body.columns,
        body.rows,
        registry,
        importZone,
        body.columnOptions,
      );
      const userId = currentUserId(request);
      const rowErrors: { row: number; messages: string[] }[] = [];
      const validPayloads: { data: Record<string, unknown>; parentId: string | null }[] = [];

      // Unique fields must be enforced on import too (it was skipped entirely):
      // both against existing rows (uniqueConstraintErrors) and against earlier
      // rows in this same batch (tracked here, since they aren't in the DB yet).
      const uniqueFields = fields.filter(
        (field) => ((field.config ?? {}) as { unique?: boolean }).unique === true,
      );
      const seenInBatch = new Map<string, Set<string>>();

      // Bulk imports skip cross-entry compute context (a per-row resolve on up
      // to 5000 rows is prohibitive) — formulas using parent()/ref()/refs()
      // evaluate to null here and settle on the next edit or recompute pass.
      const rules = await writeRulesOf(db, workspaceId, body.typeId);
      for (const [index, { data: payload, unreadable }] of payloads.entries()) {
        const data = prepareEntryData(fields, payload, registry, {
          isCreate: true,
          // A file's rows are made by the person importing it.
          actorId: currentUserId(request),
          zone: importZone,
          workspaceZone: await resolveScopeZone(workspaceId),
        });
        await applySequences(workspaceId, fields, data);
        // A cell its field could not read refuses the row, named (#392),
        // ahead of whatever validation then says about the field it left empty.
        const messages = [
          ...unreadable,
          ...lockedFieldErrors(fields, {}, payload, currentRole(request)).map(
            (error) => error.message,
          ),
          ...validateEntryData(fields, data, registry, rules).map((error) => error.message),
        ];

        // Within-batch duplicate detection for unique fields.
        for (const field of uniqueFields) {
          const value = data[field.id];
          if (value === undefined || value === null || value === "" || typeof value === "object")
            continue;
          const key = String(value);
          let seen = seenInBatch.get(field.id);
          if (!seen) {
            seen = new Set();
            seenInBatch.set(field.id, seen);
          }
          if (seen.has(key)) {
            messages.push(`"${field.name}" must be unique — duplicated within the import`);
          } else {
            seen.add(key);
          }
        }

        if (messages.length === 0 && uniqueFields.length > 0) {
          const clashes = await uniqueConstraintErrors(db, workspaceId, body.typeId, fields, data);
          messages.push(...clashes.map((error) => error.message));
        }

        // Resolve this row's parent (nested tables only).
        let rowParent: string | null = body.parentId ?? null;
        if (isNested && body.parentColumn !== undefined) {
          const cell = (body.rows[index]?.[body.parentColumn] ?? "").trim();
          const resolved = cell ? parentLabelToId?.get(cell) : undefined;
          if (!resolved) messages.push(`no parent record matches "${cell}"`);
          else rowParent = resolved;
        }

        if (messages.length > 0) rowErrors.push({ row: index + 1, messages });
        else validPayloads.push({ data, parentId: isNested ? rowParent : null });
      }

      // Aggregate rules, per GROUP rather than per row: a batch import into a
      // guarded group must leave it satisfying its rules with the whole batch
      // counted at once — no single row is the culprit, so the refusal names
      // the group and stops the import before anything lands.
      if (validPayloads.some((payload) => payload.parentId)) {
        const groups = new Map<string, Record<string, unknown>[]>();
        for (const { data, parentId } of validPayloads)
          if (parentId) groups.set(parentId, [...(groups.get(parentId) ?? []), data]);
        const unbalanced = await batchAggregateErrors(
          db,
          workspaceId,
          body.typeId,
          groups,
          registry,
        );
        if (unbalanced) return reply.code(422).send({ errors: [{ message: unbalanced }] });
      }

      // Period locks, batch-shaped: no imported row may land in a closed
      // period, and none may join a group whose parent is settled.
      const periodRefused = await periodImportRefusal(
        db,
        workspaceId,
        body.typeId,
        validPayloads.map(({ data, parentId }) => ({ data, parentId })),
      );
      if (periodRefused) return reply.code(422).send({ errors: [{ message: periodRefused }] });

      let imported = 0;
      if (validPayloads.length > 0) {
        const targetTable = entryTableFor(body.typeId);
        const created = await db
          .insert(targetTable)
          .values(
            validPayloads.map(({ data, parentId }) => ({
              workspaceId,
              appId,
              parentId,
              data: toStorage(fields, data),
              createdBy: userId,
            })),
          )
          .returning({ id: targetTable.id });
        imported = validPayloads.length;
        bus.publish({
          scope: "entries",
          action: "created",
          workspaceId,
          appId,
          typeId: body.typeId,
        });
        scheduleRecompute(
          { db },
          registry,
          created.map(({ id }) => ({ workspaceId, appId, typeId: body.typeId, entryId: id })),
        );
        // B154 — an import keeps no history row per record: it only creates,
        // each record already says who made it and when, and a row each
        // would double the write of a ten-thousand-row file. What it owes the
        // trail is that it happened, by whom, and how much: here, once.
        logAction({
          userId,
          workspaceId,
          kind: "entries.imported",
          detail: { appId, typeId: body.typeId, imported, failed: rowErrors.length },
        });
      }

      return { imported, failed: rowErrors.length, errors: rowErrors.slice(0, 50) };
    },
  );
}
