import { entrySchema } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentRole,
  currentUserId,
  requireDataCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { logAction, recordEntryHistory } from "../modules/audit";
import { ownRowsOnly, typeAccessDenied } from "../modules/entries/acl";
import { entryTableFor } from "../modules/entries/entryTable";
import { issueRecord } from "../modules/entries/issue";
import { typeConfigOf } from "../modules/entries/labelEntries";
import { scheduleRecompute } from "../modules/entries/recompute";
import { fromStorage } from "../modules/entries/storageEncoding";
import { toWire } from "../modules/entries/wire";
import { triggerWorkflows } from "../modules/workflows/engine";
import { registry } from "../plugins";
import { bus } from "../realtime";

/** B179 — issuing a record. The rule and the numbering are `modules/entries/issue.ts`. */
export default async function issueRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/issue",
    {
      ...requireDataCapability("data.edit"),
      schema: {
        summary: "Issue a record",
        description:
          "Gives the record the next number of its table's series and fixes it: from then on " +
          "only the fields the table leaves open can change, and it cannot be deleted.",
        zodResponse: { 200: entrySchema },
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const { typeId } = z.object({ typeId: z.string().min(1) }).parse(request.query);
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const userId = currentUserId(request);
      const role = currentRole(request);

      // An edit, so an edit's questions.
      const config = await typeConfigOf(db, workspaceId, typeId);
      if (typeAccessDenied(config, role, "write"))
        return reply.code(403).send({ error: "you don't have permission to edit this data type" });
      if (ownRowsOnly(config, role, "write")) {
        const table = entryTableFor(typeId);
        const [row] = await db
          .select({ createdBy: table.createdBy })
          .from(table)
          .where(and(eq(table.workspaceId, workspaceId), eq(table.id, entryId)))
          .limit(1);
        if (row && row.createdBy !== userId)
          return reply.code(403).send({ error: "you can only edit records you created" });
      }

      const result = await issueRecord(db, registry, {
        workspaceId,
        appId,
        typeId,
        entryId,
        userId,
      });
      if (!result.ok) return reply.code(result.code).send({ errors: result.errors });

      const { row, fields, before, number } = result;
      bus.publish({ scope: "entries", action: "updated", workspaceId, appId, typeId, id: entryId });
      triggerWorkflows(
        "entryUpdated",
        { workspaceId, appId, typeId, entryId, data: fromStorage(fields, row.data), depth: 0 },
        connection,
      );
      scheduleRecompute(connection, registry, { workspaceId, appId, typeId, entryId, before });
      recordEntryHistory(db, {
        workspaceId,
        entryId,
        typeId,
        action: "updated",
        data: before,
        changedBy: userId,
      });
      logAction({
        userId,
        workspaceId,
        kind: "entry.issued",
        detail: { appId, typeId, entryId, number },
      });
      return toWire(row, { fields, registry, typeId, role, withI18n: true });
    },
  );
}
