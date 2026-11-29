import {
  createWizardSchema,
  dataSchema,
  idSchema,
  updateWizardSchema,
  type WizardStep,
} from "@simitless/core";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { requireWizardAccess } from "../auth/wizardAccess";
import { type DataDb, dataDbForWorkspace } from "../db/routing";
import { appLockGuard } from "../modules/appLock";
import { recordConfigHistory } from "../modules/configHistory";
import { sendMail } from "../modules/email";
import { entryTableFor } from "../modules/entries/entryTable";
import { fromStorage } from "../modules/entries/storageEncoding";
import {
  advanceRun,
  mergeRunData,
  type WizardExecEntry,
  wizardStepErrors,
} from "../modules/wizards";
import type { FieldRow } from "../modules/entries/validate";
import { resolveScopeZone } from "../modules/requestZone";
import {
  fieldsOfType,
  fieldTextRenderer,
  resolveTemplateString,
} from "../modules/workflows/engine";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { wizards, wizardRuns } = dataSchema;

const advanceSchema = z.object({
  stepId: z.string().min(1),
  entryId: idSchema("entry").optional(),
});

/**
 * Every produced record's data, keyed by entry id — a notify step's template
 * source — and the fields of the tables they are in, which say how each value
 * is written into text (#459). They are loaded here anyway, to decode the
 * records, so they come back rather than being loaded a second time.
 */
async function fetchRunEntryData(
  db: DataDb,
  workspaceId: string,
  steps: WizardStep[],
  execOrder: WizardExecEntry[],
): Promise<{ entryData: Map<string, Record<string, unknown>>; fields: FieldRow[] }> {
  const idsByType = new Map<string, string[]>();
  for (const line of execOrder) {
    if (!line.entryId) continue;
    const producingStep = steps.find((step) => step.id === line.stepId);
    if (!producingStep?.typeId) continue;
    const ids = idsByType.get(producingStep.typeId) ?? [];
    ids.push(line.entryId);
    idsByType.set(producingStep.typeId, ids);
  }
  const result = new Map<string, Record<string, unknown>>();
  const allFields: FieldRow[] = [];
  for (const [typeId, ids] of idsByType) {
    const entryTable = entryTableFor(typeId);
    const [fields, rows] = await Promise.all([
      fieldsOfType(db, workspaceId, typeId),
      db
        .select({ id: entryTable.id, data: entryTable.data })
        .from(entryTable)
        .where(and(eq(entryTable.workspaceId, workspaceId), inArray(entryTable.id, ids))),
    ]);
    for (const row of rows) result.set(row.id, fromStorage(fields, row.data));
    allFields.push(...fields);
  }
  return { entryData: result, fields: allFields };
}

/**
 * M57 guided wizards — the human-guided stepped forms that legacy called
 * "workflows". Definitions are config (app-lockable); runs are data.
 *
 * The run endpoints only *journal* progression: the step's record is created
 * or edited by the client through the ordinary entry routes, so every
 * enforcement (validation, ACL, read-only, quotas, recompute, automations)
 * has exactly one home. Advance verifies the reported record really exists
 * and matches the step's type before accepting it.
 */
