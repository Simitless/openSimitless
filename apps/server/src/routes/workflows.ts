import { createWorkflowSchema, dataSchema, updateWorkflowSchema } from "@simitless/core";
import { and, asc, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentRole,
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { appLockGuard } from "../modules/appLock";
import { recordConfigHistory } from "../modules/configHistory";
import { entryTableFor } from "../modules/entries/entryTable";
import { readAccessOfType } from "../modules/entries/read";
import { fromStorage } from "../modules/entries/storageEncoding";
import { eachOf, isRunning, planEach, runForEach } from "../modules/workflows/each";
import { fieldsOfType, runWorkflow } from "../modules/workflows/engine";
import { unsupportedKind } from "../modules/workflows/kinds";
import { bus } from "../realtime";

const { workflows } = dataSchema;

const runBodySchema = z.object({
  entryId: z.string().optional(),
  /** The record's table — required with `entryId`, per DESIGN-STORAGE.md §10 Q3. */
  typeId: z.string().optional(),
});

/**
 * Authoring an automation is an admin capability — `ROLE_CAPABILITIES` says
 * so, the custom-roles UI offers it, and no route enforced it, so the floor
 * was in the catalogue only. It matters more here than for most config: a
 * workflow runs with the automation's authority, not the author's, so
 * "who may write one" is really "who may act as the system".
 *
 * `/run` is deliberately not gated with it. Running an automation somebody
 * else authored is a use of the app, not a change to it — the button on a
 * record. What that route needed instead was a READ check on the record it
 * loads, which it now has.
 */
const requireWorkflowEdit = { preHandler: requireCapability("workflow.edit") };

export default async function workflowRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook("preHandler", appLockGuard("config", { except: ["/run"] }));

  /**
   * This app's webhook traffic — outbound calls from workflow actions AND
   * inbound deliveries — newest first.
   *
   * The log existed but only a *platform* admin could read it, which left the
   * person who actually configured the integration unable to see why it was
   * failing. A refused destination (R2 SSRF guard) shows up here with no
   * status and the reason, which is the difference between "my webhook is
   * broken" and "my webhook points somewhere it may not go".
   */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/webhook-logs",
    { schema: { summary: "Recent webhook calls for this app (outbound and inbound)" } },
    async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      return db
        .select()
        .from(dataSchema.webhooksLog)
        .where(
          and(
            eq(dataSchema.webhooksLog.workspaceId, workspaceId),
            eq(dataSchema.webhooksLog.appId, appId),
          ),
        )
        .orderBy(desc(dataSchema.webhooksLog.at))
        .limit(100);
    },
  );

  app.get("/workspaces/:workspaceId/applications/:appId/workflows", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return db
      .select()
      .from(workflows)
      .where(and(eq(workflows.workspaceId, workspaceId), eq(workflows.appId, appId)))
      .orderBy(asc(workflows.createdAt));
  });

  app.post(
    "/workspaces/:workspaceId/applications/:appId/workflows",
    { ...requireWorkflowEdit, schema: { zodBody: createWorkflowSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = createWorkflowSchema.parse(request.body);
      const unsupported = unsupportedKind(body);
      if (unsupported) return reply.code(400).send({ error: unsupported });
      const { db } = await dataDbForWorkspace(workspaceId);
      const [workflow] = await db
        .insert(workflows)
        .values({ workspaceId, appId, ...body, createdBy: currentUserId(request) })
        .returning();
      if (!workflow) throw new Error("insert returned no row");
      bus.publish({ scope: "workflows", action: "created", workspaceId, appId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "workflow.created",
        changedBy: currentUserId(request),
      });
      return reply.code(201).send(workflow);
    },
  );

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/workflows/:workflowId",
    { ...requireWorkflowEdit, schema: { zodBody: updateWorkflowSchema } },
    async (request, reply) => {
      const { workspaceId, appId, workflowId } = request.params as {
        workspaceId: string;
        appId: string;
        workflowId: string;
      };
      const body = updateWorkflowSchema.parse(request.body);
      const unsupported = unsupportedKind(body);
      if (unsupported) return reply.code(400).send({ error: unsupported });
      const { db } = await dataDbForWorkspace(workspaceId);
      const [updated] = await db
        .update(workflows)
        .set({ ...body, updatedBy: currentUserId(request), updatedAt: new Date() })
        .where(
          and(
            eq(workflows.workspaceId, workspaceId),
            eq(workflows.appId, appId),
            eq(workflows.id, workflowId),
          ),
        )
        .returning();
      if (!updated) return reply.code(404).send({ error: "workflow not found" });
      bus.publish({ scope: "workflows", action: "updated", workspaceId, appId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "workflow.updated",
        changedBy: currentUserId(request),
      });
      return updated;
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/workflows/:workflowId",
    requireWorkflowEdit,
    async (request, reply) => {
      const { workspaceId, appId, workflowId } = request.params as {
        workspaceId: string;
        appId: string;
        workflowId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const deleted = await db
        .delete(workflows)
        .where(
          and(
            eq(workflows.workspaceId, workspaceId),
            eq(workflows.appId, appId),
            eq(workflows.id, workflowId),
          ),
        )
        .returning({ id: workflows.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "workflow not found" });
      bus.publish({ scope: "workflows", action: "deleted", workspaceId, appId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "workflow.deleted",
        changedBy: currentUserId(request),
      });
      return reply.code(204).send();
    },
  );

  /** Manual trigger (legacy wf_trigger_name_manual), optionally with a context entry. */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/workflows/:workflowId/run",
    {
      schema: {
        summary: "Run a workflow now",
        description:
          "Runs the workflow outside its trigger. Pass `entryId` to run it against one record. " +
          "A workflow whose trigger carries `each` runs once per matching record you may read, in " +
          "the background; the answer says how many it was started for.",
        zodBody: runBodySchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, workflowId } = request.params as {
        workspaceId: string;
        appId: string;
        workflowId: string;
      };
      const { entryId, typeId } = runBodySchema.parse(request.body ?? {});
      const connection = await dataDbForWorkspace(workspaceId);
      const [workflow] = await connection.db
        .select()
        .from(workflows)
        .where(
          and(
            eq(workflows.workspaceId, workspaceId),
            eq(workflows.appId, appId),
            eq(workflows.id, workflowId),
          ),
        )
        .limit(1);
      if (!workflow) return reply.code(404).send({ error: "workflow not found" });

      let context = {
        workspaceId,
        appId,
        typeId: "",
        entryId,
        data: {} as Record<string, unknown>,
        depth: 1, // manual runs also don't cascade
      };
      if (entryId) {
        // A manual run against a record needs the record's table, which the
        // client — looking at that table — sends alongside the id.
        if (!typeId) return reply.code(400).send({ error: "typeId is required with entryId" });

        /**
         * The record has to be one this caller may read.
         *
         * A run loads the record's full data into the workflow context, and a
         * step can email it, POST it to a webhook, or write it into another
         * table — so "run this against that row" is a read of that row with
         * extra steps. The field scrub is deliberately NOT applied: the
         * automation acts with the system's authority and its templates have
         * always seen whole records. What must hold is that the person asking
         * may see this record at all.
         */
        const access = await readAccessOfType(connection.db, workspaceId, typeId, {
          role: currentRole(request),
          userId: currentUserId(request),
        });
        if (access.denied)
          return reply.code(403).send({ error: "you don't have access to this data type" });
        const entryTable = entryTableFor(typeId);
        const [entry] = await connection.db
          .select()
          .from(entryTable)
          .where(
            and(
              eq(entryTable.workspaceId, workspaceId),
              eq(entryTable.id, entryId),
              ...access.rowConditions,
            ),
          )
          .limit(1);
        if (!entry) return reply.code(404).send({ error: "entry not found" });
        const entryFields = await fieldsOfType(connection.db, workspaceId, typeId);
        context = {
          ...context,
          typeId,
          data: fromStorage(entryFields, entry.data),
        };
      }

      const row = workflow as unknown as Parameters<typeof runWorkflow>[0];
      // B164 — a named record is the more specific answer to "which one?".
      if (!entryId && eachOf(row.trigger)) {
        // As for one record, above: the run is a read of every record it takes
        // on, so it takes on the ones this person may see.
        const access = await readAccessOfType(
          connection.db,
          workspaceId,
          row.trigger.typeId ?? "",
          { role: currentRole(request), userId: currentUserId(request) },
        );
        if (access.denied)
          return reply.code(403).send({ error: "you don't have access to this data type" });
        const plan = await planEach(row, context, connection, access.rowConditions);
        if ("error" in plan)
          return reply.code(400).send({ error: `this workflow's record filter: ${plan.error}` });
        if (isRunning(row.id))
          return reply.code(409).send({ error: "its last run is still going through its records" });
        void runForEach(row, context, connection, plan);
        return { ran: true, records: plan.ids.length, truncated: plan.truncated };
      }
      await runWorkflow(row, context, connection);
      return { ran: true };
    },
  );
}
