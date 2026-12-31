import { BlockedDestinationError, safeFetch } from "@simitless/connector-http";
import { dataSchema, type FilterTree } from "@simitless/core";
import type {
  ActionWriteResult,
  FieldConfig,
  FieldValue,
  PluginRegistry,
  WorkflowActionContext,
  WorkflowEvent,
  WorkflowStepResult,
  WorkflowTriggerPlugin,
} from "@simitless/plugin-sdk";
import { and, eq } from "drizzle-orm";
import type { DataConnection, DataDb } from "../../db/routing";
import { scheduleRecompute } from "../entries/recompute";
import { registry } from "../../plugins";
import { bus } from "../../realtime";
import { AI_STEP_SYSTEM, aiConfigOf, runAi } from "../ai";
import { recordUnattendedHistory } from "../audit";
import { aggregateRuleErrors } from "../entries/childAggregates";
import { periodLockErrors } from "../entries/periodLock";
import { addChildRefusal, writeRulesOf } from "../entries/constraints";
import { entryQuotaError } from "../quota";
import { entryTableFor } from "../entries/entryTable";
import { indexLinks, referencesInData } from "../entryLinks";
import { prepareEntryData } from "../entries/prepare";
import {
  atVersion,
  CHANGED_MEANWHILE,
  type ChangedMeanwhile,
  redoWhileChanged,
  rowVersion,
} from "../entries/versionedWrite";
import { applySequences } from "../entries/sequence";
import { fromStorage, toStorage } from "../entries/storageEncoding";
import { type FieldRow, validateEntryData } from "../entries/validate";
import { resolveScopeZone } from "../requestZone";
import { sendWorkflowEmail } from "./sendEmail";
import { isAlways, stepVerdict } from "./stepCondition";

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
  /** `kind` picks the trigger plugin; the rest of the object is its config. */
  trigger: { kind: string; typeId?: string; each?: unknown; [key: string]: unknown };
  actions: { kind: string; when?: FilterTree; config: Record<string, unknown> }[];
}

/** How a placeholder's value is written into text. */
export type PlaceholderText = (fieldId: string, value: unknown) => string;

/** What a placeholder used to be, and still is with no fields to go by. */
const plainText: PlaceholderText = (_fieldId, value) => String(value);

/** Kinds whose stored value is not what a person reads: an instant, a span. */
const READ_AS_TEXT = new Set(["datetime", "startend"]);

/**
 * How a placeholder is written into text, for a run on records with these
 * fields (#403).
 *
 * It was `String(value)`, so a date & time went into an AI prompt or a note as
 * its raw UTC instant and a period as `[object Object]`, and a series started
 * from `{{when}}` began on the instant's UTC day. Now a date & time and a period
 * are written by their kind's `toText`: on the field's pin, else the
 * workspace's clock, with the offset (B110's first rule; a workflow runs with
 * nobody watching). So is any other value that is an object, which `String`
 * could only ever write as `[object Object]`, falling back to JSON when no
 * field claims it.
 *
 * Everything else keeps the text it had. That is deliberate: `generateSeries`
 * reads its count and its total through text placeholders, and `toText` would
 * write money as `1234.50 EUR`, a duration as `1h 30m` and a checkbox as `yes`.
 * A number written into text should still read as one.
 */
export function fieldTextRenderer(
  fields: FieldRow[],
  registry: PluginRegistry,
  zone: string,
): PlaceholderText {
  const byId = new Map(fields.map((field) => [field.id, field]));
  return (fieldId, value) => {
    const field = byId.get(fieldId);
    const isObject = typeof value === "object" && value !== null && !Array.isArray(value);
    if (!field || !(READ_AS_TEXT.has(field.kind) || isObject))
      return isObject ? JSON.stringify(value) : String(value);
    const plugin = registry.getFieldType(field.kind);
    const text = plugin?.toText?.(value as FieldValue, (field.config ?? {}) as FieldConfig, {
      zone,
    });
    return text ?? (isObject ? JSON.stringify(value) : String(value));
  };
}

/** {{fieldId}} substitution for a single string template. */
export function resolveTemplateString(
  template: string,
  source: Record<string, unknown>,
  text: PlaceholderText = plainText,
): string {
  return template.replaceAll(/\{\{([^}]+)\}\}/g, (_, rawId: string) => {
    const fieldId = rawId.trim();
    const replacement = source[fieldId];
    return replacement === undefined || replacement === null ? "" : text(fieldId, replacement);
  });
}

