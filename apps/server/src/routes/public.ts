import { controlSchema, dataSchema, filterSchema, filterTreeSchema } from "@simitless/core";
import { and, desc, eq, or } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { collectRefIds, displayValueOf } from "../modules/entries/display";
import { entryTableFor } from "../modules/entries/entryTable";
import { loadReferencedEntries } from "../modules/entries/typeScope";
import { translateFilters, translateFilterTree } from "../modules/entries/filters";
import { fromStorage } from "../modules/entries/storageEncoding";
import type { FieldRow } from "../modules/entries/validate";
import { signFileUrlsInRows } from "../modules/fileUrls";
import { registry } from "../plugins";

const { perspectiveShares, users } = controlSchema;
const { perspectives, types } = dataSchema;

const filterListSchema = z.array(filterSchema);

/**
 * Public read-only perspective access (legacy publications). No auth: the
 * unguessable token IS the capability, deliberately granted by a member.
 * The response applies the perspective's own filters and never exposes
 * write endpoints.
 */
export default async function publicRoutes(app: FastifyInstance) {
  app.get("/public/p/:token", async (request, reply) => {
    const { token } = request.params as { token: string };
    const [share] = await controlDb
      .select()
      .from(perspectiveShares)
      .where(eq(perspectiveShares.token, token))
      .limit(1);
    if (!share) return reply.code(404).send({ error: "share not found" });

    const { db } = await dataDbForWorkspace(share.workspaceId);
    const [perspective] = await db
      .select()
      .from(perspectives)
      .where(
        and(
          eq(perspectives.workspaceId, share.workspaceId),
          eq(perspectives.id, share.perspectiveId),
        ),
      )
      .limit(1);
    if (!perspective) return reply.code(404).send({ error: "perspective no longer exists" });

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
        and(eq(types.workspaceId, share.workspaceId), eq(types.parentId, perspective.typeId)),
      )) as FieldRow[];
    const [tableNode] = await db
      .select({ name: types.name })
      .from(types)
      .where(eq(types.id, perspective.typeId))
      .limit(1);

    const table = entryTableFor(perspective.typeId);
    const conditions = [eq(table.workspaceId, share.workspaceId)];
    const config = perspective.config as {
      filters?: unknown;
      filterTree?: unknown;
      filterMatch?: unknown;
    };
    // The perspective's filter IS the authorization boundary for a public
    // share, so if any leaf fails to translate (e.g. it references a field that
    // was since removed or recreated) we fail CLOSED — serve no rows — rather
    // than silently dropping the filter and exposing the whole table.
    let filterBroken = false;
    // Prefer the nested tree (legacy dataFilter groups); fall back to flat filters.
    const parsedTree = filterTreeSchema.safeParse(config.filterTree);
    if (parsedTree.success && parsedTree.data.conditions.length > 0) {
      const { condition, errors } = translateFilterTree(fields, parsedTree.data, registry);
      if (errors.length > 0) filterBroken = true;
      else if (condition) conditions.push(condition);
    } else {
      const parsedFilters = filterListSchema.safeParse(config.filters ?? []);
      if (parsedFilters.success && parsedFilters.data.length > 0) {
        const { conditions: filterConditions, errors } = translateFilters(
          fields,
          parsedFilters.data,
          registry,
        );
        if (errors.length > 0) filterBroken = true;
        else {
          // Honour the saved combiner: "any" = OR, otherwise AND (was always AND).
          const combined =
            config.filterMatch === "any" ? or(...filterConditions) : and(...filterConditions);
          if (combined) conditions.push(combined);
        }
      }
    }
    const rows = filterBroken
      ? []
      : await db
          .select()
          .from(table)
          .where(and(...conditions))
          .orderBy(desc(table.updatedAt))
          .limit(200);

    // Translate once, here: everything below — ref collection, file-URL
    // signing, the response body — speaks field ids.
    const appRows = rows.map((row) => ({ ...row, data: fromStorage(fields, row.data) }));
    const { entryIdsByType, userIds } = collectRefIds(fields, appRows);
    const refs: Record<string, string> = {};
    if (entryIdsByType.size > 0) {
      // Labels only — resolved with the same display logic as members see, and
      // read from the table each relation field names. This used to select
      // EVERY row in the workspace and filter in JS, which a table per type
      // makes both unnecessary and impossible.
      const refRows = await loadReferencedEntries(db, share.workspaceId, entryIdsByType);
      const fieldsByType = new Map<string, FieldRow[]>();
      const configByType = new Map<string, Record<string, unknown>>();
      for (const row of refRows) {
        let refFields = fieldsByType.get(row.typeId);
        if (!refFields) {
          refFields = (await db
            .select({
              id: types.id,
              kind: types.kind,
              name: types.name,
              config: types.config,
              storageKey: types.storageKey,
            })
            .from(types)
            .where(
              and(eq(types.workspaceId, share.workspaceId), eq(types.parentId, row.typeId)),
            )) as FieldRow[];
          fieldsByType.set(row.typeId, refFields);
          const [typeRow] = await db
            .select({ config: types.config, storageKey: types.storageKey })
            .from(types)
            .where(and(eq(types.workspaceId, share.workspaceId), eq(types.id, row.typeId)))
            .limit(1);
          configByType.set(row.typeId, (typeRow?.config ?? {}) as Record<string, unknown>);
        }
        // Decoded with the REFERENCED type's fields, not the shared page's.
        refs[row.id] = displayValueOf(
          refFields,
          fromStorage(refFields, row.data),
          registry,
          row.id,
          configByType.get(row.typeId),
        );
      }
    }
    const userLabels: Record<string, string> = {};
    if (userIds.length > 0) {
      const userRows = await controlDb
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users);
      for (const user of userRows) {
        if (userIds.includes(user.id)) userLabels[user.id] = user.name || user.email;
      }
    }

    return {
      name: perspective.name,
      tableName: tableNode?.name ?? "",
      viewKind: perspective.viewKind,
      config: perspective.config,
      fields,
      // Public viewers have no session, so sign any /files image URLs.
      entries: signFileUrlsInRows(appRows, Date.now() / 1000),
      refs,
      users: userLabels,
    };
  });
}
