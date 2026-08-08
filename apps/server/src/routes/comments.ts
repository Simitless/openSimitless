import { dataSchema, idSchema } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import { roleAtLeast } from "../auth/roles";
import { currentRole, currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { logAction } from "../modules/audit";
import { commentsOf, entryExists, notifyMentioned } from "../modules/comments";
import { ownRowsOnly, typeAccessDenied } from "../modules/entries/acl";
import { entryTableFor } from "../modules/entries/entryTable";
import { bus } from "../realtime";
import { controlSchema } from "@simitless/core";

const { entryComments, types } = dataSchema;

/**
 * M60 P2 — comments on a record, and therefore on a page.
 *
 * Mounted on the record rather than on the page, because a page *is* a record:
 * one route serves the notebook's comment thread and the CRM's "chased them
 * again on Tuesday" without either knowing about the other.
 *
 * See `modules/comments.ts` for why the boundary is the record's own read
 * access rather than a capability of its own.
 */

const MAX_BODY = 4_000;

const createSchema = z.object({
  typeId: idSchema("type"),
  body: z.string().trim().min(1).max(MAX_BODY),
  /** One level of replies; a reply to a reply attaches to the same parent. */
  parentId: idSchema("comment").optional(),
});

/**
 * Whether this caller may see this record — the whole of the comment
 * permission model.
 *
 * Deliberately re-derived here rather than passed in: the type's ACL and its
 * row-level rule are properties of the record, and a comment route that took
 * somebody's word for them would be a second door into the same house.
 */
async function readableEntry(
  db: Awaited<ReturnType<typeof dataDbForWorkspace>>["db"],
  input: {
    workspaceId: string;
    appId: string;
    typeId: string;
    entryId: string;
    role: string | undefined;
    userId: string;
  },
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const [type] = await db
    .select({ config: types.config, appId: types.appId })
    .from(types)
    .where(and(eq(types.workspaceId, input.workspaceId), eq(types.id, input.typeId)))
    .limit(1);
  if (!type) return { ok: false, status: 404, error: "type not found" };
  // The type must belong to the app in the URL, or an app's access check is
  // bypassed by naming a type from another one.
  if (type.appId !== input.appId) return { ok: false, status: 404, error: "type not found" };
  if (typeAccessDenied(type.config, input.role, "read"))
    return { ok: false, status: 403, error: "you don't have permission to read this data type" };

  const table = entryTableFor(input.typeId);
  const [row] = await db
    .select({ id: table.id, createdBy: table.createdBy })
    .from(table)
    .where(and(eq(table.workspaceId, input.workspaceId), eq(table.id, input.entryId)))
    .limit(1);
  if (!row) return { ok: false, status: 404, error: "entry not found" };
  if (ownRowsOnly(type.config, input.role, "read") && row.createdBy !== input.userId)
    return { ok: false, status: 403, error: "you can only see records you created" };
  return { ok: true };
}

export default async function commentRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  /** One record's thread, with the authors' names resolved for display. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/comments",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const { typeId } = request.query as { typeId?: string };
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });

      const { db } = await dataDbForWorkspace(workspaceId);
      const access = await readableEntry(db, {
        workspaceId,
        appId,
        typeId,
        entryId,
        role: currentRole(request),
        userId: currentUserId(request) ?? "",
      });
      if (!access.ok) return reply.code(access.status).send({ error: access.error });

      const rows = await commentsOf(db, workspaceId, entryId);
      // Names come from the control plane, where accounts live. One query for
      // the whole thread rather than one per comment.
      const authorIds = [...new Set(rows.map((row) => row.authorId).filter(Boolean))] as string[];
      const authors = new Map<string, string>();
      if (authorIds.length > 0) {
        const users = await controlDb
          .select({ id: controlSchema.users.id, name: controlSchema.users.name })
          .from(controlSchema.users);
        for (const user of users) if (authorIds.includes(user.id)) authors.set(user.id, user.name);
      }
      return {
        comments: rows.map((row) => ({
          ...row,
          authorName: row.authorId ? (authors.get(row.authorId) ?? "Somebody") : "Somebody",
        })),
      };
    },
  );

  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/comments",
    // "Can comment, cannot edit": a viewer may say something about a record
    // they can read. See the config's own doc in `auth/session.ts`.
    { schema: { zodBody: createSchema }, config: { viewersMayWrite: true } },
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const body = createSchema.parse(request.body);
      const userId = currentUserId(request);
      const { db } = await dataDbForWorkspace(workspaceId);

      const access = await readableEntry(db, {
        workspaceId,
        appId,
        typeId: body.typeId,
        entryId,
        role: currentRole(request),
        userId: userId ?? "",
      });
      if (!access.ok) return reply.code(access.status).send({ error: access.error });
      if (!(await entryExists(db, workspaceId, body.typeId, entryId)))
        return reply.code(404).send({ error: "entry not found" });

      // A reply attaches to a comment on THIS record. Without the check a
      // parent id from another record would thread a comment onto a
      // conversation its author cannot see.
      let parentId: string | null = null;
      if (body.parentId) {
        const [parent] = await db
          .select({ id: entryComments.id, parentId: entryComments.parentId })
          .from(entryComments)
          .where(
            and(
              eq(entryComments.workspaceId, workspaceId),
              eq(entryComments.entryId, entryId),
              eq(entryComments.id, body.parentId),
            ),
          )
          .limit(1);
        if (!parent) return reply.code(404).send({ error: "the comment replied to is not here" });
        // One level: a reply to a reply joins the same thread rather than
        // starting a staircase.
        parentId = parent.parentId ?? parent.id;
      }

      const [created] = await db
        .insert(entryComments)
        .values({
          workspaceId,
          appId,
          typeId: body.typeId,
          entryId,
          parentId,
          body: body.body,
          authorId: userId,
        })
        .returning();
      if (!created) throw new Error("insert returned no row");

      logAction({
        userId,
        workspaceId,
        kind: "comment.created",
        detail: { appId, typeId: body.typeId, entryId, commentId: created.id },
      });
      bus.publish({
        scope: "comments",
        action: "created",
        workspaceId,
        appId,
        typeId: body.typeId,
        id: entryId,
      });

      // After the write, and never blocking it: the comment is saved whether
      // or not anyone can be told about it.
      const [author] = userId
        ? await controlDb
            .select({ name: controlSchema.users.name })
            .from(controlSchema.users)
            .where(eq(controlSchema.users.id, userId))
            .limit(1)
        : [];
      void notifyMentioned({
        body: body.body,
        authorId: userId,
        authorName: author?.name ?? "Somebody",
        recordLabel: "a record",
        link: `/w/${workspaceId}/a/${appId}/e/${entryId}?typeId=${body.typeId}`,
      });

      return reply.code(201).send(created);
    },
  );

  /** Mark a thread dealt with, or reopen it. The words are kept either way. */
  app.patch(
    "/workspaces/:workspaceId/applications/:appId/comments/:commentId",
    {
      schema: { zodBody: z.object({ resolved: z.boolean() }) },
      // Marking a thread dealt with is thread-keeping, not editing, and it is
      // reversible by the same call — so it belongs to whoever could have
      // written the comment.
      config: { viewersMayWrite: true },
    },
    async (request, reply) => {
      const { workspaceId, commentId } = request.params as {
        workspaceId: string;
        commentId: string;
      };
      const { resolved } = z.object({ resolved: z.boolean() }).parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const userId = currentUserId(request);

      const [comment] = await db
        .select({
          id: entryComments.id,
          typeId: entryComments.typeId,
          entryId: entryComments.entryId,
          appId: entryComments.appId,
        })
        .from(entryComments)
        .where(and(eq(entryComments.workspaceId, workspaceId), eq(entryComments.id, commentId)))
        .limit(1);
      if (!comment) return reply.code(404).send({ error: "comment not found" });
      const access = await readableEntry(db, {
        workspaceId,
        appId: comment.appId,
        typeId: comment.typeId,
        entryId: comment.entryId,
        role: currentRole(request),
        userId: userId ?? "",
      });
      if (!access.ok) return reply.code(access.status).send({ error: access.error });

      const [updated] = await db
        .update(entryComments)
        .set({
          resolvedAt: resolved ? new Date() : null,
          resolvedBy: resolved ? userId : null,
          updatedAt: new Date(),
        })
        .where(and(eq(entryComments.workspaceId, workspaceId), eq(entryComments.id, commentId)))
        .returning();
      return updated;
    },
  );

  /** Your own words, or an admin's judgement. */
  app.delete(
    "/workspaces/:workspaceId/applications/:appId/comments/:commentId",
    // A viewer reaches this route only for a comment they wrote: the
    // author-or-admin check below is what bounds it, and taking back your own
    // words is part of being able to say them.
    { config: { viewersMayWrite: true } },
    async (request, reply) => {
      const { workspaceId, commentId } = request.params as {
        workspaceId: string;
        commentId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const userId = currentUserId(request);

      const [comment] = await db
        .select({ id: entryComments.id, authorId: entryComments.authorId })
        .from(entryComments)
        .where(and(eq(entryComments.workspaceId, workspaceId), eq(entryComments.id, commentId)))
        .limit(1);
      if (!comment) return reply.code(404).send({ error: "comment not found" });
      if (comment.authorId !== userId && !roleAtLeast(currentRole(request), "admin"))
        return reply.code(403).send({ error: "you can only delete your own comments" });

      // Replies go with the comment they answer: a thread whose opening is
      // gone reads as a conversation with a hole in it.
      await db
        .delete(entryComments)
        .where(
          and(eq(entryComments.workspaceId, workspaceId), eq(entryComments.parentId, commentId)),
        );
      await db
        .delete(entryComments)
        .where(and(eq(entryComments.workspaceId, workspaceId), eq(entryComments.id, commentId)));
      logAction({ userId, workspaceId, kind: "comment.deleted", detail: { commentId } });
      return reply.code(204).send();
    },
  );
}