/**
 * Replace {{fieldId}} placeholders with values from the triggering entry.
 *
 * A value that is nothing but a placeholder copies the stored value as it is,
 * so `"{{when}}"` into another record's date & time is the same instant; one
 * inside text is written with `text`.
 */
export function resolveTemplate(
  template: Record<string, unknown>,
  source: Record<string, unknown>,
  text: PlaceholderText = plainText,
): Record<string, unknown> {
  const resolved: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(template)) {
    if (typeof value === "string") {
      const exact = value.match(/^\{\{([^}]+)\}\}$/);
      if (exact?.[1]) {
        const replacement = source[exact[1].trim()];
        if (replacement !== undefined) resolved[key] = replacement;
        continue;
      }
      resolved[key] = resolveTemplateString(value, source, text);
    } else {
      resolved[key] = value;
    }
  }
  return resolved;
}

/**
 * Turn the engine's context into the capabilities an action plugin may use.
 *
 * Every one is the guarded version of what the built-in `switch` used to do
 * inline, and the guards are the reason this is a capability list rather than a
 * database handle — see `WorkflowActionContext` in the SDK. Two of them exist
 * because a red-team pass found them missing.
 */
function actionContext(
  context: WorkflowContext,
  connection: DataConnection,
  workflowNameForLog: string,
  /** B153 — who a record's history says made this run's changes. */
  workflowId: string,
  /** How a placeholder inside text is written (#403). */
  text: PlaceholderText,
  scope: () => Promise<{ fields: FieldRow[]; zone: string }>,
): WorkflowActionContext {
  const { db } = connection;
  // The wording the engine has always logged, minus the colon it never had:
  // operators grep these lines.
  const warn = (message: string) => console.warn(`[workflows] "${workflowNameForLog}" ${message}`);

  /**
   * Write through the same normalize + validate pipeline an API write uses.
   *
   * For an update, `input` is **what the action sets**, not a whole record.
   * It used to be the whole record: the run's own copy of it, taken when the
   * workflow was triggered, with the action's values laid over. A run that
   * took any time at all — a step that asks an AI, calls a webhook, creates
   * a series of rows — then wrote that copy back and took with it every
   * edit made since the trigger. Now the record is read when the step is
   * reached, the action's values are laid over *that*, and the write lands
   * only on the version read (modules/entries/versionedWrite.ts).
   */
  const writeThroughPipeline = async (
    typeId: string,
    input: Record<string, unknown>,
    isCreate: boolean,
    attachToTrigger = false,
  ): Promise<ActionWriteResult> => {
    const result = await redoWhileChanged(() =>
      writeOnce(typeId, input, isCreate, attachToTrigger),
    );
    return result === CHANGED_MEANWHILE
      ? { ok: false, errors: ["the record kept changing while the step was saving it"] }
      : result;
  };

  const writeOnce = async (
    typeId: string,
    input: Record<string, unknown>,
    isCreate: boolean,
    attachToTrigger: boolean,
  ): Promise<ActionWriteResult | ChangedMeanwhile> => {
    // B43 — a created row may attach to the record that started the run, and
    // ONLY to that record: the capability is "add a line under what
    // triggered this", never "add a line under anything". The target must be
    // a sub-table of the trigger's own table, and the same cardinality cap a
    // form insert meets applies.
    let parentId: string | null = null;
    if (isCreate && attachToTrigger) {
      if (!context.entryId)
        return { ok: false, errors: ["nothing to attach to — this run has no triggering record"] };
      const [targetNode] = await db
        .select({ parentId: types.parentId, name: types.name, config: types.config })
        .from(types)
        .where(and(eq(types.workspaceId, context.workspaceId), eq(types.id, typeId)))
        .limit(1);
      if (!targetNode || targetNode.parentId !== context.typeId)
        return {
          ok: false,
          errors: ["the target table is not a sub-table of the triggering record's table"],
        };
      const tooMany = await addChildRefusal(
        db,
        context.workspaceId,
        { id: typeId, name: targetNode.name, config: targetNode.config },
        context.entryId,
      );
      if (tooMany) return { ok: false, errors: [tooMany] };
      parentId = context.entryId;
    }
    if (isCreate) {
      // Workflow creates used to bypass the entry quota entirely — tolerable
      // when one run made one row, not now that a series action makes 120.
      const quotaError = await entryQuotaError(db, context.workspaceId, 1);
      if (quotaError) return { ok: false, errors: [quotaError] };
    }
    const fields = typeId ? await fieldsOfType(db, context.workspaceId, typeId) : [];
    const table = entryTableFor(typeId);
    const existingRow = isCreate
      ? null
      : ((
          await db
            .select({ parentId: table.parentId, data: table.data, version: rowVersion(table) })
            .from(table)
            .where(and(eq(table.workspaceId, context.workspaceId), eq(table.id, context.entryId!)))
            .limit(1)
        )[0] ?? null);
    if (!isCreate && !existingRow) return { ok: false, errors: ["the record no longer exists"] };
    const prepared = prepareEntryData(
      fields,
      existingRow ? { ...fromStorage(fields, existingRow.data), ...input } : input,
      registry,
      // Nobody is there when a workflow runs: the workspace's calendar.
      {
        isCreate,
        zone: await resolveScopeZone(context.workspaceId),
        workspaceZone: await resolveScopeZone(context.workspaceId),
      },
    );
    if (isCreate) await applySequences(context.workspaceId, fields, prepared, { parentId });
    const errors = validateEntryData(
      fields,
      prepared,
      registry,
      await writeRulesOf(db, context.workspaceId, typeId),
    );
    if (errors.length > 0) return { ok: false, errors: errors.map((issue) => issue.message) };

    // Aggregate rules bind automations too — an updateEntry action rewriting
    // an amount inside a posted group, or posting the parent itself, is
    // refused exactly like the API write it imitates. Workflow creates are
    // top-level rows (no parentId below), so only the parent role can apply
    // to them.
    const aggregateErrors = await aggregateRuleErrors(
      db,
      context.workspaceId,
      {
        typeId,
        entryId: isCreate ? null : (context.entryId ?? null),
        parentId: isCreate ? parentId : (existingRow?.parentId ?? null),
        data: prepared,
      },
      registry,
    );
    if (aggregateErrors.length > 0)
      return { ok: false, errors: aggregateErrors.map((issue) => issue.message) };
    const periodErrors = await periodLockErrors(db, context.workspaceId, {
      typeId,
      entryId: isCreate ? null : (context.entryId ?? null),
      parentId: isCreate ? parentId : (existingRow?.parentId ?? null),
      data: prepared,
      storedData: existingRow ? fromStorage(fields, existingRow.data) : undefined,
    });
    if (periodErrors.length > 0)
      return { ok: false, errors: periodErrors.map((issue) => issue.message) };
    if (isCreate) {
      const [created] = await db
        .insert(table)
        .values({
          workspaceId: context.workspaceId,
          appId: context.appId,
          parentId,
          data: toStorage(fields, prepared),
        })
        .returning({ id: table.id });
      // B153 — the change is the automation's, and the trail says so, as it
      // does for a member's create (routes/entries.ts): the new values.
      if (created?.id)
        recordUnattendedHistory(db, {
          workspaceId: context.workspaceId,
          entryId: created.id,
          typeId,
          action: "created",
          data: toStorage(fields, prepared),
          by: workflowId,
        });
      // M60 P2: a workflow writing a body writes whatever references are in
      // it. Indexed here rather than at each action because this is the one
      // place every action's write goes through.
      if (created?.id)
        await indexLinks(
          db,
          {
            workspaceId: context.workspaceId,
            appId: context.appId,
            entryId: created.id,
            typeId,
          },
          referencesInData(toStorage(fields, prepared)),
        );
      bus.publish({
        scope: "entries",
        action: "created",
        workspaceId: context.workspaceId,
        appId: context.appId,
        typeId,
        id: created?.id,
      });
      if (created?.id)
        scheduleRecompute({ db }, registry, {
          workspaceId: context.workspaceId,
          appId: context.appId,
          typeId,
          entryId: created.id,
        });
      return { ok: true, id: created?.id };
    }
    const landed = await db
      .update(table)
      .set({ data: toStorage(fields, prepared), updatedAt: new Date() })
      .where(
        and(
          eq(table.workspaceId, context.workspaceId),
          eq(table.id, context.entryId!),
          atVersion(table, existingRow?.version ?? ""),
        ),
      )
      .returning({ id: table.id });
    if (landed.length === 0) return CHANGED_MEANWHILE;
    // B153 — as for a member's edit: the record as it was before, so that
    // restoring this row undoes what the automation did. Written once the
    // write has landed, so a retry of a write that lost the race does not
    // leave a row for a change that never happened.
    if (existingRow)
      recordUnattendedHistory(db, {
        workspaceId: context.workspaceId,
        entryId: context.entryId as string,
        typeId,
        action: "updated",
        data: existingRow.data,
        by: workflowId,
      });
    await indexLinks(
      db,
      {
        workspaceId: context.workspaceId,
        appId: context.appId,
        entryId: context.entryId as string,
        typeId,
      },
      referencesInData(toStorage(fields, prepared)),
    );
    // Later actions in this workflow see what this one wrote.
    context.data = prepared;
    bus.publish({
      scope: "entries",
      action: "updated",
      workspaceId: context.workspaceId,
      appId: context.appId,
      typeId,
      id: context.entryId,
    });
    scheduleRecompute({ db }, registry, {
      workspaceId: context.workspaceId,
      appId: context.appId,
      typeId,
      entryId: context.entryId as string,
      before: existingRow?.data,
    });
    return { ok: true };
  };

  return {
    workspaceId: context.workspaceId,
    appId: context.appId,
    typeId: context.typeId,
    entryId: context.entryId,
    get data() {
      return context.data;
    },
    resolve: (template) => resolveTemplate(template, context.data, text),
    resolveText: (template) => resolveTemplateString(template, context.data, text),

    createEntry: (typeId, data, options) =>
      writeThroughPipeline(typeId, data, true, options?.attachToTrigger === true),
    updateEntry: (patch) =>
      context.entryId
        ? writeThroughPipeline(context.typeId, patch, false)
        : Promise.resolve({ ok: false, errors: ["no record to update"] }),

    async postWebhook(url, body) {
      const log = (status: number | null, error?: string) => {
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
        return { status, ...(error ? { error } : {}) };
      };
      // R2 red-team finding: this action posted to ANY http(s) URL. On a
      // mutualized host that turns every workspace admin — and every
      // AI-drafted workflow a human waves through — into a probe of the
      // internal network, with the response status logged back to them. The
      // guard lives here rather than in the plugin precisely so a third-party
      // action cannot skip it.
      //
      // It used to be a check followed by a plain `fetch`, which left two ways
      // round it: `fetch` followed redirects the check never saw (a public URL
      // answering 302 → 169.254.169.254), and it resolved the name a second
      // time (a rebinding resolver answers the check and the connection
      // differently). `safeFetch` checks every hop, at connect time.
      if (!URL.canParse(url)) return log(null, "refused: invalid URL");
      try {
        const response = await safeFetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          timeoutMs: 10_000,
          readBody: false,
        });
        return log(response.status);
      } catch (error) {
        // A refusal is a configuration the maker has to change, not a failed
        // delivery worth retrying: logged, and the workflow carries on.
        if (error instanceof BlockedDestinationError) return log(null, `refused: ${error.message}`);
        const message = error instanceof Error ? error.message : String(error);
        log(null, message);
        throw error;
      }
    },

    sendEmail: async (mail) =>
      sendWorkflowEmail(db, { context, workflowId, mail, ...(await scope()) }),

    async ai(prompt) {
      const aiConfig = await aiConfigOf(context.workspaceId);
      if (!aiConfig) {
        warn("AI step skipped — no provider configured");
        return null;
      }
      // Counted and budgeted like any other AI call — this one fires per
      // matching record write, so it is the easiest to run up a bill with. A
      // refusal (over budget) throws, and the engine logs it like any other
      // failing action rather than taking the workflow down.
      // Only the text: a workflow step writes its answer into a record, with
      // nobody watching to be told which model produced it. The tier is still
      // recorded in `ai_usage` where the spend is read.
      const { text } = await runAi(
        aiConfig,
        { system: AI_STEP_SYSTEM, user: prompt, maxTokens: 1024 },
        { workspaceId: context.workspaceId, userId: null, feature: "workflow" },
      );
      return text;
    },

    warn,
  };
}

