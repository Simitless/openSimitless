import type { FastifyInstance } from "fastify";
import { and, desc, eq, getTableColumns, inArray, notInArray, sql } from "drizzle-orm";
import { dataSchema, OBJECT_KIND } from "@simitless/core";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { appLockGuard } from "../modules/appLock";
import { buildAppDefinition } from "../modules/appBundle";
import { logAction } from "../modules/audit";
import { recordConfigHistory } from "../modules/configHistory";
import { entryTableFor, forgetEntryTable } from "../modules/entries/entryTable";
import {
  assertRelationBudget,
  createTypeTableStatements,
  dropTypeTableStatement,
  RELATIONS_PER_TYPE,
} from "../modules/entries/typeTables";
import { withSecretsOf } from "../modules/typeSecrets";
import { bus } from "../realtime";

const { applications, configHistory, dashboards, types, workflows } = dataSchema;

/**
 * Configuration history (the config counterpart of entry history): list the
 * versions of an app's configuration, read any one back, and restore it.
 *
 * Reading is admin-gated — a definition contains every field's config, which
 * can include ACL rules and connector settings.
 */
export default async function configHistoryRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  /** The version list (metadata only — definitions can be large). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/config-history",
    { preHandler: requireCapability("schema.edit") },
    async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      return db
        .select({
          id: configHistory.id,
          action: configHistory.action,
          digest: configHistory.digest,
          changedBy: configHistory.changedBy,
          chainHash: configHistory.chainHash,
          changedAt: configHistory.changedAt,
        })
        .from(configHistory)
        .where(and(eq(configHistory.workspaceId, workspaceId), eq(configHistory.appId, appId)))
        .orderBy(desc(configHistory.changedAt))
        .limit(200);
    },
  );

  /** One version's full definition — the client diffs two of these. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/config-history/:versionId",
    { preHandler: requireCapability("schema.edit") },
    async (request, reply) => {
      const { workspaceId, appId, versionId } = request.params as {
        workspaceId: string;
        appId: string;
        versionId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [row] = await db
        .select()
        .from(configHistory)
        .where(
          and(
            eq(configHistory.workspaceId, workspaceId),
            eq(configHistory.appId, appId),
            eq(configHistory.id, versionId),
          ),
        )
        .limit(1);
      if (!row) return reply.code(404).send({ error: "version not found" });
      return row;
    },
  );

  /**
   * Restore a configuration version.
   *
   * Ids are preserved, never remapped: entry data is keyed by field id, so a
   * restore that minted new ids would silently orphan every value. Types
   * present in the snapshot are upserted by id; types added since are removed —
   * and because removing a table would strand its records, the route refuses
   * (409) when any of them still holds data unless `?force=true`.
   *
   * Perspectives are deliberately NOT restored: they are user-owned saved
   * views, and rolling back the schema should not delete a colleague's view.
   * Nor are documents, which a definition carries since B179: what is printed
   * today stays as it was last written.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/config-history/:versionId/restore",
    { preHandler: [requireCapability("schema.edit"), appLockGuard("schema")] },
    async (request, reply) => {
      const { workspaceId, appId, versionId } = request.params as {
        workspaceId: string;
        appId: string;
        versionId: string;
      };
      const { force } = request.query as { force?: string };
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;

      const [version] = await db
        .select()
        .from(configHistory)
        .where(
          and(
            eq(configHistory.workspaceId, workspaceId),
            eq(configHistory.appId, appId),
            eq(configHistory.id, versionId),
          ),
        )
        .limit(1);
      if (!version) return reply.code(404).send({ error: "version not found" });

      const snapshot = version.definition as {
        name?: string;
        icon?: string | null;
        labels?: string[];
        types?: Record<string, unknown>[];
        dashboards?: Record<string, unknown>[];
        workflows?: Record<string, unknown>[];
        mainView?: unknown;
        config?: unknown;
      };
      const snapshotTypes = snapshot.types ?? [];
      const keepIds = snapshotTypes.map((node) => String(node.id));

      // Tables that exist now but not in the snapshot would be dropped.
      const doomed = await db
        .select({ id: types.id, name: types.name, kind: types.kind })
        .from(types)
        .where(
          and(
            eq(types.workspaceId, workspaceId),
            eq(types.appId, appId),
            keepIds.length > 0 ? notInArray(types.id, keepIds) : sql`true`,
          ),
        );
      const doomedTables = doomed.filter((node) => node.kind === OBJECT_KIND);
      if (doomedTables.length > 0 && force !== "true") {
        const counts = await Promise.all(
          doomedTables.map(async (node) => {
            const table = entryTableFor(node.id);
            const [row] = await db
              .select({ count: sql<number>`count(*)::int` })
              .from(table)
              .where(eq(table.workspaceId, workspaceId));
            return { id: node.id, name: node.name, entries: row?.count ?? 0 };
          }),
        );
        const withData = counts.filter((table) => table.entries > 0);
        if (withData.length > 0) {
          return reply.code(409).send({
            error:
              "restoring this version would remove tables that still hold records — pass ?force=true to delete them too",
            tables: withData,
          });
        }
      }

      // A rollback can both remove and reintroduce tables, so it moves storage
      // as well as rows. Budget is checked once, before the transaction, for
      // the tables the snapshot brings back.
      const restoredTableIds = snapshotTypes
        .filter((node) => String(node.kind) === OBJECT_KIND)
        .map((node) => String(node.id));
      if (restoredTableIds.length > 0) {
        // In relations, not tables — see the same conversion in `appBundle.ts`.
        await assertRelationBudget(
          connection.sql,
          connection.schema,
          restoredTableIds.length * RELATIONS_PER_TYPE,
        );
      }

      // Credentials are not configuration: a rollback to last month must not
      // resurrect the create link or hook secret somebody rotated since because
      // it had leaked. Each table keeps whatever it holds now.
      const liveConfigs = new Map(
        (
          await db
            .select({ id: types.id, config: types.config })
            .from(types)
            .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)))
        ).map((row) => [row.id, row.config]),
      );

      await db.transaction(async (tx) => {
        // 1. Drop what the snapshot doesn't have (fields and tables alike);
        //    records of removed tables go with them — dropping the table is
        //    what removes them, in one statement rather than a filtered sweep.
        if (doomed.length > 0) {
          const doomedIds = doomed.map((node) => node.id);
          for (const node of doomedTables) {
            await tx.execute(sql.raw(dropTypeTableStatement(connection.schema, node.id)));
            forgetEntryTable(node.id);
          }
          await tx
            .delete(types)
            .where(and(eq(types.workspaceId, workspaceId), inArray(types.id, doomedIds)));
        }

        // 2. Upsert the snapshot's types, keeping their original ids. A table
        //    the snapshot has and the app does not gets its storage back here;
        //    IF NOT EXISTS makes the ones that survived a no-op.
        for (const typeId of restoredTableIds) {
          for (const statement of createTypeTableStatements(connection.schema, typeId)) {
            await tx.execute(sql.raw(statement));
          }
        }
        for (const node of snapshotTypes) {
          const values = {
            id: String(node.id),
            workspaceId,
            appId,
            parentId: (node.parentId as string | null) ?? null,
            kind: String(node.kind),
            name: String(node.name),
            config: withSecretsOf(node.config, liveConfigs.get(String(node.id))),
            // M61: a rollback restores the snapshot's storage keys, so values
            // already written under them keep resolving to the same field.
            storageKey: (node.storageKey as string | null) ?? null,
            sortOrder: Number(node.sortOrder ?? 0),
            // Keep the original creator from the snapshot; only the modifier changes.
            createdBy: (node.createdBy as string | null) ?? null,
            updatedBy: currentUserId(request),
            updatedAt: new Date(),
          };
          await tx
            .insert(types)
            .values(values)
            .onConflictDoUpdate({ target: types.id, set: values });
        }

        // 3. Dashboards and workflows are wholly owned by the app config.
        const replace = async (
          table: typeof dashboards | typeof workflows,
          rows: Record<string, unknown>[],
        ) => {
          await tx
            .delete(table)
            .where(and(eq(table.workspaceId, workspaceId), eq(table.appId, appId)));
          // Snapshots can be older than the current schema. Keep only keys that
          // are still columns, so a version taken before a column was renamed or
          // dropped still restores instead of failing the whole transaction.
          const columns = new Set(Object.keys(getTableColumns(table)));
          for (const row of rows) {
            const safe = Object.fromEntries(
              Object.entries(row).filter(([key]) => columns.has(key)),
            );
            await tx.insert(table).values({ ...safe, workspaceId, appId } as never);
          }
        };
        await replace(dashboards, snapshot.dashboards ?? []);
        await replace(workflows, snapshot.workflows ?? []);

        // 4. App-level configuration.
        await tx
          .update(applications)
          .set({
            name: snapshot.name ?? undefined,
            icon: snapshot.icon ?? null,
            labels: snapshot.labels ?? [],
            mainView: (snapshot.mainView ?? null) as never,
            config: (snapshot.config ?? null) as never,
            updatedBy: currentUserId(request),
            updatedAt: new Date(),
          })
          .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)));
      });

      // The restore is itself a config change — record it as a new version so
      // the trail stays append-only (you can roll a restore back too).
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "config.restored",
        changedBy: currentUserId(request),
      });
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "config.restored",
        detail: { appId, versionId, digest: version.digest },
      });
      bus.publish({ scope: "types", action: "updated", workspaceId, appId });
      bus.publish({ scope: "dashboards", action: "updated", workspaceId, appId });
      bus.publish({ scope: "workflows", action: "updated", workspaceId, appId });

      const built = await buildAppDefinition(db, workspaceId, appId);
      return { restored: true, digest: version.digest, definition: built?.definition ?? null };
    },
  );
}
