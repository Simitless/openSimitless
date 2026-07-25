import { and, eq } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import type { DataDb } from "../db/routing";

const { applications, dashboards, perspectives, types, workflows } = dataSchema;

/** The portable app definition: schema tree + saved views/dashboards/workflows. */
export interface AppDefinition {
  version: 1;
  name: string;
  icon: string | null;
  labels: string[];
  types: (Record<string, unknown> & { id: string })[];
  perspectives: Record<string, unknown>[];
  dashboards: Record<string, unknown>[];
  workflows: Record<string, unknown>[];
  mainView: { kind: string; config: Record<string, unknown> } | null;
  config: Record<string, unknown> | null;
}

/**
 * Build an app's portable definition (no entries). This one projection backs
 * export, template creation, the M41 certification digest, and the config
 * history snapshots — so "what counts as the app's configuration" has a single
 * definition rather than one per feature.
 *
 * Rows keep their real ids: a config-history snapshot must be restorable onto
 * the same app without breaking the entry data that references those field ids
 * (the import path is what remaps ids, when cloning into a NEW app).
 */
export async function buildAppDefinition(
  db: DataDb,
  workspaceId: string,
  appId: string,
): Promise<{ application: typeof applications.$inferSelect; definition: AppDefinition } | null> {
  const [application] = await db
    .select()
    .from(applications)
    .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
    .limit(1);
  if (!application) return null;

  const where = (table: { workspaceId: unknown; appId: unknown }) =>
    and(eq(table.workspaceId as never, workspaceId), eq(table.appId as never, appId));
  const [typeRows, perspectiveRows, dashboardRows, workflowRows] = await Promise.all([
    db.select().from(types).where(where(types)),
    db.select().from(perspectives).where(where(perspectives)),
    db.select().from(dashboards).where(where(dashboards)),
    db.select().from(workflows).where(where(workflows)),
  ]);

  const strip = <
    T extends { workspaceId?: unknown; appId?: unknown; createdAt?: unknown; updatedAt?: unknown },
  >(
    row: T,
  ) => {
    const { workspaceId: _ws, appId: _app, createdAt: _c, updatedAt: _u, ...rest } = row;
    return rest as Record<string, unknown>;
  };

  const definition: AppDefinition = {
    version: 1,
    name: application.name,
    icon: (application.icon as string | null) ?? null,
    labels: (application.labels as string[] | null) ?? [],
    types: typeRows.map(strip) as (Record<string, unknown> & { id: string })[],
    perspectives: perspectiveRows.map(strip),
    dashboards: dashboardRows.map(strip),
    workflows: workflowRows.map(strip),
    mainView:
      (application.mainView as { kind: string; config: Record<string, unknown> } | null) ?? null,
    config: (application.config as Record<string, unknown> | null) ?? null,
  };
  return { application, definition };
}
