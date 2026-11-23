import { dataSchema, newId } from "@simitless/core";
import type { FieldRow } from "@simitless/plugin-sdk";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import {
  collectDefinitionIdMap,
  definitionGraphError,
  definitionSchema,
  insertAppFromDefinition,
} from "../modules/appBundle";
import { logAction } from "../modules/audit";
import { recordConfigHistory } from "../modules/configHistory";
import { entryTableFor } from "../modules/entries/entryTable";
import { normalizeImportedData } from "../modules/entries/importValues";
import { toStorage } from "../modules/entries/storageEncoding";
import { rebuildEntryLinks } from "../modules/entryLinks";
import {
  convertLegacyApp,
  type ConvertedEntry,
  type ImportReport,
  type ReadExport,
  readLegacyExport,
  withRefusedValues,
} from "../modules/legacyImport";
import { appQuotaError, entryQuotaError } from "../modules/quota";
import { remapIdsInJson } from "../modules/remapIds";
import { ArchiveTooLarge } from "../modules/zipRead";
import { registry } from "../plugins";
import { bus } from "../realtime";
import { resolveScopeZone } from "../modules/requestZone";

const { types } = dataSchema;

/**
 * A v1 export is one file and can be large — a decade of records with their
 * structure. The app-wide multipart ceiling is sized for an attachment, which
 * this is not, so this route raises its own rather than every upload's.
 */
const MAX_EXPORT_BYTES = 200 * 1024 * 1024;

export default async function legacyImportRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);

  /**
   * Import a Simitless v1 export as a new app (COMMERCIAL.md §2bis win-back).
   *
   * Deliberately a *new* app every time, never an update: the ids in a v1
   * export belong to another database, so there is nothing here they could
   * safely overwrite, and "import twice by mistake" should cost a duplicate
   * rather than somebody's current data.
   *
   * The heavy lifting is `convertLegacyApp` (pure, tested) plus the same
   * insert path backup restore uses. What is left here is the archive, the
   * quotas, and the one thing neither of those can do: keying the records by
   * the storage keys the insert has just issued.
   */
  app.post(
    "/workspaces/:workspaceId/applications/import/simitless-v1",
    {
      preHandler: requireCapability("workspace.createApp"),
      schema: {
        summary: "Import a Simitless v1 (.simitless.zip) export as a new app",
        description:
          "Multipart upload of a v1 export archive, or of its structure.json alone. " +
          "Creates a new application; the response says what could not be carried.",
      },
    },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const part = await request.file({ limits: { fileSize: MAX_EXPORT_BYTES } });
      if (!part) return reply.code(400).send({ error: "no file in request" });
      const buffer = await part.toBuffer();

      let read: ReadExport | null;
      try {
        read = readLegacyExport(new Uint8Array(buffer));
      } catch (error) {
        // Too big is the one failure a person can do something about (split
        // the export, drop a table), so it gets its own answer.
        if (error instanceof ArchiveTooLarge)
          return reply.code(413).send({
            error: `that export expands to more than ${Math.round(error.limit / (1024 * 1024))} MB of data — too large to import in one go`,
          });
        // A truncated zip and a JSON typo both land here, and the person can
        // act on neither — what they can act on is "this is not the file".
        return reply
          .code(400)
          .send({ error: "that file could not be read as a Simitless v1 export" });
      }
      if (!read)
        return reply
          .code(400)
          .send({ error: "no structure.json in that archive — is it a Simitless v1 export?" });

      const { definition, entries, report } = convertLegacyApp(read.structure, read.records);
      const parsed = definitionSchema.safeParse(definition);
      if (!parsed.success)
        return reply
          .code(400)
          .send({ error: `that export did not convert: ${parsed.error.message}` });
      const graphError = definitionGraphError(parsed.data, registry);
      if (graphError) return reply.code(400).send({ error: graphError });

      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const userId = currentUserId(request);
      const quotaError = await appQuotaError(db, workspaceId, userId);
      if (quotaError) return reply.code(403).send({ error: quotaError });
      const entryQuota = await entryQuotaError(db, workspaceId, entries.length);
      if (entryQuota) return reply.code(403).send({ error: entryQuota });

      // One map over type ids AND record ids, applied in a single string-level
      // pass — the same discipline as backup restore, and for the same reason:
      // a relation value, a `displayFields` list and a formula all mention ids,
      // and a mapper that walked only the columns it expected would miss two
      // of the three.
      const idMap = collectDefinitionIdMap(parsed.data);
      for (const entry of entries) if (!idMap.has(entry.id)) idMap.set(entry.id, newId("entry"));
      const remappedJson = JSON.parse(
        remapIdsInJson(JSON.stringify({ definition: parsed.data, entries }), idMap),
      ) as { definition: unknown; entries: ConvertedEntry[] };
      const remapped = definitionSchema.parse(remappedJson.definition);

      const application = await insertAppFromDefinition(connection, workspaceId, userId, remapped);

      // Storage keys are issued by the insert, so this is the first moment the
      // records can be keyed. Reading them back beats recomputing them: the
      // numbering rule lives in one place and a second copy of it here would
      // drift the day that place changes.
      const fieldRows: FieldRow[] = await db
        .select({
          id: types.id,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, application.id)));

      // v1 stored moments as instants and dates as plain days, so a zone only
      // matters for a stray wall clock: read it as the workspace's.
      const importZone = await resolveScopeZone(workspaceId);
      const byType = new Map<string, Record<string, unknown>[]>();
      let refused = 0;
      for (const entry of remappedJson.entries) {
        // Through the plugins' own normalize + validate, like every other
        // write: this is where rich text is sanitised and a `javascript:` URL
        // refused, and an import that skipped it was a stored XSS.
        const vetted = normalizeImportedData(fieldRows, entry.data, registry, "drop", importZone);
        refused += vetted.dropped.length;
        const row = {
          id: entry.id,
          workspaceId,
          appId: application.id,
          parentId: entry.parentId,
          data: toStorage(fieldRows, vetted.data),
          i18n: {},
          createdBy: userId,
          updatedBy: userId,
          createdAt: new Date(entry.createdAt),
          updatedAt: new Date(entry.updatedAt),
        };
        byType.set(entry.typeId, [...(byType.get(entry.typeId) ?? []), row]);
      }
      let imported = 0;
      for (const [typeId, rows] of byType) {
        const table = entryTableFor(typeId);
        for (let offset = 0; offset < rows.length; offset += 500)
          await db.insert(table).values(rows.slice(offset, offset + 500) as never);
        imported += rows.length;
      }
      await rebuildEntryLinks(db, workspaceId, application.id);

      logAction({
        userId,
        workspaceId,
        kind: "app.imported",
        detail: {
          appId: application.id,
          name: remapped.name,
          source: "simitless-v1",
          types: remapped.types.length,
          entries: imported,
        },
      });
      bus.publish({ scope: "applications", action: "created", workspaceId, id: application.id });
      recordConfigHistory(db, {
        workspaceId,
        appId: application.id,
        action: "app.imported",
        changedBy: userId,
      });
      const finalReport: ImportReport = {
        ...withRefusedValues(report, refused),
        records: imported,
      };
      return reply.code(201).send({ ...application, report: finalReport });
    },
  );
}