async function runAction(
  action: WorkflowRow["actions"][number],
  context: WorkflowContext,
  connection: DataConnection,
  workflow: Pick<WorkflowRow, "id" | "name">,
  scope: () => Promise<{ fields: FieldRow[]; zone: string }>,
): Promise<WorkflowStepResult> {
  const plugin = registry.getWorkflowAction(action.kind);
  if (!plugin) {
    console.warn(`[workflows] unknown action kind ${action.kind}`);
    return;
  }
  // Writing a placeholder as the field reads needs the record's fields and the
  // workspace's zone: loaded only for a step that has a placeholder in it.
  const text = JSON.stringify(action.config ?? {}).includes("{{")
    ? await scope().then(({ fields, zone }) => fieldTextRenderer(fields, registry, zone))
    : plainText;
  return plugin.run(
    action.config,
    actionContext(context, connection, workflow.name, workflow.id, text, scope),
  );
}

/**
 * What the conditions in one run are asked *of* — the record's fields and the
 * zone the rules are read in, both loaded at most once and only when a step
 * actually carries a condition, or a placeholder to write as text (#403).
 *
 * Lazily, because the overwhelmingly common workflow has no conditions at all
 * and this runs on every matching record write; the two queries would be two
 * queries per write, bought for nothing. The zone is the workspace's rather
 * than any reader's, for the reason `writeRulesOf` gives: a saved rule is the
 * maker's, and a day boundary that moved with whoever triggered the run would
 * let the trigger pick which rules applied to it.
 */
