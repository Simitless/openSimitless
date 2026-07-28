import { assertPublicUrl } from "@simitless/connector-http";
import { dataSchema } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { DataConnection, DataDb } from "../../db/routing";
import { registry } from "../../plugins";
import { bus } from "../../realtime";
import { AI_STEP_SYSTEM, aiConfigOf, runAi } from "../ai";
import { entryTableFor } from "../entries/entryTable";
import { prepareEntryData } from "../entries/prepare";
import { toStorage } from "../entries/storageEncoding";
import { type FieldRow, validateEntryData } from "../entries/validate";

const { types, workflows } = dataSchema;

/** Load a type's field rows (for workflow-write validation). */
export async function fieldsOfType(
  db: DataDb,
  workspaceId: string,
  typeId: string,
): Promise<FieldRow[]> {
  return db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId))) as Promise<
    FieldRow[]
  >;
}

export interface WorkflowContext {
  workspaceId: string;
  appId: string;
  typeId: string;
  entryId?: string;
  /** Data of the triggering entry (placeholder source). */
  data: Record<string, unknown>;
  /** Recursion guard: workflow-triggered writes don't re-trigger workflows. */
  depth: number;
}

interface WorkflowRow {
  id: string;
  name: string;
  enabled: boolean;
  trigger: { kind: string; typeId?: string };
  actions: { kind: string; config: Record<string, unknown> }[];
}

/** {{fieldId}} substitution for a single string template. */
export function resolveTemplateString(template: string, source: Record<string, unknown>): string {
  return template.replaceAll(/\{\{([^}]+)\}\}/g, (_, fieldId: string) => {
    const replacement = source[fieldId.trim()];
    return replacement === undefined || replacement === null ? "" : String(replacement);
  });
}

/** Replace {{fieldId}} placeholders with values from the triggering entry. */
export function resolveTemplate(
  template: Record<string, unknown>,
  source: Record<string, unknown>,
): Record<string, unknown> {
  const resolved: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(template)) {
    if (typeof value === "string") {
      const exact = value.match(/^\{\{([^}]+)\}\}$/);
      if (exact && exact[1]) {
        const replacement = source[exact[1].trim()];
        if (replacement !== undefined) resolved[key] = replacement;
        continue;
      }
      resolved[key] = value.replaceAll(/\{\{([^}]+)\}\}/g, (_, fieldId: string) => {
        const replacement = source[fieldId.trim()];
        return replacement === undefined || replacement === null ? "" : String(replacement);
      });
    } else {
      resolved[key] = value;
    }
  }
  return resolved;
}

