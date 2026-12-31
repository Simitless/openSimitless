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
  // Read by nothing here: it is the table a run "for each record" goes through
  // (B164), which the host does for any trigger that brings no record.
  configFields: [{ key: "typeId", label: "Table (optional)", kind: "type" }],
};

/**
 * How far before a window `dueIn` starts asking: the longest gap a clock change
 * leaves in any zone in use (an hour; Lord Howe's is half that).
 */
const LOOKBACK_MS = 60 * 60 * 1000;

/** Enough steps for an every-minute schedule over the lookback and a long window. */
const MAX_STEPS = 2_000;

/**
 * Did a run of `cron` fall in `(since, now]`?
 *
 * The obvious answer, `cron.nextRun(since) <= now`, is what this used to be,
 * and with a zone croner (10.0.1) breaks it on both clock-change days. Each was
 * found by asking it from inside the hour concerned:
 *
 * - **Spring forward.** 02:30 does not exist on 8 March in Los Angeles, and
 *   croner moves it to 03:30, but only when it is asked from before 02:00.
 *   Asked from 02:00 on, it answers with the next day. A scan asks about the
 *   last minute: the scans before the gap are too early to be due, and the
 *   scans after it ask from inside the gap or later, so the run was missed.
 * - **Fall back.** Asked from inside the repeated hour on 1 November, croner
 *   answers with 01:30 PDT: a time in the past. A scan normally asks from the
 *   workflow's last run, which is before that hour, so it does not show. But a
 *   server started inside the hour asks from a minute ago, `<= now` is true on
 *   every scan until 01:30 PST, and a daily workflow ran twenty-six times.
 *
 * So the question is asked from an hour before the window, croner is stepped
 * forward through its answers, and only a run strictly inside the window
 * counts. An answer at or before the point it was asked from moves the cursor
 * on by a minute, so a backwards answer cannot hold the loop in place.
 *
 * The lookback costs an every-minute schedule sixty steps a scan, all of them
 * in memory.
 */
export function dueIn(cron: Cron, since: number, now: number): boolean {
  let cursor = since - LOOKBACK_MS;
  for (let step = 0; step < MAX_STEPS; step++) {
    const next = cron.nextRun(new Date(cursor))?.getTime();
    if (next === undefined || next > now) return false;
    if (next > since) return true;
    cursor = next > cursor ? next : cursor + 60_000;
  }
  return false;
}

const schedule: WorkflowTriggerPlugin = {
  kind: "schedule",
  label: "On a schedule (cron)",
  configFields: [
    { key: "cron", label: "Schedule", kind: "cron", required: true, help: "e.g. 0 9 * * *" },
    { key: "typeId", label: "Table (optional)", kind: "type" },
  ],
  /**
   * The expression is read on the workspace's clock (#390). croner was given
   * no zone before, so it read the server process's `TZ`: UTC on the shipped
   * images, so "every day at 9" in a Vancouver workspace ran at two in the
   * morning, and something else again on a self-hosted machine.
   *
   * The rule on the two clock-change days is `zone.ts`'s rule for a wall
   * clock: a time the spring-forward day skips runs once, an hour on, and a
   * time the fall-back day repeats runs once, the first time. So each
   * wall-clock time runs once, and an every-half-hour schedule does not run
   * the repeated hour a second time.
   *
   * croner does not hold to that on its own, which is what `dueIn` is for.
   */
  isDue(config, window) {
    if (typeof config.cron !== "string" || !config.cron) return false;
    try {
      return dueIn(new Cron(config.cron, { timezone: window.zone }), window.since, window.now);
    } catch {
      // An invalid expression, or a zone croner cannot use, never fires rather
      // than throwing every minute. The host validates zones before handing
      // them over, so the second is a guard, not a path.
      return false;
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