function conditionScope(context: WorkflowContext, connection: DataConnection) {
  let loaded: Promise<{ fields: FieldRow[]; zone: string }> | null = null;
  return () => {
    loaded ??= (async () => ({
      fields: context.typeId
        ? await fieldsOfType(connection.db, context.workspaceId, context.typeId)
        : [],
      zone: await resolveScopeZone(context.workspaceId),
    }))();
    return loaded;
  };
}

export async function runWorkflow(
  workflow: WorkflowRow,
  context: WorkflowContext,
  connection: DataConnection,
): Promise<void> {
  const scope = conditionScope(context, connection);
  for (const action of workflow.actions) {
    try {
      if (!isAlways(action.when)) {
        // Asked of `context.data`, which an earlier `updateEntry` step may
        // already have rewritten — a condition reads the record as it is when
        // the step is reached, not as it was when the run started. That is
        // what makes "update the status, then notify only if it is now
        // Overdue" a workflow rather than two.
        const { fields, zone } = await scope();
        const verdict = stepVerdict(action.when, fields, context.data, registry, zone);
        if (verdict.problem)
          console.warn(
            `[workflows] "${workflow.name}" ${action.kind} skipped — its condition could not be evaluated: ${verdict.problem}`,
          );
        if (!verdict.run) continue;
      }
      const outcome = await runAction(action, context, connection, workflow, scope);
      // A step asking to end the run is a decision, not a failure: nothing is
      // logged as an error and nothing after it runs.
      if (outcome?.stop) return;
    } catch (error) {
      console.error(`[workflows] "${workflow.name}" action ${action.kind} failed:`, error);
    }
  }
}

