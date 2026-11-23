import { controlSchema, dataSchema, idSchema, newId } from "@simitless/core";
import type { FieldRow } from "@simitless/plugin-sdk";
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { requireStepUp } from "../auth/stepUp";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import {
  collectDefinitionIdMap,
  definitionGraphError,
  definitionSchema,
  insertAppFromDefinition,
} from "../modules/appBundle";
import { logAction } from "../modules/audit";
import {
  backupStore,
  readSnapshotApp,
  readSnapshotManifest,
  rotateWorkspaceBackups,
  type SnapshotEntry,
  takeWorkspaceBackup,
} from "../modules/backups";
import { recordConfigHistory } from "../modules/configHistory";
import { entryTableFor } from "../modules/entries/entryTable";
import { normalizeStoredRow } from "../modules/entries/importValues";
import { rebuildEntryLinks } from "../modules/entryLinks";
import { appQuotaError, entryQuotaError } from "../modules/quota";
import { remapIdsInJson } from "../modules/remapIds";
import { registry } from "../plugins";
import { bus } from "../realtime";
import { resolveScopeZone } from "../modules/requestZone";

const { workspaceBackups } = controlSchema;
const { types } = dataSchema;

const restoreSchema = z.object({ appId: idSchema("application") });

/**
 * Workspace backups: list the catalog, take a snapshot now, download an
 * archive, and restore one app from a snapshot — always as a NEW app
 * (restore never overwrites; the import path's id remapping guarantees the
 * copy cannot collide with what it was taken from). Admin+ only.
 */
