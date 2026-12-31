import { type FilterTree, filterTreeSchema } from "@simitless/core";
import { and, asc, eq, type SQL } from "drizzle-orm";
import type { DataConnection } from "../../db/routing";
import { registry } from "../../plugins";
import { entryTableFor } from "../entries/entryTable";
import { translateFilterTree } from "../entries/filters";
import { fromStorage } from "../entries/storageEncoding";
import { resolveScopeZone } from "../requestZone";
import { fieldsOfType, runWorkflow, type WorkflowContext } from "./engine";
import { stepVerdict } from "./stepCondition";

/**
 * B164 — run a workflow once for each record that matches a filter.
 *
 * "Every morning, for every overdue invoice" could not be said: a scheduled
 * run has no record, so its steps had nothing to read, nothing to update and
 * nothing to ask a condition of. Now the trigger may carry `each`, a filter
 * over its table, and the whole chain of steps runs with each matching record
 * in turn as the record it is about.
 *
 * The iteration is around the workflow and not inside it, as a loop step
 * holding other steps would be. Every step, condition and placeholder already
 * means something about *the triggering record*; giving the run one makes all
 * of them work as they are, third-party actions included, and the stored shape
 * stays the flat list the editor and the drafting AI know.
 */

type EachWorkflow = Parameters<typeof runWorkflow>[0];

/**
 * The most records one run takes on. A mistyped filter matches a whole table,
 * and a run may call a webhook or ask an AI about every one. What is over the
 * limit is said in the log and left for the next run, oldest first.
 */
export const MAX_EACH = 1000;

/** The workflow's record filter, or null when it runs once and about nothing. */
export function eachOf(trigger: { each?: unknown }): FilterTree | null {
  if (trigger.each === undefined || trigger.each === null) return null;
  const parsed = filterTreeSchema.safeParse(trigger.each);
  // Stored by an import, so not necessarily what the API would have accepted.
  // An unreadable filter must not read as "no filter", which is every record.
  return parsed.success ? parsed.data : { match: "all", conditions: [{ fieldId: "?", op: "?" }] };
}

export type EachPlan = { ids: string[]; truncated: boolean } | { error: string };

/** The records a run would take on, now. `scope` narrows it to a caller's own. */
export async function planEach(
  workflow: EachWorkflow,
  context: Pick<WorkflowContext, "workspaceId" | "appId">,
  connection: DataConnection,
  scope: SQL[] = [],
): Promise<EachPlan> {
  const each = eachOf(workflow.trigger);
  const typeId = workflow.trigger.typeId;
  if (!each || !typeId) return { error: "it names no table to take records from" };
  const fields = await fieldsOfType(connection.db, context.workspaceId, typeId);
  // The workspace's day, for the reason a step's condition is read in it: the
  // filter is the maker's, and nobody is at a screen when it is asked.
  const zone = await resolveScopeZone(context.workspaceId);
  const { condition, errors } = translateFilterTree(fields, each, registry, zone);
  // Closed, never open: a condition that cannot be read would otherwise drop
  // out of the filter and the run would take on every record there is.
  if (errors.length > 0) return { error: errors.join("; ") };
  const table = entryTableFor(typeId);
  const rows = await connection.db
    .select({ id: table.id })
    .from(table)
    .where(
      and(
        eq(table.workspaceId, context.workspaceId),
        eq(table.appId, context.appId),
        condition,
        ...scope,
      ),
    )
    .orderBy(asc(table.id))
    .limit(MAX_EACH + 1);
  return {
    ids: rows.slice(0, MAX_EACH).map((row) => row.id),
    truncated: rows.length > MAX_EACH,
  };
}

/** Workflows part-way through their records, in this process. */
const running = new Set<string>();

/** Is a run of this workflow still going through its records? */
export const isRunning = (workflowId: string): boolean => running.has(workflowId);

/**
 * Take the planned records on, one after another. Never throws.
 *
 * Which records was settled before the first step ran: the steps change
 * records, usually so that they stop matching, and paging through a set that
 * shrinks under the reader skips every other page. Each is read again when its
 * turn comes and asked the filter again, so an invoice paid while the run was
 * working through the others is not chased.
 *
 * Returns false when the last run of the same workflow is still going: an
 * every-minute schedule over slow webhooks would otherwise have two runs
 * reminding the same customer.
 */
export async function runForEach(
  workflow: EachWorkflow,
  context: WorkflowContext,
  connection: DataConnection,
  plan: { ids: string[]; truncated: boolean },
): Promise<boolean> {
  if (running.has(workflow.id)) {
    console.warn(`[workflows] "${workflow.name}" skipped — its last run is still going`);
    return false;
  }
  running.add(workflow.id);
  try {
    if (plan.truncated)
      console.warn(
        `[workflows] "${workflow.name}" matches more than ${MAX_EACH} records — the rest wait for its next run`,
      );
    const typeId = workflow.trigger.typeId as string;
    const each = eachOf(workflow.trigger) as FilterTree;
    const table = entryTableFor(typeId);
    const fields = await fieldsOfType(connection.db, context.workspaceId, typeId);
    const zone = await resolveScopeZone(context.workspaceId);
    for (const id of plan.ids) {
      const [row] = await connection.db
        .select({ data: table.data })
        .from(table)
        .where(and(eq(table.workspaceId, context.workspaceId), eq(table.id, id)))
        .limit(1);
      if (!row) continue;
      const data = fromStorage(fields, row.data);
      // `stepVerdict` and not the bare evaluator, which drops a condition it
      // cannot read (a field deleted since the plan) and matches without it.
      if (!stepVerdict(each, fields, data, registry, zone).run) continue;
      // What the trigger contributed (`{{now}}`) stays readable; a field wins.
      await runWorkflow(
        workflow,
        { ...context, typeId, entryId: id, data: { ...context.data, ...data } },
        connection,
      );
    }
  } catch (error) {
    console.error(`[workflows] "${workflow.name}" stopped part-way through its records:`, error);
  } finally {
    running.delete(workflow.id);
  }
  return true;
}
