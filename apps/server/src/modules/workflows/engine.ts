import { and, eq } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import type { DataConnection } from "../../db/routing";
import { bus } from "../../realtime";

const { entries, workflows } = dataSchema;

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
      const data = resolveTemplate(template, context.data);
      const [created] = await db
        .insert(entries)
        .values({
          workspaceId: context.workspaceId,
          appId: context.appId,
          typeId: targetTypeId,
          data,
        })
        .returning({ id: entries.id });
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
      const merged = { ...context.data, ...patch };
      await db
        .update(entries)
        .set({ data: merged, updatedAt: new Date() })
        .where(
          and(eq(entries.workspaceId, context.workspaceId), eq(entries.id, context.entryId)),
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
