import { dataSchema, isEntryHoldingKind, type StoredData } from "@simitless/core";
import { findEmbedTargets } from "@simitless/plugin-sdk";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import type { DataDb } from "../db/routing";
import { entryTableFor } from "./entries/entryTable";
import { mentionsIn } from "./mentions";

const { entryLinks, types } = dataSchema;

/**
 * M60 P2 — backlinks: what points at this record.
 *
 * ## Two things are called a backlink, and this is the other one
 *
 * The platform already answers "what points here?" for **relations**: a
 * relation field's value names a record, and `/entries/:id/backlinks` walks the
 * relation fields that target this table (it is also what the `backlinks()`
 * formula aggregates). That is *data* — a column somebody designed, holding an
 * id.
 *
 * This module is the other sense: a **reference somebody wrote**. An embed in a
 * page body, a record `@`-mentioned in a comment. Nothing in the schema
 * declares it, no field holds it, and it can point anywhere in the app. It is
 * served as "linked from" rather than "referenced by" precisely so the two are
 * never mistaken for one another.
 *
 * ## Why an index and not a search
 *
 * A reference is one-directional. A page body holding
 * `<div data-embed="record" data-embed-id="rec_…">` knows where it points; the
 * record it points at knows nothing at all, and asking "what links here?"
 * without an index means scanning every table in the app for the id — one
 * sequential scan per type since M61 gave each of them their own. So the answer
 * is written down at the moment the reference is written, which is the only
 * moment anybody already knows it.
 *
 * ## Derived, never authoritative
 *
 * Every row restates something stored elsewhere: an embed in a body, a mention
 * in a comment. That is the same relation `entries_history` has to a record and
 * the orphan marks have to uploaded files, and it buys the same tolerance — a
 * row lost to a failed write costs a backlink, not data, and
 * `rebuildEntryLinks` recomputes an app's index from the bodies that are the
 * truth. Indexing is therefore allowed to fail loudly in the log and quietly to
 * the caller: no save is worth losing because its backlink did not land.
 *
 * ## Two kinds of pointing
 *
 * "The runbook links here" and "somebody mentioned this in a comment on the
 * runbook" are different sentences, and only the first is a link *on* a page.
 * Both are stored, distinguished by `sourceCommentId`, and the reader is told
 * which it is looking at.
 */

/** One record pointing at another. */
export interface Reference {
  entryId: string;
  typeId: string;
}

/**
 * The records a stored body points at.
 *
 * Scans every string in the record's data rather than looking up which fields
 * are richtext. A field list would mean a query on a path that is already doing
 * one write, and it would buy nothing: an embed is only ever written by the
 * editor into a richtext body, and a `text` field somebody has managed to fill
 * with a structurally valid embed div is a reference by any reasonable reading
 * of what they typed.
 *
 * Nested values are walked too — a `subtable`-shaped value is an array of
 * objects, and prose inside one is still prose.
 */
export function referencesInData(data: StoredData): Reference[] {
  const found: Reference[] = [];
  const walk = (value: unknown, depth: number) => {
    if (depth > 4) return;
    if (typeof value === "string") {
      // The cheap test first: bodies are large and almost none of them contain
      // an embed, so the regex walk should not run on every string in a record.
      if (!value.includes("data-embed")) return;
      for (const target of findEmbedTargets(value))
        if (target.kind === "record" && target.typeId)
          found.push({ entryId: target.id, typeId: target.typeId });
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
      return;
    }
    if (value && typeof value === "object")
      for (const item of Object.values(value)) walk(item, depth + 1);
  };
  walk(data, 0);
  return dedupe(found);
}

/** The records a comment's `@`-mentions point at. */
export function referencesInComment(body: string): Reference[] {
  const found: Reference[] = [];
  // `typeId` is optional on the shared shape but never absent on an `entry`
  // mention — the parser refuses a two-part entry token outright.
  for (const mention of mentionsIn(body))
    if (mention.kind === "entry" && mention.typeId)
      found.push({ entryId: mention.id, typeId: mention.typeId });
  return dedupe(found);
}

/**
 * One entry per target, however many times a body names it.
 *
 * A page that embeds the same record three times links to it once: "linked
 * from" is a list of pages, and the same page three times is a worse answer
 * than the same page once.
 */
function dedupe(references: Reference[]): Reference[] {
  const seen = new Map<string, Reference>();
  for (const reference of references) seen.set(reference.entryId, reference);
  return [...seen.values()];
}

interface SourceKey {
  workspaceId: string;
  appId: string;
  entryId: string;
  typeId: string;
  /** Present when the source is a comment on `entryId` rather than its body. */
  commentId?: string;
}

/**
 * Replace everything one source says it points at.
 *
 * Delete-then-insert rather than a diff: a body is rewritten wholesale on every
 * save, the row count per source is single digits, and a diff would be a second
 * thing to get wrong for no measurable gain.
 *
 * Awaited by its callers but never throwing — see the module note. A write path
 * that loses its index entry has still saved the record.
 */
export async function indexLinks(
  db: DataDb,
  source: SourceKey,
  references: Reference[],
): Promise<void> {
  try {
    await db.delete(entryLinks).where(sourceMatch(source));
    if (references.length === 0) return;
    await db.insert(entryLinks).values(
      references.map((reference) => ({
        workspaceId: source.workspaceId,
        appId: source.appId,
        sourceEntryId: source.entryId,
        sourceTypeId: source.typeId,
        sourceCommentId: source.commentId ?? null,
        targetEntryId: reference.entryId,
        targetTypeId: reference.typeId,
      })),
    );
  } catch (error) {
    console.error("[backlinks] indexing a source failed:", error);
  }
}