/**
 * Merge what a trigger contributes into a run's placeholders.
 *
 * The record's own values win, so a trigger can add `{{now}}` but can never
 * shadow a field id.
 */
export function runData(
  trigger: WorkflowTriggerPlugin | undefined,
  config: Record<string, unknown>,
  event: WorkflowEvent,
  recordData: Record<string, unknown>,
): Record<string, unknown> {
  const contributed = trigger?.contextData?.(config, event);
  return contributed ? { ...contributed, ...recordData } : recordData;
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
    const event: WorkflowEvent = {
      kind: eventKind,
      at: Date.now(),
      workspaceId: context.workspaceId,
      appId: context.appId,
      typeId: context.typeId,
      entryId: context.entryId,
      data: context.data,
    };
    for (const workflow of rows) {
      if (!workflow.enabled) continue;
      // Which workflows care is the trigger plugin's judgement, not the
      // engine's: it used to be `kind !== eventKind` plus a typeId comparison
      // here, which made "when a record is created" the only shape a trigger
      // could ever have.
      const trigger = registry.getWorkflowTrigger(workflow.trigger.kind);
      if (!trigger?.events?.includes(eventKind)) continue;
      if (trigger.matches && !trigger.matches(workflow.trigger, event)) continue;
      await runWorkflow(
        workflow,
        {
          ...context,
          data: runData(trigger, workflow.trigger, event, context.data),
          depth: context.depth + 1,
        },
        connection,
      );
    }
  })().catch((error) => console.error("[workflows] trigger failed:", error));
}
