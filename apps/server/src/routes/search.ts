import {
  controlSchema,
  dataSchema,
  PAGE_KIND,
  type StoredData,
  type StoredI18n,
} from "@simitless/core";
import { and, eq, ilike, inArray, or, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { roleAtLeast } from "../auth/roles";
import { currentUserId, heldToWorkspace, requireUser } from "../auth/session";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { ownRowsOnly, scrubEntryData, typeAccessDenied } from "../modules/entries/acl";
import { displayValueOf } from "../modules/entries/display";
import { entryTableFor } from "../modules/entries/entryTable";
import { INSTANT_KINDS, leafToSql } from "../modules/entries/filterOps";
import { daySearchFilters, searchedDay, shownOnDay } from "../modules/entries/searchDay";
import { fromStorage, i18nFromStorage } from "../modules/entries/storageEncoding";
import { tableTypeIdsOfApps } from "../modules/entries/typeScope";
import { prefixTsquery } from "../modules/entries/tsquery";
import type { FieldRow } from "../modules/entries/validate";
import { registry } from "../plugins";
import { resolveRequestZone, resolveScopeZone } from "../modules/requestZone";

const { workspaces, workspaceMembers } = controlSchema;
const { applications, types } = dataSchema;

const querySchema = z.object({
  q: z.string().min(2).max(200),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export interface SearchHit {
  kind: "app" | "table" | "entry" | "page";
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
    // #474: a search that is a day also finds what shows that day, as a
    // table's own search does (B139).
    const day = searchedDay(q);

    let memberships = await controlDb
      .select({ workspaceId: workspaces.id, name: workspaces.name, role: workspaceMembers.role })
      .from(workspaces)
      .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(eq(workspaceMembers.userId, userId));
    const scope = heldToWorkspace(request);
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

      // Records: one query per table of the visible apps rather than one over a
      // shared table. DESIGN-STORAGE.md §7 listed ⌘K as needing "a UNION ALL
      // over the workspace's tables, or a search index"; this is the first,
      // stopped as soon as the page is full so a workspace with many tables
      // does not visit them all for a query that is already answered.
      const searchTables = await tableTypeIdsOfApps(db, membership.workspaceId, visibleIds);
      const entryRows: {
        id: string;
        appId: string;
        typeId: string;
        data: StoredData;
        i18n: StoredI18n;
        createdBy: string | null;
      }[] = [];
      const entryBudget = Math.min(10, Math.max(limit - hits.length, 0));
      // For a day search: every table's date & time and event fields, in one
      // query for the workspace rather than one per table, and the asker's
      // zone to read the day in. Nothing is loaded for an ordinary search.
      const momentFields = new Map<string, FieldRow[]>();
      const dayZone = day ? await resolveRequestZone(request, membership.workspaceId) : "UTC";
      if (day && searchTables.length > 0) {
        const rows = (await db
          .select({
            id: types.id,
            kind: types.kind,
            name: types.name,
            config: types.config,
            storageKey: types.storageKey,
            parentId: types.parentId,
          })
          .from(types)
          .where(
            and(
              eq(types.workspaceId, membership.workspaceId),
              inArray(
                types.parentId,
                searchTables.map((node) => node.id),
              ),
              inArray(types.kind, [...INSTANT_KINDS, "startend"]),
            ),
          )) as (FieldRow & { parentId: string | null })[];
        for (const { parentId, ...field } of rows) {
          if (!parentId) continue;
          momentFields.set(parentId, [...(momentFields.get(parentId) ?? []), field]);
        }
      }
      for (const node of searchTables) {
        if (entryRows.length >= entryBudget) break;
        // Hidden fields are filtered out below, hit by hit, as for the text
        // match; the condition is over every moment field of the table.
        const fields = momentFields.get(node.id) ?? [];
        const byDay: SQL[] = [];
        if (day) {
          const byId = new Map(fields.map((field) => [field.id, field]));
          for (const filter of daySearchFilters(fields, day)) {
            const { condition } = leafToSql(filter, byId, registry, dayZone);
            if (condition) byDay.push(condition);
          }
        }
        const byText = entryTsq ? sql`search @@ to_tsquery('simple', ${entryTsq})` : undefined;
        const match = or(byText, ...byDay);
        if (!match) continue;
        const table = entryTableFor(node.id);
        const found = await db
          .select({
            id: table.id,
            appId: table.appId,
            data: table.data,
            i18n: table.i18n,
            createdBy: table.createdBy,
          })
          .from(table)
          .where(and(eq(table.workspaceId, membership.workspaceId), match))
          .limit(entryBudget - entryRows.length);
        for (const row of found) entryRows.push({ ...row, typeId: node.id });
      }
      const tableNameById = new Map(searchTables.map((node) => [node.id, node.name]));
      const pageTypeIds = new Set(
        searchTables.filter((node) => node.kind === PAGE_KIND).map((node) => node.id),
      );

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
        //
        // The vector covers translations too (M58 P2), so the readable text
        // must as well — scrubbed per language with the same field ACL, or a
        // record found by its French title would be suppressed right here as
        // a false hidden-field match. The inverse also holds: a HIDDEN
        // field's translation stays out of this text, so it cannot resurrect
        // a hit the scrub of `data` just killed.
        const translations = Object.values(i18nFromStorage(fields, row.i18n)).flatMap((values) =>
          Object.values(scrubEntryData(fields, values, membership.role)),
        );
        const readableText = [...Object.values(scrubbed), ...translations]
          .map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v ?? "")))
          .join(" ")
          .toLowerCase();
        // Every query token must appear in the readable text (prefix-friendly
        // substring match); otherwise the tsvector hit was on a hidden field.
        // A day search may also have matched by a date & time's day (#474):
        // that stands only if a field this role can read shows that day. It
        // is asked of `scrubbed`, which holds no value this role cannot read,
        // so a hidden column cannot vouch for a hit.
        const readByText = qTokens.every((token) => readableText.includes(token));
        const readByDay = day !== null && shownOnDay(fields, scrubbed, day, registry, dayZone);
        if (!readByText && !readByDay) continue;
        hits.push({
          kind: pageTypeIds.has(row.typeId) ? "page" : "entry",
          ...base,
          appId: row.appId,
          appName: appName.get(row.appId) ?? "",
          typeId: row.typeId,
          tableName: tableNameById.get(row.typeId) ?? "",
          entryId: row.id,
          label: displayValueOf(
            fields,
            scrubbed,
            registry,
            row.id,
            await resolveScopeZone(membership.workspaceId),
            (typeCfg ?? undefined) as Record<string, unknown> | undefined,
          ),
        });
      }
    }

    return { hits: hits.slice(0, limit) };
  });
}