function sourceMatch(source: SourceKey) {
  return source.commentId
    ? and(
        eq(entryLinks.workspaceId, source.workspaceId),
        eq(entryLinks.sourceCommentId, source.commentId),
      )
    : and(
        eq(entryLinks.workspaceId, source.workspaceId),
        eq(entryLinks.sourceEntryId, source.entryId),
        // A body's rows have no comment id. Without this the first save of a
        // record would wipe the mentions made in comments *on* it, which are a
        // different source that happens to share a `source_entry_id`.
        isNull(entryLinks.sourceCommentId),
      );
}

/**
 * Forget a deleted record: both what it pointed at and what pointed at it.
 *
 * The first is obvious. The second matters because a backlink list is read
 * through the *target*, so a row left behind for a deleted target is invisible
 * rather than wrong — but the same delete is one statement, and an index that
 * only ever grows is a slow leak on a table nobody looks at.
 */
export async function forgetEntryLinks(
  db: DataDb,
  workspaceId: string,
  entryIds: string[],
): Promise<void> {
  if (entryIds.length === 0) return;
  try {
    await db
      .delete(entryLinks)
      .where(
        and(
          eq(entryLinks.workspaceId, workspaceId),
          or(
            inArray(entryLinks.sourceEntryId, entryIds),
            inArray(entryLinks.targetEntryId, entryIds),
          ),
        ),
      );
  } catch (error) {
    console.error("[backlinks] forgetting a record failed:", error);
  }
}

/** Forget deleted comments' mentions. */
export async function forgetCommentLinks(
  db: DataDb,
  workspaceId: string,
  commentIds: string[],
): Promise<void> {
  if (commentIds.length === 0) return;
  try {
    await db
      .delete(entryLinks)
      .where(
        and(
          eq(entryLinks.workspaceId, workspaceId),
          inArray(entryLinks.sourceCommentId, commentIds),
        ),
      );
  } catch (error) {
    console.error("[backlinks] forgetting a comment failed:", error);
  }
}

/**
 * Recompute one app's body references from the bodies themselves.
 *
 * The repair for the index being derived. A backup restore inserts whole
 * tables' worth of records straight into their tables — bodies, embeds and all
 * — and a bulk insert is not an authoring route, so nothing indexed them. It
 * calls this once at the end rather than being taught about backlinks row by
 * row, and it is also what you would run by hand if an index were ever
 * suspected of being wrong.
 *
 * The other bulk writers need it and do not have it: a CSV import and a
 * connector sync produce cell values, not authored prose, and rescanning the
 * whole app after every sync would cost far more than the embed nobody put in a
 * spreadsheet. An app definition (import, marketplace install, template) carries
 * no records at all.
 *
 * Only body sources are rebuilt. A comment's mentions are not recomputable from
 * the records, and comments arrive through exactly one route.
 */
export async function rebuildEntryLinks(
  db: DataDb,
  workspaceId: string,
  appId: string,
): Promise<void> {
  try {
    const typeRows = await db
      .select({ id: types.id, kind: types.kind })
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
    await db
      .delete(entryLinks)
      .where(
        and(
          eq(entryLinks.workspaceId, workspaceId),
          eq(entryLinks.appId, appId),
          isNull(entryLinks.sourceCommentId),
        ),
      );
    for (const type of typeRows) {
      if (!isEntryHoldingKind(type.kind)) continue;
      const table = entryTableFor(type.id);
      const rows = await db
        .select({ id: table.id, data: table.data })
        .from(table)
        .where(and(eq(table.workspaceId, workspaceId), eq(table.appId, appId)));
      const values = rows.flatMap((row) =>
        referencesInData(row.data).map((reference) => ({
          workspaceId,
          appId,
          sourceEntryId: row.id,
          sourceTypeId: type.id,
          sourceCommentId: null,
          targetEntryId: reference.entryId,
          targetTypeId: reference.typeId,
        })),
      );
      // In batches: an app being installed can carry thousands of records, and
      // one insert with thousands of value tuples is a statement Postgres has
      // to plan as one.
      for (let at = 0; at < values.length; at += 500)
        await db.insert(entryLinks).values(values.slice(at, at + 500));
    }
  } catch (error) {
    console.error("[backlinks] rebuilding an app's index failed:", error);
  }
}

export interface BacklinkRow {
  sourceEntryId: string;
  sourceTypeId: string;
  sourceCommentId: string | null;
}

/**
 * Everything pointing at one record, newest first.
 *
 * Capped: a record embedded by ten thousand pages is a template, and a panel
 * that tried to list them all would be a slow page rather than a useful answer.
 */
export async function backlinksOf(
  db: DataDb,
  workspaceId: string,
  targetEntryId: string,
  limit = 100,
): Promise<BacklinkRow[]> {
  return db
    .select({
      sourceEntryId: entryLinks.sourceEntryId,
      sourceTypeId: entryLinks.sourceTypeId,
      sourceCommentId: entryLinks.sourceCommentId,
    })
    .from(entryLinks)
    .where(
      and(eq(entryLinks.workspaceId, workspaceId), eq(entryLinks.targetEntryId, targetEntryId)),
    )
    .orderBy(desc(entryLinks.createdAt))
    .limit(limit);
}