export default async function wizardRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook(
    "preHandler",
    appLockGuard("config", { except: ["/runs", "/advance", "/cancel", "/resume"] }),
  );

  app.get("/workspaces/:workspaceId/applications/:appId/wizards", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return db
      .select()
      .from(wizards)
      .where(and(eq(wizards.workspaceId, workspaceId), eq(wizards.appId, appId)))
      .orderBy(asc(wizards.createdAt));
  });

  app.post(
    "/workspaces/:workspaceId/applications/:appId/wizards",
    { schema: { zodBody: createWizardSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = createWizardSchema.parse(request.body);
      const stepErrors = wizardStepErrors(body.steps);
      if (stepErrors.length > 0) return reply.code(400).send({ error: stepErrors.join("; ") });
      const { db } = await dataDbForWorkspace(workspaceId);
      const [wizard] = await db
        .insert(wizards)
        .values({ workspaceId, appId, ...body, createdBy: currentUserId(request) })
        .returning();
      if (!wizard) throw new Error("insert returned no row");
      bus.publish({ scope: "wizards", action: "created", workspaceId, appId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "wizard.created",
        changedBy: currentUserId(request),
      });
      return reply.code(201).send(wizard);
    },
  );

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/wizards/:wizardId",
    { schema: { zodBody: updateWizardSchema } },
    async (request, reply) => {
      const { workspaceId, appId, wizardId } = request.params as {
        workspaceId: string;
        appId: string;
        wizardId: string;
      };
      const body = updateWizardSchema.parse(request.body);
      if (body.steps) {
        const stepErrors = wizardStepErrors(body.steps);
        if (stepErrors.length > 0) return reply.code(400).send({ error: stepErrors.join("; ") });
      }
      const { db } = await dataDbForWorkspace(workspaceId);
      const [updated] = await db
        .update(wizards)
        .set({ ...body, updatedBy: currentUserId(request), updatedAt: new Date() })
        .where(
          and(
            eq(wizards.workspaceId, workspaceId),
            eq(wizards.appId, appId),
            eq(wizards.id, wizardId),
          ),
        )
        .returning();
      if (!updated) return reply.code(404).send({ error: "wizard not found" });
      bus.publish({ scope: "wizards", action: "updated", workspaceId, appId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "wizard.updated",
        changedBy: currentUserId(request),
      });
      return updated;
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/wizards/:wizardId",
    async (request, reply) => {
      const { workspaceId, appId, wizardId } = request.params as {
        workspaceId: string;
        appId: string;
        wizardId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const deleted = await db
        .delete(wizards)
        .where(
          and(
            eq(wizards.workspaceId, workspaceId),
            eq(wizards.appId, appId),
            eq(wizards.id, wizardId),
          ),
        )
        .returning({ id: wizards.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "wizard not found" });
      // Runs are journal history — deliberately kept (legacy kept them too).
      bus.publish({ scope: "wizards", action: "deleted", workspaceId, appId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "wizard.deleted",
        changedBy: currentUserId(request),
      });
      return reply.code(204).send();
    },
  );

  /** Start a run (legacy workflow-start). */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/wizards/:wizardId/runs",
    { preHandler: [requireCapability("wizard.start"), requireWizardAccess()] },
    async (request, reply) => {
      const { workspaceId, appId, wizardId } = request.params as {
        workspaceId: string;
        appId: string;
        wizardId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [wizard] = await db
        .select()
        .from(wizards)
        .where(
          and(
            eq(wizards.workspaceId, workspaceId),
            eq(wizards.appId, appId),
            eq(wizards.id, wizardId),
          ),
        )
        .limit(1);
      if (!wizard) return reply.code(404).send({ error: "wizard not found" });
      if (!wizard.enabled) return reply.code(409).send({ error: "this wizard is not active" });
      if ((wizard.steps as WizardStep[]).length === 0)
        return reply.code(409).send({ error: "this wizard has no steps yet" });
      const [run] = await db
        .insert(wizardRuns)
        .values({ workspaceId, appId, wizardId, startedBy: currentUserId(request) })
        .returning();
      return reply.code(201).send(run);
    },
  );

  /** Run list — resume candidates first (mine + active), then history. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/wizards/:wizardId/runs",
    async (request) => {
      const { workspaceId, appId, wizardId } = request.params as {
        workspaceId: string;
        appId: string;
        wizardId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      return db
        .select()
        .from(wizardRuns)
        .where(
          and(
            eq(wizardRuns.workspaceId, workspaceId),
            eq(wizardRuns.appId, appId),
            eq(wizardRuns.wizardId, wizardId),
          ),
        )
        .orderBy(desc(wizardRuns.startedAt))
        .limit(50);
    },
  );

  /**
   * Journal one completed step. The record itself was already written via the
   * entry routes (single enforcement point); this verifies it exists, is of
   * the step's type, then moves the run forward. A `notify` step has no
   * client-produced record to verify — the server sends it here, server-side,
   * so the template resolves against real data and can't be forged by a
   * client that skips straight to reporting success.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/wizards/:wizardId/runs/:runId/advance",
    { schema: { zodBody: advanceSchema } },
    async (request, reply) => {
      const { workspaceId, appId, wizardId, runId } = request.params as {
        workspaceId: string;
        appId: string;
        wizardId: string;
        runId: string;
      };
      const body = advanceSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [wizard] = await db
        .select()
        .from(wizards)
        .where(
          and(
            eq(wizards.workspaceId, workspaceId),
            eq(wizards.appId, appId),
            eq(wizards.id, wizardId),
          ),
        )
        .limit(1);
      if (!wizard) return reply.code(404).send({ error: "wizard not found" });
      const [run] = await db
        .select()
        .from(wizardRuns)
        .where(
          and(
            eq(wizardRuns.workspaceId, workspaceId),
            eq(wizardRuns.appId, appId),
            eq(wizardRuns.id, runId),
          ),
        )
        .limit(1);
      if (!run || run.wizardId !== wizardId)
        return reply.code(404).send({ error: "run not found" });

      const steps = wizard.steps as WizardStep[];
      const currentStepDef = steps[run.currentStep];
      if (body.entryId) {
        // The step names the table the reported record must be in, so "does it
        // exist" and "is it the right type" are one question against one table.
        if (!currentStepDef) return reply.code(400).send({ error: "this run has no current step" });
        if (!currentStepDef.typeId)
          return reply.code(400).send({ error: "this step does not report a record" });
        const entryTable = entryTableFor(currentStepDef.typeId);
        const [entry] = await db
          .select({ id: entryTable.id })
          .from(entryTable)
          .where(and(eq(entryTable.workspaceId, workspaceId), eq(entryTable.id, body.entryId)))
          .limit(1);
        if (!entry)
          return reply.code(404).send({ error: "reported record not found in the step's table" });
      }

      if (
        currentStepDef?.kind === "notify" &&
        currentStepDef.id === body.stepId &&
        run.status === "active"
      ) {
        const execOrder = run.execOrder as WizardExecEntry[];
        const { entryData, fields } = await fetchRunEntryData(db, workspaceId, steps, execOrder);
        const source = mergeRunData(execOrder, entryData);
        // #459: a placeholder is written as its field reads, on the field's pin
        // or the workspace's clock (B110's first rule: nobody is watching a
        // mail being written), as a workflow's actions are since B129. It was
        // `String(value)`: a meeting mailed as its UTC instant, a period as
        // `[object Object]`.
        const text = fieldTextRenderer(fields, registry, await resolveScopeZone(workspaceId));
        try {
          await sendMail({
            to: resolveTemplateString(currentStepDef.notifyTo ?? "", source, text),
            subject: resolveTemplateString(currentStepDef.notifySubject ?? "", source, text),
            text: resolveTemplateString(currentStepDef.notifyBody ?? "", source, text),
          });
        } catch (error) {
          return reply
            .code(502)
            .send({ error: error instanceof Error ? error.message : "failed to send" });
        }
      }

      const result = advanceRun(
        {
          status: run.status,
          currentStep: run.currentStep,
          execOrder: run.execOrder as WizardExecEntry[],
        },
        steps,
        body.stepId,
        body.entryId,
        currentUserId(request),
        new Date(),
      );
      if ("error" in result) return reply.code(409).send({ error: result.error });
      const [updated] = await db
        .update(wizardRuns)
        .set({
          status: result.run.status,
          currentStep: result.run.currentStep,
          execOrder: result.run.execOrder,
          ...(result.run.status === "done" ? { finishedAt: new Date() } : {}),
        })
        .where(
          and(
            eq(wizardRuns.workspaceId, workspaceId),
            eq(wizardRuns.appId, appId),
            eq(wizardRuns.id, runId),
          ),
        )
        .returning();
      return updated;
    },
  );

  /**
   * M57 P2 resume: a cancelled run re-activates at its kept position (the
   * cancel flow always promised this). Done runs stay done. Gated the same
   * as start — resuming is functionally starting again.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/wizards/:wizardId/runs/:runId/resume",
    { preHandler: [requireCapability("wizard.start"), requireWizardAccess()] },
    async (request, reply) => {
      const { workspaceId, wizardId, runId } = request.params as {
        workspaceId: string;
        wizardId: string;
        runId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [updated] = await db
        .update(wizardRuns)
        .set({ status: "active", finishedAt: null })
        .where(
          and(
            eq(wizardRuns.workspaceId, workspaceId),
            eq(wizardRuns.wizardId, wizardId),
            eq(wizardRuns.id, runId),
            eq(wizardRuns.status, "cancelled"),
          ),
        )
        .returning();
      if (!updated) return reply.code(404).send({ error: "cancelled run not found" });
      return updated;
    },
  );

  /** Cancel keeps currentStep (legacy behaviour) — the journal stays honest. */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/wizards/:wizardId/runs/:runId/cancel",
    { preHandler: [requireCapability("wizard.cancel"), requireWizardAccess()] },
    async (request, reply) => {
      const { workspaceId, wizardId, runId } = request.params as {
        workspaceId: string;
        wizardId: string;
        runId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [updated] = await db
        .update(wizardRuns)
        .set({ status: "cancelled", finishedAt: new Date() })
        .where(
          and(
            eq(wizardRuns.workspaceId, workspaceId),
            eq(wizardRuns.wizardId, wizardId),
            eq(wizardRuns.id, runId),
            eq(wizardRuns.status, "active"),
          ),
        )
        .returning();
      if (!updated) return reply.code(404).send({ error: "active run not found" });
      return updated;
    },
  );
}
