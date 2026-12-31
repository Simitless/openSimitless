import { dataSchema } from "@simitless/core";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { DataDb } from "../db/routing";
import { entryTableFor } from "./entries/entryTable";
import { forgetEntryEmails } from "./entryEmails";
import { mentionedUserIds, mentionsToText } from "./mentions";
import { notifyUser } from "./notify";

const { entryComments } = dataSchema;

/**
 * M60 P2 — comments on a record.
 *
 * ## Who may say something
 *
 * Reading a record's comments needs exactly what reading the record needs, and
 * so does writing one. The boundary is the record's own read access — its type
 * ACL and its row-level rule, checked by the route before anything here runs —
 * and there is no separate capability to forget to grant.
 *
 * That is deliberately weaker than the rule for *editing* the record. A member
 * who may read a table whose `acl.write` is admin-only can still say "this
 * price looks wrong", which is the whole point of a comment: somebody who could
 * edit it would have fixed it instead.
 *
 * It is weaker than the workspace's read-only role too, and that is the point.
 * A `viewer` may comment — Notion-style "can comment, cannot edit" — because
 * read-only is about the app's data rather than about having a voice, and the
 * people given that role (reviewers, clients, stakeholders) are exactly the
 * people whose remarks the record is waiting for. The comment routes declare
 * `config: { viewersMayWrite: true }`, which is the only thing that lifts
 * `requireWorkspaceMember`'s refusal; nothing else about the role moves, so a
 * viewer still cannot touch a record, a schema, or a setting.
 *
 * Deleting is narrower, because deletion destroys someone else's words: your
 * own comment, or an admin's judgement. Resolving is not deletion — the comment
 * stays and the thread is marked dealt with — so it is open to anyone who could
 * have written it.
 *
 * ## What a comment is not
 *
 * Not a record in a sub-table, which is where legacy's discussion view keeps
 * its messages. A comment is metadata *about* a record rather than data
 * belonging to the app: it must not appear in the schema designer, count
 * against the workspace's record quota, or turn up in an export of the table.
 */

export interface CommentRow {
  id: string;
  parentId: string | null;
  body: string;
  authorId: string | null;
  resolvedAt: Date | null;
  resolvedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** One record's thread, oldest first — the order a conversation is read in. */
export async function commentsOf(
  db: DataDb,
  workspaceId: string,
  entryId: string,
): Promise<CommentRow[]> {
  return db
    .select({
      id: entryComments.id,
      parentId: entryComments.parentId,
      body: entryComments.body,
      authorId: entryComments.authorId,
      resolvedAt: entryComments.resolvedAt,
      resolvedBy: entryComments.resolvedBy,
      createdAt: entryComments.createdAt,
      updatedAt: entryComments.updatedAt,
    })
    .from(entryComments)
    .where(and(eq(entryComments.workspaceId, workspaceId), eq(entryComments.entryId, entryId)))
    .orderBy(asc(entryComments.createdAt));
}

/**
 * Does this record exist, and is it in the table the caller named?
 *
 * Asked before a comment is written rather than trusted from the request: the
 * entry id and the type id both arrive from the client, and a comment attached
 * to a record that does not exist is invisible for ever — it would be read back
 * by nobody, because every read starts from a record.
 */
export async function entryExists(
  db: DataDb,
  workspaceId: string,
  typeId: string,
  entryId: string,
): Promise<boolean> {
  const table = entryTableFor(typeId);
  const [row] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.workspaceId, workspaceId), eq(table.id, entryId)))
    .limit(1);
  return row !== undefined;
}

/**
 * Delete the threads of records that are gone.
 *
 * A comment is only ever read through its record, so one left behind by a
 * delete is invisible rather than wrong — which is exactly why it would never
 * be noticed. It is also somebody's words about somebody's data, sitting in a
 * table after the thing it was about was deleted, and "delete this record" has
 * to mean it.
 *
 * Safe to do at once rather than on a grace period like the orphaned files: a
 * deleted record cannot be restored (the rollback route needs the row to still
 * exist), so there is nothing left for the thread to come back to.
 *
 * The emails kept about it (B168) are the same case and go here too, so that a
 * route that deletes records has one thing to remember.
 */
export async function forgetComments(
  db: DataDb,
  workspaceId: string,
  entryIds: string[],
): Promise<void> {
  if (entryIds.length === 0) return;
  await forgetEntryEmails(db, workspaceId, entryIds);
  await db
    .delete(entryComments)
    .where(
      and(eq(entryComments.workspaceId, workspaceId), inArray(entryComments.entryId, entryIds)),
    );
}

/**
 * Tell the people a comment named.
 *
 * Never the author, however they wrote it: mentioning yourself is a way of
 * writing, not a way of asking. Failures are logged and swallowed like every
 * other notification — a comment that saved must not fail because a mailbox
 * was briefly unreachable.
 *
 * The notification carries the body as *text*, mentions flattened to their
 * labels, because a bell item showing `@[Ada](user:usr_01…)` is worse than
 * useless.
 */
export async function notifyMentioned(input: {
  body: string;
  authorId: string | null;
  authorName: string;
  recordLabel: string;
  link: string;
}): Promise<void> {
  const recipients = mentionedUserIds(input.body).filter((id) => id !== input.authorId);
  const text = mentionsToText(input.body);
  await Promise.all(
    recipients.map((userId) =>
      notifyUser({
        userId,
        kind: "mention",
        title: `${input.authorName} mentioned you on ${input.recordLabel}`,
        body: text.length > 400 ? `${text.slice(0, 400)}…` : text,
        link: input.link,
        fromUserId: input.authorId ?? undefined,
      }).catch((error) => console.error("[comments] notifying a mention failed:", error)),
    ),
  );
}