export default async function backupRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireCapability("backup.manage"));

  const backupOf = async (workspaceId: string, backupId: string) => {
    const [row] = await controlDb
      .select()
      .from(workspaceBackups)
      .where(and(eq(workspaceBackups.workspaceId, workspaceId), eq(workspaceBackups.id, backupId)))
      .limit(1);
    return row ?? null;
  };

  /** The snapshot catalog, newest first (both ok and failed attempts). */
  app.get("/workspaces/:workspaceId/backups", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    return controlDb
      .select()
      .from(workspaceBackups)
      .where(eq(workspaceBackups.workspaceId, workspaceId))
      .orderBy(desc(workspaceBackups.takenAt))
      .limit(100);
  });

  /** Back up now. Always available, even when the nightly sweep is off. */
  app.post("/workspaces/:workspaceId/backups", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const row = await takeWorkspaceBackup(workspaceId, "manual");
    await rotateWorkspaceBackups(workspaceId);
    logAction({
      userId: currentUserId(request),
      workspaceId,
      kind: "backup.taken",
      detail: { backupId: row.id, status: row.status },
    });
    if (row.status !== "ok") return reply.code(500).send({ error: row.error ?? "backup failed" });
    return reply.code(201).send(row);
  });

  /** What the snapshot contains — the restore picker's app list. */
  app.get("/workspaces/:workspaceId/backups/:backupId/manifest", async (request, reply) => {
    const { workspaceId, backupId } = request.params as {
      workspaceId: string;
      backupId: string;
    };
    const backup = await backupOf(workspaceId, backupId);
    if (backup?.status !== "ok" || !backup.location)
      return reply.code(404).send({ error: "backup not found" });
    const manifest = readSnapshotManifest(await backupStore.get(backup.location));
    if (!manifest) return reply.code(500).send({ error: "the archive has no manifest" });
    return manifest;
  });

  /**
   * Download the archive (admin escape hatch: keep a copy off-platform).
   *
   * B57 — behind a step-up. A backup is the whole workspace in one file, so
   * this is the single most valuable thing a stolen session could ask for.
   * Listing and creating are not gated: knowing a backup exists gives nothing
   * away, and making one hands nothing over.
   */
  app.get(
    "/workspaces/:workspaceId/backups/:backupId/download",
    { preHandler: requireStepUp },
    async (request, reply) => {
      const { workspaceId, backupId } = request.params as {
        workspaceId: string;
        backupId: string;
      };
      const backup = await backupOf(workspaceId, backupId);
      if (backup?.status !== "ok" || !backup.location)
        return reply.code(404).send({ error: "backup not found" });
      const zip = await backupStore.get(backup.location);
      reply.header("Content-Type", "application/zip");
      reply.header(
        "Content-Disposition",
        `attachment; filename="backup-${backup.takenAt.toISOString().slice(0, 10)}-${backupId}.zip"`,
      );
      return reply.send(zip);
    },
  );

  /**
   * Restore one app out of a snapshot, as a new app in this workspace.
   * Definition ids AND entry ids are remapped in one pass, so references in
   * configs, formulas, templates and relation values all follow.
   */
  app.post(
    "/workspaces/:workspaceId/backups/:backupId/restore",
    { schema: { zodBody: restoreSchema } },
    async (request, reply) => {
      const { workspaceId, backupId } = request.params as {
        workspaceId: string;
        backupId: string;
      };
      const { appId } = restoreSchema.parse(request.body);
      const backup = await backupOf(workspaceId, backupId);
      if (backup?.status !== "ok" || !backup.location)
        return reply.code(404).send({ error: "backup not found" });

      const zip = await backupStore.get(backup.location);
      const bundle = readSnapshotApp(zip, appId);
      if (!bundle) return reply.code(404).send({ error: "that app is not in this snapshot" });
      const definition = definitionSchema.parse(bundle.definition);
      const graphError = definitionGraphError(definition, registry);
      if (graphError) return reply.code(400).send({ error: graphError });

      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const quotaError = await appQuotaError(db, workspaceId, currentUserId(request));
      if (quotaError) return reply.code(403).send({ error: quotaError });
      const entryQuota = await entryQuotaError(db, workspaceId, bundle.entries.length);
      if (entryQuota) return reply.code(403).send({ error: entryQuota });

      // One shared map over definition ids + entry ids, applied to both in a
      // single string-level pass (relation values point at entry ids).
      const idMap = collectDefinitionIdMap(definition);
      for (const entry of bundle.entries)
        if (!idMap.has(entry.id)) idMap.set(entry.id, newId("entry"));
      const combined = JSON.parse(
        remapIdsInJson(JSON.stringify({ definition, entries: bundle.entries }), idMap),
      ) as { definition: unknown; entries: SnapshotEntry[] };
      const remapped = definitionSchema.parse(combined.definition);
      remapped.name = `${remapped.name.slice(0, 180)} (restored)`;

      const application = await insertAppFromDefinition(
        connection,
        workspaceId,
        currentUserId(request),
        remapped,
      );

      // Entry rows keep their lineage (creator, timestamps) from the snapshot,
      // and go back into the table their type owns — grouped first so each
      // table is written in batches instead of row by row.
      //
      // Each row's values go back through the field plugins' `normalize` on
      // the way in. A snapshot holds rows this platform stored, but not every
      // stored row was written through the plugins — the v1 importer once
      // inserted rich text unsanitised — and restoring such a row verbatim
      // would bring the payload back with it. Keyed by the storage keys the
      // insert just issued, so each value is vetted as the field that will
      // read it.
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
      // A backup holds stored values, not anybody's typing; the zone only
      // matters for a wall clock written before B35, read as it would be now.
      const restoreZone = await resolveScopeZone(workspaceId);
      const byType = new Map<string, Record<string, unknown>[]>();
      for (const entry of combined.entries) {
        const vetted = normalizeStoredRow(fieldRows, entry, registry, restoreZone);
        const row = {
          id: entry.id,
          workspaceId,
          appId: application.id,
          parentId: entry.parentId,
          data: vetted.data,
          i18n: vetted.i18n,
          createdBy: entry.createdBy,
          updatedBy: entry.updatedBy,
          createdAt: new Date(entry.createdAt),
          updatedAt: new Date(entry.updatedAt),
        };
        byType.set(entry.typeId, [...(byType.get(entry.typeId) ?? []), row]);
      }
      let restored = 0;
      for (const [typeId, typeRows] of byType) {
        const table = entryTableFor(typeId);
        for (let offset = 0; offset < typeRows.length; offset += 500)
          await db.insert(table).values(typeRows.slice(offset, offset + 500) as never);
        restored += typeRows.length;
      }
      // M60 P2: the restored bodies carry their embeds, but nothing indexed
      // them on the way in — a bulk insert is not an authoring route. Computed
      // once here rather than per row, which is what the rebuild is for.
      await rebuildEntryLinks(db, workspaceId, application.id);

      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "backup.restored",
        detail: { backupId, sourceAppId: appId, appId: application.id, entries: restored },
      });
      bus.publish({ scope: "applications", action: "created", workspaceId, id: application.id });
      recordConfigHistory(db, {
        workspaceId,
        appId: application.id,
        action: "app.restored",
        changedBy: currentUserId(request),
      });
      return reply.code(201).send({ ...application, restoredEntries: restored });
    },
  );
}
