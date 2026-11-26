import { dataSchema, PAGE_KIND } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { requireAppAccess } from "../auth/appAccess";
import { currentRole, currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { ownRowsOnly, scrubEntryData, typeAccessDenied } from "../modules/entries/acl";
import { displayValueOf } from "../modules/entries/display";
import { entryTableFor } from "../modules/entries/entryTable";
import { readableEntry } from "../modules/entries/recordAccess";
import { fromStorage } from "../modules/entries/storageEncoding";
import type { FieldRow } from "../modules/entries/validate";
import { backlinksOf, referencesInData } from "../modules/entryLinks";
import { registry } from "../plugins";
import { resolveScopeZone } from "../modules/requestZone";

const { types } = dataSchema;

/**
 * M60 P2 — "linked from": the other end of a reference.
 *
 * ## The index answers where, the reader decides whether
 *
 * `entry_links` is written by whoever wrote the reference, and that author's
 * permissions are not this reader's. So the index is treated as a list of
 * candidates and every one is re-checked here against the reader's own access
 * — the source's type ACL, its row-level rule, and the record's existence —
 * before it is named. Anything that fails is dropped silently rather than shown
 * as "a record you may not see": a backlink that says something exists is still
 * saying something.
 *
 * That is also why the list is not a count. "Linked from 12 pages" computed
 * before filtering would leak the existence of the eleven a reader cannot open.
 *
 * ## The body has the last word
 *
 * A row from a *body* is confirmed against that body before it is shown, using
 * the data this route has already loaded to build the label — so it costs
 * nothing, and it makes the index wrong in one direction only: a write path
 * that skips indexing can lose a backlink, but none can invent one.
 *
 * Which matters because the index is maintained by the write paths that author
 * prose, and the platform has others that rewrite a record wholesale without
 * being about prose at all — a connector sync's upsert, a CSV import. Wiring
 * every one of them would be a list to keep in step for ever; confirming
 * against the body is a rule that holds however that list changes, including
 * for the next write path somebody adds.
 *
 * Comment rows are not re-read: a comment body is never edited, and deleting
 * one takes its links with it.
 */

export default async function linkedFromRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/linked-from",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const { typeId } = request.query as { typeId?: string };
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });

      const { db } = await dataDbForWorkspace(workspaceId);
      const role = currentRole(request);
      const userId = currentUserId(request) ?? "";
      const access = await readableEntry(db, {
        workspaceId,
        appId,
        typeId,
        entryId,
        role,
        userId,
      });
      if (!access.ok) return reply.code(access.status).send({ error: access.error });

      const rows = await backlinksOf(db, workspaceId, entryId);
      // Sources are grouped by type before anything is read: one field list and
      // one ACL decision per table, not per link. A page linked from thirty
      // other pages is one type, thirty rows.
      const bySourceType = new Map<string, typeof rows>();
      for (const row of rows) {
        const group = bySourceType.get(row.sourceTypeId) ?? [];
        group.push(row);
        bySourceType.set(row.sourceTypeId, group);
      }

      const links: {
        entryId: string;
        typeId: string;
        label: string;
        isPage: boolean;
        viaComment: boolean;
      }[] = [];
      for (const [sourceTypeId, group] of bySourceType) {
        const [type] = await db
          .select({ id: types.id, kind: types.kind, config: types.config, appId: types.appId })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, sourceTypeId)))
          .limit(1);
        // A type from another app is not this route's to describe, and a type
        // that has been deleted takes its records' links with it.
        if (!type || type.appId !== appId) continue;
        if (typeAccessDenied(type.config, role, "read")) continue;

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
            and(eq(types.workspaceId, workspaceId), eq(types.parentId, sourceTypeId)),
          )) as FieldRow[];
        const table = entryTableFor(sourceTypeId);
        const ownOnly = ownRowsOnly(type.config, role, "read");

        for (const row of group) {
          const [source] = await db
            .select({ id: table.id, data: table.data, createdBy: table.createdBy })
            .from(table)
            .where(and(eq(table.workspaceId, workspaceId), eq(table.id, row.sourceEntryId)))
            .limit(1);
          // Gone since the link was written: the index is derived, so a missing
          // source is a stale row rather than an error worth reporting.
          if (!source) continue;
          if (ownOnly && source.createdBy !== userId) continue;
          if (
            row.sourceCommentId === null &&
            !referencesInData(source.data).some((reference) => reference.entryId === entryId)
          )
            continue;
          links.push({
            entryId: source.id,
            typeId: sourceTypeId,
            label: displayValueOf(
              fields,
              scrubEntryData(fields, fromStorage(fields, source.data), role),
              registry,
              source.id,
              await resolveScopeZone(workspaceId),
              (type.config ?? undefined) as Record<string, unknown> | undefined,
            ),
            isPage: type.kind === PAGE_KIND,
            viaComment: row.sourceCommentId !== null,
          });
        }
      }
      // One line per record that points here, however many times it does. Three
      // comments on the same page naming this record is one page in the list,
      // and a page that both embeds it and discusses it reads as a link on the
      // page — the stronger of the two statements.
      const byRecord = new Map<string, (typeof links)[number]>();
      for (const link of links) {
        const seen = byRecord.get(link.entryId);
        if (!seen || (seen.viaComment && !link.viaComment)) byRecord.set(link.entryId, link);
      }
      return { links: [...byRecord.values()] };
    },
  );
}
