import { controlSchema, dataSchema } from "@simitless/core";
import { and, eq, ilike, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { roleAtLeast } from "../auth/roles";
import { currentUserId, requireUser } from "../auth/session";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { ownRowsOnly, scrubEntryData, typeAccessDenied } from "../modules/entries/acl";
import { displayValueOf } from "../modules/entries/display";
import { fromStorage } from "../modules/entries/storageEncoding";
import { prefixTsquery } from "../modules/entries/tsquery";
import type { FieldRow } from "../modules/entries/validate";
import { registry } from "../plugins";

const { workspaces, workspaceMembers } = controlSchema;
const { applications, entries, types } = dataSchema;

const querySchema = z.object({
  q: z.string().min(2).max(200),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export interface SearchHit {
  kind: "app" | "table" | "entry";
  workspaceId: string;
  workspaceName: string;
  appId: string;
  appName: string;
  typeId?: string;
  tableName?: string;
  entryId?: string;
  label: string;
}

/**
 * M42 global search (⌘K): apps and tables by name, records through the
 * per-row tsvector that already powers in-table search. Respects
 * workspace membership, M38 token scopes, restricted apps and field ACL.
 */
export default async function searchRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);

  app.get("/search", async (request) => {
    const { q, limit } = querySchema.parse(request.query);
    const userId = currentUserId(request);
    // Real prefix matching (websearch_to_tsquery drops the trailing :*).
    const entryTsq = prefixTsquery(q);

    let memberships = await controlDb
      .select({ workspaceId: workspaces.id, name: workspaces.name, role: workspaceMembers.role })
      .from(workspaces)
      .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(eq(workspaceMembers.userId, userId));
    const scope = request.tokenScope?.workspaceId;
    if (scope) memberships = memberships.filter((row) => row.workspaceId === scope);

    const hits: SearchHit[] = [];
    for (const membership of memberships) {
      if (hits.length >= limit) break;
      const { db } = await dataDbForWorkspace(membership.workspaceId);
      const isAdmin = roleAtLeast(membership.role, "admin");

      // Restricted apps stay invisible outside their allow-list (M27 rule).
      const appRows = await db
        .select({
          id: applications.id,
          name: applications.name,
          restrictedTo: applications.restrictedTo,
        })
        .from(applications)
        .where(eq(applications.workspaceId, membership.workspaceId));
      const visible = appRows.filter(
        (row) =>
          isAdmin ||
          !Array.isArray(row.restrictedTo) ||
          (row.restrictedTo as string[]).includes(userId),
      );
      const visibleIds = visible.map((row) => row.id);
      if (visibleIds.length === 0) continue;
      const appName = new Map(visible.map((row) => [row.id, row.name]));
      const base = {
        workspaceId: membership.workspaceId,
        workspaceName: membership.name,
      };

      for (const row of visible) {
        if (row.name.toLowerCase().includes(q.toLowerCase()))
          hits.push({ kind: "app", ...base, appId: row.id, appName: row.name, label: row.name });
      }

      const tableRows = await db
        .select({ id: types.id, name: types.name, appId: types.appId })
        .from(types)
        .where(
          and(
            eq(types.workspaceId, membership.workspaceId),
            eq(types.kind, "object"),
            inArray(types.appId, visibleIds),
            ilike(types.name, `%${q}%`),
          ),
        )
        .limit(5);
      for (const row of tableRows) {
        hits.push({
          kind: "table",
          ...base,
          appId: row.appId,
          appName: appName.get(row.appId) ?? "",
          typeId: row.id,
          tableName: row.name,
          label: row.name,
        });
      }

      const entryRows = await db
        .select({
          id: entries.id,
          appId: entries.appId,
          typeId: entries.typeId,
          data: entries.data,
          createdBy: entries.createdBy,
        })
        .from(entries)
        .where(
          and(
            eq(entries.workspaceId, membership.workspaceId),
            inArray(entries.appId, visibleIds),
            entryTsq ? sql`search @@ to_tsquery('simple', ${entryTsq})` : sql`false`,
          ),
        )
        .limit(Math.min(10, limit - hits.length > 0 ? limit - hits.length : 0) || 0);

      // Labels: field lists fetched once per table, data ACL-scrubbed.
      const fieldsByType = new Map<string, FieldRow[]>();
      const configByType = new Map<string, unknown>();
      const qTokens = q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
      for (const row of entryRows) {
        let fields = fieldsByType.get(row.typeId);
        if (!fields) {
          fields = (await db
            .select({
              id: types.id,
              kind: types.kind,
              name: types.name,
              config: types.config,
              storageKey: types.storageKey,
            })
            .from(types)
            .where(
              and(eq(types.workspaceId, membership.workspaceId), eq(types.parentId, row.typeId)),
            )) as FieldRow[];
          fieldsByType.set(row.typeId, fields);
        }
        // Type-level and row-level read controls (the tsvector match ignores them).
        let typeCfg = configByType.get(row.typeId);
        if (typeCfg === undefined) {
          const [node] = await db
            .select({ config: types.config, storageKey: types.storageKey })
            .from(types)
            .where(and(eq(types.workspaceId, membership.workspaceId), eq(types.id, row.typeId)))
            .limit(1);
          typeCfg = node?.config ?? null;
          configByType.set(row.typeId, typeCfg);
        }
        if (typeAccessDenied(typeCfg, membership.role, "read")) continue;
        if (ownRowsOnly(typeCfg, membership.role, "read") && row.createdBy !== userId) continue;
        const scrubbed = scrubEntryData(fields, fromStorage(fields, row.data), membership.role);
        // Oracle suppression: the full-row tsvector may have matched on a field
        // this role can't read. Keep the hit only if the query term appears in
        // the readable (scrubbed) values; otherwise the match was hidden-only.
        const readableText = Object.values(scrubbed)
          .map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v ?? "")))
          .join(" ")
          .toLowerCase();
        // Every query token must appear in the readable text (prefix-friendly
        // substring match); otherwise the tsvector hit was on a hidden field.
        if (!qTokens.every((token) => readableText.includes(token))) continue;
        const [table] = await db
          .select({ name: types.name })
          .from(types)
          .where(eq(types.id, row.typeId))
          .limit(1);
        hits.push({
          kind: "entry",
          ...base,
          appId: row.appId,
          appName: appName.get(row.appId) ?? "",
          typeId: row.typeId,
          tableName: table?.name ?? "",
          entryId: row.id,
          label: displayValueOf(
            fields,
            scrubbed,
            registry,
            row.id,
            (typeCfg ?? undefined) as Record<string, unknown> | undefined,
          ),
        });
      }
    }

    return { hits: hits.slice(0, limit) };
  });
}
