import { definePlugin, type WorkflowTriggerPlugin } from "@simitless/plugin-sdk";
import { Cron } from "croner";

/**
 * The four triggers the workflow engine has always had, as plugins (M44 P1).
 *
 * They were not a list anywhere — they were two hard-coded comparisons in two
 * different files: `workflow.trigger.kind !== eventKind` in the entry-write
 * path, and `kind !== "schedule"` in the once-a-minute scan. `manual` existed
 * only by not matching either. So "what can start a workflow" was a closed set
 * that a package could not join, however much of the rest of the platform it
 * could already extend.
 *
 * Here they are four objects, and a fifth — an inbound webhook, a record
 * reaching a state, a connector finishing a sync — is another one.
 */

/** Both entry triggers take a table and fire only for that table's records. */
function entryTrigger(kind: string, label: string, event: string): WorkflowTriggerPlugin {
  return {
    kind,
    label,
    events: [event],
    configFields: [{ key: "typeId", label: "Table", kind: "type" }],
    // A trigger with no table configured fires for every table in the app —
    // the engine's `if (trigger.typeId && trigger.typeId !== …)`, which is a
    // rule about this trigger rather than about triggers in general.
    matches: (config, incoming) => !config.typeId || config.typeId === incoming.typeId,
  };
}

const entryCreated = entryTrigger("entryCreated", "When a record is created", "entryCreated");
const entryUpdated = entryTrigger("entryUpdated", "When a record is updated", "entryUpdated");

/**
 * Manual: no events, no `isDue`, so nothing ever starts it on its own. That is
 * the whole definition, and it needs no case in the engine — it simply matches
 * nothing. It is registered rather than omitted because the editor lists what
 * the deployment offers, and "run it myself" is one of the things it offers.
 */
const manual: WorkflowTriggerPlugin = {
  kind: "manual",
  label: "Manual",
};

const schedule: WorkflowTriggerPlugin = {
  kind: "schedule",
  label: "On a schedule (cron)",
  configFields: [
    { key: "cron", label: "Schedule", kind: "cron", required: true, help: "e.g. 0 9 * * *" },
    { key: "typeId", label: "Table (optional)", kind: "type" },
  ],
  isDue(config, window) {
    if (typeof config.cron !== "string" || !config.cron) return false;
    try {
      const next = new Cron(config.cron).nextRun(new Date(window.since));
      return next !== null && next.getTime() <= window.now;
    } catch {
      return false; // an invalid expression never fires, rather than throwing every minute
    }
  },
  // A scheduled run has no triggering record, so {{now}} is the only
  // placeholder it can offer — and the scheduler used to hand it over inline.
  contextData: (_config, event) => ({ now: new Date(event?.at ?? Date.now()).toISOString() }),
};

export default definePlugin({
  name: "@simitless/workflow-triggers",
  version: "0.1.0",
  workflowTriggers: [manual, entryCreated, entryUpdated, schedule],
});