async function runAction(
  action: WorkflowRow["actions"][number],
  context: WorkflowContext,
  connection: DataConnection,
  workflowNameForLog: string,
): Promise<void> {
  const { db } = connection;
  switch (action.kind) {
    case "createEntry": {
      const targetTypeId = typeof action.config.typeId === "string" ? action.config.typeId : null;
      if (!targetTypeId) return;
      const template = (action.config.data ?? {}) as Record<string, unknown>;
      const resolved = resolveTemplate(template, context.data);
      // Workflow writes must go through the same normalize + validate pipeline
      // as API writes — otherwise a workflow can insert data that violates
      // required/pattern/type constraints straight into a table.
      const fields = await fieldsOfType(db, context.workspaceId, targetTypeId);
      const data = prepareEntryData(fields, resolved, registry, { isCreate: true });
      const errors = validateEntryData(fields, data, registry);
      if (errors.length > 0) {
        console.warn(
          `[workflows] "${workflowNameForLog}" createEntry skipped — invalid data:`,
          errors.map((e) => e.message).join("; "),
        );
        break;
      }
      const targetTable = entryTableFor(targetTypeId);
      const [created] = await db
        .insert(targetTable)
        .values({
          workspaceId: context.workspaceId,
          appId: context.appId,
          data: toStorage(fields, data),
        })
        .returning({ id: targetTable.id });
      bus.publish({
        scope: "entries",
        action: "created",
        workspaceId: context.workspaceId,
        appId: context.appId,
        typeId: targetTypeId,
        id: created?.id,
      });
      break;
    }
    case "updateEntry": {
      if (!context.entryId) return;
      const template = (action.config.data ?? {}) as Record<string, unknown>;
      const patch = resolveTemplate(template, context.data);
      const mergedInput = { ...context.data, ...patch };
      const fields = context.typeId
        ? await fieldsOfType(db, context.workspaceId, context.typeId)
        : [];
      const merged = prepareEntryData(fields, mergedInput, registry, { isCreate: false });
      const errors = validateEntryData(fields, merged, registry);
      if (errors.length > 0) {
        console.warn(
          `[workflows] "${workflowNameForLog}" updateEntry skipped — invalid data:`,
          errors.map((e) => e.message).join("; "),
        );
        break;
      }
      const contextTable = entryTableFor(context.typeId);
      await db
        .update(contextTable)
        .set({ data: toStorage(fields, merged), updatedAt: new Date() })
        .where(
          and(
            eq(contextTable.workspaceId, context.workspaceId),
            eq(contextTable.id, context.entryId),
          ),
        );
      bus.publish({
        scope: "entries",
        action: "updated",
        workspaceId: context.workspaceId,
        appId: context.appId,
        typeId: context.typeId,
        id: context.entryId,
      });
      break;
    }
    case "webhook": {
      const url = typeof action.config.url === "string" ? action.config.url : null;
      if (!url || !/^https?:\/\//.test(url)) return;
      // R2 red-team finding: this action posted to ANY http(s) URL. On a
      // mutualized host that turns every workspace admin — and every
      // AI-drafted workflow a human waves through — into a probe of the
      // internal network, with the response status logged back to them.
      // The connector plugin already had the audited guard (private ranges,
      // loopback, cloud-metadata link-local, DNS rebinding); it applies here
      // for exactly the same reason.
      try {
        await assertPublicUrl(url);
      } catch (error) {
        void db
          .insert(dataSchema.webhooksLog)
          .values({
            workspaceId: context.workspaceId,
            appId: context.appId,
            workflowName: workflowNameForLog,
            url,
            status: null,
            error: `refused: ${(error as Error).message}`,
          })
          .catch(() => {});
        return;
      }
      const log = (status: number | null, error?: string) =>
        void db
          .insert(dataSchema.webhooksLog)
          .values({
            workspaceId: context.workspaceId,
            appId: context.appId,
            workflowName: workflowNameForLog,
            url,
            status,
            error,
          })
          .catch(() => {});
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId: context.workspaceId,
            appId: context.appId,
            typeId: context.typeId,
            entryId: context.entryId,
            data: context.data,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        log(response.status);
      } catch (error) {
        log(null, error instanceof Error ? error.message : String(error));
        throw error;
      }
      break;
    }
    case "ai": {
      // M38: classify/extract/summarize the triggering record through the
      // workspace AI provider; the answer lands in targetFieldId.
      if (!context.entryId) return;
      const prompt = typeof action.config.prompt === "string" ? action.config.prompt : null;
      const targetFieldId =
        typeof action.config.targetFieldId === "string" ? action.config.targetFieldId : null;
      if (!prompt || !targetFieldId) return;
      const aiConfig = await aiConfigOf(context.workspaceId);
      if (!aiConfig) {
        console.warn(
          `[workflows] "${workflowNameForLog}": AI step skipped — no provider configured`,
        );
        return;
      }
      // Counted and budgeted like any other AI call — this one fires per
      // matching record write, so it is the easiest to run up a bill with.
      // A refusal (over budget) throws, and the engine logs it like any
      // other failing action rather than taking the workflow down.
      const answer = await runAi(
        aiConfig,
        {
          system: AI_STEP_SYSTEM,
          user: resolveTemplateString(prompt, context.data),
          maxTokens: 1024,
        },
        { workspaceId: context.workspaceId, userId: null, feature: "workflow" },
      );
      // R2 red-team finding: the model's answer used to be written straight
      // into the record. Record content reaches the prompt, so an attacker
      // who can type into a field can steer that answer — and it landed
      // without the validation, normalisation and sanitisation every other
      // write goes through (unsanitized HTML into a richtext target, or a
      // value of the wrong shape that later breaks filters and exports).
      // Run it through the ordinary pipeline; if it does not survive, keep
      // the record as it was and log why.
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
          and(eq(types.workspaceId, context.workspaceId), eq(types.parentId, context.typeId)),
        )) as FieldRow[];
      const candidate = prepareEntryData(
        fields,
        { ...context.data, [targetFieldId]: answer.trim() },
        registry,
        { isCreate: false },
      );
      const invalid = validateEntryData(fields, candidate, registry);
      if (invalid.length > 0) {
        console.warn(
          `[workflows] "${workflowNameForLog}": AI answer rejected by field validation — ${invalid
            .map((issue) => issue.message)
            .join("; ")}`,
        );
        return;
      }
      const merged = candidate;
      const aiTable = entryTableFor(context.typeId);
      await db
        .update(aiTable)
        .set({ data: toStorage(fields, merged), updatedAt: new Date() })
        .where(and(eq(aiTable.workspaceId, context.workspaceId), eq(aiTable.id, context.entryId)));
      // Later actions in this workflow see the AI output too.
      context.data = merged;
      bus.publish({
        scope: "entries",
        action: "updated",
        workspaceId: context.workspaceId,
        appId: context.appId,
        typeId: context.typeId,
        id: context.entryId,
      });
      break;
    }
    default:
      console.warn(`[workflows] unknown action kind ${action.kind}`);
  }
}

export async function runWorkflow(
  workflow: WorkflowRow,
  context: WorkflowContext,
  connection: DataConnection,
): Promise<void> {
  for (const action of workflow.actions) {
    try {
      await runAction(action, context, connection, workflow.name);
    } catch (error) {
      console.error(`[workflows] "${workflow.name}" action ${action.kind} failed:`, error);
    }
  }
}

/** Fire event-triggered workflows for an entry write. Never throws. */
export function triggerWorkflows(
  eventKind: "entryCreated" | "entryUpdated",
  context: WorkflowContext,
  connection: DataConnection,
): void {
  if (context.depth > 0) return; // one level only — no cascading workflows
  void (async () => {
    const rows = (await connection.db
      .select()
      .from(workflows)
      .where(
        and(eq(workflows.workspaceId, context.workspaceId), eq(workflows.appId, context.appId)),
      )) as unknown as WorkflowRow[];
    for (const workflow of rows) {
      if (!workflow.enabled) continue;
      if (workflow.trigger.kind !== eventKind) continue;
      if (workflow.trigger.typeId && workflow.trigger.typeId !== context.typeId) continue;
      await runWorkflow(workflow, { ...context, depth: context.depth + 1 }, connection);
    }
  })().catch((error) => console.error("[workflows] trigger failed:", error));
}
