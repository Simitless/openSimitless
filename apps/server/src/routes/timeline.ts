import { dataSchema, OBJECT_KIND } from "@simitless/core";
import { and, desc, eq, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import { requireAppAccess } from "../auth/appAccess";
import { currentRole, currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { authorNames } from "../modules/authorNames";
import { hiddenFieldIds } from "../modules/entries/acl";
import { displayValueOf, RELATION_KINDS } from "../modules/entries/display";
import { entryTableFor } from "../modules/entries/entryTable";
import { readAccessOfType } from "../modules/entries/read";
import { readableEntry } from "../modules/entries/recordAccess";
import { fromStorage, storageKeyOf } from "../modules/entries/storageEncoding";
import {
  changesBetween,
  datedBy,
  mergePage,
  parseCursor,
  TIMELINE_KINDS,
  type TimelineChange,
  type TimelineKind,
} from "../modules/entries/timeline";
import type { FieldRow } from "../modules/entries/validate";
import { resolveScopeZone } from "../modules/requestZone";
import { registry } from "../plugins";

const { entriesHistory, entryComments, entryEmails, types } = dataSchema;

const PAGE = 30;

type Author = { kind: string; label: string };
type Item = { at: string; id: string } & (
  | { kind: "change"; action: string; by: Author; changes: TimelineChange[] }
  | { kind: "comment"; by: Author; body: string }
  | {
      kind: "email";
      by: Author;
      status: string;
      /** Null when the message may quote a field this reader cannot see. */
      message: {
        to: string;
        subject: string;
        body: string;
        files: string[];
        error: string | null;
      } | null;
    }
  | {
      kind: "related";
      typeId: string;
      tableName: string;
      label: string;
      /** The date is a day and not a moment: shown in no time zone. */
      dayOnly: boolean;
    }
);

/**
 * B168 — everything that happened around a record, newest first: its changes,
 * what was said about it, the emails it was part of, and the records that point
 * at it or sit under it.
 *
 * Each source is read for one page and merged. Merging in the database would be
 * one statement over tables whose number is the app's, and every one of them
 * carries its own access rules; asked one at a time, each goes through the same
 * code its own screen does.
 */
export default async function timelineRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/timeline",
    {
      schema: {
        summary: "Everything that happened around a record, newest first",
        description:
          "Needs `typeId`. `kinds` narrows it (comma-separated: change, comment, email, related); " +
          "`before` takes the previous page's `next`.",
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const query = request.query as { typeId?: string; kinds?: string; before?: string };
      const { typeId } = query;
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      const reader = { role: currentRole(request), userId: currentUserId(request) };
      const readable = await readableEntry(db, { workspaceId, appId, typeId, entryId, ...reader });
      if (!readable.ok) return reply.code(readable.status).send({ error: readable.error });

      const asked = new Set(query.kinds?.split(",").filter(Boolean) ?? TIMELINE_KINDS);
      const wants = (kind: TimelineKind) => asked.has(kind);
      const cursor = parseCursor(query.before);
      const access = await readAccessOfType(db, workspaceId, typeId, reader);
      const zone = await resolveScopeZone(workspaceId);

      /**
       * One source's page. Milliseconds and the "C" order, because the cursor
       * and the merge are JavaScript's: a row at .123456 compared with a
       * cursor of .123 would be on neither page.
       */
      const paged = (at: SQL | PgColumn, id: PgColumn) => {
        const time = sql`date_trunc('milliseconds', ${at})`;
        const key = sql`${id} COLLATE "C"`;
        return {
          before: cursor
            ? sql`(${time}, ${key}) < (${cursor.at}::timestamptz, ${cursor.id} COLLATE "C")`
            : undefined,
          order: [desc(time), desc(key)] as const,
        };
      };

      const table = entryTableFor(typeId);
      const [record] = await db
        .select()
        .from(table)
        .where(and(eq(table.workspaceId, workspaceId), eq(table.id, entryId)))
        .limit(1);
      if (!record) return reply.code(404).send({ error: "entry not found" });

      // ---- what each source holds ------------------------------------------
      const ofEntry = and(
        eq(entriesHistory.workspaceId, workspaceId),
        eq(entriesHistory.typeId, typeId),
        eq(entriesHistory.entryId, entryId),
      );
      const historyPage = paged(entriesHistory.changedAt, entriesHistory.id);
      const history = wants("change")
        ? await db
            .select()
            .from(entriesHistory)
            .where(and(ofEntry, historyPage.before))
            .orderBy(...historyPage.order)
            .limit(PAGE + 1)
        : [];
      const commentPage = paged(entryComments.createdAt, entryComments.id);
      const comments = wants("comment")
        ? await db
            .select()
            .from(entryComments)
            .where(
              and(
                eq(entryComments.workspaceId, workspaceId),
                eq(entryComments.entryId, entryId),
                commentPage.before,
              ),
            )
            .orderBy(...commentPage.order)
            .limit(PAGE + 1)
        : [];
      const emailPage = paged(entryEmails.at, entryEmails.id);
      const emails = wants("email")
        ? await db
            .select()
            .from(entryEmails)
            .where(
              and(
                eq(entryEmails.workspaceId, workspaceId),
                eq(entryEmails.entryId, entryId),
                emailPage.before,
              ),
            )
            .orderBy(...emailPage.order)
            .limit(PAGE + 1)
        : [];

      const authorOf = await authorNames(db, workspaceId, [
        record.createdBy,
        ...history.map((row) => row.changedBy),
        ...comments.map((row) => row.authorId),
        ...emails.map((row) => row.sentBy),
      ]);

      // ---- changes ---------------------------------------------------------
      // A history row holds the record as it was BEFORE its change, so what a
      // change made of it is in the row after it, or in the record itself.
      const changes: Item[] = [];
      if (history[0]) {
        const [newer] = await db
          .select({ data: entriesHistory.data })
          .from(entriesHistory)
          .where(
            and(
              ofEntry,
              sql`(${entriesHistory.changedAt}, ${entriesHistory.id} COLLATE "C") > (
                SELECT changed_at, id COLLATE "C" FROM entries_history WHERE id = ${history[0].id})`,
            ),
          )
          .orderBy(entriesHistory.changedAt, sql`${entriesHistory.id} COLLATE "C"`)
          .limit(1);
        const visible = access.fields.filter((field) => access.canRead(field.id));
        let after = fromStorage(access.fields, newer?.data ?? record.data);
        for (const row of history) {
          const before = fromStorage(access.fields, row.data);
          changes.push({
            kind: "change",
            at: row.changedAt.toISOString(),
            id: row.id,
            action: row.action,
            by: authorOf(row.changedBy),
            changes:
              row.action === "created"
                ? []
                : changesBetween(visible, before, after, registry, zone),
          });
          after = before;
        }
      }
      // An imported record, and one older than the trail, has no row for its
      // own beginning.
      if (wants("change")) {
        const [born] = await db
          .select({ id: entriesHistory.id })
          .from(entriesHistory)
          .where(and(ofEntry, eq(entriesHistory.action, "created")))
          .limit(1);
        const at = record.createdAt.toISOString();
        const isBefore = !cursor || at < cursor.at || (at === cursor.at && record.id < cursor.id);
        if (!born && isBefore)
          changes.push({
            kind: "change",
            at,
            id: record.id,
            action: "created",
            by: authorOf(record.createdBy),
            changes: [],
          });
      }

      // ---- related records -------------------------------------------------
      const related: Item[][] = [];
      if (wants("related")) {
        const nodes = await db
          .select({
            id: types.id,
            kind: types.kind,
            name: types.name,
            parentId: types.parentId,
            config: types.config,
            storageKey: types.storageKey,
          })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
        // Grouped by table: a record that points here twice, or that points
        // here and sits here, is one event.
        const pointing = new Map<string, FieldRow[]>();
        for (const node of nodes) {
          if (node.kind === OBJECT_KIND && node.parentId === typeId && !pointing.has(node.id))
            pointing.set(node.id, []);
          const target = (node.config as { targetTypeId?: unknown } | null)?.targetTypeId;
          if (!node.parentId || !RELATION_KINDS.has(node.kind) || target !== typeId) continue;
          pointing.set(node.parentId, [...(pointing.get(node.parentId) ?? []), node as FieldRow]);
        }
        for (const [sourceId, relations] of pointing) {
          const source = nodes.find((node) => node.id === sourceId);
          if (!source) continue;
          const rules = await readAccessOfType(db, workspaceId, sourceId, reader);
          if (rules.denied) continue;
          const dated = datedBy(source.config, rules.fields);
          if (dated === "never") continue;
          const rows = entryTableFor(sourceId);
          const matches = relations
            .filter((field) => rules.canRead(field.id))
            .map((field) =>
              field.kind === "multiselect"
                ? sql`${rows.data}->${storageKeyOf(field)} @> ${JSON.stringify([entryId])}::jsonb`
                : sql`${rows.data}->>${storageKeyOf(field)} = ${entryId}`,
            );
          if (source.parentId === typeId) matches.push(eq(rows.parentId, entryId));
          if (matches.length === 0) continue;
          // A date this reader may not see does not place the record either.
          const field = dated !== "added" && rules.canRead(dated.id) ? dated : null;
          const raw = field
            ? field.kind === "startend"
              ? sql`${rows.data}->${storageKeyOf(field)}->>'start'`
              : sql`${rows.data}->>${storageKeyOf(field)}`
            : null;
          const at = raw
            ? sql`CASE
                WHEN ${raw} ~ '^\\d{4}-\\d{2}-\\d{2}T' THEN (${raw})::timestamptz
                WHEN ${raw} ~ '^\\d{4}-\\d{2}-\\d{2}$' THEN (${raw} || 'T00:00:00Z')::timestamptz
                ELSE ${rows.createdAt} END`
            : sql`${rows.createdAt}`;
          const page = paged(at, rows.id);
          const found = await db
            .select({
              id: rows.id,
              data: rows.data,
              at: sql<string>`to_char(${at} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
              dayOnly: raw
                ? sql<boolean>`coalesce(${raw} ~ '^\\d{4}-\\d{2}-\\d{2}$', false)`
                : sql<boolean>`false`,
            })
            .from(rows)
            .where(
              and(
                eq(rows.workspaceId, workspaceId),
                eq(rows.appId, appId),
                ...rules.rowConditions,
                or(...matches),
                page.before,
              ),
            )
            .orderBy(...page.order)
            .limit(PAGE + 1);
          related.push(
            found.map((row) => ({
              kind: "related",
              at: row.at,
              id: row.id,
              typeId: sourceId,
              tableName: source.name,
              label: displayValueOf(
                rules.fields,
                rules.scrub(fromStorage(rules.fields, row.data)),
                registry,
                row.id,
                zone,
                (source.config ?? undefined) as Record<string, unknown> | undefined,
              ),
              dayOnly: row.dayOnly,
            })),
          );
        }
      }

      // An email was filled from the record as its SENDER saw it. Somebody a
      // field is hidden from may not read it there instead.
      const seesAll = hiddenFieldIds(access.fields, reader.role).size === 0;
      return mergePage<Item>(
        [
          changes,
          comments.map((row) => ({
            kind: "comment",
            at: row.createdAt.toISOString(),
            id: row.id,
            by: authorOf(row.authorId),
            body: row.body,
          })),
          emails.map((row) => ({
            kind: "email",
            at: row.at.toISOString(),
            id: row.id,
            by: authorOf(row.sentBy),
            status: row.status,
            message:
              seesAll || row.sentBy === reader.userId
                ? {
                    to: row.recipient,
                    subject: row.subject,
                    body: row.body,
                    files: row.files,
                    error: row.error,
                  }
                : null,
          })),
          ...related,
        ],
        PAGE,
      );
    },
  );
}
